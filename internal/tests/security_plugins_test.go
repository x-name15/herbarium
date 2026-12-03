package tests_test

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/x-name15/herbarium/internal/api"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/service"
)

func TestLocalhostSecurityHardening(t *testing.T) {
	svc, err := service.Open(config.DefaultConfig(t.TempDir()))
	if err != nil {
		t.Fatalf("service.Open failed: %v", err)
	}
	defer func() { _ = svc.Close() }()

	const token = "test-ephemeral-session-token-0123456789abcdef"
	h := api.NewHandlerWithToken(svc, token)

	// 1. Non-loopback Host header (DNS rebinding) must be rejected with 403.
	req := httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	req.Host = "evil.rebind.attacker:4321"
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-loopback Host, got %d", rec.Code)
	}

	// 2. External Origin on mutating request must be rejected with 403.
	req = httptest.NewRequest(http.MethodPost, "/api/v1/index/rebuild", nil)
	req.Host = "127.0.0.1:4321"
	req.Header.Set("Origin", "https://evil.example")
	req.Header.Set("X-Herbarium-Token", token)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for external Origin mutation, got %d", rec.Code)
	}

	// 3. Mutating API request without X-Herbarium-Token must be rejected with 401.
	req = httptest.NewRequest(http.MethodPost, "/api/v1/index/rebuild", nil)
	req.Host = "127.0.0.1:4321"
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for missing X-Herbarium-Token, got %d", rec.Code)
	}

	// 4. GET /api/v1/plugins without token must also be rejected with 401.
	req = httptest.NewRequest(http.MethodGet, "/api/v1/plugins", nil)
	req.Host = "127.0.0.1:4321"
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for GET /api/v1/plugins without token, got %d", rec.Code)
	}

	// 5. Valid Host + valid X-Herbarium-Token succeeds.
	req = httptest.NewRequest(http.MethodGet, "/api/v1/plugins", nil)
	req.Host = "127.0.0.1:4321"
	req.Header.Set("X-Herbarium-Token", token)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for authenticated GET /api/v1/plugins, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestPluginsLifecycleAndGardenZipBackup(t *testing.T) {
	svc, err := service.Open(config.DefaultConfig(t.TempDir()))
	if err != nil {
		t.Fatalf("service.Open failed: %v", err)
	}
	defer func() { _ = svc.Close() }()

	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:     model.PageTypeTechnology,
		Title:    "Go",
		Category: "language",
		Body:     "Systems language.",
		Sources:  []model.Source{{Kind: model.SourceDocs, Ref: "https://go.dev/doc/"}},
	})
	if err != nil {
		t.Fatalf("CreatePage failed: %v", err)
	}

	// Save plugin manifest YAML.
	yamlDoc := `id: go-version
name: "Go Version Check"
description: "Prints installed Go version"
enabled: true
scope: garden
command: go
args:
  - "version"
timeout_seconds: 15
output: text
`
	rec, err := svc.SavePluginYAML("go-version", yamlDoc)
	if err != nil {
		t.Fatalf("SavePluginYAML failed: %v", err)
	}
	if rec.Hash == "" || !rec.Enabled {
		t.Fatalf("unexpected plugin record: %+v", rec)
	}

	// Running with wrong hash must fail with confirmation error.
	if _, err := svc.RunPlugin(t.Context(), "go-version", "wrong-hash", ""); err == nil {
		t.Fatalf("expected RunPlugin to fail with mismatched confirmed_hash")
	}

	// Running with valid hash executes cleanly without a shell.
	runRes, err := svc.RunPlugin(t.Context(), "go-version", rec.Hash, "")
	if err != nil {
		t.Fatalf("RunPlugin failed: %v", err)
	}
	if runRes.ExitCode != 0 || !strings.Contains(runRes.Stdout, "go version") {
		t.Fatalf("unexpected RunPlugin result: %+v", runRes)
	}

	// Disable plugin -> RunPlugin must reject.
	disabled, err := svc.SetPluginEnabled("go-version", false)
	if err != nil || disabled.Enabled {
		t.Fatalf("SetPluginEnabled(false) failed: %+v err=%v", disabled, err)
	}
	if _, err := svc.RunPlugin(t.Context(), "go-version", disabled.Hash, ""); err == nil {
		t.Fatalf("expected disabled plugin to reject execution")
	}

	// Export full .zip backup and verify canonical files are present while index.db is excluded.
	var zipBuf bytes.Buffer
	if err := svc.ExportGardenZip(&zipBuf); err != nil {
		t.Fatalf("ExportGardenZip failed: %v", err)
	}
	zr, err := zip.NewReader(bytes.NewReader(zipBuf.Bytes()), int64(zipBuf.Len()))
	if err != nil {
		t.Fatalf("zip.NewReader failed: %v", err)
	}
	foundTech := false
	foundPlugin := false
	for _, f := range zr.File {
		if strings.HasSuffix(strings.ToLower(f.Name), "index.db") {
			t.Fatalf("index.db should be excluded from backup zip, found %q", f.Name)
		}
		if f.Name == "technologies/go.md" {
			foundTech = true
		}
		if f.Name == ".herbarium/plugins/go-version/plugin.yaml" {
			foundPlugin = true
		}
	}
	if !foundTech || !foundPlugin {
		names := make([]string, 0, len(zr.File))
		for _, f := range zr.File {
			names = append(names, f.Name)
		}
		b, _ := json.Marshal(names)
		t.Fatalf("missing expected files in backup zip (tech=%v plugin=%v): %s", foundTech, foundPlugin, string(b))
	}
}
