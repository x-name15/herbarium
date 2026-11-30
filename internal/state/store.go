// Package state persists user understanding levels and change history in SQLite (state.db).
package state

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite"

	"github.com/x-name15/herbarium/internal/model"
)

const stateSchema = `
CREATE TABLE IF NOT EXISTS learning_state (
	slug TEXT PRIMARY KEY,
	level TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_state_history (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	slug TEXT NOT NULL,
	level TEXT NOT NULL,
	changed_at TEXT NOT NULL
);
`

// Store manages the SQLite learning state database (state.db).
type Store struct {
	db *sql.DB
}

// Open opens or creates the SQLite learning state database at dbPath.
func Open(dbPath string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		return nil, fmt.Errorf("create state db directory: %w", err)
	}
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("open state db: %w", err)
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(stateSchema); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("init state schema: %w", err)
	}
	return &Store{db: db}, nil
}

// Close releases the underlying SQLite connection.
func (s *Store) Close() error {
	if s == nil || s.db == nil {
		return nil
	}
	return s.db.Close()
}

// Get retrieves the current understanding level for a slug.
func (s *Store) Get(slug string) (model.LearningState, bool, error) {
	var st model.LearningState
	var level string
	err := s.db.QueryRow(
		`SELECT slug, level, updated_at FROM learning_state WHERE slug = ?`,
		slug,
	).Scan(&st.Slug, &level, &st.UpdatedAt)
	if err == sql.ErrNoRows {
		return model.LearningState{}, false, nil
	}
	if err != nil {
		return model.LearningState{}, false, fmt.Errorf("query learning state: %w", err)
	}
	st.Level = model.UnderstandingLevel(level)
	return st, true, nil
}

// List returns all stored learning states ordered by slug.
func (s *Store) List() ([]model.LearningState, error) {
	rows, err := s.db.Query(`SELECT slug, level, updated_at FROM learning_state ORDER BY slug ASC`)
	if err != nil {
		return nil, fmt.Errorf("list learning states: %w", err)
	}
	defer rows.Close()

	result := []model.LearningState{}
	for rows.Next() {
		var st model.LearningState
		var level string
		if err := rows.Scan(&st.Slug, &level, &st.UpdatedAt); err != nil {
			return nil, fmt.Errorf("scan learning state: %w", err)
		}
		st.Level = model.UnderstandingLevel(level)
		result = append(result, st)
	}
	return result, rows.Err()
}

// Set updates the understanding level for a slug and appends an entry to history.
func (s *Store) Set(slug string, level model.UnderstandingLevel, now string) (model.LearningState, error) {
	if slug == "" {
		return model.LearningState{}, model.NewDomainError("invalid_slug", model.ErrInvalidInput, "slug is required")
	}
	if !level.Valid() {
		return model.LearningState{}, model.NewDomainError("invalid_level", model.ErrValidation, fmt.Sprintf("unknown understanding level %q", level))
	}
	if now == "" {
		now = time.Now().UTC().Format(time.RFC3339)
	}

	tx, err := s.db.Begin()
	if err != nil {
		return model.LearningState{}, fmt.Errorf("begin state tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.Exec(
		`INSERT INTO learning_state (slug, level, updated_at) VALUES (?, ?, ?)
		 ON CONFLICT(slug) DO UPDATE SET level = excluded.level, updated_at = excluded.updated_at`,
		slug, string(level), now,
	)
	if err != nil {
		return model.LearningState{}, fmt.Errorf("upsert learning state: %w", err)
	}
	_, err = tx.Exec(
		`INSERT INTO learning_state_history (slug, level, changed_at) VALUES (?, ?, ?)`,
		slug, string(level), now,
	)
	if err != nil {
		return model.LearningState{}, fmt.Errorf("insert learning state history: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return model.LearningState{}, fmt.Errorf("commit state tx: %w", err)
	}
	return model.LearningState{Slug: slug, Level: level, UpdatedAt: now}, nil
}

// ExportJSON returns a complete portable snapshot of learning states and history.
func (s *Store) ExportJSON(exportedAt string) (model.StateExport, error) {
	if exportedAt == "" {
		exportedAt = time.Now().UTC().Format(time.RFC3339)
	}
	states, err := s.List()
	if err != nil {
		return model.StateExport{}, err
	}

	rows, err := s.db.Query(`SELECT slug, level, changed_at FROM learning_state_history ORDER BY id ASC`)
	if err != nil {
		return model.StateExport{}, fmt.Errorf("list state history: %w", err)
	}
	defer rows.Close()

	history := []model.StateHistoryEntry{}
	for rows.Next() {
		var entry model.StateHistoryEntry
		var level string
		if err := rows.Scan(&entry.Slug, &level, &entry.ChangedAt); err != nil {
			return model.StateExport{}, fmt.Errorf("scan state history: %w", err)
		}
		entry.Level = model.UnderstandingLevel(level)
		history = append(history, entry)
	}
	if err := rows.Err(); err != nil {
		return model.StateExport{}, err
	}

	return model.StateExport{
		ExportedAt: exportedAt,
		States:     states,
		History:    history,
	}, nil
}
