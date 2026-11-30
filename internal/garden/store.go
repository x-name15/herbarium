// Package garden reads and writes Markdown pages with YAML frontmatter in a Herbarium garden.
package garden

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/x-name15/herbarium/internal/model"
)

var allPageTypes = []model.PageType{
	model.PageTypeProject,
	model.PageTypeTechnology,
	model.PageTypeConcept,
	model.PageTypeUsage,
	model.PageTypeRequestedNote,
	model.PageTypeNote,
}

// Store persists knowledge pages as plain Markdown files with YAML frontmatter.
type Store struct {
	root string
}

// NewStore creates a garden Store rooted at the given directory path.
func NewStore(root string) *Store {
	return &Store{root: root}
}

// Root returns the garden directory path.
func (s *Store) Root() string {
	return s.root
}

// EnsureDirs creates all standard garden and metadata subdirectories if missing.
func (s *Store) EnsureDirs() error {
	dirs := []string{
		"projects",
		"technologies",
		"concepts",
		"usages",
		"requested-notes",
		"notes",
		"vocabulary",
		".herbarium",
	}
	for _, dir := range dirs {
		if err := os.MkdirAll(filepath.Join(s.root, dir), 0o755); err != nil {
			return fmt.Errorf("create garden directory %s: %w", dir, err)
		}
	}
	return nil
}

// PagePath returns the absolute file path for a page type and canonical slug.
func (s *Store) PagePath(pageType model.PageType, slug string) (string, error) {
	dir, err := pageType.DirName()
	if err != nil {
		return "", err
	}
	if err := model.ValidateSlug(pageType, slug); err != nil {
		return "", err
	}
	return filepath.Join(s.root, dir, slug+".md"), nil
}

// ReadPage reads and parses a single Markdown page by type and slug.
func (s *Store) ReadPage(pageType model.PageType, slug string) (model.Page, error) {
	path, err := s.PagePath(pageType, slug)
	if err != nil {
		return model.Page{}, err
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return model.Page{}, model.NewDomainError("page_not_found", model.ErrNotFound, fmt.Sprintf("page %q not found", slug))
		}
		return model.Page{}, fmt.Errorf("read page %s: %w", path, err)
	}
	return ParseMarkdown(raw)
}

// FindPageBySlug locates a page across all workspace directories by its canonical slug.
func (s *Store) FindPageBySlug(slug string) (model.Page, error) {
	clean := strings.TrimSpace(slug)
	if clean == "" {
		return model.Page{}, model.NewDomainError("invalid_slug", model.ErrInvalidInput, "slug is required")
	}
	for _, pt := range allPageTypes {
		if err := model.ValidateSlug(pt, clean); err != nil {
			continue
		}
		page, err := s.ReadPage(pt, clean)
		if err == nil {
			return page, nil
		}
	}
	return model.Page{}, model.NewDomainError("page_not_found", model.ErrNotFound, fmt.Sprintf("page %q not found", clean))
}

// WritePage atomically writes a Markdown page with YAML frontmatter to disk.
func (s *Store) WritePage(page model.Page) error {
	path, err := s.PagePath(page.Type, page.Slug)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return fmt.Errorf("create parent directory: %w", err)
	}
	content, err := FormatMarkdown(page)
	if err != nil {
		return err
	}
	return WriteFileAtomic(path, content, 0o644)
}

// DeletePage removes a Markdown page file from disk.
func (s *Store) DeletePage(pageType model.PageType, slug string) error {
	path, err := s.PagePath(pageType, slug)
	if err != nil {
		return err
	}
	if err := os.Remove(path); err != nil {
		if os.IsNotExist(err) {
			return model.NewDomainError("page_not_found", model.ErrNotFound, fmt.Sprintf("page %q not found", slug))
		}
		return fmt.Errorf("delete page %s: %w", path, err)
	}
	return nil
}

// ListPages reads all pages matching filterType (or all page types when filterType is empty).
func (s *Store) ListPages(filterType model.PageType) ([]model.Page, error) {
	types := allPageTypes
	if filterType != "" {
		if !filterType.Valid() {
			return nil, model.NewDomainError("invalid_page_type", model.ErrValidation, fmt.Sprintf("unknown page type %q", filterType))
		}
		types = []model.PageType{filterType}
	}

	var pages []model.Page
	for _, pt := range types {
		dirName, err := pt.DirName()
		if err != nil {
			return nil, err
		}
		fullDir := filepath.Join(s.root, dirName)
		entries, err := os.ReadDir(fullDir)
		if err != nil {
			if os.IsNotExist(err) {
				continue
			}
			return nil, fmt.Errorf("list directory %s: %w", fullDir, err)
		}
		for _, entry := range entries {
			if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".md") {
				continue
			}
			raw, err := os.ReadFile(filepath.Join(fullDir, entry.Name()))
			if err != nil {
				return nil, fmt.Errorf("read %s: %w", entry.Name(), err)
			}
			page, err := ParseMarkdown(raw)
			if err != nil {
				return nil, fmt.Errorf("parse %s/%s: %w", dirName, entry.Name(), err)
			}
			pages = append(pages, page)
		}
	}

	sort.Slice(pages, func(i, j int) bool {
		if pages[i].Type == pages[j].Type {
			return pages[i].Slug < pages[j].Slug
		}
		return pages[i].Type < pages[j].Type
	})
	return pages, nil
}

// ParseMarkdown splits YAML frontmatter and Markdown body from raw UTF-8 file bytes.
func ParseMarkdown(raw []byte) (model.Page, error) {
	normalized := strings.ReplaceAll(string(raw), "\r\n", "\n")
	if !strings.HasPrefix(normalized, "---\n") {
		return model.Page{}, model.NewDomainError("invalid_frontmatter", model.ErrValidation, "missing opening YAML frontmatter delimiter")
	}
	rest := normalized[4:]
	endIdx := strings.Index(rest, "\n---\n")
	var yamlPart, bodyPart string
	if endIdx >= 0 {
		yamlPart = rest[:endIdx]
		bodyPart = strings.TrimLeft(rest[endIdx+5:], "\n")
	} else if strings.HasSuffix(rest, "\n---") {
		yamlPart = strings.TrimSuffix(rest, "\n---")
		bodyPart = ""
	} else {
		return model.Page{}, model.NewDomainError("invalid_frontmatter", model.ErrValidation, "missing closing YAML frontmatter delimiter")
	}

	var page model.Page
	if err := yaml.Unmarshal([]byte(yamlPart), &page); err != nil {
		return model.Page{}, model.NewDomainError("invalid_frontmatter", model.ErrValidation, fmt.Sprintf("decode YAML frontmatter: %v", err))
	}
	page.Body = strings.TrimRight(bodyPart, "\n")
	return page, nil
}

// FormatMarkdown serializes a Page into canonical YAML frontmatter plus Markdown body.
func FormatMarkdown(page model.Page) ([]byte, error) {
	fm, err := yaml.Marshal(&page)
	if err != nil {
		return nil, fmt.Errorf("encode YAML frontmatter: %w", err)
	}
	var buf bytes.Buffer
	buf.WriteString("---\n")
	buf.Write(fm)
	buf.WriteString("---\n")
	body := strings.TrimSpace(page.Body)
	if body != "" {
		buf.WriteString("\n")
		buf.WriteString(body)
		buf.WriteString("\n")
	}
	return buf.Bytes(), nil
}

// WriteFileAtomic writes data to a temporary sibling file and renames it into place.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) error {
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, ".herbarium-tmp-*")
	if err != nil {
		return fmt.Errorf("create temp file: %w", err)
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = os.Remove(tmpName)
	}

	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("write temp file: %w", err)
	}
	if err := tmp.Chmod(perm); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("chmod temp file: %w", err)
	}
	if err := tmp.Close(); err != nil {
		cleanup()
		return fmt.Errorf("close temp file: %w", err)
	}
	if err := os.Rename(tmpName, path); err != nil {
		cleanup()
		return fmt.Errorf("rename temp file into %s: %w", path, err)
	}
	return nil
}
