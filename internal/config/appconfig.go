package config

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"github.com/x-name15/herbarium/internal/garden"
)

// AppConfig stores minimal machine-level desktop launcher state in the OS user config directory.
// Knowledge content and garden preferences always remain portable inside <garden>/.herbarium/.
type AppConfig struct {
	GardenDir      string `json:"garden_dir"`
	ListenAddr     string `json:"listen_addr"`
	MinimizeToTray bool   `json:"minimize_to_tray"`
	StartOnLogin   bool   `json:"start_on_login"`
}

// DefaultAppConfig returns baseline desktop launcher settings before a garden is selected.
func DefaultAppConfig() AppConfig {
	return AppConfig{
		ListenAddr:     "127.0.0.1:4321",
		MinimizeToTray: true,
		StartOnLogin:   false,
	}
}

// AppConfigPath resolves the OS-standard path for Herbarium's desktop launcher config (app.json).
func AppConfigPath() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config dir: %w", err)
	}
	return filepath.Join(base, "Herbarium", "app.json"), nil
}

// LoadAppConfig reads app.json from the OS user config directory, returning defaults if absent.
func LoadAppConfig() (AppConfig, error) {
	path, err := AppConfigPath()
	if err != nil {
		return AppConfig{}, err
	}
	return LoadAppConfigFrom(path)
}

// LoadAppConfigFrom reads an AppConfig JSON file from an explicit path.
func LoadAppConfigFrom(path string) (AppConfig, error) {
	cfg := DefaultAppConfig()
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return cfg, nil
		}
		return AppConfig{}, fmt.Errorf("read app.json: %w", err)
	}
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return AppConfig{}, fmt.Errorf("decode app.json: %w", err)
	}
	if cfg.ListenAddr == "" {
		cfg.ListenAddr = DefaultAppConfig().ListenAddr
	}
	return cfg, nil
}

// SaveAppConfig atomically persists AppConfig to the OS user config directory.
func SaveAppConfig(cfg AppConfig) error {
	path, err := AppConfigPath()
	if err != nil {
		return err
	}
	return SaveAppConfigTo(path, cfg)
}

// SaveAppConfigTo atomically persists AppConfig to an explicit file path.
func SaveAppConfigTo(path string, cfg AppConfig) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return fmt.Errorf("create app config dir: %w", err)
	}
	raw, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return fmt.Errorf("encode app.json: %w", err)
	}
	return garden.WriteFileAtomic(path, raw, 0o644)
}
