package tests_test

import (
	"errors"
	"testing"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/model"
)

// seedGardenFixture populates a temporary garden with representative pages across all core types.
func seedGardenFixture(t *testing.T) *garden.Store {
	t.Helper()
	store := garden.NewStore(t.TempDir())
	if err := store.EnsureDirs(); err != nil {
		t.Fatalf("EnsureDirs failed: %v", err)
	}

	pages := []model.Page{
		{
			Type:    model.PageTypeProject,
			Slug:    "genesis",
			Title:   "Genesis",
			Aliases: []string{"genesis-api"},
			Author:  model.AuthorAgent,
			Review:  model.ReviewUnreviewed,
			Sources: []model.Source{{Kind: model.SourceRepo, Ref: "cmd/server/main.go@a1b2c3d"}},
			Relations: []model.Relation{
				{Type: "depends_on", Target: "auth-api", Reason: "Delegates token verification."},
			},
			Created:    "2026-11-30",
			Updated:    "2026-11-30",
			Repository: &model.RepositoryRef{Remote: "github.com/acme/genesis"},
			Body:       "## Summary\n\nOrder processing service.",
		},
		{
			Type:       model.PageTypeProject,
			Slug:       "auth-api",
			Title:      "Auth API",
			Author:     model.AuthorAgent,
			Review:     model.ReviewReviewed,
			ReviewedBy: "user",
			Sources:    []model.Source{{Kind: model.SourceRepo, Ref: "internal/auth/service.go@d4e5f6a"}},
			Created:    "2026-11-30",
			Updated:    "2026-11-30",
			Repository: &model.RepositoryRef{Remote: "github.com/acme/auth-api"},
			Body:       "## Summary\n\nIssues and validates tokens.",
		},
		{
			Type:    model.PageTypeTechnology,
			Slug:    "mongodb",
			Title:   "MongoDB",
			Aliases: []string{"mongo"},
			Author:  model.AuthorAgent,
			Review:  model.ReviewUnreviewed,
			Sources: []model.Source{{Kind: model.SourceDocs, Ref: "https://www.mongodb.com/docs/"}},
			Created: "2026-11-30",
			Updated: "2026-11-30",
			Body:    "## What it is\n\nDocument-oriented database storing BSON records.",
		},
		{
			Type:       model.PageTypeConcept,
			Slug:       "idempotency",
			Title:      "Idempotency",
			Aliases:    []string{"idempotent-operations"},
			Author:     model.AuthorAgent,
			Review:     model.ReviewReviewed,
			ReviewedBy: "user",
			Sources:    []model.Source{{Kind: model.SourceDocs, Ref: "https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2"}},
			Relations: []model.Relation{
				{Type: "complements", Target: "circuit-breaker", Reason: "Makes retries safe while protecting dependencies."},
			},
			Created: "2026-11-30",
			Updated: "2026-11-30",
			Body:    "## What it is\n\nApplying the same operation multiple times yields the same state.",
		},
		{
			Type:    model.PageTypeConcept,
			Slug:    "circuit-breaker",
			Title:   "Circuit Breaker",
			Aliases: []string{"cb-pattern"},
			Author:  model.AuthorAgent,
			Review:  model.ReviewUnreviewed,
			Sources: []model.Source{{Kind: model.SourceAgentKnowledge}},
			Created: "2026-11-30",
			Updated: "2026-11-30",
			Body:    "## What it is\n\nStops calling failing dependencies after consecutive errors.",
		},
		{
			Type:    model.PageTypeUsage,
			Slug:    "genesis--mongodb",
			Title:   "Genesis uses MongoDB",
			Author:  model.AuthorAgent,
			Review:  model.ReviewUnreviewed,
			Sources: []model.Source{{Kind: model.SourceRepo, Ref: "internal/storage/mongo.go@a1b2c3d"}},
			Created: "2026-11-30",
			Updated: "2026-11-30",
			Project: "genesis",
			Target:  "mongodb",
			Body:    "Genesis stores order aggregates in MongoDB.",
		},
	}

	for _, page := range pages {
		if err := store.WritePage(page); err != nil {
			t.Fatalf("seed WritePage(%s) failed: %v", page.Slug, err)
		}
	}
	return store
}

func TestStoreWriteReadAndList(t *testing.T) {
	store := garden.NewStore(t.TempDir())
	if err := store.EnsureDirs(); err != nil {
		t.Fatalf("EnsureDirs failed: %v", err)
	}

	input := model.Page{
		Type:    model.PageTypeTechnology,
		Slug:    "postgresql",
		Title:   "PostgreSQL",
		Aliases: []string{"postgres", "pg"},
		Author:  model.AuthorAgent,
		Review:  model.ReviewUnreviewed,
		Sources: []model.Source{{Kind: model.SourceDocs, Ref: "https://www.postgresql.org/docs/"}},
		Created: "2026-11-30",
		Updated: "2026-11-30",
		Body:    "## What it is\n\nRelational database.",
	}
	if err := store.WritePage(input); err != nil {
		t.Fatalf("WritePage failed: %v", err)
	}

	got, err := store.FindPageBySlug("postgresql")
	if err != nil {
		t.Fatalf("FindPageBySlug failed: %v", err)
	}
	if got.Title != input.Title || got.Body != input.Body || len(got.Aliases) != 2 {
		t.Fatalf("round-trip mismatch: got %+v", got)
	}

	pages, err := store.ListPages(model.PageTypeTechnology)
	if err != nil {
		t.Fatalf("ListPages failed: %v", err)
	}
	if len(pages) != 1 {
		t.Fatalf("expected 1 page, got %d", len(pages))
	}

	if _, err := store.FindPageBySlug("missing-page"); !errors.Is(err, model.ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestReadSeededGarden(t *testing.T) {
	store := seedGardenFixture(t)
	pages, err := store.ListPages("")
	if err != nil {
		t.Fatalf("ListPages failed: %v", err)
	}
	if len(pages) != 6 {
		t.Fatalf("expected 6 seeded pages, got %d", len(pages))
	}
}
