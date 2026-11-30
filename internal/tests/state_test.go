package tests_test

import (
	"errors"
	"path/filepath"
	"testing"

	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/state"
)

func TestStatePersistenceAndExport(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), ".herbarium", "state.db")
	store, err := state.Open(dbPath)
	if err != nil {
		t.Fatalf("Open failed: %v", err)
	}
	defer store.Close()

	if _, err := store.Set("mongodb", model.LevelSeen, "2026-11-30T10:00:00Z"); err != nil {
		t.Fatalf("Set(seen) failed: %v", err)
	}
	if _, err := store.Set("mongodb", model.LevelUnderstood, "2026-11-30T11:00:00Z"); err != nil {
		t.Fatalf("Set(understood) failed: %v", err)
	}

	got, ok, err := store.Get("mongodb")
	if err != nil || !ok || got.Level != model.LevelUnderstood {
		t.Fatalf("Get(mongodb) = (%+v, %v, %v)", got, ok, err)
	}

	export, err := store.ExportJSON("2026-11-30T12:00:00Z")
	if err != nil {
		t.Fatalf("ExportJSON failed: %v", err)
	}
	if len(export.States) != 1 || len(export.History) != 2 {
		t.Fatalf("unexpected export counts: states=%d history=%d", len(export.States), len(export.History))
	}

	if _, err := store.Set("mongodb", model.UnderstandingLevel("invalid"), ""); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation, got %v", err)
	}
}
