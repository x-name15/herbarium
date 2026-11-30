package tests_test

import (
	"errors"
	"testing"

	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/registry"
)

func TestNormalizeRemote(t *testing.T) {
	cases := []struct {
		raw  string
		want string
	}{
		{raw: "git@github.com:Acme/Genesis.git", want: "github.com/acme/genesis"},
		{raw: "https://github.com/Acme/Genesis.git", want: "github.com/acme/genesis"},
		{raw: "ssh://git@gitlab.com/team/service/", want: "gitlab.com/team/service"},
		{raw: "github.com/acme/genesis", want: "github.com/acme/genesis"},
	}
	for _, tc := range cases {
		if got := registry.NormalizeRemote(tc.raw); got != tc.want {
			t.Fatalf("NormalizeRemote(%q) = %q, want %q", tc.raw, got, tc.want)
		}
	}
}

func TestRegisterAndResolve(t *testing.T) {
	store := registry.NewStore(t.TempDir())

	e1, err := store.Register("genesis", "git@github.com:acme/monorepo.git", "services/genesis", "2026-11-30T00:00:00Z")
	if err != nil {
		t.Fatalf("Register monorepo service failed: %v", err)
	}
	if e1.Remote != "github.com/acme/monorepo" || e1.Subpath != "services/genesis" {
		t.Fatalf("unexpected entry: %+v", e1)
	}

	resolved, ok, err := store.Resolve("https://github.com/acme/monorepo.git", "services/genesis")
	if err != nil || !ok || resolved.ProjectSlug != "genesis" {
		t.Fatalf("Resolve failed: (%+v, %v, %v)", resolved, ok, err)
	}

	// Same repo, different subpath must be allowed.
	if _, err := store.Register("billing", "https://github.com/acme/monorepo.git", "services/billing", "2026-11-30T00:00:00Z"); err != nil {
		t.Fatalf("Register second monorepo subpath failed: %v", err)
	}

	// Duplicate repo + subpath must fail.
	if _, err := store.Register("other", "github.com/acme/monorepo", "services/genesis", ""); !errors.Is(err, model.ErrDuplicateSlug) {
		t.Fatalf("expected ErrDuplicateSlug for duplicate remote+subpath, got %v", err)
	}

	// Repo without remote receives local ID.
	localEntry, err := store.Register("sandbox-app", "", "", "")
	if err != nil {
		t.Fatalf("Register local project failed: %v", err)
	}
	if localEntry.LocalID != "local:sandbox-app" {
		t.Fatalf("expected local:sandbox-app, got %q", localEntry.LocalID)
	}
}
