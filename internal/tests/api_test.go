package tests_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/x-name15/herbarium/internal/api"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/service"
)

func setupTestAPI(t *testing.T) http.Handler {
	t.Helper()
	svc, err := service.Open(config.DefaultConfig(t.TempDir()))
	if err != nil {
		t.Fatalf("service.Open failed: %v", err)
	}
	t.Cleanup(func() { _ = svc.Close() })
	return api.NewHandler(svc)
}

func doReq(h http.Handler, method, target, body string) *httptest.ResponseRecorder {
	var buf *bytes.Buffer
	if body != "" {
		buf = bytes.NewBufferString(body)
	} else {
		buf = &bytes.Buffer{}
	}
	req := httptest.NewRequest(method, target, buf)
	req.Host = "127.0.0.1:4321"
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestAPIEndToEndWorkflow(t *testing.T) {
	h := setupTestAPI(t)

	// Health endpoint.
	rec := doReq(h, http.MethodGet, "/api/v1/health", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /health status = %d, want 200", rec.Code)
	}

	// Register a project.
	regBody := `{"slug":"genesis","title":"Genesis","remote":"git@github.com:acme/genesis.git"}`
	rec = doReq(h, http.MethodPost, "/api/v1/projects/register", regBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /projects/register status = %d, body = %s", rec.Code, rec.Body.String())
	}

	// Create a technology page.
	pageBody := `{"type":"technology","title":"Go","aliases":["golang"],"body":"Compiled language.","sources":[{"kind":"docs","ref":"https://go.dev/doc/"}]}`
	rec = doReq(h, http.MethodPost, "/api/v1/pages", pageBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /pages status = %d, body = %s", rec.Code, rec.Body.String())
	}

	// Search by alias.
	rec = doReq(h, http.MethodGet, "/api/v1/search?q=golang", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /search status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var searchResp struct {
		Results []struct {
			Slug string `json:"slug"`
		} `json:"results"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &searchResp); err != nil {
		t.Fatalf("decode search response: %v", err)
	}
	if len(searchResp.Results) != 1 || searchResp.Results[0].Slug != "go" {
		t.Fatalf("unexpected search results: %+v", searchResp.Results)
	}

	// Update understanding level and export JSON state.
	rec = doReq(h, http.MethodPut, "/api/v1/state/go/level", `{"level":"understood"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT /state/go/level status = %d, body = %s", rec.Code, rec.Body.String())
	}

	rec = doReq(h, http.MethodGet, "/api/v1/state/export", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /state/export status = %d", rec.Code)
	}

	// Missing page returns 404.
	rec = doReq(h, http.MethodGet, "/api/v1/pages/nonexistent", "")
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing page, got %d", rec.Code)
	}

	// User settings GET and PUT.
	rec = doReq(h, http.MethodGet, "/api/v1/settings", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /settings status = %d", rec.Code)
	}
	settingsBody := `{"ui_language":"es","theme":"dark","verification_mode":"agent","verifier_agent":"gemini-verifier","project_levels_enabled":true,"default_search_limit":30,"agents":[{"name":"gemini-writer","provider":"google"}],"diagrams":{"mermaid_enabled":true,"plantuml_renderer_url":"http://127.0.0.1:8080"}}`
	rec = doReq(h, http.MethodPut, "/api/v1/settings", settingsBody)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT /settings status = %d, body = %s", rec.Code, rec.Body.String())
	}
	rec = doReq(h, http.MethodPut, "/api/v1/settings", `{"ui_language":"de","theme":"light","verification_mode":"manual","default_search_limit":20,"diagrams":{"mermaid_enabled":true}}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid ui_language, got %d", rec.Code)
	}

	// Wails WebView2 origin must be accepted by local CORS middleware.
	req := httptest.NewRequest(http.MethodGet, "/api/v1/settings", nil)
	req.Host = "127.0.0.1:4321"
	req.Header.Set("Origin", "http://wails.localhost")
	corsRec := httptest.NewRecorder()
	h.ServeHTTP(corsRec, req)
	if corsRec.Header().Get("Access-Control-Allow-Origin") != "http://wails.localhost" {
		t.Fatalf("expected Wails origin CORS header, got %q", corsRec.Header().Get("Access-Control-Allow-Origin"))
	}

	// Embedded AGENTS.md instructions endpoint must return non-empty instructions.
	rec = doReq(h, http.MethodGet, "/api/v1/agents/instructions", "")
	if rec.Code != http.StatusOK || !bytes.Contains(rec.Body.Bytes(), []byte("check_pages")) {
		t.Fatalf("GET /agents/instructions failed: status=%d body=%s", rec.Code, rec.Body.String())
	}
}
