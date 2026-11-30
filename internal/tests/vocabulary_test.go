package tests_test

import (
	"errors"
	"testing"

	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/vocabulary"
)

func TestVocabularyDefaultsAndProposals(t *testing.T) {
	store := vocabulary.NewStore(t.TempDir())
	if err := store.EnsureDefault(); err != nil {
		t.Fatalf("EnsureDefault failed: %v", err)
	}

	if def, ok, err := store.LookupType("complements"); err != nil || !ok || def.InverseLabel != "complemented by" {
		t.Fatalf("LookupType(complements) = (%+v, %v, %v)", def, ok, err)
	}

	prop, err := store.AddProposal(model.RelationProposal{
		Name:         "supersedes",
		Meaning:      "Source replaces target in modern usage.",
		InverseLabel: "superseded by",
		Example:      "http3 supersedes http1",
	})
	if err != nil {
		t.Fatalf("AddProposal failed: %v", err)
	}
	if prop.Status != model.ProposalPending {
		t.Fatalf("expected pending status, got %s", prop.Status)
	}

	approved, err := store.ApproveProposal(prop.ID, "2026-11-30T12:00:00Z")
	if err != nil {
		t.Fatalf("ApproveProposal failed: %v", err)
	}
	if approved.Status != model.ProposalApproved {
		t.Fatalf("expected approved status, got %s", approved.Status)
	}

	if _, ok, err := store.LookupType("supersedes"); err != nil || !ok {
		t.Fatalf("expected supersedes in vocabulary after approval, ok=%v err=%v", ok, err)
	}

	if _, err := store.RejectProposal("nonexistent", ""); !errors.Is(err, model.ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
