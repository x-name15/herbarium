// Package config loads, validates, and persists runtime and user-configurable settings for Herbarium.
package config

import (
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/model"
)

// VerificationMode controls how pages are verified.
type VerificationMode string

// Supported verification modes.
const (
	VerificationManual VerificationMode = "manual"
	VerificationAgent  VerificationMode = "agent"
)

// UILanguage identifies the display language of the Herbarium web interface.
type UILanguage string

// Supported interface languages.
const (
	LangEnglish UILanguage = "en"
	LangSpanish UILanguage = "es"
)

// Valid reports whether the UI language is supported.
func (l UILanguage) Valid() bool {
	return l == LangEnglish || l == LangSpanish
}

// UITheme controls the color scheme of the Herbarium web interface.
type UITheme string

// Supported interface color themes.
const (
	ThemeSystem UITheme = "system"
	ThemeLight  UITheme = "light"
	ThemeDark   UITheme = "dark"
)

// Valid reports whether the UI theme is supported.
func (t UITheme) Valid() bool {
	return t == ThemeSystem || t == ThemeLight || t == ThemeDark
}

// AgentProfile describes a coding or verification agent configured by the user.
type AgentProfile struct {
	Name     string `yaml:"name" json:"name"`
	Provider string `yaml:"provider,omitempty" json:"provider,omitempty"`
}

// DiagramsConfig holds optional diagram rendering settings (local-first by default).
type DiagramsConfig struct {
	MermaidEnabled      bool   `yaml:"mermaid_enabled" json:"mermaid_enabled"`
	PlantUMLRendererURL string `yaml:"plantuml_renderer_url,omitempty" json:"plantuml_renderer_url,omitempty"`
}

// MCPToolsPolicy controls fine-grained mutation permissions for MCP agents.
type MCPToolsPolicy struct {
	CreatePage     bool `yaml:"create_page" json:"create_page"`
	UpdatePage     bool `yaml:"update_page" json:"update_page"`
	LinkPages      bool `yaml:"link_pages" json:"link_pages"`
	RecordDecision bool `yaml:"record_decision" json:"record_decision"`
}

// DesktopConfig controls native desktop window, tray, and release-channel behavior.
type DesktopConfig struct {
	MinimizeToTray bool   `yaml:"minimize_to_tray" json:"minimize_to_tray"`
	StartOnLogin   bool   `yaml:"start_on_login" json:"start_on_login"`
	UpdateChannel  string `yaml:"update_channel,omitempty" json:"update_channel,omitempty"`
}

// WebhookConfig defines an optional outbound HTTP webhook for external automations (e.g. self-hosted n8n).
type WebhookConfig struct {
	URL     string   `yaml:"url" json:"url"`
	Events  []string `yaml:"events,omitempty" json:"events,omitempty"`
	Enabled bool     `yaml:"enabled" json:"enabled"`
}

// UserSettings holds preferences that differ per user and are editable via config.yaml or /api/v1/settings.
type UserSettings struct {
	VaultTitle           string           `yaml:"vault_title" json:"vault_title"`
	UILanguage           UILanguage       `yaml:"ui_language" json:"ui_language"`
	Theme                UITheme          `yaml:"theme" json:"theme"`
	VerificationMode     VerificationMode `yaml:"verification_mode" json:"verification_mode"`
	VerifierAgent        string           `yaml:"verifier_agent,omitempty" json:"verifier_agent,omitempty"`
	ProjectLevelsEnabled bool             `yaml:"project_levels_enabled" json:"project_levels_enabled"`
	DefaultSearchLimit   int              `yaml:"default_search_limit" json:"default_search_limit"`
	Agents               []AgentProfile   `yaml:"agents,omitempty" json:"agents,omitempty"`
	ToolsPolicy          MCPToolsPolicy   `yaml:"tools_policy" json:"tools_policy"`
	Desktop              DesktopConfig    `yaml:"desktop" json:"desktop"`
	Diagrams             DiagramsConfig   `yaml:"diagrams" json:"diagrams"`
	Webhooks             []WebhookConfig  `yaml:"webhooks,omitempty" json:"webhooks,omitempty"`
}

// Validate checks that all user settings have valid values and formats.
func (u UserSettings) Validate() error {
	if !u.UILanguage.Valid() {
		return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("unsupported ui_language %q (expected en or es)", u.UILanguage))
	}
	if !u.Theme.Valid() {
		return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("unsupported theme %q (expected system, light, or dark)", u.Theme))
	}
	if u.VerificationMode != VerificationManual && u.VerificationMode != VerificationAgent {
		return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("unsupported verification_mode %q", u.VerificationMode))
	}
	if u.VerificationMode == VerificationAgent && strings.TrimSpace(u.VerifierAgent) == "" {
		return model.NewDomainError("invalid_config", model.ErrValidation, "verifier_agent is required when verification_mode is agent")
	}
	if u.DefaultSearchLimit <= 0 {
		return model.NewDomainError("invalid_config", model.ErrValidation, "default_search_limit must be greater than zero")
	}
	for i, agent := range u.Agents {
		if strings.TrimSpace(agent.Name) == "" {
			return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("agents[%d].name is required", i))
		}
	}
	if rawURL := strings.TrimSpace(u.Diagrams.PlantUMLRendererURL); rawURL != "" {
		parsed, err := url.ParseRequestURI(rawURL)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return model.NewDomainError("invalid_config", model.ErrValidation, "diagrams.plantuml_renderer_url must be a valid http(s) URL")
		}
	}
	if ch := strings.TrimSpace(u.Desktop.UpdateChannel); ch != "" && ch != "stable" && ch != "prerelease" {
		return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("unsupported desktop.update_channel %q (expected stable or prerelease)", ch))
	}
	for i, wh := range u.Webhooks {
		raw := strings.TrimSpace(wh.URL)
		if raw == "" {
			return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("webhooks[%d].url is required", i))
		}
		parsed, err := url.ParseRequestURI(raw)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("webhooks[%d].url must be a valid http(s) URL", i))
		}
	}
	return nil
}

// Config holds runtime and user-configurable Herbarium settings.
type Config struct {
	GardenDir       string        `yaml:"garden_dir,omitempty" json:"garden_dir"`
	ListenAddr      string        `yaml:"listen_addr" json:"listen_addr"`
	ReadTimeout     time.Duration `yaml:"read_timeout" json:"read_timeout"`
	WriteTimeout    time.Duration `yaml:"write_timeout" json:"write_timeout"`
	IdleTimeout     time.Duration `yaml:"idle_timeout" json:"idle_timeout"`
	ShutdownTimeout time.Duration `yaml:"shutdown_timeout" json:"shutdown_timeout"`
	UserSettings    `yaml:",inline"`
}

// DefaultConfig returns baseline configuration values before file, env, or flag overrides.
func DefaultConfig(gardenDir string) Config {
	return Config{
		GardenDir:       gardenDir,
		ListenAddr:      "127.0.0.1:4321",
		ReadTimeout:     15 * time.Second,
		WriteTimeout:    30 * time.Second,
		IdleTimeout:     60 * time.Second,
		ShutdownTimeout: 5 * time.Second,
		UserSettings: UserSettings{
			VaultTitle:           "main-garden",
			UILanguage:           LangEnglish,
			Theme:                ThemeSystem,
			VerificationMode:     VerificationManual,
			ProjectLevelsEnabled: false,
			DefaultSearchLimit:   20,
			Agents:               []AgentProfile{},
			ToolsPolicy: MCPToolsPolicy{
				CreatePage:     true,
				UpdatePage:     true,
				LinkPages:      true,
				RecordDecision: true,
			},
			Desktop: DesktopConfig{
				MinimizeToTray: true,
				StartOnLogin:   false,
				UpdateChannel:  "stable",
			},
			Diagrams: DiagramsConfig{
				MermaidEnabled: true,
			},
			Webhooks: []WebhookConfig{},
		},
	}
}

// ConfigPath returns the path to <gardenDir>/.herbarium/config.yaml.
func ConfigPath(gardenDir string) string {
	return filepath.Join(gardenDir, ".herbarium", "config.yaml")
}

// EnsureDefault writes <gardenDir>/.herbarium/config.yaml if it does not exist yet.
func EnsureDefault(cfg Config) error {
	path := ConfigPath(cfg.GardenDir)
	if _, err := os.Stat(path); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("stat config.yaml: %w", err)
	}
	return Save(cfg)
}

// Save atomically persists cfg to <gardenDir>/.herbarium/config.yaml.
func Save(cfg Config) error {
	if err := cfg.Validate(); err != nil {
		return err
	}
	path := ConfigPath(cfg.GardenDir)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return fmt.Errorf("create config directory: %w", err)
	}
	toWrite := cfg
	toWrite.GardenDir = "" // Keep config.yaml portable across machines.
	raw, err := yaml.Marshal(&toWrite)
	if err != nil {
		return fmt.Errorf("encode config.yaml: %w", err)
	}
	return garden.WriteFileAtomic(path, raw, 0o644)
}

// Load reads <gardenDir>/.herbarium/config.yaml if present and overlays environment variables.
func Load(gardenDir string) (Config, error) {
	if envGarden := strings.TrimSpace(os.Getenv("HERBARIUM_GARDEN")); gardenDir == "" && envGarden != "" {
		gardenDir = envGarden
	}
	cfg := DefaultConfig(gardenDir)

	if cfg.GardenDir != "" {
		raw, err := os.ReadFile(ConfigPath(cfg.GardenDir))
		if err == nil {
			if err := yaml.Unmarshal(raw, &cfg); err != nil {
				return Config{}, model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("decode config.yaml: %v", err))
			}
			if cfg.GardenDir == "" {
				cfg.GardenDir = gardenDir
			}
		} else if !os.IsNotExist(err) {
			return Config{}, fmt.Errorf("read config.yaml: %w", err)
		}
	}

	if v := strings.TrimSpace(os.Getenv("HERBARIUM_ADDR")); v != "" {
		cfg.ListenAddr = v
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_UI_LANGUAGE")); v != "" {
		cfg.UILanguage = UILanguage(strings.ToLower(v))
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_THEME")); v != "" {
		cfg.Theme = UITheme(strings.ToLower(v))
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_VERIFICATION_MODE")); v != "" {
		cfg.VerificationMode = VerificationMode(strings.ToLower(v))
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_VERIFIER_AGENT")); v != "" {
		cfg.VerifierAgent = v
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_PROJECT_LEVELS")); v != "" {
		parsed, err := strconv.ParseBool(v)
		if err != nil {
			return Config{}, model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("invalid HERBARIUM_PROJECT_LEVELS %q", v))
		}
		cfg.ProjectLevelsEnabled = parsed
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_SEARCH_LIMIT")); v != "" {
		parsed, err := strconv.Atoi(v)
		if err != nil {
			return Config{}, model.NewDomainError("invalid_config", model.ErrValidation, fmt.Sprintf("invalid HERBARIUM_SEARCH_LIMIT %q", v))
		}
		cfg.DefaultSearchLimit = parsed
	}
	if v := strings.TrimSpace(os.Getenv("HERBARIUM_PLANTUML_URL")); v != "" {
		cfg.Diagrams.PlantUMLRendererURL = v
	}

	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// Validate checks that required configuration fields and user settings are valid.
func (c Config) Validate() error {
	if strings.TrimSpace(c.GardenDir) == "" {
		return model.NewDomainError("invalid_config", model.ErrValidation, "garden_dir is required")
	}
	if strings.TrimSpace(c.ListenAddr) == "" {
		return model.NewDomainError("invalid_config", model.ErrValidation, "listen_addr is required")
	}
	if c.ReadTimeout <= 0 || c.WriteTimeout <= 0 || c.IdleTimeout <= 0 || c.ShutdownTimeout <= 0 {
		return model.NewDomainError("invalid_config", model.ErrValidation, "HTTP and shutdown timeouts must be positive durations")
	}
	return c.UserSettings.Validate()
}
