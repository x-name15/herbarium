// Package service implements the unified Herbarium business rules shared by the HTTP API and MCP server.
package service

import (
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/index"
	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/plugins"
	"github.com/x-name15/herbarium/internal/registry"
	"github.com/x-name15/herbarium/internal/state"
	"github.com/x-name15/herbarium/internal/vocabulary"
)

// ActorKind distinguishes agent-originated writes from user-originated writes.
type ActorKind string

// Supported actors invoking the service layer.
const (
	ActorAgent ActorKind = "agent"
	ActorUser  ActorKind = "user"
)

// PageListItem combines an indexed page summary with its current understanding level.
type PageListItem struct {
	index.PageSummary
	UnderstandingLevel model.UnderstandingLevel `json:"understanding_level,omitempty"`
}

// PageDetail is the complete view of a single page returned to the UI and MCP clients.
type PageDetail struct {
	Page               model.Page               `json:"page"`
	TrustLabel         model.TrustLabel         `json:"trust_label"`
	UnderstandingLevel model.UnderstandingLevel `json:"understanding_level,omitempty"`
	Usages             []model.Page             `json:"usages,omitempty"`
	InverseRelations   []model.InverseRelation  `json:"inverse_relations,omitempty"`
	LinkedNotes        []index.PageSummary      `json:"linked_notes,omitempty"`
}

// ProjectContext is the isolated knowledge payload for one registered project.
type ProjectContext struct {
	Registered       bool                    `json:"registered"`
	UILanguage       config.UILanguage       `json:"ui_language"`
	Entry            *registry.Entry         `json:"entry,omitempty"`
	Project          *model.Page             `json:"project,omitempty"`
	Usages           []model.Page            `json:"usages,omitempty"`
	InverseRelations []model.InverseRelation `json:"inverse_relations,omitempty"`
	LinkedNotes      []index.PageSummary     `json:"linked_notes,omitempty"`
	Message          string                  `json:"message,omitempty"`
}

// RegisterProjectInput defines parameters for explicit project registration.
type RegisterProjectInput struct {
	Slug    string `json:"slug"`
	Title   string `json:"title"`
	Remote  string `json:"remote,omitempty"`
	Subpath string `json:"subpath,omitempty"`
	Summary string `json:"summary,omitempty"`
}

// CreatePageInput defines parameters for creating a knowledge page.
type CreatePageInput struct {
	Type               model.PageType       `json:"type" jsonschema:"Page type: project, technology, concept, usage, requested_note, or note."`
	Slug               string               `json:"slug,omitempty" jsonschema:"Optional canonical kebab-case slug; derived from title if omitted."`
	Title              string               `json:"title" jsonschema:"Human-readable page title."`
	Category           string               `json:"category,omitempty" jsonschema:"Optional technology category: language, framework, database, devops, library, tool, protocol, cloud, or other."`
	Tags               []string             `json:"tags,omitempty" jsonschema:"Optional free-form tags for user notes."`
	Aliases            []string             `json:"aliases,omitempty" jsonschema:"Optional alternative names or abbreviations for deduplication and search."`
	Body               string               `json:"body" jsonschema:"Concise Markdown content for the page."`
	Sources            []model.Source       `json:"sources" jsonschema:"Mandatory list of evidence sources backing this page."`
	Project            string               `json:"project,omitempty" jsonschema:"Required for usage pages: canonical project slug."`
	Target             string               `json:"target,omitempty" jsonschema:"Required for usage pages: canonical technology or concept slug."`
	Repository         *model.RepositoryRef `json:"repository,omitempty" jsonschema:"Optional Git repository metadata for project pages."`
	LinkedProjects     []string             `json:"linked_projects,omitempty" jsonschema:"Optional linked project slugs for notes."`
	LinkedTechnologies []string             `json:"linked_technologies,omitempty" jsonschema:"Optional linked technology slugs for notes."`
	LinkedConcepts     []string             `json:"linked_concepts,omitempty" jsonschema:"Optional linked concept slugs for notes."`
}

// UpdatePageInput defines parameters for updating an existing knowledge page.
type UpdatePageInput struct {
	Slug               string         `json:"slug"`
	Title              string         `json:"title,omitempty"`
	Category           string         `json:"category,omitempty" jsonschema:"Optional technology category: language, framework, database, devops, library, tool, protocol, cloud, or other."`
	Tags               []string       `json:"tags,omitempty"`
	Aliases            []string       `json:"aliases,omitempty"`
	Body               string         `json:"body,omitempty"`
	Sources            []model.Source `json:"sources,omitempty"`
	LinkedProjects     []string       `json:"linked_projects,omitempty"`
	LinkedTechnologies []string       `json:"linked_technologies,omitempty"`
	LinkedConcepts     []string       `json:"linked_concepts,omitempty"`
}

// ProposeRelationInput defines parameters for proposing a new relation vocabulary type.
type ProposeRelationInput struct {
	Name         string `json:"name"`
	Meaning      string `json:"meaning"`
	InverseLabel string `json:"inverse_label"`
	Example      string `json:"example"`
	SourceSlug   string `json:"source_slug,omitempty"`
	TargetSlug   string `json:"target_slug,omitempty"`
	Reason       string `json:"reason,omitempty"`
}

// RecordDecisionInput defines parameters for recording a technical decision on a project usage link.
type RecordDecisionInput struct {
	Project      string            `json:"project"`
	Subpath      string            `json:"subpath,omitempty"`
	Target       string            `json:"target"`
	Chosen       string            `json:"chosen"`
	Why          string            `json:"why"`
	Alternatives []string          `json:"alternatives,omitempty"`
	Ticket       string            `json:"ticket,omitempty"`
	Sources      []model.Source    `json:"sources"`
	Commits      []model.CommitRef `json:"commits,omitempty" jsonschema:"Optional important Git commits nested under this decision."`
	UsageBody    string            `json:"usage_body,omitempty"`
}

// CreateRequestedNoteInput defines parameters for creating a requested note page.
type CreateRequestedNoteInput struct {
	Title              string         `json:"title"`
	Slug               string         `json:"slug,omitempty"`
	Body               string         `json:"body"`
	Sources            []model.Source `json:"sources"`
	LinkedProjects     []string       `json:"linked_projects,omitempty"`
	LinkedTechnologies []string       `json:"linked_technologies,omitempty"`
	LinkedConcepts     []string       `json:"linked_concepts,omitempty"`
}

// Service orchestrates all Herbarium stores under a single set of domain invariants.
type Service struct {
	mu        sync.RWMutex
	cfg       config.Config
	garden    *garden.Store
	vocab     *vocabulary.Store
	reg       *registry.Store
	state      *state.Store
	index      *index.Store
	plugins    *plugins.Store
	now        func() time.Time
	eventsMu   sync.Mutex
	eventSubs  map[chan GardenEvent]struct{}
	webhooks   []config.WebhookConfig
	vaultTitle string
}

// Open initializes all garden stores, rebuilds the derived FTS5 index, and returns a ready Service.
func Open(cfg config.Config) (*Service, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}

	gStore := garden.NewStore(cfg.GardenDir)
	if err := gStore.EnsureDirs(); err != nil {
		return nil, err
	}
	if err := config.EnsureDefault(cfg); err != nil {
		return nil, err
	}

	vStore := vocabulary.NewStore(cfg.GardenDir)
	if err := vStore.EnsureDefault(); err != nil {
		return nil, err
	}

	rStore := registry.NewStore(cfg.GardenDir)

	statePath := filepath.Join(cfg.GardenDir, ".herbarium", "state.db")
	stStore, err := state.Open(statePath)
	if err != nil {
		return nil, err
	}

	indexPath := filepath.Join(cfg.GardenDir, ".herbarium", "index.db")
	idxStore, err := index.Open(indexPath)
	if err != nil {
		_ = stStore.Close()
		return nil, err
	}

	svc := &Service{
		cfg:        cfg,
		garden:     gStore,
		vocab:      vStore,
		reg:        rStore,
		state:      stStore,
		index:      idxStore,
		plugins:    plugins.NewStore(cfg.GardenDir),
		now:        func() time.Time { return time.Now().UTC() },
		eventSubs:  make(map[chan GardenEvent]struct{}),
		webhooks:   append([]config.WebhookConfig(nil), cfg.Webhooks...),
		vaultTitle: cfg.VaultTitle,
	}

	if _, err := svc.RebuildIndex(); err != nil {
		_ = svc.Close()
		return nil, err
	}
	return svc, nil
}

// Close releases SQLite database handles.
func (s *Service) Close() error {
	var firstErr error
	if s.index != nil {
		if err := s.index.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if s.state != nil {
		if err := s.state.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

// Config returns the active service configuration.
func (s *Service) Config() config.Config {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg
}

// Settings returns the current user-configurable settings.
func (s *Service) Settings() config.UserSettings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg.UserSettings
}

// UpdateSettings validates and persists user-configurable settings to .herbarium/config.yaml.
func (s *Service) UpdateSettings(settings config.UserSettings) (config.UserSettings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if err := settings.Validate(); err != nil {
		return config.UserSettings{}, err
	}
	updated := s.cfg
	updated.UserSettings = settings
	if err := config.Save(updated); err != nil {
		return config.UserSettings{}, err
	}
	s.cfg = updated
	s.syncEventConfig(s.cfg.VaultTitle, s.cfg.Webhooks)
	return s.cfg.UserSettings, nil
}

// RebuildIndex repopulates index.db from Markdown files and syncs existing project pages into registry.json.
func (s *Service) RebuildIndex() (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	pages, err := s.garden.ListPages("")
	if err != nil {
		return 0, err
	}
	if err := s.index.Rebuild(pages); err != nil {
		return 0, err
	}
	for _, p := range pages {
		if p.Type == model.PageTypeProject {
			remote := ""
			subpath := ""
			if p.Repository != nil {
				remote = p.Repository.Remote
				subpath = p.Repository.Subpath
			}
			_, _ = s.reg.Register(p.Slug, remote, subpath, s.now().Format(time.RFC3339))
		}
	}
	return len(pages), nil
}

// ListProjects returns all explicitly registered projects.
func (s *Service) ListProjects() ([]registry.Entry, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.reg.List()
}

// RegisterProject explicitly registers a Git repository (or local repo) and ensures its project page exists.
func (s *Service) RegisterProject(req RegisterProjectInput) (registry.Entry, model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	slug := req.Slug
	if strings.TrimSpace(slug) == "" {
		slug = model.NormalizeSlug(req.Title)
	} else {
		slug = model.NormalizeSlug(slug)
	}
	if err := model.ValidateSlug(model.PageTypeProject, slug); err != nil {
		return registry.Entry{}, model.Page{}, err
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = slug
	}

	entry, err := s.reg.Register(slug, req.Remote, req.Subpath, s.now().Format(time.RFC3339))
	if err != nil {
		return registry.Entry{}, model.Page{}, err
	}

	existing, err := s.garden.ReadPage(model.PageTypeProject, slug)
	if err == nil {
		return entry, existing, nil
	}

	today := s.now().Format("2006-01-02")
	summary := strings.TrimSpace(req.Summary)
	if summary == "" {
		if s.cfg.UILanguage == config.LangSpanish {
			summary = fmt.Sprintf("Proyecto %s registrado en Herbarium.", title)
		} else {
			summary = fmt.Sprintf("Project %s registered in Herbarium.", title)
		}
	}
	page := model.Page{
		Type:       model.PageTypeProject,
		Slug:       slug,
		Title:      title,
		Author:     model.AuthorUser,
		Review:     model.ReviewReviewed,
		ReviewedBy: "user",
		Sources:    []model.Source{{Kind: model.SourceUser}},
		Created:    today,
		Updated:    today,
		Repository: &model.RepositoryRef{
			Remote:  entry.Remote,
			Subpath: entry.Subpath,
			LocalID: entry.LocalID,
		},
		Body: "## Summary\n\n" + summary,
	}
	if err := s.garden.WritePage(page); err != nil {
		return registry.Entry{}, model.Page{}, err
	}
	if err := s.index.UpsertPage(page); err != nil {
		return registry.Entry{}, model.Page{}, err
	}
	return entry, page, nil
}

// GetProjectContext returns isolated knowledge for one registered project, never guessing from other projects.
func (s *Service) GetProjectContext(projectRef, subpath string) (ProjectContext, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if strings.TrimSpace(projectRef) == "" {
		return ProjectContext{}, model.NewDomainError("project_required", model.ErrProjectIsolation, "project identifier or normalized remote URL is required")
	}

	entry, ok, err := s.reg.Resolve(projectRef, subpath)
	if err != nil {
		return ProjectContext{}, err
	}
	if !ok {
		return ProjectContext{
			Registered: false,
			UILanguage: s.cfg.UILanguage,
			Message:    "Project is not registered in this garden yet. Nothing known about it.",
		}, nil
	}

	projPage, err := s.garden.ReadPage(model.PageTypeProject, entry.ProjectSlug)
	if err != nil {
		return ProjectContext{
			Registered: true,
			UILanguage: s.cfg.UILanguage,
			Entry:      &entry,
			Message:    "Project is registered but has no documented pages yet.",
		}, nil
	}

	usageSummaries, err := s.index.UsagesForProject(entry.ProjectSlug)
	if err != nil {
		return ProjectContext{}, err
	}
	usages := make([]model.Page, 0, len(usageSummaries))
	for _, us := range usageSummaries {
		if uPage, err := s.garden.ReadPage(model.PageTypeUsage, us.Slug); err == nil {
			usages = append(usages, uPage)
		}
	}

	vocab, err := s.vocab.Load()
	if err != nil {
		return ProjectContext{}, err
	}
	inv, err := s.index.InverseRelations(entry.ProjectSlug, vocab)
	if err != nil {
		return ProjectContext{}, err
	}

	return ProjectContext{
		Registered:       true,
		UILanguage:       s.cfg.UILanguage,
		Entry:            &entry,
		Project:          &projPage,
		Usages:           usages,
		InverseRelations: inv,
		LinkedNotes:      s.linkedNotesForSlugLocked(entry.ProjectSlug),
	}, nil
}

// ListPages lists indexed pages optionally filtered by type, enriched with understanding levels.
func (s *Service) ListPages(filterType model.PageType) ([]PageListItem, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	summaries, err := s.index.ListPages(filterType)
	if err != nil {
		return nil, err
	}
	states, err := s.state.List()
	if err != nil {
		return nil, err
	}
	stateMap := make(map[string]model.UnderstandingLevel, len(states))
	for _, st := range states {
		stateMap[st.Slug] = st.Level
	}

	items := make([]PageListItem, 0, len(summaries))
	for _, sum := range summaries {
		item := PageListItem{PageSummary: sum}
		if lvl, ok := stateMap[sum.Slug]; ok {
			item.UnderstandingLevel = lvl
		} else if sum.Type == model.PageTypeTechnology || sum.Type == model.PageTypeConcept || (sum.Type == model.PageTypeProject && s.cfg.ProjectLevelsEnabled) {
			item.UnderstandingLevel = model.LevelNew
		}
		items = append(items, item)
	}
	return items, nil
}

// GetPage retrieves a complete page view including trust label, understanding level, usages, and inverse relations.
func (s *Service) GetPage(slug string) (PageDetail, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	page, err := s.garden.FindPageBySlug(slug)
	if err != nil {
		return PageDetail{}, err
	}

	var lvl model.UnderstandingLevel
	if st, ok, err := s.state.Get(page.Slug); err == nil && ok {
		lvl = st.Level
	} else if page.Type == model.PageTypeTechnology || page.Type == model.PageTypeConcept || (page.Type == model.PageTypeProject && s.cfg.ProjectLevelsEnabled) {
		lvl = model.LevelNew
	}

	var usageSummaries []index.PageSummary
	switch page.Type {
	case model.PageTypeProject:
		usageSummaries, err = s.index.UsagesForProject(page.Slug)
	case model.PageTypeTechnology, model.PageTypeConcept:
		usageSummaries, err = s.index.UsagesForTarget(page.Slug)
	}
	if err != nil {
		return PageDetail{}, err
	}
	usages := make([]model.Page, 0, len(usageSummaries))
	for _, us := range usageSummaries {
		if uPage, err := s.garden.ReadPage(model.PageTypeUsage, us.Slug); err == nil {
			usages = append(usages, uPage)
		}
	}

	vocab, err := s.vocab.Load()
	if err != nil {
		return PageDetail{}, err
	}
	inv, err := s.index.InverseRelations(page.Slug, vocab)
	if err != nil {
		return PageDetail{}, err
	}

	return PageDetail{
		Page:               page,
		TrustLabel:         page.TrustLabel(),
		UnderstandingLevel: lvl,
		Usages:             usages,
		InverseRelations:   inv,
		LinkedNotes:        s.linkedNotesForSlugLocked(page.Slug),
	}, nil
}

// SearchPages searches indexed pages by text, title, or alias, labeling results from other projects as precedent when currentProject is provided.
func (s *Service) SearchPages(query string, filterType model.PageType, currentProject string, limit int) ([]index.SearchResult, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if limit <= 0 {
		limit = s.cfg.DefaultSearchLimit
	}
	results, err := s.index.Search(query, filterType, limit)
	if err != nil {
		return nil, err
	}

	currentSlug := ""
	if trimmed := strings.TrimSpace(currentProject); trimmed != "" {
		if entry, ok, err := s.reg.Resolve(trimmed, ""); err == nil && ok {
			currentSlug = entry.ProjectSlug
		} else {
			currentSlug = model.NormalizeSlug(trimmed)
		}
	}
	if currentSlug == "" {
		return results, nil
	}

	for i := range results {
		switch results[i].Type {
		case model.PageTypeProject:
			if results[i].Slug != currentSlug {
				results[i].Precedent = true
				results[i].PrecedentNote = fmt.Sprintf("Precedent from project %q; not a fact about %q.", results[i].Slug, currentSlug)
			}
		case model.PageTypeUsage:
			if results[i].ProjectSlug != "" && results[i].ProjectSlug != currentSlug {
				results[i].Precedent = true
				results[i].PrecedentNote = fmt.Sprintf("Precedent from project %q; not a fact about %q.", results[i].ProjectSlug, currentSlug)
			}
		}
	}
	return results, nil
}

// CheckPages performs a cheap batched existence check for candidate names or aliases.
func (s *Service) CheckPages(names []string) (map[string]index.PageMatch, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.index.CheckNames(names)
}

// CreatePage creates a new page while enforcing attribution, sources, slug/alias uniqueness, and usage link rules.
func (s *Service) CreatePage(actor ActorKind, req CreatePageInput) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !req.Type.Valid() {
		return model.Page{}, model.NewDomainError("invalid_page_type", model.ErrValidation, fmt.Sprintf("unknown page type %q", req.Type))
	}
	if strings.TrimSpace(req.Title) == "" {
		return model.Page{}, model.NewDomainError("invalid_title", model.ErrValidation, "title is required")
	}
	if actor == ActorUser && req.Type == model.PageTypeNote && len(req.Sources) == 0 {
		req.Sources = []model.Source{{Kind: model.SourceUser}}
	}
	if err := model.ValidateSources(req.Sources); err != nil {
		return model.Page{}, err
	}

	slug := strings.TrimSpace(req.Slug)
	if req.Type == model.PageTypeUsage {
		projSlug := model.NormalizeSlug(req.Project)
		targetSlug := model.NormalizeSlug(req.Target)
		if projSlug == "" || targetSlug == "" {
			return model.Page{}, model.NewDomainError("invalid_usage", model.ErrValidation, "usage page requires project and target slugs")
		}
		if _, err := s.garden.ReadPage(model.PageTypeProject, projSlug); err != nil {
			return model.Page{}, model.NewDomainError("project_not_found", model.ErrProjectIsolation, fmt.Sprintf("project %q does not exist", projSlug))
		}
		targetPage, err := s.garden.FindPageBySlug(targetSlug)
		if err != nil {
			return model.Page{}, model.NewDomainError("target_not_found", model.ErrNotFound, fmt.Sprintf("target %q does not exist", targetSlug))
		}
		if targetPage.Type != model.PageTypeTechnology && targetPage.Type != model.PageTypeConcept {
			return model.Page{}, model.NewDomainError("invalid_usage_target", model.ErrValidation, "usage target must be a technology or concept")
		}
		slug = model.UsageSlug(projSlug, targetSlug)
		req.Project = projSlug
		req.Target = targetSlug
	} else {
		if slug == "" {
			slug = model.NormalizeSlug(req.Title)
		} else {
			slug = model.NormalizeSlug(slug)
		}
	}

	if err := model.ValidateSlug(req.Type, slug); err != nil {
		return model.Page{}, err
	}

	cleanAliases := normalizeAliases(req.Aliases, slug)
	conflictKind, existingSlug, err := s.index.FindConflict(slug, cleanAliases, "")
	if err != nil {
		return model.Page{}, err
	}
	if conflictKind == "slug" {
		return model.Page{}, model.NewDomainError("duplicate_slug", model.ErrDuplicateSlug, fmt.Sprintf("slug %q already exists", existingSlug))
	}
	if conflictKind == "alias" {
		return model.Page{}, model.NewDomainError("duplicate_alias", model.ErrDuplicateAlias, fmt.Sprintf("slug or alias collides with existing page %q", existingSlug))
	}

	today := s.now().Format("2006-01-02")
	author := model.AuthorUser
	review := model.ReviewReviewed
	reviewedBy := "user"
	if actor == ActorAgent {
		author = model.AuthorAgent
		review = model.ReviewUnreviewed
		reviewedBy = ""
	}

	page := model.Page{
		Type:               req.Type,
		Slug:               slug,
		Title:              strings.TrimSpace(req.Title),
		Category:           model.NormalizeSlug(req.Category),
		Tags:               normalizeSlugList(req.Tags),
		Aliases:            cleanAliases,
		Author:             author,
		Review:             review,
		ReviewedBy:         reviewedBy,
		Sources:            req.Sources,
		Created:            today,
		Updated:            today,
		Project:            req.Project,
		Target:             req.Target,
		Repository:         req.Repository,
		LinkedProjects:     normalizeSlugList(req.LinkedProjects),
		LinkedTechnologies: normalizeSlugList(req.LinkedTechnologies),
		LinkedConcepts:     normalizeSlugList(req.LinkedConcepts),
		Body:               strings.TrimSpace(req.Body),
	}

	if page.Type == model.PageTypeProject {
		remote := ""
		subpath := ""
		if page.Repository != nil {
			remote = page.Repository.Remote
			subpath = page.Repository.Subpath
		}
		entry, err := s.reg.Register(page.Slug, remote, subpath, s.now().Format(time.RFC3339))
		if err != nil {
			return model.Page{}, err
		}
		page.Repository = &model.RepositoryRef{
			Remote:  entry.Remote,
			Subpath: entry.Subpath,
			LocalID: entry.LocalID,
		}
	}

	if err := s.garden.WritePage(page); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(page); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("page_created", page.Slug)
	return page, nil
}

// UpdatePage modifies an existing page while preserving attribution rules and source validation.
func (s *Service) UpdatePage(actor ActorKind, req UpdatePageInput) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if actor == ActorAgent || len(req.Sources) > 0 {
		if err := model.ValidateSources(req.Sources); err != nil {
			return model.Page{}, err
		}
	}
	page, err := s.garden.FindPageBySlug(req.Slug)
	if err != nil {
		return model.Page{}, err
	}

	if strings.TrimSpace(req.Title) != "" {
		page.Title = strings.TrimSpace(req.Title)
	}
	if strings.TrimSpace(req.Category) != "" {
		page.Category = model.NormalizeSlug(req.Category)
	}
	if req.Tags != nil {
		page.Tags = normalizeSlugList(req.Tags)
	}
	if req.Aliases != nil {
		cleanAliases := normalizeAliases(req.Aliases, page.Slug)
		conflictKind, existingSlug, err := s.index.FindConflict(page.Slug, cleanAliases, page.Slug)
		if err != nil {
			return model.Page{}, err
		}
		if conflictKind != "" {
			return model.Page{}, model.NewDomainError("duplicate_alias", model.ErrDuplicateAlias, fmt.Sprintf("alias collides with existing page %q", existingSlug))
		}
		page.Aliases = cleanAliases
	}
	if req.LinkedProjects != nil {
		page.LinkedProjects = normalizeSlugList(req.LinkedProjects)
	}
	if req.LinkedTechnologies != nil {
		page.LinkedTechnologies = normalizeSlugList(req.LinkedTechnologies)
	}
	if req.LinkedConcepts != nil {
		page.LinkedConcepts = normalizeSlugList(req.LinkedConcepts)
	}
	if strings.TrimSpace(req.Body) != "" {
		page.Body = strings.TrimSpace(req.Body)
	}
	if len(req.Sources) > 0 {
		page.Sources = mergeSources(page.Sources, req.Sources)
	}
	page.Updated = s.now().Format("2006-01-02")

	if actor == ActorAgent {
		page.Author = model.AuthorAgent
		page.Review = model.ReviewUnreviewed
		page.ReviewedBy = ""
	} else {
		page.Review = model.ReviewReviewed
		page.ReviewedBy = "user"
	}

	if err := s.garden.WritePage(page); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(page); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("page_updated", page.Slug)
	return page, nil
}

// DeletePage removes a page's Markdown file and derived index entries, emitting a live page_deleted event.
func (s *Service) DeletePage(slug string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	page, err := s.garden.FindPageBySlug(slug)
	if err != nil {
		return err
	}
	if err := s.garden.DeletePage(page.Type, page.Slug); err != nil {
		return err
	}
	if err := s.index.DeletePage(page.Slug); err != nil {
		return err
	}
	s.emitEvent("page_deleted", page.Slug)
	return nil
}

// MarkReviewed marks a page as reviewed by the user or a named verification agent.
func (s *Service) MarkReviewed(slug, reviewedBy string) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	page, err := s.garden.FindPageBySlug(slug)
	if err != nil {
		return model.Page{}, err
	}
	reviewer := strings.TrimSpace(reviewedBy)
	if reviewer == "" {
		reviewer = "user"
	}
	if reviewer != "user" && !strings.HasPrefix(reviewer, "agent:") {
		return model.Page{}, model.NewDomainError("invalid_reviewer", model.ErrValidation, "reviewed_by must be 'user' or 'agent:<name>'")
	}

	page.Review = model.ReviewReviewed
	page.ReviewedBy = reviewer
	page.Updated = s.now().Format("2006-01-02")

	if err := s.garden.WritePage(page); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(page); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("page_reviewed", page.Slug)
	return page, nil
}

// LinkPages adds a directed typed relation from sourceSlug to targetSlug after vocabulary and rule checks.
func (s *Service) LinkPages(sourceSlug, targetSlug, relType, reason string) (model.Relation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.linkPagesLocked(sourceSlug, targetSlug, relType, reason)
}

func (s *Service) linkPagesLocked(sourceSlug, targetSlug, relType, reason string) (model.Relation, error) {
	if strings.TrimSpace(reason) == "" {
		return model.Relation{}, model.NewDomainError("missing_reason", model.ErrValidation, "every relation requires a reason")
	}
	def, ok, err := s.vocab.LookupType(relType)
	if err != nil {
		return model.Relation{}, err
	}
	if !ok {
		return model.Relation{}, model.NewDomainError("invalid_relation_type", model.ErrInvalidRelationType, fmt.Sprintf("relation type %q is not in vocabulary/relations.yaml; propose it via propose_relation_type", relType))
	}

	source, err := s.garden.FindPageBySlug(sourceSlug)
	if err != nil {
		return model.Relation{}, err
	}
	target, err := s.garden.FindPageBySlug(targetSlug)
	if err != nil {
		return model.Relation{}, err
	}
	if source.Slug == target.Slug {
		return model.Relation{}, model.NewDomainError("self_relation", model.ErrValidation, "a page cannot link to itself")
	}
	if source.Type == model.PageTypeProject && (target.Type == model.PageTypeTechnology || target.Type == model.PageTypeConcept) {
		return model.Relation{}, model.NewDomainError("use_usage_link", model.ErrValidation, "a project link to a technology or concept must be a usage page, not a relation")
	}

	rel := model.Relation{
		Type:   def.Name,
		Target: target.Slug,
		Reason: strings.TrimSpace(reason),
	}
	for i, existing := range source.Relations {
		if existing.Type == rel.Type && existing.Target == rel.Target {
			source.Relations[i].Reason = rel.Reason
			source.Updated = s.now().Format("2006-01-02")
			if err := s.garden.WritePage(source); err != nil {
				return model.Relation{}, err
			}
			if err := s.index.UpsertPage(source); err != nil {
				return model.Relation{}, err
			}
			return rel, nil
		}
	}

	source.Relations = append(source.Relations, rel)
	source.Updated = s.now().Format("2006-01-02")
	if err := s.garden.WritePage(source); err != nil {
		return model.Relation{}, err
	}
	if err := s.index.UpsertPage(source); err != nil {
		return model.Relation{}, err
	}
	s.emitEvent("relation_linked", source.Slug)
	return rel, nil
}

// ListVocabulary returns all approved relation types.
func (s *Service) ListVocabulary() (model.Vocabulary, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.vocab.Load()
}

// ListProposals returns all relation type proposals.
func (s *Service) ListProposals() ([]model.RelationProposal, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.vocab.ListProposals()
}

// ProposeRelationType records a pending relation type proposal for user approval.
func (s *Service) ProposeRelationType(req ProposeRelationInput) (model.RelationProposal, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	prop, err := s.vocab.AddProposal(model.RelationProposal{
		Name:         req.Name,
		Meaning:      req.Meaning,
		InverseLabel: req.InverseLabel,
		Example:      req.Example,
		SourceSlug:   req.SourceSlug,
		TargetSlug:   req.TargetSlug,
		Reason:       req.Reason,
		CreatedAt:    s.now().Format(time.RFC3339),
	})
	if err != nil {
		return model.RelationProposal{}, err
	}
	s.emitEvent("proposal_created", prop.ID)
	return prop, nil
}

// ApproveProposal approves a pending proposal, updates vocabulary/relations.yaml, and materializes any pending relation.
func (s *Service) ApproveProposal(id string) (model.RelationProposal, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	prop, err := s.vocab.ApproveProposal(id, s.now().Format(time.RFC3339))
	if err != nil {
		return model.RelationProposal{}, err
	}
	if prop.SourceSlug != "" && prop.TargetSlug != "" && prop.Reason != "" {
		_, _ = s.linkPagesLocked(prop.SourceSlug, prop.TargetSlug, prop.Name, prop.Reason)
	}
	s.emitEvent("proposal_approved", prop.ID)
	return prop, nil
}

// RejectProposal marks a pending relation type proposal as rejected.
func (s *Service) RejectProposal(id string) (model.RelationProposal, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	prop, err := s.vocab.RejectProposal(id, s.now().Format(time.RFC3339))
	if err != nil {
		return model.RelationProposal{}, err
	}
	s.emitEvent("proposal_rejected", prop.ID)
	return prop, nil
}

// RecordDecision appends a technical decision to a project's usage page, creating the usage page if needed.
func (s *Service) RecordDecision(actor ActorKind, req RecordDecisionInput) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	entry, ok, err := s.reg.Resolve(req.Project, req.Subpath)
	if err != nil {
		return model.Page{}, err
	}
	if !ok {
		return model.Page{}, model.NewDomainError("project_not_registered", model.ErrProjectIsolation, fmt.Sprintf("project %q is not registered", req.Project))
	}

	projPage, err := s.garden.ReadPage(model.PageTypeProject, entry.ProjectSlug)
	if err != nil {
		return model.Page{}, err
	}

	targetSlug := model.NormalizeSlug(req.Target)
	targetPage, err := s.garden.FindPageBySlug(targetSlug)
	if err != nil {
		return model.Page{}, model.NewDomainError("target_not_found", model.ErrNotFound, fmt.Sprintf("target %q does not exist; create the technology or concept page first", req.Target))
	}
	if targetPage.Type != model.PageTypeTechnology && targetPage.Type != model.PageTypeConcept {
		return model.Page{}, model.NewDomainError("invalid_usage_target", model.ErrValidation, "decisions can only be recorded on technology or concept usages")
	}

	today := s.now().Format("2006-01-02")
	cleanCommits := normalizeCommits(req.Commits, today)
	decision := model.Decision{
		Chosen:       strings.TrimSpace(req.Chosen),
		Why:          strings.TrimSpace(req.Why),
		Alternatives: req.Alternatives,
		Ticket:       strings.TrimSpace(req.Ticket),
		Date:         today,
		Sources:      req.Sources,
		Commits:      cleanCommits,
	}
	if err := decision.Validate(); err != nil {
		return model.Page{}, err
	}

	usageSlug := model.UsageSlug(projPage.Slug, targetPage.Slug)
	usagePage, err := s.garden.ReadPage(model.PageTypeUsage, usageSlug)
	if err != nil {
		author := model.AuthorUser
		review := model.ReviewReviewed
		reviewedBy := "user"
		if actor == ActorAgent {
			author = model.AuthorAgent
			review = model.ReviewUnreviewed
			reviewedBy = ""
		}
		body := strings.TrimSpace(req.UsageBody)
		usageTitle := fmt.Sprintf("%s uses %s", projPage.Title, targetPage.Title)
		if s.cfg.UILanguage == config.LangSpanish {
			usageTitle = fmt.Sprintf("%s usa %s", projPage.Title, targetPage.Title)
			if body == "" {
				body = fmt.Sprintf("Cómo %s usa %s.", projPage.Title, targetPage.Title)
			}
		} else if body == "" {
			body = fmt.Sprintf("How %s uses %s.", projPage.Title, targetPage.Title)
		}
		usagePage = model.Page{
			Type:       model.PageTypeUsage,
			Slug:       usageSlug,
			Title:      usageTitle,
			Author:     author,
			Review:     review,
			ReviewedBy: reviewedBy,
			Sources:    req.Sources,
			Created:    today,
			Updated:    today,
			Project:    projPage.Slug,
			Target:     targetPage.Slug,
			Body:       body,
		}
	} else {
		usagePage.Sources = mergeSources(usagePage.Sources, req.Sources)
		usagePage.Updated = today
		if strings.TrimSpace(req.UsageBody) != "" {
			usagePage.Body = strings.TrimSpace(req.UsageBody)
		}
		if actor == ActorAgent {
			usagePage.Review = model.ReviewUnreviewed
			usagePage.ReviewedBy = ""
		}
	}

	mergedIntoExisting := false
	for i := range usagePage.Decisions {
		if strings.EqualFold(strings.TrimSpace(usagePage.Decisions[i].Chosen), decision.Chosen) && len(decision.Commits) > 0 {
			usagePage.Decisions[i].Commits = mergeCommits(usagePage.Decisions[i].Commits, decision.Commits)
			usagePage.Decisions[i].Sources = mergeSources(usagePage.Decisions[i].Sources, decision.Sources)
			mergedIntoExisting = true
			break
		}
	}
	if !mergedIntoExisting {
		usagePage.Decisions = append(usagePage.Decisions, decision)
	}
	if err := s.garden.WritePage(usagePage); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(usagePage); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("decision_recorded", usagePage.Slug)
	return usagePage, nil
}

// AttachDecisionCommit appends an important Git commit reference under an existing decision on a usage page.
func (s *Service) AttachDecisionCommit(usageSlug string, decisionIdx int, commit model.CommitRef) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	usagePage, err := s.garden.ReadPage(model.PageTypeUsage, strings.TrimSpace(usageSlug))
	if err != nil {
		return model.Page{}, err
	}
	if decisionIdx < 0 || decisionIdx >= len(usagePage.Decisions) {
		return model.Page{}, model.NewDomainError("invalid_decision_index", model.ErrValidation, "decision index out of range")
	}
	today := s.now().Format("2006-01-02")
	cleaned := normalizeCommits([]model.CommitRef{commit}, today)
	if len(cleaned) == 0 {
		return model.Page{}, model.NewDomainError("invalid_commit", model.ErrValidation, "commit sha and summary are required")
	}

	usagePage.Decisions[decisionIdx].Commits = mergeCommits(usagePage.Decisions[decisionIdx].Commits, cleaned)
	usagePage.Updated = today
	if err := s.garden.WritePage(usagePage); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(usagePage); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("decision_recorded", usagePage.Slug)
	return usagePage, nil
}

func normalizeCommits(commits []model.CommitRef, defaultDate string) []model.CommitRef {
	var out []model.CommitRef
	seen := make(map[string]struct{}, len(commits))
	for _, c := range commits {
		sha := strings.TrimSpace(c.SHA)
		summary := strings.TrimSpace(c.Summary)
		if sha == "" || summary == "" {
			continue
		}
		key := strings.ToLower(sha)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		date := strings.TrimSpace(c.Date)
		if date == "" {
			date = defaultDate
		}
		out = append(out, model.CommitRef{
			SHA:     sha,
			Summary: summary,
			Date:    date,
		})
	}
	return out
}

func mergeCommits(existing, incoming []model.CommitRef) []model.CommitRef {
	out := append([]model.CommitRef(nil), existing...)
	seen := make(map[string]struct{}, len(existing))
	for _, c := range existing {
		seen[strings.ToLower(strings.TrimSpace(c.SHA))] = struct{}{}
	}
	for _, c := range incoming {
		key := strings.ToLower(strings.TrimSpace(c.SHA))
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, c)
	}
	return out
}

// CreateRequestedNote creates a requested note page (optionally containing Mermaid or PlantUML blocks).
func (s *Service) CreateRequestedNote(actor ActorKind, req CreateRequestedNoteInput) (model.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if strings.TrimSpace(req.Title) == "" {
		return model.Page{}, model.NewDomainError("invalid_title", model.ErrValidation, "title is required")
	}
	if strings.TrimSpace(req.Body) == "" {
		return model.Page{}, model.NewDomainError("invalid_body", model.ErrValidation, "body is required")
	}
	if err := model.ValidateSources(req.Sources); err != nil {
		return model.Page{}, err
	}

	slug := strings.TrimSpace(req.Slug)
	if slug == "" {
		slug = model.NormalizeSlug(req.Title)
	} else {
		slug = model.NormalizeSlug(slug)
	}
	if err := model.ValidateSlug(model.PageTypeRequestedNote, slug); err != nil {
		return model.Page{}, err
	}

	conflictKind, existingSlug, err := s.index.FindConflict(slug, nil, "")
	if err != nil {
		return model.Page{}, err
	}
	if conflictKind != "" {
		return model.Page{}, model.NewDomainError("duplicate_slug", model.ErrDuplicateSlug, fmt.Sprintf("slug %q already exists", existingSlug))
	}

	today := s.now().Format("2006-01-02")
	author := model.AuthorUser
	review := model.ReviewReviewed
	reviewedBy := "user"
	if actor == ActorAgent {
		author = model.AuthorAgent
		review = model.ReviewUnreviewed
		reviewedBy = ""
	}

	page := model.Page{
		Type:               model.PageTypeRequestedNote,
		Slug:               slug,
		Title:              strings.TrimSpace(req.Title),
		Author:             author,
		Review:             review,
		ReviewedBy:         reviewedBy,
		Sources:            req.Sources,
		Created:            today,
		Updated:            today,
		LinkedProjects:     normalizeSlugList(req.LinkedProjects),
		LinkedTechnologies: normalizeSlugList(req.LinkedTechnologies),
		LinkedConcepts:     normalizeSlugList(req.LinkedConcepts),
		Body:               strings.TrimSpace(req.Body),
	}

	if err := s.garden.WritePage(page); err != nil {
		return model.Page{}, err
	}
	if err := s.index.UpsertPage(page); err != nil {
		return model.Page{}, err
	}
	s.emitEvent("requested_note_created", page.Slug)
	return page, nil
}

// SetUnderstandingLevel updates the user's learning state for a page in state.db.
func (s *Service) SetUnderstandingLevel(slug string, level model.UnderstandingLevel) (model.LearningState, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	page, err := s.garden.FindPageBySlug(slug)
	if err != nil {
		return model.LearningState{}, err
	}
	if page.Type == model.PageTypeProject && !s.cfg.ProjectLevelsEnabled {
		return model.LearningState{}, model.NewDomainError("project_levels_disabled", model.ErrValidation, "understanding levels for projects are disabled in config")
	}
	if page.Type != model.PageTypeTechnology && page.Type != model.PageTypeConcept && page.Type != model.PageTypeProject {
		return model.LearningState{}, model.NewDomainError("unsupported_level_target", model.ErrValidation, fmt.Sprintf("understanding levels do not apply to %s pages", page.Type))
	}
	st, err := s.state.Set(page.Slug, level, s.now().Format(time.RFC3339))
	if err != nil {
		return model.LearningState{}, err
	}
	s.emitEvent("understanding_updated", page.Slug)
	return st, nil
}

// ExportLearningState returns a portable JSON snapshot of state.db.
func (s *Service) ExportLearningState() (model.StateExport, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.ExportJSON(s.now().Format(time.RFC3339))
}

func normalizeAliases(aliases []string, ownSlug string) []string {
	seen := map[string]struct{}{ownSlug: {}}
	out := make([]string, 0, len(aliases))
	for _, a := range aliases {
		norm := model.NormalizeSlug(a)
		if norm == "" {
			continue
		}
		if _, dup := seen[norm]; dup {
			continue
		}
		seen[norm] = struct{}{}
		out = append(out, norm)
	}
	return out
}

func normalizeSlugList(items []string) []string {
	seen := make(map[string]struct{}, len(items))
	out := make([]string, 0, len(items))
	for _, item := range items {
		norm := model.NormalizeSlug(item)
		if norm == "" {
			continue
		}
		if _, dup := seen[norm]; dup {
			continue
		}
		seen[norm] = struct{}{}
		out = append(out, norm)
	}
	return out
}

func mergeSources(existing, added []model.Source) []model.Source {
	seen := make(map[string]struct{}, len(existing)+len(added))
	out := make([]model.Source, 0, len(existing)+len(added))
	for _, src := range append(existing, added...) {
		key := string(src.Kind) + "|" + strings.TrimSpace(src.Ref)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, src)
	}
	return out
}
