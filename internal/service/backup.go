package service

import (
	"archive/zip"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// NowDate returns the current UTC date formatted as YYYY-MM-DD.
func (s *Service) NowDate() string {
	return s.now().Format("2006-01-02")
}

// ExportGardenZip streams a portable .zip backup of the entire garden (Markdown pages, vocabulary,
// config, registry, proposals, learning state.db, AGENTS.md, and plugins), skipping the rebuildable FTS5 index.db cache.
func (s *Service) ExportGardenZip(w io.Writer) error {
	s.mu.RLock()
	root := s.cfg.GardenDir
	s.mu.RUnlock()

	zw := zip.NewWriter(w)
	defer func() { _ = zw.Close() }()

	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		relSlash := filepath.ToSlash(rel)
		base := strings.ToLower(d.Name())
		// Skip rebuildable SQLite FTS5 cache and temporary files.
		if base == "index.db" || base == "index.db-shm" || base == "index.db-wal" || strings.HasSuffix(base, ".tmp") {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		hdr, err := zip.FileInfoHeader(info)
		if err != nil {
			return err
		}
		hdr.Name = relSlash
		hdr.Method = zip.Deflate

		entryWriter, err := zw.CreateHeader(hdr)
		if err != nil {
			return err
		}
		f, err := os.Open(path)
		if err != nil {
			return err
		}
		_, copyErr := io.Copy(entryWriter, f)
		_ = f.Close()
		return copyErr
	})
	if err != nil {
		return err
	}
	return zw.Close()
}
