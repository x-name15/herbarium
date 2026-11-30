// Package registry manages explicit Git-based project registration and remote URL normalization.
package registry

import (
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/model"
)

// Entry binds a canonical project slug to a normalized Git remote or garden-local identifier.
type Entry struct {
	ProjectSlug  string `json:"project_slug"`
	Remote       string `json:"remote,omitempty"`
	Subpath      string `json:"subpath,omitempty"`
	LocalID      string `json:"local_id,omitempty"`
	RegisteredAt string `json:"registered_at"`
}

// Store persists project identity mappings in <garden>/.herbarium/registry.json.
type Store struct {
	path string
}

// NewStore creates a project registry Store rooted at the given garden directory.
func NewStore(gardenRoot string) *Store {
	return &Store{
		path: filepath.Join(gardenRoot, ".herbarium", "registry.json"),
	}
}

// NormalizeRemote canonicalizes SSH, SCP-like, and HTTPS Git remote URLs into "host/org/repo".
func NormalizeRemote(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	// Handle SCP-like syntax: git@github.com:org/repo.git
	if !strings.Contains(s, "://") && strings.Contains(s, ":") {
		parts := strings.SplitN(s, ":", 2)
		hostPart := parts[0]
		if at := strings.LastIndex(hostPart, "@"); at >= 0 {
			hostPart = hostPart[at+1:]
		}
		pathPart := strings.TrimPrefix(parts[1], "/")
		s = hostPart + "/" + pathPart
	} else if strings.Contains(s, "://") {
		if parsed, err := url.Parse(s); err == nil && parsed.Host != "" {
			s = parsed.Host + "/" + strings.TrimPrefix(parsed.Path, "/")
		}
	}
	s = strings.TrimSuffix(s, "/")
	s = strings.TrimSuffix(s, ".git")
	return strings.ToLower(s)
}

// NormalizeSubpath canonicalizes a monorepo subpath to clean forward-slash relative form.
func NormalizeSubpath(raw string) string {
	s := strings.TrimSpace(raw)
	s = strings.ReplaceAll(s, "\\", "/")
	s = strings.Trim(s, "/")
	if s == "." {
		return ""
	}
	return s
}

// List returns all registered project entries.
func (s *Store) List() ([]Entry, error) {
	raw, err := os.ReadFile(s.path)
	if err != nil {
		if os.IsNotExist(err) {
			return []Entry{}, nil
		}
		return nil, fmt.Errorf("read registry: %w", err)
	}
	var entries []Entry
	if err := json.Unmarshal(raw, &entries); err != nil {
		return nil, fmt.Errorf("decode registry: %w", err)
	}
	return entries, nil
}

// Register explicitly binds a project slug to a repository remote (and optional subpath) or local ID.
func (s *Store) Register(projectSlug, remote, subpath, registeredAt string) (Entry, error) {
	slug := model.NormalizeSlug(projectSlug)
	if err := model.ValidateSlug(model.PageTypeProject, slug); err != nil {
		return Entry{}, err
	}
	normRemote := NormalizeRemote(remote)
	normSubpath := NormalizeSubpath(subpath)

	entries, err := s.List()
	if err != nil {
		return Entry{}, err
	}

	var localID string
	if normRemote == "" {
		localID = "local:" + slug
	}

	for i, existing := range entries {
		if existing.ProjectSlug == slug {
			if normRemote != "" && existing.Remote != "" && (existing.Remote != normRemote || existing.Subpath != normSubpath) {
				return Entry{}, model.NewDomainError("project_conflict", model.ErrDuplicateSlug, fmt.Sprintf("project %q is already registered to %s", slug, existing.Remote))
			}
			return entries[i], nil
		}
		if normRemote != "" && existing.Remote == normRemote && existing.Subpath == normSubpath {
			return Entry{}, model.NewDomainError("repository_registered", model.ErrDuplicateSlug, fmt.Sprintf("repository %q (subpath %q) is already registered to project %q", normRemote, normSubpath, existing.ProjectSlug))
		}
	}

	if registeredAt == "" {
		registeredAt = time.Now().UTC().Format(time.RFC3339)
	}
	entry := Entry{
		ProjectSlug:  slug,
		Remote:       normRemote,
		Subpath:      normSubpath,
		LocalID:      localID,
		RegisteredAt: registeredAt,
	}
	entries = append(entries, entry)
	if err := s.save(entries); err != nil {
		return Entry{}, err
	}
	return entry, nil
}

// Resolve locates a registered project by slug, normalized remote URL + subpath, or local ID.
func (s *Store) Resolve(ref, subpath string) (Entry, bool, error) {
	entries, err := s.List()
	if err != nil {
		return Entry{}, false, err
	}
	trimmed := strings.TrimSpace(ref)
	if trimmed == "" {
		return Entry{}, false, nil
	}
	normRemote := NormalizeRemote(trimmed)
	normSubpath := NormalizeSubpath(subpath)
	normSlug := model.NormalizeSlug(trimmed)

	for _, e := range entries {
		if e.Remote != "" && e.Remote == normRemote && e.Subpath == normSubpath {
			return e, true, nil
		}
	}
	for _, e := range entries {
		if e.LocalID != "" && e.LocalID == trimmed {
			return e, true, nil
		}
		if e.ProjectSlug == normSlug {
			return e, true, nil
		}
	}
	return Entry{}, false, nil
}

func (s *Store) save(entries []Entry) error {
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return fmt.Errorf("create registry directory: %w", err)
	}
	raw, err := json.MarshalIndent(entries, "", "  ")
	if err != nil {
		return fmt.Errorf("encode registry: %w", err)
	}
	return garden.WriteFileAtomic(s.path, raw, 0o644)
}
