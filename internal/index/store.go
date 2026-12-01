// Package index maintains a rebuildable SQLite + FTS5 index (index.db) derived from garden Markdown files.
package index

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	_ "modernc.org/sqlite"

	"github.com/x-name15/herbarium/internal/model"
)

const indexSchema = `
CREATE TABLE IF NOT EXISTS pages (
	slug TEXT PRIMARY KEY,
	type TEXT NOT NULL,
	title TEXT NOT NULL,
	category TEXT NOT NULL DEFAULT '',
	tags_json TEXT NOT NULL DEFAULT '[]',
	aliases_json TEXT NOT NULL,
	author TEXT NOT NULL,
	review TEXT NOT NULL,
	reviewed_by TEXT NOT NULL,
	trust_label TEXT NOT NULL,
	project_slug TEXT NOT NULL,
	target_slug TEXT NOT NULL,
	updated TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS page_aliases (
	alias TEXT PRIMARY KEY,
	slug TEXT NOT NULL,
	type TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relations (
	source_slug TEXT NOT NULL,
	target_slug TEXT NOT NULL,
	type TEXT NOT NULL,
	reason TEXT NOT NULL,
	PRIMARY KEY (source_slug, target_slug, type)
);

CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
	slug UNINDEXED,
	type UNINDEXED,
	title,
	aliases,
	body
);
`

// PageSummary is a lightweight indexed projection of a page without its Markdown body.
type PageSummary struct {
	Slug        string             `json:"slug"`
	Type        model.PageType     `json:"type"`
	Title       string             `json:"title"`
	Category    string             `json:"category,omitempty"`
	Tags        []string           `json:"tags,omitempty"`
	Aliases     []string           `json:"aliases,omitempty"`
	Author      model.Author     `json:"author"`
	Review      model.ReviewStatus `json:"review"`
	ReviewedBy  string           `json:"reviewed_by,omitempty"`
	TrustLabel  model.TrustLabel `json:"trust_label"`
	ProjectSlug string           `json:"project,omitempty"`
	TargetSlug  string           `json:"target,omitempty"`
	Updated     string           `json:"updated"`
}

// SearchResult represents a single FTS5 search hit.
type SearchResult struct {
	Slug          string           `json:"slug"`
	Type          model.PageType   `json:"type"`
	Title         string           `json:"title"`
	Aliases       []string         `json:"aliases,omitempty"`
	TrustLabel    model.TrustLabel `json:"trust_label"`
	ProjectSlug   string           `json:"project,omitempty"`
	Snippet       string           `json:"snippet,omitempty"`
	Precedent     bool             `json:"precedent,omitempty"`
	PrecedentNote string           `json:"precedent_note,omitempty"`
}

// PageMatch reports the outcome of a cheap existence check for one candidate name.
type PageMatch struct {
	Exists bool           `json:"exists"`
	Slug   string         `json:"slug,omitempty"`
	Type   model.PageType `json:"type,omitempty"`
}

// Store wraps the derived SQLite + FTS5 database (index.db).
type Store struct {
	db *sql.DB
}

// Open opens or creates the derived SQLite FTS5 index at dbPath.
func Open(dbPath string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		return nil, fmt.Errorf("create index db directory: %w", err)
	}
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("open index db: %w", err)
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(indexSchema); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("init index schema: %w", err)
	}
	// Migrate older index.db files lacking newer columns.
	_, _ = db.Exec(`ALTER TABLE pages ADD COLUMN category TEXT NOT NULL DEFAULT ''`)
	_, _ = db.Exec(`ALTER TABLE pages ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'`)
	return &Store{db: db}, nil
}

// Close releases the underlying SQLite connection.
func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

// Rebuild drops all indexed rows and repopulates them from the provided slice of garden pages.
func (s *Store) Rebuild(pages []model.Page) error {
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("begin rebuild tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	for _, stmt := range []string{
		`DELETE FROM pages`,
		`DELETE FROM page_aliases`,
		`DELETE FROM relations`,
		`DELETE FROM pages_fts`,
	} {
		if _, err := tx.Exec(stmt); err != nil {
			return fmt.Errorf("clear index table: %w", err)
		}
	}

	for _, page := range pages {
		if err := upsertPageTx(tx, page); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// UpsertPage incrementally updates a single page in the metadata, alias, relation, and FTS5 tables.
func (s *Store) UpsertPage(page model.Page) error {
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("begin upsert tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	if err := deletePageTx(tx, page.Slug); err != nil {
		return err
	}
	if err := upsertPageTx(tx, page); err != nil {
		return err
	}
	return tx.Commit()
}

// DeletePage removes a page from all index tables.
func (s *Store) DeletePage(slug string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("begin delete tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	if err := deletePageTx(tx, slug); err != nil {
		return err
	}
	return tx.Commit()
}

func deletePageTx(tx *sql.Tx, slug string) error {
	for _, q := range []string{
		`DELETE FROM pages WHERE slug = ?`,
		`DELETE FROM page_aliases WHERE slug = ?`,
		`DELETE FROM relations WHERE source_slug = ?`,
		`DELETE FROM pages_fts WHERE slug = ?`,
	} {
		if _, err := tx.Exec(q, slug); err != nil {
			return fmt.Errorf("delete page %s from index: %w", slug, err)
		}
	}
	return nil
}

func upsertPageTx(tx *sql.Tx, page model.Page) error {
	aliasesJSON, err := json.Marshal(page.Aliases)
	if err != nil {
		return fmt.Errorf("marshal aliases: %w", err)
	}
	tagsJSON, err := json.Marshal(page.Tags)
	if err != nil {
		return fmt.Errorf("marshal tags: %w", err)
	}
	_, err = tx.Exec(
		`INSERT INTO pages (slug, type, title, category, tags_json, aliases_json, author, review, reviewed_by, trust_label, project_slug, target_slug, updated)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		page.Slug,
		string(page.Type),
		page.Title,
		page.Category,
		string(tagsJSON),
		string(aliasesJSON),
		string(page.Author),
		string(page.Review),
		page.ReviewedBy,
		string(page.TrustLabel()),
		page.Project,
		page.Target,
		page.Updated,
	)
	if err != nil {
		return fmt.Errorf("insert page %s: %w", page.Slug, err)
	}

	for _, alias := range page.Aliases {
		norm := model.NormalizeSlug(alias)
		if norm == "" {
			continue
		}
		if _, err := tx.Exec(
			`INSERT OR REPLACE INTO page_aliases (alias, slug, type) VALUES (?, ?, ?)`,
			norm, page.Slug, string(page.Type),
		); err != nil {
			return fmt.Errorf("insert alias %s: %w", norm, err)
		}
	}

	for _, rel := range page.Relations {
		if _, err := tx.Exec(
			`INSERT OR REPLACE INTO relations (source_slug, target_slug, type, reason) VALUES (?, ?, ?, ?)`,
			page.Slug, rel.Target, rel.Type, rel.Reason,
		); err != nil {
			return fmt.Errorf("insert relation %s->%s: %w", page.Slug, rel.Target, err)
		}
	}

	_, err = tx.Exec(
		`INSERT INTO pages_fts (slug, type, title, aliases, body) VALUES (?, ?, ?, ?, ?)`,
		page.Slug,
		string(page.Type),
		page.Title,
		strings.Join(page.Aliases, " "),
		page.Body,
	)
	if err != nil {
		return fmt.Errorf("insert fts %s: %w", page.Slug, err)
	}
	return nil
}

// FindConflict checks if a candidate slug or any alias collides with another indexed page.
func (s *Store) FindConflict(slug string, aliases []string, excludeSlug string) (string, string, error) {
	var existing string
	err := s.db.QueryRow(`SELECT slug FROM pages WHERE slug = ? AND slug != ?`, slug, excludeSlug).Scan(&existing)
	if err == nil {
		return "slug", existing, nil
	}
	if err != sql.ErrNoRows {
		return "", "", fmt.Errorf("check slug conflict: %w", err)
	}

	err = s.db.QueryRow(`SELECT slug FROM page_aliases WHERE alias = ? AND slug != ?`, slug, excludeSlug).Scan(&existing)
	if err == nil {
		return "alias", existing, nil
	}
	if err != sql.ErrNoRows {
		return "", "", fmt.Errorf("check slug-vs-alias conflict: %w", err)
	}

	for _, alias := range aliases {
		norm := model.NormalizeSlug(alias)
		if norm == "" {
			continue
		}
		err = s.db.QueryRow(`SELECT slug FROM pages WHERE slug = ? AND slug != ?`, norm, excludeSlug).Scan(&existing)
		if err == nil {
			return "alias", existing, nil
		}
		if err != sql.ErrNoRows {
			return "", "", fmt.Errorf("check alias-vs-slug conflict: %w", err)
		}
		err = s.db.QueryRow(`SELECT slug FROM page_aliases WHERE alias = ? AND slug != ?`, norm, excludeSlug).Scan(&existing)
		if err == nil {
			return "alias", existing, nil
		}
		if err != sql.ErrNoRows {
			return "", "", fmt.Errorf("check alias conflict: %w", err)
		}
	}
	return "", "", nil
}

// CheckNames performs a low-cost batched existence lookup by canonical slug, alias, or title.
func (s *Store) CheckNames(names []string) (map[string]PageMatch, error) {
	out := make(map[string]PageMatch, len(names))
	for _, raw := range names {
		norm := model.NormalizeSlug(raw)
		if norm == "" {
			out[raw] = PageMatch{Exists: false}
			continue
		}
		var slug, pageType string
		err := s.db.QueryRow(`SELECT slug, type FROM pages WHERE slug = ?`, norm).Scan(&slug, &pageType)
		if err == nil {
			out[raw] = PageMatch{Exists: true, Slug: slug, Type: model.PageType(pageType)}
			continue
		}
		if err != sql.ErrNoRows {
			return nil, fmt.Errorf("check slug %q: %w", raw, err)
		}

		err = s.db.QueryRow(`SELECT slug, type FROM page_aliases WHERE alias = ?`, norm).Scan(&slug, &pageType)
		if err == nil {
			out[raw] = PageMatch{Exists: true, Slug: slug, Type: model.PageType(pageType)}
			continue
		}
		if err != sql.ErrNoRows {
			return nil, fmt.Errorf("check alias %q: %w", raw, err)
		}

		err = s.db.QueryRow(`SELECT slug, type FROM pages WHERE lower(title) = lower(?) LIMIT 1`, strings.TrimSpace(raw)).Scan(&slug, &pageType)
		if err == nil {
			out[raw] = PageMatch{Exists: true, Slug: slug, Type: model.PageType(pageType)}
			continue
		}
		if err != sql.ErrNoRows {
			return nil, fmt.Errorf("check title %q: %w", raw, err)
		}

		out[raw] = PageMatch{Exists: false}
	}
	return out, nil
}

// Search queries the FTS5 index by text, name, or alias, optionally restricted to one page type.
func (s *Store) Search(query string, filterType model.PageType, limit int) ([]SearchResult, error) {
	ftsQuery := buildFTSQuery(query)
	if ftsQuery == "" {
		return []SearchResult{}, nil
	}

	var (
		rows *sql.Rows
		err  error
	)
	if filterType != "" && limit > 0 {
		rows, err = s.db.Query(
			`SELECT p.slug, p.type, p.title, p.aliases_json, p.trust_label, p.project_slug,
			        snippet(pages_fts, 4, '[', ']', '...', 18)
			 FROM pages_fts
			 JOIN pages p ON p.slug = pages_fts.slug
			 WHERE pages_fts MATCH ? AND p.type = ?
			 ORDER BY bm25(pages_fts)
			 LIMIT ?`,
			ftsQuery, string(filterType), limit,
		)
	} else if filterType != "" {
		rows, err = s.db.Query(
			`SELECT p.slug, p.type, p.title, p.aliases_json, p.trust_label, p.project_slug,
			        snippet(pages_fts, 4, '[', ']', '...', 18)
			 FROM pages_fts
			 JOIN pages p ON p.slug = pages_fts.slug
			 WHERE pages_fts MATCH ? AND p.type = ?
			 ORDER BY bm25(pages_fts)`,
			ftsQuery, string(filterType),
		)
	} else if limit > 0 {
		rows, err = s.db.Query(
			`SELECT p.slug, p.type, p.title, p.aliases_json, p.trust_label, p.project_slug,
			        snippet(pages_fts, 4, '[', ']', '...', 18)
			 FROM pages_fts
			 JOIN pages p ON p.slug = pages_fts.slug
			 WHERE pages_fts MATCH ?
			 ORDER BY bm25(pages_fts)
			 LIMIT ?`,
			ftsQuery, limit,
		)
	} else {
		rows, err = s.db.Query(
			`SELECT p.slug, p.type, p.title, p.aliases_json, p.trust_label, p.project_slug,
			        snippet(pages_fts, 4, '[', ']', '...', 18)
			 FROM pages_fts
			 JOIN pages p ON p.slug = pages_fts.slug
			 WHERE pages_fts MATCH ?
			 ORDER BY bm25(pages_fts)`,
			ftsQuery,
		)
	}
	if err != nil {
		return nil, fmt.Errorf("fts search: %w", err)
	}
	defer rows.Close()

	results := []SearchResult{}
	for rows.Next() {
		var r SearchResult
		var pageType, aliasesJSON, trustLabel string
		if err := rows.Scan(&r.Slug, &pageType, &r.Title, &aliasesJSON, &trustLabel, &r.ProjectSlug, &r.Snippet); err != nil {
			return nil, fmt.Errorf("scan search result: %w", err)
		}
		r.Type = model.PageType(pageType)
		r.TrustLabel = model.TrustLabel(trustLabel)
		_ = json.Unmarshal([]byte(aliasesJSON), &r.Aliases)
		results = append(results, r)
	}
	return results, rows.Err()
}

// ListPages returns indexed page summaries, optionally filtered by type.
func (s *Store) ListPages(filterType model.PageType) ([]PageSummary, error) {
	var (
		rows *sql.Rows
		err  error
	)
	if filterType != "" {
		rows, err = s.db.Query(
			`SELECT slug, type, title, category, tags_json, aliases_json, author, review, reviewed_by, trust_label, project_slug, target_slug, updated
			 FROM pages WHERE type = ? ORDER BY title ASC`,
			string(filterType),
		)
	} else {
		rows, err = s.db.Query(
			`SELECT slug, type, title, category, tags_json, aliases_json, author, review, reviewed_by, trust_label, project_slug, target_slug, updated
			 FROM pages ORDER BY type ASC, title ASC`,
		)
	}
	if err != nil {
		return nil, fmt.Errorf("list indexed pages: %w", err)
	}
	defer rows.Close()
	return scanSummaries(rows)
}

// UsagesForProject returns indexed usage pages linked to a project slug.
func (s *Store) UsagesForProject(projectSlug string) ([]PageSummary, error) {
	rows, err := s.db.Query(
		`SELECT slug, type, title, category, tags_json, aliases_json, author, review, reviewed_by, trust_label, project_slug, target_slug, updated
		 FROM pages WHERE type = ? AND project_slug = ? ORDER BY target_slug ASC`,
		string(model.PageTypeUsage), projectSlug,
	)
	if err != nil {
		return nil, fmt.Errorf("list project usages: %w", err)
	}
	defer rows.Close()
	return scanSummaries(rows)
}

// UsagesForTarget returns indexed usage pages pointing to a technology or concept slug.
func (s *Store) UsagesForTarget(targetSlug string) ([]PageSummary, error) {
	rows, err := s.db.Query(
		`SELECT slug, type, title, category, tags_json, aliases_json, author, review, reviewed_by, trust_label, project_slug, target_slug, updated
		 FROM pages WHERE type = ? AND target_slug = ? ORDER BY project_slug ASC`,
		string(model.PageTypeUsage), targetSlug,
	)
	if err != nil {
		return nil, fmt.Errorf("list target usages: %w", err)
	}
	defer rows.Close()
	return scanSummaries(rows)
}

// InverseRelations returns all incoming directed relations targeting targetSlug with inverse labels resolved from vocab.
func (s *Store) InverseRelations(targetSlug string, vocab model.Vocabulary) ([]model.InverseRelation, error) {
	inverseLabels := make(map[string]string, len(vocab.Types))
	for _, def := range vocab.Types {
		inverseLabels[def.Name] = def.InverseLabel
	}

	rows, err := s.db.Query(
		`SELECT r.type, r.source_slug, p.title, r.reason
		 FROM relations r
		 JOIN pages p ON p.slug = r.source_slug
		 WHERE r.target_slug = ?
		 ORDER BY r.source_slug ASC`,
		targetSlug,
	)
	if err != nil {
		return nil, fmt.Errorf("query inverse relations: %w", err)
	}
	defer rows.Close()

	out := []model.InverseRelation{}
	for rows.Next() {
		var inv model.InverseRelation
		if err := rows.Scan(&inv.Type, &inv.SourceSlug, &inv.SourceTitle, &inv.Reason); err != nil {
			return nil, fmt.Errorf("scan inverse relation: %w", err)
		}
		if lbl, ok := inverseLabels[inv.Type]; ok {
			inv.InverseLabel = lbl
		} else {
			inv.InverseLabel = inv.Type
		}
		out = append(out, inv)
	}
	return out, rows.Err()
}

func scanSummaries(rows *sql.Rows) ([]PageSummary, error) {
	out := []PageSummary{}
	for rows.Next() {
		var ps PageSummary
		var pageType, tagsJSON, aliasesJSON, author, review, trustLabel string
		if err := rows.Scan(
			&ps.Slug, &pageType, &ps.Title, &ps.Category, &tagsJSON, &aliasesJSON,
			&author, &review, &ps.ReviewedBy, &trustLabel,
			&ps.ProjectSlug, &ps.TargetSlug, &ps.Updated,
		); err != nil {
			return nil, fmt.Errorf("scan page summary: %w", err)
		}
		ps.Type = model.PageType(pageType)
		ps.Author = model.Author(author)
		ps.Review = model.ReviewStatus(review)
		ps.TrustLabel = model.TrustLabel(trustLabel)
		_ = json.Unmarshal([]byte(tagsJSON), &ps.Tags)
		_ = json.Unmarshal([]byte(aliasesJSON), &ps.Aliases)
		out = append(out, ps)
	}
	return out, rows.Err()
}

func buildFTSQuery(raw string) string {
	fields := strings.Fields(strings.TrimSpace(raw))
	if len(fields) == 0 {
		return ""
	}
	tokens := make([]string, 0, len(fields))
	for _, f := range fields {
		cleaned := strings.ReplaceAll(f, `"`, "")
		if cleaned == "" {
			continue
		}
		tokens = append(tokens, fmt.Sprintf(`"%s"*`, cleaned))
	}
	return strings.Join(tokens, " ")
}
