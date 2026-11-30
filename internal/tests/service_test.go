package tests_test

import (
	"errors"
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
