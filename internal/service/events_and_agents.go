package service

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/x-name15/herbarium/internal/agents"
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
