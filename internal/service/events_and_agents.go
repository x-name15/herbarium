package service

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/x-name15/herbarium/internal/agents"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
)

// GardenEvent notifies live UI subscribers when the garden changes via MCP or HTTP API.
type GardenEvent struct {
	Kind      string `json:"kind"`
	Slug      string `json:"slug,omitempty"`
	Timestamp string `json:"timestamp"`
}

// SubscribeEvents registers a buffered channel that receives live garden mutation events.
// Call the returned unsubscribe function when the client disconnects.
func (s *Service) SubscribeEvents() (<-chan GardenEvent, func()) {
	ch := make(chan GardenEvent, 16)
	s.eventsMu.Lock()
	if s.eventSubs == nil {
		s.eventSubs = make(map[chan GardenEvent]struct{})
	}
	s.eventSubs[ch] = struct{}{}
	s.eventsMu.Unlock()

	return ch, func() {
		s.eventsMu.Lock()
		if _, ok := s.eventSubs[ch]; ok {
			delete(s.eventSubs, ch)
			close(ch)
		}
		s.eventsMu.Unlock()
	}
}

func (s *Service) emitEvent(kind, slug string) {
	ev := GardenEvent{
		Kind:      kind,
		Slug:      slug,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}
	s.eventsMu.Lock()
	for ch := range s.eventSubs {
		select {
		case ch <- ev:
		default:
			// Drop if a slow client buffer is full; next refresh catches up.
		}
	}
	s.eventsMu.Unlock()

	s.dispatchWebhooks(ev)
}

func (s *Service) syncEventConfig(vaultTitle string, webhooks []config.WebhookConfig) {
	s.eventsMu.Lock()
	s.vaultTitle = vaultTitle
	s.webhooks = append([]config.WebhookConfig(nil), webhooks...)
	s.eventsMu.Unlock()
}

func (s *Service) dispatchWebhooks(ev GardenEvent) {
	s.eventsMu.Lock()
	webhooks := append([]config.WebhookConfig(nil), s.webhooks...)
	vaultTitle := s.vaultTitle
	s.eventsMu.Unlock()

	if len(webhooks) == 0 {
		return
	}
	payload, err := json.Marshal(map[string]any{
		"event":        ev.Kind,
		"slug":         ev.Slug,
		"timestamp":    ev.Timestamp,
		"garden_title": vaultTitle,
	})
	if err != nil {
		return
	}

	for _, wh := range webhooks {
		if !wh.Enabled || !webhookMatchesEvent(wh.Events, ev.Kind) {
			continue
		}
		targetURL := strings.TrimSpace(wh.URL)
		if targetURL == "" {
			continue
		}
		go func(url string, body []byte) {
			client := &http.Client{Timeout: 5 * time.Second}
			resp, err := client.Post(url, "application/json", bytes.NewReader(body))
			if err == nil && resp != nil && resp.Body != nil {
				_ = resp.Body.Close()
			}
		}(targetURL, payload)
	}
}

func webhookMatchesEvent(allowed []string, kind string) bool {
	if len(allowed) == 0 {
		return true
	}
	for _, ev := range allowed {
		if strings.EqualFold(strings.TrimSpace(ev), kind) {
			return true
		}
	}
	return false
}

// TestWebhook sends a single synchronous webhook_test POST event to verify connectivity (e.g. local n8n).
func (s *Service) TestWebhook(targetURL string) (int, error) {
	trimmed := strings.TrimSpace(targetURL)
	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		return 0, model.NewDomainError("invalid_webhook_url", model.ErrValidation, "webhook url must start with http:// or https://")
	}
	s.eventsMu.Lock()
	vaultTitle := s.vaultTitle
	s.eventsMu.Unlock()

	payload, err := json.Marshal(map[string]any{
		"event":        "webhook_test",
		"slug":         "",
		"timestamp":    time.Now().UTC().Format(time.RFC3339),
		"garden_title": vaultTitle,
	})
	if err != nil {
		return 0, err
	}

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(trimmed, "application/json", bytes.NewReader(payload))
	if err != nil {
		return 0, err
	}
	defer func() { _ = resp.Body.Close() }()
	return resp.StatusCode, nil
}

func (s *Service) agentInstructionsPath() string {
	return filepath.Join(s.cfg.GardenDir, ".herbarium", "AGENTS.md")
}

// AgentInstructions returns the active AGENTS.md prompt for this garden,
// reading .herbarium/AGENTS.md when customized or falling back to the embedded default.
func (s *Service) AgentInstructions() (string, bool, error) {
	s.mu.RLock()
	path := s.agentInstructionsPath()
	s.mu.RUnlock()

	raw, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return agents.Instructions(), false, nil
		}
		return "", false, err
	}
	content := strings.TrimSpace(string(raw))
	if content == "" {
		return agents.Instructions(), false, nil
	}
	return string(raw), true, nil
}

// SaveAgentInstructions writes a customized AGENTS.md override inside .herbarium/AGENTS.md.
func (s *Service) SaveAgentInstructions(content string) error {
	trimmed := strings.TrimSpace(content)
	if trimmed == "" {
		return model.NewDomainError("invalid_instructions", model.ErrValidation, "AGENTS.md instructions cannot be empty")
	}

	s.mu.Lock()
	path := s.agentInstructionsPath()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		s.mu.Unlock()
		return err
	}
	err := os.WriteFile(path, []byte(strings.TrimRight(content, "\r\n")+"\n"), 0o644)
	s.mu.Unlock()
	if err != nil {
		return err
	}
	s.emitEvent("agents_instructions_updated", "")
	return nil
}

// ResetAgentInstructions removes any garden override and restores the embedded default AGENTS.md.
func (s *Service) ResetAgentInstructions() (string, error) {
	s.mu.Lock()
	path := s.agentInstructionsPath()
	err := os.Remove(path)
	s.mu.Unlock()
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return "", err
	}
	s.emitEvent("agents_instructions_reset", "")
	return agents.Instructions(), nil
}
