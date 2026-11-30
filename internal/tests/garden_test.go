package tests_test

import (
	"errors"
	"path/filepath"
	"testing"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/model"
)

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

func TestReadSampleGarden(t *testing.T) {
	sampleRoot := filepath.Join("..", "..", "examples", "garden")
	store := garden.NewStore(sampleRoot)
	pages, err := store.ListPages("")
	if err != nil {
		t.Fatalf("ListPages(examples/garden) failed: %v", err)
	}
	if len(pages) < 6 {
		t.Fatalf("expected at least 6 sample pages, got %d", len(pages))
	}
}
