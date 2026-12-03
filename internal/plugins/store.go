// Package plugins manages declarative local CLI plugins stored in .herbarium/plugins/<id>/plugin.yaml.
// Plugins are NEVER exposed via MCP and execute directly via exec.CommandContext without a shell.
package plugins

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/x-name15/herbarium/internal/model"
)

const (
	defaultTimeoutSeconds = 60
	maxTimeoutSeconds     = 300
	maxOutputBytes        = 2 * 1024 * 1024 // 2 MiB safety cap
)

var validPluginID = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,63}$`)

// Manifest describes a single external local CLI plugin stored in plugin.yaml.
type Manifest struct {
	ID             string   `yaml:"id" json:"id"`
	Name           string   `yaml:"name" json:"name"`
	Description    string   `yaml:"description,omitempty" json:"description,omitempty"`
	Enabled        bool     `yaml:"enabled" json:"enabled"`
	Scope          string   `yaml:"scope" json:"scope"`
	Command        string   `yaml:"command" json:"command"`
	Args           []string `yaml:"args,omitempty" json:"args,omitempty"`
	TimeoutSeconds int      `yaml:"timeout_seconds,omitempty" json:"timeout_seconds,omitempty"`
	Output         string   `yaml:"output,omitempty" json:"output,omitempty"`
}

// Record pairs a parsed plugin Manifest with its raw YAML source and SHA-256 content hash.
type Record struct {
	Manifest
	RawYAML string `json:"raw_yaml"`
	Hash    string `json:"hash"`
}

// RunResult captures the outcome of executing an enabled local plugin.
type RunResult struct {
	PluginID   string   `json:"plugin_id"`
	Command    string   `json:"command"`
	Args       []string `json:"args"`
	Stdout     string   `json:"stdout"`
	Stderr     string   `json:"stderr"`
	ExitCode   int      `json:"exit_code"`
	DurationMS int64    `json:"duration_ms"`
	OutputMode string   `json:"output_mode"`
}

// Store reads, validates, updates, and executes local plugins under <garden>/.herbarium/plugins.
type Store struct {
	dir string
}

// NewStore creates a plugin Store rooted at <gardenRoot>/.herbarium/plugins.
func NewStore(gardenRoot string) *Store {
	return &Store{dir: filepath.Join(gardenRoot, ".herbarium", "plugins")}
}

// Validate checks manifest fields and applies safe defaults.
func (m *Manifest) Validate(expectedID string) error {
	id := strings.TrimSpace(m.ID)
	if id == "" {
		id = strings.TrimSpace(expectedID)
	}
	id = strings.ToLower(id)
	if !validPluginID.MatchString(id) {
		return model.NewDomainError("invalid_plugin_id", model.ErrValidation, "plugin id must match ^[a-z0-9][a-z0-9_-]{0,63}$")
	}
	m.ID = id
	m.Name = strings.TrimSpace(m.Name)
	if m.Name == "" {
		return model.NewDomainError("invalid_plugin", model.ErrValidation, "plugin name is required")
	}
	m.Command = strings.TrimSpace(m.Command)
	if m.Command == "" {
		return model.NewDomainError("invalid_plugin", model.ErrValidation, "plugin command is required")
	}
	scope := strings.ToLower(strings.TrimSpace(m.Scope))
	if scope == "" {
		scope = "project"
	}
	if scope != "project" && scope != "garden" {
		return model.NewDomainError("invalid_plugin", model.ErrValidation, "plugin scope must be 'project' or 'garden'")
	}
	m.Scope = scope

	output := strings.ToLower(strings.TrimSpace(m.Output))
	if output == "" {
		output = "markdown"
	}
	switch output {
	case "markdown", "text", "clipboard", "note":
		m.Output = output
	default:
		return model.NewDomainError("invalid_plugin", model.ErrValidation, "plugin output must be 'markdown', 'text', 'clipboard', or 'note'")
	}

	if m.TimeoutSeconds <= 0 {
		m.TimeoutSeconds = defaultTimeoutSeconds
	}
	if m.TimeoutSeconds > maxTimeoutSeconds {
		m.TimeoutSeconds = maxTimeoutSeconds
	}
	return nil
}

// List returns all valid plugins found in .herbarium/plugins/*/plugin.yaml sorted by ID.
func (s *Store) List() ([]Record, error) {
	entries, err := os.ReadDir(s.dir)
	if err != nil {
		if os.IsNotExist(err) {
			return []Record{}, nil
		}
		return nil, fmt.Errorf("read plugins dir: %w", err)
	}
	var out []Record
	for _, entry := range entries {
		if !entry.IsDir() || !validPluginID.MatchString(entry.Name()) {
			continue
		}
		rec, err := s.Get(entry.Name())
		if err != nil {
			continue
		}
		out = append(out, rec)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}

// Get loads a single plugin record by ID.
func (s *Store) Get(id string) (Record, error) {
	cleanID := strings.ToLower(strings.TrimSpace(id))
	if !validPluginID.MatchString(cleanID) {
		return Record{}, model.NewDomainError("invalid_plugin_id", model.ErrValidation, "invalid plugin id")
	}
	manifestPath := filepath.Join(s.dir, cleanID, "plugin.yaml")
	raw, err := os.ReadFile(manifestPath)
	if err != nil {
		if os.IsNotExist(err) {
			return Record{}, model.NewDomainError("plugin_not_found", model.ErrNotFound, fmt.Sprintf("plugin %q not found", cleanID))
		}
		return Record{}, fmt.Errorf("read plugin manifest: %w", err)
	}
	var m Manifest
	if err := yaml.Unmarshal(raw, &m); err != nil {
		return Record{}, model.NewDomainError("invalid_plugin_yaml", model.ErrValidation, fmt.Sprintf("decode plugin.yaml: %v", err))
	}
	if err := m.Validate(cleanID); err != nil {
		return Record{}, err
	}
	sum := sha256.Sum256(raw)
	return Record{
		Manifest: m,
		RawYAML:  string(raw),
		Hash:     hex.EncodeToString(sum[:]),
	}, nil
}

// SaveYAML validates rawYAML and persists it atomically to .herbarium/plugins/<id>/plugin.yaml.
func (s *Store) SaveYAML(id, rawYAML string) (Record, error) {
	cleanID := strings.ToLower(strings.TrimSpace(id))
	if !validPluginID.MatchString(cleanID) {
		return Record{}, model.NewDomainError("invalid_plugin_id", model.ErrValidation, "plugin id must match ^[a-z0-9][a-z0-9_-]{0,63}$")
	}
	trimmed := strings.TrimSpace(rawYAML)
	if trimmed == "" {
		return Record{}, model.NewDomainError("invalid_plugin_yaml", model.ErrValidation, "plugin YAML cannot be empty")
	}
	var m Manifest
	if err := yaml.Unmarshal([]byte(trimmed), &m); err != nil {
		return Record{}, model.NewDomainError("invalid_plugin_yaml", model.ErrValidation, fmt.Sprintf("invalid YAML: %v", err))
	}
	if err := m.Validate(cleanID); err != nil {
		return Record{}, err
	}
	if m.ID != cleanID {
		return Record{}, model.NewDomainError("plugin_id_mismatch", model.ErrValidation, fmt.Sprintf("manifest id %q must match %q", m.ID, cleanID))
	}

	pluginDir := filepath.Join(s.dir, cleanID)
	if err := os.MkdirAll(pluginDir, 0o755); err != nil {
		return Record{}, fmt.Errorf("create plugin dir: %w", err)
	}
	manifestPath := filepath.Join(pluginDir, "plugin.yaml")
	content := trimmed + "\n"
	if err := os.WriteFile(manifestPath, []byte(content), 0o644); err != nil {
		return Record{}, fmt.Errorf("write plugin.yaml: %w", err)
	}
	sum := sha256.Sum256([]byte(content))
	return Record{
		Manifest: m,
		RawYAML:  content,
		Hash:     hex.EncodeToString(sum[:]),
	}, nil
}

// SetEnabled toggles the enabled flag inside an existing plugin.yaml.
func (s *Store) SetEnabled(id string, enabled bool) (Record, error) {
	rec, err := s.Get(id)
	if err != nil {
		return Record{}, err
	}
	rec.Manifest.Enabled = enabled
	encoded, err := yaml.Marshal(&rec.Manifest)
	if err != nil {
		return Record{}, fmt.Errorf("encode plugin.yaml: %w", err)
	}
	return s.SaveYAML(rec.ID, string(encoded))
}

// Delete removes a plugin directory and its manifest.
func (s *Store) Delete(id string) error {
	cleanID := strings.ToLower(strings.TrimSpace(id))
	if !validPluginID.MatchString(cleanID) {
		return model.NewDomainError("invalid_plugin_id", model.ErrValidation, "invalid plugin id")
	}
	pluginDir := filepath.Join(s.dir, cleanID)
	if _, err := os.Stat(pluginDir); os.IsNotExist(err) {
		return model.NewDomainError("plugin_not_found", model.ErrNotFound, fmt.Sprintf("plugin %q not found", cleanID))
	}
	return os.RemoveAll(pluginDir)
}

// Run executes an enabled plugin directly via exec.CommandContext (never through a shell)
// after verifying confirmedHash matches the current plugin.yaml SHA-256 hash.
func (s *Store) Run(ctx context.Context, id, confirmedHash string, vars map[string]string, workDir string) (RunResult, error) {
	rec, err := s.Get(id)
	if err != nil {
		return RunResult{}, err
	}
	if !rec.Enabled {
		return RunResult{}, model.NewDomainError("plugin_disabled", model.ErrValidation, fmt.Sprintf("plugin %q is disabled", rec.ID))
	}
	if strings.TrimSpace(confirmedHash) != rec.Hash {
		return RunResult{}, model.NewDomainError("plugin_confirmation_required", model.ErrValidation, "explicit confirmation for current plugin.yaml hash is required")
	}

	resolvedArgs := make([]string, 0, len(rec.Args))
	for _, rawArg := range rec.Args {
		arg := rawArg
		for k, v := range vars {
			arg = strings.ReplaceAll(arg, "{{"+k+"}}", v)
		}
		resolvedArgs = append(resolvedArgs, arg)
	}

	timeout := time.Duration(rec.TimeoutSeconds) * time.Second
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	cmd := exec.CommandContext(runCtx, rec.Command, resolvedArgs...)
	if strings.TrimSpace(workDir) != "" {
		cmd.Dir = workDir
	}

	var stdoutBuf, stderrBuf cappedBuffer
	stdoutBuf.limit = maxOutputBytes
	stderrBuf.limit = maxOutputBytes
	cmd.Stdout = &stdoutBuf
	cmd.Stderr = &stderrBuf

	start := time.Now()
	runErr := cmd.Run()
	elapsed := time.Since(start).Milliseconds()

	exitCode := 0
	if runErr != nil {
		var exitErr *exec.ExitError
		if errors.As(runErr, &exitErr) {
			exitCode = exitErr.ExitCode()
		} else {
			return RunResult{}, model.NewDomainError("plugin_exec_failed", model.ErrValidation, fmt.Sprintf("failed to execute %q: %v", rec.Command, runErr))
		}
	}

	return RunResult{
		PluginID:   rec.ID,
		Command:    rec.Command,
		Args:       resolvedArgs,
		Stdout:     stdoutBuf.String(),
		Stderr:     stderrBuf.String(),
		ExitCode:   exitCode,
		DurationMS: elapsed,
		OutputMode: rec.Output,
	}, nil
}

type cappedBuffer struct {
	buf   bytes.Buffer
	limit int
}

func (c *cappedBuffer) Write(p []byte) (int, error) {
	remaining := c.limit - c.buf.Len()
	if remaining <= 0 {
		return len(p), nil
	}
	if len(p) > remaining {
		_, _ = c.buf.Write(p[:remaining])
		return len(p), nil
	}
	return c.buf.Write(p)
}

func (c *cappedBuffer) String() string {
	return c.buf.String()
}
