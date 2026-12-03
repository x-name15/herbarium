package service

import (
	"context"
	"strings"

	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/plugins"
)

// SetProjectLocalPath persists the optional local checkout directory on a Project page
// so local plugins can resolve {{project_path}} safely.
func (s *Service) SetProjectLocalPath(slug, localPath string) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	proj, err := s.garden.ReadPage(model.PageTypeProject, model.NormalizeSlug(slug))
	if err != nil {
		return model.Page{}, err
	}
	if proj.Repository == nil {
		proj.Repository = &model.RepositoryRef{}
	}
	proj.Repository.LocalPath = strings.TrimSpace(localPath)
	proj.Updated = s.now().Format("2006-01-02")

	if err := s.garden.WritePage(proj); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(proj); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("page_updated", proj.Slug)
	return proj, nil
}

// ListPlugins returns all local plugin manifests configured in .herbarium/plugins/.
func (s *Service) ListPlugins() ([]plugins.Record, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.plugins.List()
}

// SavePluginYAML validates and saves a plugin's YAML manifest.
func (s *Service) SavePluginYAML(id, rawYAML string) (plugins.Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, err := s.plugins.SaveYAML(id, rawYAML)
	if err != nil {
		return plugins.Record{}, err
	}
	s.emitEvent("plugin_updated", rec.ID)
	return rec, nil
}

// SetPluginEnabled enables or disables an existing local plugin.
func (s *Service) SetPluginEnabled(id string, enabled bool) (plugins.Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, err := s.plugins.SetEnabled(id, enabled)
	if err != nil {
		return plugins.Record{}, err
	}
	s.emitEvent("plugin_updated", rec.ID)
	return rec, nil
}

// DeletePlugin removes a local plugin directory.
func (s *Service) DeletePlugin(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.plugins.Delete(id); err != nil {
		return err
	}
	s.emitEvent("plugin_deleted", id)
	return nil
}

// RunPlugin executes an enabled local plugin after verifying confirmedHash against plugin.yaml.
// Runs outside Service.mu so long-running CLI tools never block garden reads/writes.
func (s *Service) RunPlugin(ctx context.Context, id, confirmedHash, projectSlug string) (plugins.RunResult, error) {
	s.mu.RLock()
	gardenDir := s.cfg.GardenDir
	var workDir string
	vars := map[string]string{
		"garden_dir": gardenDir,
	}
	if strings.TrimSpace(projectSlug) != "" {
		proj, err := s.garden.ReadPage(model.PageTypeProject, model.NormalizeSlug(projectSlug))
		if err != nil {
			s.mu.RUnlock()
			return plugins.RunResult{}, err
		}
		vars["project_slug"] = proj.Slug
		if proj.Repository != nil && strings.TrimSpace(proj.Repository.LocalPath) != "" {
			vars["project_path"] = strings.TrimSpace(proj.Repository.LocalPath)
			workDir = vars["project_path"]
		}
	}
	store := s.plugins
	s.mu.RUnlock()

	return store.Run(ctx, id, confirmedHash, vars, workDir)
}
