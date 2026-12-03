// Package api exposes the local HTTP JSON API consumed by Herbarium's web interface.
package api

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"

	"github.com/x-name15/herbarium/internal/agents"
	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
	"github.com/x-name15/herbarium/internal/service"
	"github.com/x-name15/herbarium/internal/version"
)

// NewHandler constructs an http.Handler serving /api/v1/* endpoints backed by svc without a session token.
func NewHandler(svc *service.Service) http.Handler {
	return NewHandlerWithToken(svc, "")
}

// NewHandlerWithToken constructs an http.Handler serving /api/v1/* endpoints protected by
// local Host/Origin validation and an optional ephemeral X-Herbarium-Token for Desktop mode.
func NewHandlerWithToken(svc *service.Service, apiToken string) http.Handler {
	mux := http.NewServeMux()
	h := &handler{svc: svc}

	mux.HandleFunc("GET /api/v1/health", h.health)
	mux.HandleFunc("GET /api/v1/health/garden", h.gardenHealth)
	mux.HandleFunc("GET /api/v1/events", h.streamEvents)
	mux.HandleFunc("GET /api/v1/agents/instructions", h.agentInstructions)
	mux.HandleFunc("PUT /api/v1/agents/instructions", h.saveAgentInstructions)
	mux.HandleFunc("DELETE /api/v1/agents/instructions", h.resetAgentInstructions)
	mux.HandleFunc("GET /api/v1/agents/skill", h.agentSkill)
	mux.HandleFunc("POST /api/v1/agents/skill/install", h.installAgentSkill)
	mux.HandleFunc("POST /api/v1/webhooks/test", h.testWebhook)
	mux.HandleFunc("GET /api/v1/settings", h.getSettings)
	mux.HandleFunc("PUT /api/v1/settings", h.updateSettings)
	mux.HandleFunc("GET /api/v1/pages", h.listPages)
	mux.HandleFunc("POST /api/v1/pages", h.createPage)
	mux.HandleFunc("POST /api/v1/requested-notes", h.createRequestedNote)
	mux.HandleFunc("GET /api/v1/pages/{slug}", h.getPage)
	mux.HandleFunc("PATCH /api/v1/pages/{slug}", h.updatePage)
	mux.HandleFunc("DELETE /api/v1/pages/{slug}", h.deletePage)
	mux.HandleFunc("POST /api/v1/pages/{slug}/review", h.reviewPage)
	mux.HandleFunc("POST /api/v1/relations", h.linkPages)
	mux.HandleFunc("POST /api/v1/decisions", h.recordDecision)
	mux.HandleFunc("POST /api/v1/usages/{slug}/decisions/{index}/commits", h.attachDecisionCommit)

	mux.HandleFunc("GET /api/v1/projects", h.listProjects)
	mux.HandleFunc("POST /api/v1/projects/register", h.registerProject)
	mux.HandleFunc("GET /api/v1/projects/{slug}/context", h.getProjectContext)
	mux.HandleFunc("GET /api/v1/projects/{slug}/dossier", h.exportProjectDossier)
	mux.HandleFunc("GET /api/v1/projects/{slug}/ai-context", h.projectAIContext)
	mux.HandleFunc("PATCH /api/v1/projects/{slug}/local-path", h.setProjectLocalPath)

	mux.HandleFunc("GET /api/v1/garden/backup", h.exportGardenBackup)

	mux.HandleFunc("GET /api/v1/plugins", h.listPlugins)
	mux.HandleFunc("PUT /api/v1/plugins/{id}", h.savePluginYAML)
	mux.HandleFunc("PATCH /api/v1/plugins/{id}/enabled", h.setPluginEnabled)
	mux.HandleFunc("DELETE /api/v1/plugins/{id}", h.deletePlugin)
	mux.HandleFunc("POST /api/v1/plugins/{id}/run", h.runPlugin)

	mux.HandleFunc("GET /api/v1/search", h.searchPages)
	mux.HandleFunc("GET /api/v1/graph", h.getGraph)

	mux.HandleFunc("GET /api/v1/vocabulary", h.listVocabulary)
	mux.HandleFunc("GET /api/v1/vocabulary/proposals", h.listProposals)
	mux.HandleFunc("POST /api/v1/vocabulary/proposals/{id}/approve", h.approveProposal)
	mux.HandleFunc("POST /api/v1/vocabulary/proposals/{id}/reject", h.rejectProposal)

	mux.HandleFunc("PUT /api/v1/state/{slug}/level", h.setUnderstandingLevel)
	mux.HandleFunc("GET /api/v1/state/export", h.exportState)

	mux.HandleFunc("POST /api/v1/index/rebuild", h.rebuildIndex)

	return withLocalSecurity(mux, apiToken)
}

type handler struct {
	svc *service.Service
}

func (h *handler) health(w http.ResponseWriter, _ *http.Request) {
	cfg := h.svc.Config()
	writeJSON(w, http.StatusOK, map[string]any{
		"status":                 "ok",
		"version":                version.Version,
		"garden_dir":             cfg.GardenDir,
		"listen_addr":            cfg.ListenAddr,
		"vault_title":            cfg.VaultTitle,
		"ui_language":            cfg.UILanguage,
		"theme":                  cfg.Theme,
		"verification_mode":      cfg.VerificationMode,
		"project_levels_enabled": cfg.ProjectLevelsEnabled,
	})
}

func (h *handler) streamEvents(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	_, _ = fmt.Fprint(w, ": connected\n\n")
	flusher.Flush()

	ch, unsubscribe := h.svc.SubscribeEvents()
	defer unsubscribe()

	for {
		select {
		case <-r.Context().Done():
			return
		case ev, open := <-ch:
			if !open {
				return
			}
			payload, err := json.Marshal(ev)
			if err != nil {
				continue
			}
			_, _ = fmt.Fprintf(w, "event: garden_changed\ndata: %s\n\n", payload)
			flusher.Flush()
		}
	}
}

func (h *handler) agentInstructions(w http.ResponseWriter, _ *http.Request) {
	instructions, customized, err := h.svc.AgentInstructions()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"instructions": instructions,
		"customized":   customized,
	})
}

func (h *handler) saveAgentInstructions(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Instructions string `json:"instructions"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	if err := h.svc.SaveAgentInstructions(body.Instructions); err != nil {
		writeError(w, err)
		return
	}
	instructions, customized, err := h.svc.AgentInstructions()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"instructions": instructions,
		"customized":   customized,
	})
}

func (h *handler) resetAgentInstructions(w http.ResponseWriter, _ *http.Request) {
	instructions, err := h.svc.ResetAgentInstructions()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"instructions": instructions,
		"customized":   false,
	})
}

func (h *handler) agentSkill(w http.ResponseWriter, _ *http.Request) {
	targets, err := agents.SkillTargets()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"skill":   agents.Skill(),
		"targets": targets,
	})
}

func (h *handler) installAgentSkill(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Target string `json:"target"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	installed, err := agents.InstallSkill(body.Target)
	if err != nil {
		writeError(w, model.NewDomainError("invalid_skill_target", model.ErrValidation, err.Error()))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"target":         installed.ID,
		"label":          installed.Label,
		"installed_path": installed.Path,
	})
}

func (h *handler) testWebhook(w http.ResponseWriter, r *http.Request) {
	var body struct {
		URL string `json:"url"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	statusCode, err := h.svc.TestWebhook(body.URL)
	if err != nil {
		writeError(w, model.NewDomainError("webhook_test_failed", model.ErrValidation, err.Error()))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          statusCode >= 200 && statusCode < 300,
		"status_code": statusCode,
	})
}

func (h *handler) createRequestedNote(w http.ResponseWriter, r *http.Request) {
	var req service.CreateRequestedNoteInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	if len(req.Sources) == 0 {
		req.Sources = []model.Source{{Kind: model.SourceUser}}
	}
	page, err := h.svc.CreateRequestedNote(service.ActorUser, req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, page)
}

func (h *handler) getSettings(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, h.svc.Settings())
}

func (h *handler) updateSettings(w http.ResponseWriter, r *http.Request) {
	var req config.UserSettings
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	updated, err := h.svc.UpdateSettings(req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (h *handler) listPages(w http.ResponseWriter, r *http.Request) {
	filterType := model.PageType(strings.TrimSpace(r.URL.Query().Get("type")))
	if filterType != "" && !filterType.Valid() {
		writeError(w, model.NewDomainError("invalid_page_type", model.ErrValidation, "unknown page type filter"))
		return
	}
	items, err := h.svc.ListPages(filterType)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"pages": items})
}

func (h *handler) getPage(w http.ResponseWriter, r *http.Request) {
	detail, err := h.svc.GetPage(r.PathValue("slug"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

func (h *handler) createPage(w http.ResponseWriter, r *http.Request) {
	var req service.CreatePageInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	page, err := h.svc.CreatePage(service.ActorUser, req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, page)
}

func (h *handler) updatePage(w http.ResponseWriter, r *http.Request) {
	var req service.UpdatePageInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	req.Slug = r.PathValue("slug")
	page, err := h.svc.UpdatePage(service.ActorUser, req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (h *handler) deletePage(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if err := h.svc.DeletePage(slug); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"deleted": true,
		"slug":    slug,
	})
}

func (h *handler) reviewPage(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ReviewedBy string `json:"reviewed_by"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	page, err := h.svc.MarkReviewed(r.PathValue("slug"), body.ReviewedBy)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"page":        page,
		"trust_label": page.TrustLabel(),
	})
}

func (h *handler) linkPages(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SourceSlug string `json:"source_slug"`
		TargetSlug string `json:"target_slug"`
		Type       string `json:"type"`
		Reason     string `json:"reason"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	rel, err := h.svc.LinkPages(body.SourceSlug, body.TargetSlug, body.Type, body.Reason)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, rel)
}

func (h *handler) recordDecision(w http.ResponseWriter, r *http.Request) {
	var req service.RecordDecisionInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	usage, err := h.svc.RecordDecision(service.ActorUser, req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, usage)
}

func (h *handler) listProjects(w http.ResponseWriter, _ *http.Request) {
	entries, err := h.svc.ListProjects()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"projects": entries})
}

func (h *handler) registerProject(w http.ResponseWriter, r *http.Request) {
	var req service.RegisterProjectInput
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	entry, page, err := h.svc.RegisterProject(req)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"entry": entry,
		"page":  page,
	})
}

func (h *handler) getProjectContext(w http.ResponseWriter, r *http.Request) {
	ctx, err := h.svc.GetProjectContext(r.PathValue("slug"), r.URL.Query().Get("subpath"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ctx)
}

func (h *handler) exportProjectDossier(w http.ResponseWriter, r *http.Request) {
	filename, markdown, err := h.svc.ExportProjectDossier(r.PathValue("slug"))
	if err != nil {
		writeError(w, err)
		return
	}
	w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(markdown))
}

func (h *handler) searchPages(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	filterType := model.PageType(strings.TrimSpace(r.URL.Query().Get("type")))
	currentProject := strings.TrimSpace(r.URL.Query().Get("current_project"))
	limit := 0
	if rawLimit := strings.TrimSpace(r.URL.Query().Get("limit")); rawLimit != "" {
		if parsed, err := strconv.Atoi(rawLimit); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	results, err := h.svc.SearchPages(q, filterType, currentProject, limit)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"results": results})
}

func (h *handler) getGraph(w http.ResponseWriter, r *http.Request) {
	project := strings.TrimSpace(r.URL.Query().Get("project"))
	includeNotes := r.URL.Query().Get("include_notes") == "true"
	graph, err := h.svc.BuildGraph(project, includeNotes)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, graph)
}

func (h *handler) listVocabulary(w http.ResponseWriter, _ *http.Request) {
	vocab, err := h.svc.ListVocabulary()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, vocab)
}

func (h *handler) listProposals(w http.ResponseWriter, _ *http.Request) {
	proposals, err := h.svc.ListProposals()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"proposals": proposals})
}

func (h *handler) approveProposal(w http.ResponseWriter, r *http.Request) {
	prop, err := h.svc.ApproveProposal(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, prop)
}

func (h *handler) rejectProposal(w http.ResponseWriter, r *http.Request) {
	prop, err := h.svc.RejectProposal(r.PathValue("id"))
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, prop)
}

func (h *handler) setUnderstandingLevel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Level model.UnderstandingLevel `json:"level"`
	}
	if err := decodeJSON(r, &body); err != nil {
		writeError(w, err)
		return
	}
	st, err := h.svc.SetUnderstandingLevel(r.PathValue("slug"), body.Level)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (h *handler) exportState(w http.ResponseWriter, _ *http.Request) {
	snapshot, err := h.svc.ExportLearningState()
	if err != nil {
		writeError(w, err)
		return
	}
	w.Header().Set("Content-Disposition", `attachment; filename="herbarium-learning-state.json"`)
	writeJSON(w, http.StatusOK, snapshot)
}

func (h *handler) rebuildIndex(w http.ResponseWriter, _ *http.Request) {
	count, err := h.svc.RebuildIndex()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"indexed_pages": count})
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		return model.NewDomainError("invalid_json", model.ErrInvalidInput, "invalid JSON request body")
	}
	return nil
}

func (h *handler) gardenHealth(w http.ResponseWriter, _ *http.Request) {
	report, err := h.svc.CheckGardenHealth()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, report)
}

func (h *handler) projectAIContext(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	content, err := h.svc.BuildProjectAIContext(slug)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"slug":    slug,
		"context": content,
	})
}

func (h *handler) attachDecisionCommit(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	idx, err := strconv.Atoi(r.PathValue("index"))
	if err != nil {
		writeError(w, model.NewDomainError("invalid_decision_index", model.ErrValidation, "decision index must be an integer"))
		return
	}
	var commit model.CommitRef
	if err := decodeJSON(r, &commit); err != nil {
		writeError(w, err)
		return
	}
	page, err := h.svc.AttachDecisionCommit(slug, idx, commit)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (h *handler) setProjectLocalPath(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	var req struct {
		LocalPath string `json:"local_path"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	page, err := h.svc.SetProjectLocalPath(slug, req.LocalPath)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (h *handler) exportGardenBackup(w http.ResponseWriter, _ *http.Request) {
	filename := fmt.Sprintf("herbarium-backup-%s.zip", h.svc.NowDate())
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", filename))
	if err := h.svc.ExportGardenZip(w); err != nil {
		writeError(w, err)
	}
}

func (h *handler) listPlugins(w http.ResponseWriter, _ *http.Request) {
	items, err := h.svc.ListPlugins()
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plugins": items})
}

func (h *handler) savePluginYAML(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var req struct {
		RawYAML string `json:"raw_yaml"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	rec, err := h.svc.SavePluginYAML(id, req.RawYAML)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rec)
}

func (h *handler) setPluginEnabled(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var req struct {
		Enabled bool `json:"enabled"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	rec, err := h.svc.SetPluginEnabled(id, req.Enabled)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rec)
}

func (h *handler) deletePlugin(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if err := h.svc.DeletePlugin(id); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"deleted": id})
}

func (h *handler) runPlugin(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var req struct {
		ConfirmedHash string `json:"confirmed_hash"`
		ProjectSlug   string `json:"project_slug"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, err)
		return
	}
	res, err := h.svc.RunPlugin(r.Context(), id, req.ConfirmedHash, req.ProjectSlug)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, err error) {
	status := http.StatusInternalServerError
	code := "internal_error"
	msg := err.Error()

	var domErr *model.DomainError
	if errors.As(err, &domErr) {
		code = domErr.Code
		msg = domErr.Message
	}

	switch {
	case errors.Is(err, model.ErrNotFound):
		status = http.StatusNotFound
	case errors.Is(err, model.ErrDuplicateSlug), errors.Is(err, model.ErrDuplicateAlias):
		status = http.StatusConflict
	case errors.Is(err, model.ErrMissingSources), errors.Is(err, model.ErrInvalidRelationType):
		status = http.StatusUnprocessableEntity
	case errors.Is(err, model.ErrProjectIsolation):
		status = http.StatusForbidden
	case errors.Is(err, model.ErrInvalidInput), errors.Is(err, model.ErrValidation):
		status = http.StatusBadRequest
	}

	writeJSON(w, status, map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": msg,
		},
	})
}

func isAllowedLocalHost(hostHeader string) bool {
	if hostHeader == "" {
		return true
	}
	host := hostHeader
	if h, _, err := net.SplitHostPort(hostHeader); err == nil {
		host = h
	}
	host = strings.ToLower(strings.Trim(host, "[]"))
	return host == "127.0.0.1" || host == "localhost" || host == "::1" || host == "wails.localhost"
}

// WithLocalHostCheck rejects non-loopback Host headers to defend against DNS rebinding attacks.
func WithLocalHostCheck(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isAllowedLocalHost(r.Host) {
			http.Error(w, "forbidden host", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func isAllowedLocalOrigin(origin string) bool {
	if origin == "" {
		return false
	}
	return strings.HasPrefix(origin, "http://localhost:") ||
		strings.HasPrefix(origin, "http://127.0.0.1:") ||
		origin == "http://localhost" ||
		origin == "http://127.0.0.1" ||
		origin == "http://wails.localhost" ||
		origin == "https://wails.localhost" ||
		origin == "wails://wails.localhost" ||
		strings.HasPrefix(origin, "http://wails.localhost:") ||
		strings.HasPrefix(origin, "https://wails.localhost:") ||
		strings.HasPrefix(origin, "wails://wails.localhost:")
}

func isMutatingMethod(method string) bool {
	switch method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	default:
		return false
	}
}

func withLocalSecurity(next http.Handler, apiToken string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !isAllowedLocalHost(r.Host) {
			http.Error(w, "forbidden host", http.StatusForbidden)
			return
		}

		origin := r.Header.Get("Origin")
		if origin != "" {
			if !isAllowedLocalOrigin(origin) {
				if isMutatingMethod(r.Method) || r.Method == http.MethodOptions || strings.HasPrefix(r.URL.Path, "/api/v1/plugins") {
					http.Error(w, "forbidden origin", http.StatusForbidden)
					return
				}
			} else {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Herbarium-Token")
			}
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		if apiToken != "" {
			needsToken := isMutatingMethod(r.Method) ||
				strings.HasPrefix(r.URL.Path, "/api/v1/plugins") ||
				r.URL.Path == "/api/v1/garden/backup"
			if needsToken {
				provided := r.Header.Get("X-Herbarium-Token")
				if provided == "" && r.Method == http.MethodGet {
					provided = r.URL.Query().Get("token")
				}
				if subtle.ConstantTimeCompare([]byte(provided), []byte(apiToken)) != 1 {
					writeJSON(w, http.StatusUnauthorized, map[string]any{
						"error": map[string]string{
							"code":    "unauthorized",
							"message": "missing or invalid X-Herbarium-Token",
						},
					})
					return
				}
			}
		}

		next.ServeHTTP(w, r)
	})
}
