package tests_test

import (
	"context"
	"encoding/json"
	"testing"

	sdkmcp "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/x-name15/herbarium/internal/config"
	herbariumMCP "github.com/x-name15/herbarium/internal/mcp"
	"github.com/x-name15/herbarium/internal/service"
)

func TestMCPToolsEndToEnd(t *testing.T) {
	ctx := context.Background()
	svc, err := service.Open(config.DefaultConfig(t.TempDir()))
	if err != nil {
		t.Fatalf("service.Open failed: %v", err)
	}
	defer svc.Close()

	if _, _, err := svc.RegisterProject(service.RegisterProjectInput{
		Slug:   "genesis",
		Title:  "Genesis",
		Remote: "git@github.com:acme/genesis.git",
	}); err != nil {
		t.Fatalf("RegisterProject failed: %v", err)
	}

	srv := herbariumMCP.NewServer(svc)
	clientTransport, serverTransport := sdkmcp.NewInMemoryTransports()

	serverSession, err := srv.Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatalf("server connect failed: %v", err)
	}
	defer serverSession.Close()

	client := sdkmcp.NewClient(&sdkmcp.Implementation{Name: "test-agent", Version: "1.0.0"}, nil)
	session, err := client.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatalf("client connect failed: %v", err)
	}
	defer session.Close()

	// Verify all 10 initial tools are registered.
	listed, err := session.ListTools(ctx, &sdkmcp.ListToolsParams{})
	if err != nil {
		t.Fatalf("ListTools failed: %v", err)
	}
	if len(listed.Tools) != 10 {
		t.Fatalf("expected 10 MCP tools, got %d", len(listed.Tools))
	}

	// Step 1: get_project_context.
	res, err := session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name:      "get_project_context",
		Arguments: map[string]any{"project": "https://github.com/acme/genesis.git"},
	})
	if err != nil || res.IsError {
		t.Fatalf("get_project_context failed: err=%v res=%+v", err, res)
	}

	// Step 2: create_page (technology) and check_pages.
	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name: "create_page",
		Arguments: map[string]any{
			"type":    "technology",
			"title":   "MongoDB",
			"aliases": []string{"mongo"},
			"body":    "Document database.",
			"sources": []map[string]any{{"kind": "docs", "ref": "https://www.mongodb.com/docs/"}},
		},
	})
	if err != nil || res.IsError {
		t.Fatalf("create_page failed: err=%v res=%+v", err, res)
	}

	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name:      "check_pages",
		Arguments: map[string]any{"names": []string{"mongo", "unknown-concept"}},
	})
	if err != nil || res.IsError {
		t.Fatalf("check_pages failed: err=%v res=%+v", err, res)
	}
	raw, _ := json.Marshal(res.StructuredContent)
	if len(raw) == 0 {
		t.Fatal("expected structured content from check_pages")
	}

	// Step 3: record_decision.
	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name: "record_decision",
		Arguments: map[string]any{
			"project":      "github.com/acme/genesis",
			"target":       "mongodb",
			"chosen":       "Use pooled client",
			"why":          "Prevents socket exhaustion",
			"alternatives": []string{"Connection per request"},
			"ticket":       "GEN-100",
			"sources":      []map[string]any{{"kind": "repo", "ref": "db/client.go@abc1234"}},
		},
	})
	if err != nil || res.IsError {
		t.Fatalf("record_decision failed: err=%v res=%+v", err, res)
	}

	// Step 4: create_requested_note.
	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name: "create_requested_note",
		Arguments: map[string]any{
			"title":           "Order Flow",
			"body":            "```mermaid\nsequenceDiagram\nA->>B: Order\n```",
			"sources":         []map[string]any{{"kind": "repo", "ref": "orders/flow.go@abc1234"}},
			"linked_projects": []string{"genesis"},
		},
	})
	if err != nil || res.IsError {
		t.Fatalf("create_requested_note failed: err=%v res=%+v", err, res)
	}

	// Missing sources must return a tool error (IsError=true).
	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name: "create_page",
		Arguments: map[string]any{
			"type":    "concept",
			"title":   "Unsourced Concept",
			"body":    "No sources provided.",
			"sources": []map[string]any{},
		},
	})
	if err != nil {
		t.Fatalf("unexpected protocol error: %v", err)
	}
	if !res.IsError {
		t.Fatal("expected IsError=true when sources are missing")
	}

	// Disabling create_page in tools_policy must block agent mutations.
	settings := svc.Settings()
	settings.ToolsPolicy.CreatePage = false
	if _, err := svc.UpdateSettings(settings); err != nil {
		t.Fatalf("UpdateSettings(disable create_page) failed: %v", err)
	}
	res, err = session.CallTool(ctx, &sdkmcp.CallToolParams{
		Name: "create_page",
		Arguments: map[string]any{
			"type":    "concept",
			"title":   "Blocked Concept",
			"body":    "Should be blocked by tools_policy.",
			"sources": []map[string]any{{"kind": "agent_knowledge"}},
		},
	})
	if err != nil {
		t.Fatalf("unexpected protocol error: %v", err)
	}
	if !res.IsError {
		t.Fatal("expected IsError=true when create_page is disabled in tools_policy")
	}
}
