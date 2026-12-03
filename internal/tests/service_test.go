package tests_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/service"
)

func openTestService(t *testing.T) *service.Service {
	t.Helper()
	cfg := config.DefaultConfig(t.TempDir())
	svc, err := service.Open(cfg)
	if err != nil {
		t.Fatalf("service.Open failed: %v", err)
	}
	t.Cleanup(func() { _ = svc.Close() })
	return svc
}

func TestAgentRulesAndDeduplication(t *testing.T) {
	svc := openTestService(t)

	// Missing sources must fail.
	_, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:  model.PageTypeTechnology,
		Title: "Redis",
		Body:  "In-memory store.",
	})
	if !errors.Is(err, model.ErrMissingSources) {
		t.Fatalf("expected ErrMissingSources, got %v", err)
	}

	// Valid agent write forces author=agent and review=unreviewed.
	created, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:    model.PageTypeTechnology,
		Title:   "Redis",
		Aliases: []string{"redis-cache"},
		Body:    "In-memory key-value store.",
		Sources: []model.Source{{Kind: model.SourceDocs, Ref: "https://redis.io/docs/"}},
	})
	if err != nil {
		t.Fatalf("CreatePage failed: %v", err)
	}
	if created.Author != model.AuthorAgent || created.Review != model.ReviewUnreviewed || created.TrustLabel() != model.TrustAgentSourced {
		t.Fatalf("unexpected attribution: author=%s review=%s trust=%s", created.Author, created.Review, created.TrustLabel())
	}

	// Duplicate alias must fail.
	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:    model.PageTypeTechnology,
		Title:   "Redis Cache",
		Body:    "Duplicate.",
		Sources: []model.Source{{Kind: model.SourceAgentKnowledge}},
	})
	if !errors.Is(err, model.ErrDuplicateAlias) {
		t.Fatalf("expected ErrDuplicateAlias, got %v", err)
	}
}

func TestProjectIsolationDecisionsAndProposals(t *testing.T) {
	svc := openTestService(t)

	// Unregistered project returns registered=false instead of guessing.
	ctx, err := svc.GetProjectContext("github.com/acme/unknown", "")
	if err != nil {
		t.Fatalf("GetProjectContext failed: %v", err)
	}
	if ctx.Registered {
		t.Fatal("expected unregistered project context")
	}

	// Register project and create technology.
	_, _, err = svc.RegisterProject(service.RegisterProjectInput{
		Slug:   "genesis",
		Title:  "Genesis",
		Remote: "git@github.com:acme/genesis.git",
	})
	if err != nil {
		t.Fatalf("RegisterProject failed: %v", err)
	}
	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:    model.PageTypeTechnology,
		Title:   "SQLite",
		Body:    "Embedded SQL engine.",
		Sources: []model.Source{{Kind: model.SourceDocs, Ref: "https://sqlite.org/docs.html"}},
	})
	if err != nil {
		t.Fatalf("CreatePage(sqlite) failed: %v", err)
	}

	// Record decision automatically creates genesis--sqlite usage page.
	usage, err := svc.RecordDecision(service.ActorAgent, service.RecordDecisionInput{
		Project:      "https://github.com/acme/genesis.git",
		Target:       "sqlite",
		Chosen:       "Use modernc.org/sqlite for zero-CGO builds",
		Why:          "Simplifies cross-platform binary releases.",
		Alternatives: []string{"mattn/go-sqlite3"},
		Ticket:       "HERB-1",
		Sources:      []model.Source{{Kind: model.SourceRepo, Ref: "internal/state/store.go@abc1234"}},
	})
	if err != nil {
		t.Fatalf("RecordDecision failed: %v", err)
	}
	if usage.Slug != "genesis--sqlite" || len(usage.Decisions) != 1 {
		t.Fatalf("unexpected usage page: %+v", usage)
	}

	// Project-to-technology relation must be rejected (must be a usage link).
	if _, err := svc.LinkPages("genesis", "sqlite", "uses", "Genesis stores data in SQLite"); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for project->tech relation, got %v", err)
	}

	// Unknown relation type fails, then proposal approval adds it and materializes link.
	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:    model.PageTypeConcept,
		Title:   "FTS5",
		Body:    "Full-text search extension.",
		Sources: []model.Source{{Kind: model.SourceAgentKnowledge}},
	})
	if err != nil {
		t.Fatalf("CreatePage(fts5) failed: %v", err)
	}
	if _, err := svc.LinkPages("sqlite", "fts5", "ships_with", "SQLite bundles FTS5"); !errors.Is(err, model.ErrInvalidRelationType) {
		t.Fatalf("expected ErrInvalidRelationType, got %v", err)
	}

	prop, err := svc.ProposeRelationType(service.ProposeRelationInput{
		Name:         "ships_with",
		Meaning:      "Source bundles target out of the box.",
		InverseLabel: "bundled in",
		Example:      "sqlite ships_with fts5",
		SourceSlug:   "sqlite",
		TargetSlug:   "fts5",
		Reason:       "SQLite includes FTS5 in modernc.org/sqlite.",
	})
	if err != nil {
		t.Fatalf("ProposeRelationType failed: %v", err)
	}
	if _, err := svc.ApproveProposal(prop.ID); err != nil {
		t.Fatalf("ApproveProposal failed: %v", err)
	}

	detail, err := svc.GetPage("fts5")
	if err != nil {
		t.Fatalf("GetPage(fts5) failed: %v", err)
	}
	if len(detail.InverseRelations) != 1 || detail.InverseRelations[0].InverseLabel != "bundled in" {
		t.Fatalf("expected materialized inverse relation, got %+v", detail.InverseRelations)
	}

	// Understanding level and requested note.
	if _, err := svc.SetUnderstandingLevel("sqlite", model.LevelUnderstood); err != nil {
		t.Fatalf("SetUnderstandingLevel failed: %v", err)
	}
	note, err := svc.CreateRequestedNote(service.ActorAgent, service.CreateRequestedNoteInput{
		Title:              "Storage Diagram",
		Body:               "```mermaid\ngraph TD\nA-->B\n```",
		Sources:            []model.Source{{Kind: model.SourceRepo, Ref: "docs/ARCHITECTURE.md@abc1234"}},
		LinkedProjects:     []string{"genesis"},
		LinkedTechnologies: []string{"sqlite"},
	})
	if err != nil {
		t.Fatalf("CreateRequestedNote failed: %v", err)
	}
	if note.Type != model.PageTypeRequestedNote || note.Author != model.AuthorAgent {
		t.Fatalf("unexpected requested note: %+v", note)
	}

	// Search from another project labels genesis usage as precedent.
	if _, _, err := svc.RegisterProject(service.RegisterProjectInput{
		Slug:   "billing",
		Title:  "Billing",
		Remote: "git@github.com:acme/billing.git",
	}); err != nil {
		t.Fatalf("RegisterProject(billing) failed: %v", err)
	}
	hits, err := svc.SearchPages("SQLite", model.PageTypeUsage, "billing", 0)
	if err != nil {
		t.Fatalf("SearchPages(precedent) failed: %v", err)
	}
	if len(hits) != 1 || !hits[0].Precedent || hits[0].PrecedentNote == "" {
		t.Fatalf("expected precedent label on other project's usage, got %+v", hits)
	}
}

func TestCreateProjectPageRegistersInRegistry(t *testing.T) {
	svc := openTestService(t)

	if _, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:  model.PageTypeProject,
		Slug:  "herbarium",
		Title: "Herbarium",
		Body:  "Local-first notebook.",
		Repository: &model.RepositoryRef{
			Remote: "https://github.com/x-name15/herbarium.git",
		},
		Sources: []model.Source{{Kind: model.SourceRepo, Ref: "README.md"}},
	}); err != nil {
		t.Fatalf("CreatePage(project) failed: %v", err)
	}

	if _, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:    model.PageTypeTechnology,
		Slug:    "wails-v2",
		Title:   "Wails v2",
		Body:    "Desktop wrapper for Go.",
		Sources: []model.Source{{Kind: model.SourceDocs, Ref: "https://wails.io"}},
	}); err != nil {
		t.Fatalf("CreatePage(technology) failed: %v", err)
	}

	ctx, err := svc.GetProjectContext("https://github.com/x-name15/herbarium.git", "")
	if err != nil {
		t.Fatalf("GetProjectContext failed: %v", err)
	}
	if !ctx.Registered || ctx.Project == nil || ctx.Project.Slug != "herbarium" {
		t.Fatalf("expected project created via CreatePage to be registered, got %+v", ctx)
	}

	usage, err := svc.RecordDecision(service.ActorAgent, service.RecordDecisionInput{
		Project: "herbarium",
		Target:  "wails-v2",
		Chosen:  "Wails v2",
		Why:     "Native OS webview with single Go codebase.",
		Sources: []model.Source{{Kind: model.SourceRepo, Ref: "desktop/main.go"}},
	})
	if err != nil {
		t.Fatalf("RecordDecision after CreatePage(project) failed: %v", err)
	}
	if usage.Slug != "herbarium--wails-v2" || len(usage.Decisions) != 1 {
		t.Fatalf("unexpected usage page: %+v", usage)
	}
}

func TestAgentInstructionsOverrideAndLiveEvents(t *testing.T) {
	svc := openTestService(t)

	events, unsub := svc.SubscribeEvents()
	defer unsub()

	defText, customized, err := svc.AgentInstructions()
	if err != nil || customized || defText == "" {
		t.Fatalf("expected non-empty default instructions, got customized=%v err=%v", customized, err)
	}

	customPrompt := "# Custom Herbarium Prompt\nAlways write in Spanish.\n"
	if err := svc.SaveAgentInstructions(customPrompt); err != nil {
		t.Fatalf("SaveAgentInstructions failed: %v", err)
	}
	got, customized, err := svc.AgentInstructions()
	if err != nil || !customized || got != customPrompt {
		t.Fatalf("expected customized prompt, got customized=%v err=%v", customized, err)
	}

	select {
	case ev := <-events:
		if ev.Kind != "agents_instructions_updated" {
			t.Fatalf("unexpected event kind: %+v", ev)
		}
	default:
		t.Fatal("expected live event after SaveAgentInstructions")
	}

	resetText, err := svc.ResetAgentInstructions()
	if err != nil || resetText != defText {
		t.Fatalf("ResetAgentInstructions failed: err=%v", err)
	}
}

func TestSpanishLocalizedUsageAndProjectContextLanguage(t *testing.T) {
	svc := openTestService(t)
	settings := svc.Settings()
	settings.UILanguage = config.LangSpanish
	if _, err := svc.UpdateSettings(settings); err != nil {
		t.Fatalf("UpdateSettings(es) failed: %v", err)
	}

	if _, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:       model.PageTypeProject,
		Slug:       "jardin",
		Title:      "Jardín",
		Body:       "Proyecto de prueba.",
		Repository: &model.RepositoryRef{Remote: "https://github.com/acme/jardin.git"},
		Sources:    []model.Source{{Kind: model.SourceRepo, Ref: "README.md"}},
	}); err != nil {
		t.Fatalf("CreatePage(project) failed: %v", err)
	}
	if _, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:     model.PageTypeTechnology,
		Slug:     "go",
		Title:    "Go",
		Category: "language",
		Body:     "Lenguaje compilado.",
		Sources:  []model.Source{{Kind: model.SourceDocs, Ref: "https://go.dev"}},
	}); err != nil {
		t.Fatalf("CreatePage(technology) failed: %v", err)
	}

	usage, err := svc.RecordDecision(service.ActorAgent, service.RecordDecisionInput{
		Project: "jardin",
		Target:  "go",
		Chosen:  "Go 1.26",
		Why:     "Binario único multiplataforma.",
		Sources: []model.Source{{Kind: model.SourceRepo, Ref: "go.mod"}},
	})
	if err != nil {
		t.Fatalf("RecordDecision failed: %v", err)
	}
	if usage.Title != "Jardín usa Go" {
		t.Fatalf("expected Spanish usage title, got %q", usage.Title)
	}

	ctx, err := svc.GetProjectContext("https://github.com/acme/jardin.git", "")
	if err != nil || ctx.UILanguage != config.LangSpanish {
		t.Fatalf("expected ui_language=es in ProjectContext, got %+v err=%v", ctx, err)
	}

	if err := svc.DeletePage("go"); err != nil {
		t.Fatalf("DeletePage failed: %v", err)
	}
	if _, err := svc.GetPage("go"); err == nil {
		t.Fatal("expected deleted page to return not found")
	}
}

func TestUserNotesLinkedBidirectionallyInlineEditAndDossier(t *testing.T) {
	svc := openTestService(t)
	settings := svc.Settings()
	settings.UILanguage = config.LangSpanish
	if _, err := svc.UpdateSettings(settings); err != nil {
		t.Fatalf("UpdateSettings failed: %v", err)
	}

	if _, err := svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:       model.PageTypeProject,
		Slug:       "atlas",
		Title:      "Atlas",
		Body:       "Servicio principal.",
		Repository: &model.RepositoryRef{Remote: "https://github.com/acme/atlas.git"},
		Sources:    []model.Source{{Kind: model.SourceRepo, Ref: "README.md"}},
	}); err != nil {
		t.Fatalf("CreatePage(project) failed: %v", err)
	}

	note, err := svc.CreatePage(service.ActorUser, service.CreatePageInput{
		Type:           model.PageTypeNote,
		Title:          "Reunión de migración Q3",
		Tags:           []string{"reunion", "arquitectura"},
		Body:           "El jefe confirmó migración a PostgreSQL en Q3.",
		LinkedProjects: []string{"atlas"},
	})
	if err != nil {
		t.Fatalf("CreatePage(note) failed: %v", err)
	}
	if note.Author != model.AuthorUser || note.Review != model.ReviewReviewed || len(note.Tags) != 2 {
		t.Fatalf("unexpected user note: %+v", note)
	}

	// Project detail and MCP context both expose LinkedNotes.
	detail, err := svc.GetPage("atlas")
	if err != nil || len(detail.LinkedNotes) != 1 || detail.LinkedNotes[0].Slug != note.Slug {
		t.Fatalf("expected linked note in GetPage(atlas), got %+v err=%v", detail.LinkedNotes, err)
	}
	ctx, err := svc.GetProjectContext("atlas", "")
	if err != nil || len(ctx.LinkedNotes) != 1 {
		t.Fatalf("expected linked note in GetProjectContext, got %+v err=%v", ctx.LinkedNotes, err)
	}

	// User inline edit on an agent page marks it reviewed by user without requiring new sources.
	updated, err := svc.UpdatePage(service.ActorUser, service.UpdatePageInput{
		Slug: "atlas",
		Body: "Servicio principal actualizado por el usuario.",
	})
	if err != nil {
		t.Fatalf("UpdatePage(ActorUser) failed: %v", err)
	}
	if updated.Review != model.ReviewReviewed || updated.ReviewedBy != "user" {
		t.Fatalf("expected user edit to mark reviewed by user, got %+v", updated)
	}

	// Project Pliego / Dossier includes project body and linked note.
	filename, md, err := svc.ExportProjectDossier("atlas")
	if err != nil {
		t.Fatalf("ExportProjectDossier failed: %v", err)
	}
	if filename != "atlas-pliego.md" || !strings.Contains(md, "Reunión de migración Q3") {
		t.Fatalf("unexpected dossier output: filename=%q md=%q", filename, md)
	}

	// Graph builder returns project, notes (when enabled), and edges.
	graphAll, err := svc.BuildGraph("", true)
	if err != nil {
		t.Fatalf("BuildGraph failed: %v", err)
	}
	if len(graphAll.Nodes) != 2 || len(graphAll.Edges) != 1 || graphAll.Edges[0].Kind != "note_link" {
		t.Fatalf("unexpected graph with notes: %+v", graphAll)
	}
	graphNoNotes, err := svc.BuildGraph("atlas", false)
	if err != nil || len(graphNoNotes.Nodes) != 1 || len(graphNoNotes.Edges) != 0 {
		t.Fatalf("unexpected project-filtered graph without notes: %+v err=%v", graphNoNotes, err)
	}
}

func TestDecisionCommitsAIContextAndGardenHealth(t *testing.T) {
	svc := openTestService(t)
	defer func() { _ = svc.Close() }()

	_, _, err := svc.RegisterProject(service.RegisterProjectInput{
		Title:  "Herbarium",
		Slug:   "herbarium",
		Remote: "https://github.com/x-name15/herbarium.git",
	})
	if err != nil {
		t.Fatalf("RegisterProject failed: %v", err)
	}
	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:     model.PageTypeTechnology,
		Title:    "Wails v2",
		Category: "framework",
		Body:     "Desktop shell for Go.",
		Sources:  []model.Source{{Kind: model.SourceRepo, Ref: "desktop/main.go"}},
	})
	if err != nil {
		t.Fatalf("CreatePage(wails-v2) failed: %v", err)
	}
	// Orphan technology with agent_knowledge only (unsourced).
	_, err = svc.CreatePage(service.ActorAgent, service.CreatePageInput{
		Type:     model.PageTypeTechnology,
		Title:    "Orphan Tech",
		Category: "library",
		Body:     "Not linked anywhere.",
		Sources:  []model.Source{{Kind: model.SourceAgentKnowledge}},
	})
	if err != nil {
		t.Fatalf("CreatePage(orphan-tech) failed: %v", err)
	}

	usage, err := svc.RecordDecision(service.ActorAgent, service.RecordDecisionInput{
		Project: "herbarium",
		Target:  "wails-v2",
		Chosen:  "BrowserOpenURL for external links",
		Why:     "Avoid WebView2 child windows.",
		Sources: []model.Source{{Kind: model.SourceRepo, Ref: "desktop/frontend/src/services/api.ts"}},
		Commits: []model.CommitRef{{SHA: "45783a1", Summary: "Use BrowserOpenURL helper"}},
	})
	if err != nil {
		t.Fatalf("RecordDecision failed: %v", err)
	}
	if len(usage.Decisions) != 1 || len(usage.Decisions[0].Commits) != 1 {
		t.Fatalf("expected 1 decision with 1 commit, got %+v", usage.Decisions)
	}

	// Attaching a second commit to decision 0 works and deduplicates.
	usage, err = svc.AttachDecisionCommit(usage.Slug, 0, model.CommitRef{
		SHA:     "99aa11b",
		Summary: "Wire openExternalUrl in MarkdownView",
	})
	if err != nil {
		t.Fatalf("AttachDecisionCommit failed: %v", err)
	}
	if len(usage.Decisions[0].Commits) != 2 {
		t.Fatalf("expected 2 nested commits, got %+v", usage.Decisions[0].Commits)
	}

	aiCtx, err := svc.BuildProjectAIContext("herbarium")
	if err != nil {
		t.Fatalf("BuildProjectAIContext failed: %v", err)
	}
	if !strings.Contains(aiCtx, "<project_context") || !strings.Contains(aiCtx, "45783a1") || !strings.Contains(aiCtx, "99aa11b") {
		t.Fatalf("unexpected AI context output: %s", aiCtx)
	}

	health, err := svc.CheckGardenHealth()
	if err != nil {
		t.Fatalf("CheckGardenHealth failed: %v", err)
	}
	if len(health.OrphanPages) != 1 || health.OrphanPages[0].Slug != "orphan-tech" {
		t.Fatalf("expected orphan-tech in health report, got %+v", health.OrphanPages)
	}
	if len(health.UnsourcedPages) != 1 || health.UnsourcedPages[0].Slug != "orphan-tech" {
		t.Fatalf("expected orphan-tech in unsourced report, got %+v", health.UnsourcedPages)
	}
}
