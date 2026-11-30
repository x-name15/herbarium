package tests_test

import (
	"path/filepath"
	"testing"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/index"
	"github.com/x-name15/herbarium/internal/model"
)

func TestIndexRebuildSearchCheckAndInverseRelations(t *testing.T) {
	sampleRoot := filepath.Join("..", "..", "examples", "garden")
	gStore := garden.NewStore(sampleRoot)
	pages, err := gStore.ListPages("")
	if err != nil {
		t.Fatalf("ListPages failed: %v", err)
	}

	idxPath := filepath.Join(t.TempDir(), "index.db")
	idx, err := index.Open(idxPath)
	if err != nil {
		t.Fatalf("index.Open failed: %v", err)
	}
	defer idx.Close()

	if err := idx.Rebuild(pages); err != nil {
		t.Fatalf("Rebuild failed: %v", err)
	}

	matches, err := idx.CheckNames([]string{"mongo", "Idempotency", "nonexistent-tech"})
	if err != nil {
		t.Fatalf("CheckNames failed: %v", err)
	}
	if !matches["mongo"].Exists || matches["mongo"].Slug != "mongodb" {
		t.Fatalf("expected alias mongo -> mongodb, got %+v", matches["mongo"])
	}
	if !matches["Idempotency"].Exists || matches["Idempotency"].Slug != "idempotency" {
		t.Fatalf("expected title Idempotency -> idempotency, got %+v", matches["Idempotency"])
	}
	if matches["nonexistent-tech"].Exists {
		t.Fatalf("expected nonexistent-tech to not exist")
	}

	results, err := idx.Search("BSON", model.PageTypeTechnology, 10)
	if err != nil {
		t.Fatalf("Search failed: %v", err)
	}
	if len(results) != 1 || results[0].Slug != "mongodb" {
		t.Fatalf("unexpected search results: %+v", results)
	}

	inv, err := idx.InverseRelations("circuit-breaker", model.Vocabulary{Types: model.DefaultRelationTypes()})
	if err != nil {
		t.Fatalf("InverseRelations failed: %v", err)
	}
	if len(inv) != 1 || inv[0].SourceSlug != "idempotency" || inv[0].InverseLabel != "complemented by" {
		t.Fatalf("unexpected inverse relations: %+v", inv)
	}

	conflictKind, existingSlug, err := idx.FindConflict("mongo", nil, "")
	if err != nil || conflictKind != "alias" || existingSlug != "mongodb" {
		t.Fatalf("FindConflict(mongo) = (%q, %q, %v)", conflictKind, existingSlug, err)
	}
}
