// Package mcp exposes Herbarium's 10 initial agent tools over HTTP using the official Go MCP SDK.
package mcp

import (
	"context"
	"net/http"

	sdkmcp "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/x-name15/herbarium/internal/index"
	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/service"
	"github.com/x-name15/herbarium/internal/version"
)

// NewServer constructs an MCP server wired to Herbarium's unified service layer.
func NewServer(svc *service.Service) *sdkmcp.Server {
	instructions, _, _ := svc.AgentInstructions()
	lang := svc.Settings().UILanguage
	if lang == "es" {
		instructions += "\n\n## Active Garden Language\nWrite all page titles, bodies, decision explanations, and relation reasons in **Spanish (`es`)**."
	} else {
		instructions += "\n\n## Active Garden Language\nWrite all page titles, bodies, decision explanations, and relation reasons in **English (`en`)**."
	}
	srv := sdkmcp.NewServer(
		&sdkmcp.Implementation{
			Name:    "herbarium",
			Version: version.Version,
		},
		&sdkmcp.ServerOptions{
			Instructions: instructions,
		},
	)
	registerTools(srv, svc)
	return srv
}

// NewHTTPHandler returns an http.Handler serving Streamable HTTP MCP sessions for Herbarium.
func NewHTTPHandler(svc *service.Service) http.Handler {
	return sdkmcp.NewStreamableHTTPHandler(
		func(*http.Request) *sdkmcp.Server { return NewServer(svc) },
		&sdkmcp.StreamableHTTPOptions{},
	)
}

type getProjectContextInput struct {
	Project string `json:"project" jsonschema:"Normalized Git remote URL, local ID, or canonical project slug."`
	Subpath string `json:"subpath,omitempty" jsonschema:"Optional monorepo subpath."`
}

type searchPagesInput struct {
	Query          string         `json:"query" jsonschema:"Search query matching title, alias, or content."`
	Type           model.PageType `json:"type,omitempty" jsonschema:"Optional page type filter."`
	CurrentProject string         `json:"current_project,omitempty" jsonschema:"Optional active project slug or remote URL; results from other projects are labeled as precedent."`
	Limit          int            `json:"limit,omitempty" jsonschema:"Optional maximum number of results."`
}

type searchPagesOutput struct {
	Results []index.SearchResult `json:"results"`
}

type checkPagesInput struct {
	Names []string `json:"names" jsonschema:"List of candidate technology, concept, or project names/aliases to check."`
}

type checkPagesOutput struct {
	Matches map[string]index.PageMatch `json:"matches"`
}

type getPageInput struct {
	Slug string `json:"slug" jsonschema:"Canonical page slug."`
}

type pageWriteOutput struct {
	Slug       string           `json:"slug"`
	Type       model.PageType   `json:"type"`
	Title      string           `json:"title"`
	TrustLabel model.TrustLabel `json:"trust_label"`
}

type linkPagesInput struct {
	SourceSlug string `json:"source_slug" jsonschema:"Canonical slug of the source page."`
	TargetSlug string `json:"target_slug" jsonschema:"Canonical slug of the target page."`
	Type       string `json:"type" jsonschema:"Approved relation type from vocabulary/relations.yaml."`
	Reason     string `json:"reason" jsonschema:"Why this directed relation exists."`
}

type recordDecisionOutput struct {
	UsageSlug     string           `json:"usage_slug"`
	DecisionCount int              `json:"decision_count"`
	TrustLabel    model.TrustLabel `json:"trust_label"`
}

func registerTools(srv *sdkmcp.Server, svc *service.Service) {
	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "get_project_context",
		Description: "Return everything known about a registered project (isolated to that project; never guesses from another project).",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in getProjectContextInput) (*sdkmcp.CallToolResult, service.ProjectContext, error) {
		ctx, err := svc.GetProjectContext(in.Project, in.Subpath)
		return nil, ctx, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "search_pages",
		Description: "Search pages by name, alias, or full text, optionally filtered by page type. Pass current_project to label other-project results as precedent.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in searchPagesInput) (*sdkmcp.CallToolResult, searchPagesOutput, error) {
		results, err := svc.SearchPages(in.Query, in.Type, in.CurrentProject, in.Limit)
		return nil, searchPagesOutput{Results: results}, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "check_pages",
		Description: "Cheap batched existence check for a list of names or aliases. Returns matched slugs only, with no page bodies.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in checkPagesInput) (*sdkmcp.CallToolResult, checkPagesOutput, error) {
		matches, err := svc.CheckPages(in.Names)
		return nil, checkPagesOutput{Matches: matches}, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "get_page",
		Description: "Read one page by slug including trust label, sources, usages, and forward/inverse relations.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in getPageInput) (*sdkmcp.CallToolResult, service.PageDetail, error) {
		detail, err := svc.GetPage(in.Slug)
		return nil, detail, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "create_page",
		Description: "Create a new page with mandatory sources. Fails if the slug or any alias already exists.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in service.CreatePageInput) (*sdkmcp.CallToolResult, pageWriteOutput, error) {
		if !svc.Settings().ToolsPolicy.CreatePage {
			return nil, pageWriteOutput{}, model.NewDomainError("mcp_tool_disabled", model.ErrProjectIsolation, "create_page is disabled in user settings")
		}
		page, err := svc.CreatePage(service.ActorAgent, in)
		if err != nil {
			return nil, pageWriteOutput{}, err
		}
		return nil, pageWriteOutput{
			Slug:       page.Slug,
			Type:       page.Type,
			Title:      page.Title,
			TrustLabel: page.TrustLabel(),
		}, nil
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "update_page",
		Description: "Update an existing page with mandatory sources. Resets review status to unreviewed.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in service.UpdatePageInput) (*sdkmcp.CallToolResult, pageWriteOutput, error) {
		if !svc.Settings().ToolsPolicy.UpdatePage {
			return nil, pageWriteOutput{}, model.NewDomainError("mcp_tool_disabled", model.ErrProjectIsolation, "update_page is disabled in user settings")
		}
		page, err := svc.UpdatePage(service.ActorAgent, in)
		if err != nil {
			return nil, pageWriteOutput{}, err
		}
		return nil, pageWriteOutput{
			Slug:       page.Slug,
			Type:       page.Type,
			Title:      page.Title,
			TrustLabel: page.TrustLabel(),
		}, nil
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "link_pages",
		Description: "Create a directed typed relation between two pages with an explicit reason using an approved vocabulary type.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in linkPagesInput) (*sdkmcp.CallToolResult, model.Relation, error) {
		if !svc.Settings().ToolsPolicy.LinkPages {
			return nil, model.Relation{}, model.NewDomainError("mcp_tool_disabled", model.ErrProjectIsolation, "link_pages is disabled in user settings")
		}
		rel, err := svc.LinkPages(in.SourceSlug, in.TargetSlug, in.Type, in.Reason)
		return nil, rel, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "propose_relation_type",
		Description: "Propose a new relation type when none of the approved vocabulary types fits. Waits for user approval.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in service.ProposeRelationInput) (*sdkmcp.CallToolResult, model.RelationProposal, error) {
		prop, err := svc.ProposeRelationType(in)
		return nil, prop, err
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "record_decision",
		Description: "Record a technical decision on a project's usage link (creating the usage page if needed) with sources.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in service.RecordDecisionInput) (*sdkmcp.CallToolResult, recordDecisionOutput, error) {
		if !svc.Settings().ToolsPolicy.RecordDecision {
			return nil, recordDecisionOutput{}, model.NewDomainError("mcp_tool_disabled", model.ErrProjectIsolation, "record_decision is disabled in user settings")
		}
		usage, err := svc.RecordDecision(service.ActorAgent, in)
		if err != nil {
			return nil, recordDecisionOutput{}, err
		}
		return nil, recordDecisionOutput{
			UsageSlug:     usage.Slug,
			DecisionCount: len(usage.Decisions),
			TrustLabel:    usage.TrustLabel(),
		}, nil
	})

	sdkmcp.AddTool(srv, &sdkmcp.Tool{
		Name:        "create_requested_note",
		Description: "Create a user-requested note (including optional Mermaid or PlantUML blocks) linked to pages.",
	}, func(_ context.Context, _ *sdkmcp.CallToolRequest, in service.CreateRequestedNoteInput) (*sdkmcp.CallToolResult, pageWriteOutput, error) {
		page, err := svc.CreateRequestedNote(service.ActorAgent, in)
		if err != nil {
			return nil, pageWriteOutput{}, err
		}
		return nil, pageWriteOutput{
			Slug:       page.Slug,
			Type:       page.Type,
			Title:      page.Title,
			TrustLabel: page.TrustLabel(),
		}, nil
	})
}
