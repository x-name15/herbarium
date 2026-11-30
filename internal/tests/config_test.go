package tests_test

import (
	"errors"
	"testing"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
)

func TestLoadDefaultsAndEnvOverrides(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HERBARIUM_ADDR", "127.0.0.1:9876")
	t.Setenv("HERBARIUM_UI_LANGUAGE", "es")
	t.Setenv("HERBARIUM_THEME", "dark")
	t.Setenv("HERBARIUM_PROJECT_LEVELS", "true")
	t.Setenv("HERBARIUM_SEARCH_LIMIT", "35")
	t.Setenv("HERBARIUM_PLANTUML_URL", "http://127.0.0.1:8080")

	cfg, err := config.Load(dir)
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}
	if cfg.ListenAddr != "127.0.0.1:9876" || cfg.UILanguage != config.LangSpanish || cfg.Theme != config.ThemeDark || cfg.DefaultSearchLimit != 35 || !cfg.ProjectLevelsEnabled || cfg.Diagrams.PlantUMLRendererURL != "http://127.0.0.1:8080" {
		t.Fatalf("env overrides not applied: %+v", cfg)
	}
}

func TestConfigSaveAndReloadUserSettings(t *testing.T) {
	dir := t.TempDir()
	cfg := config.DefaultConfig(dir)
	cfg.UILanguage = config.LangSpanish
	cfg.VerificationMode = config.VerificationAgent
	cfg.VerifierAgent = "claude-verifier"
	cfg.ProjectLevelsEnabled = true
	cfg.Agents = []config.AgentProfile{
		{Name: "codex-writer", Provider: "openai"},
		{Name: "claude-verifier", Provider: "anthropic"},
	}
	cfg.Diagrams = config.DiagramsConfig{
		MermaidEnabled:      true,
		PlantUMLRendererURL: "http://127.0.0.1:8081",
	}

	if err := config.Save(cfg); err != nil {
		t.Fatalf("config.Save failed: %v", err)
	}

	loaded, err := config.Load(dir)
	if err != nil {
		t.Fatalf("config.Load after Save failed: %v", err)
	}
	if loaded.UILanguage != config.LangSpanish || loaded.VerifierAgent != "claude-verifier" || len(loaded.Agents) != 2 || loaded.Diagrams.PlantUMLRendererURL != "http://127.0.0.1:8081" {
		t.Fatalf("reloaded config mismatch: %+v", loaded)
	}
}

func TestConfigValidation(t *testing.T) {
	cfg := config.DefaultConfig("")
	if err := cfg.Validate(); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for empty garden dir, got %v", err)
	}

	cfg = config.DefaultConfig(t.TempDir())
	cfg.UILanguage = config.UILanguage("fr")
	if err := cfg.Validate(); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for unsupported ui_language, got %v", err)
	}

	cfg = config.DefaultConfig(t.TempDir())
	cfg.VerificationMode = config.VerificationAgent
	if err := cfg.Validate(); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation when verification_mode=agent lacks verifier_agent, got %v", err)
	}

	cfg = config.DefaultConfig(t.TempDir())
	cfg.Theme = config.UITheme("neon")
	if err := cfg.Validate(); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for unsupported theme, got %v", err)
	}

	cfg = config.DefaultConfig(t.TempDir())
	cfg.Diagrams.PlantUMLRendererURL = "not-a-url"
	if err := cfg.Validate(); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid plantuml URL, got %v", err)
	}
}

func TestAppConfigSaveAndLoad(t *testing.T) {
	path := t.TempDir() + "/app.json"
	want := config.AppConfig{
		GardenDir:      "/tmp/my-garden",
		ListenAddr:     "127.0.0.1:4321",
		MinimizeToTray: true,
		StartOnLogin:   true,
	}
	if err := config.SaveAppConfigTo(path, want); err != nil {
		t.Fatalf("SaveAppConfigTo failed: %v", err)
	}
	got, err := config.LoadAppConfigFrom(path)
	if err != nil {
		t.Fatalf("LoadAppConfigFrom failed: %v", err)
	}
	if got != want {
		t.Fatalf("AppConfig mismatch: got %+v, want %+v", got, want)
	}
}
