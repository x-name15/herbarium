package service

import (
	"fmt"
	"slices"
	"strings"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/model"
)

// GraphNode represents one knowledge specimen in the interactive Relationship Map.
type GraphNode struct {
	Slug               string                   `json:"slug"`
	Title              string                   `json:"title"`
	Type               model.PageType           `json:"type"`
	Category           string                   `json:"category,omitempty"`
	TrustLabel         model.TrustLabel         `json:"trust_label"`
	UnderstandingLevel model.UnderstandingLevel `json:"understanding_level,omitempty"`
	NeedsStudy         bool                     `json:"needs_study"`
}

// GraphEdge represents a directed typed relation, project usage link, or note link in the Relationship Map.
type GraphEdge struct {
	ID            string `json:"id"`
	Source        string `json:"source"`
	Target        string `json:"target"`
	Kind          string `json:"kind"` // "relation" | "usage" | "note_link"
	Label         string `json:"label"`
	Reason        string `json:"reason"`
	DecisionCount int    `json:"decision_count,omitempty"`
}

// GraphPayload is the complete node/edge graph returned by GET /api/v1/graph.
type GraphPayload struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

// BuildGraph builds the interactive mycelium graph across the garden, optionally scoped to one project.
func (s *Service) BuildGraph(projectFilter string, includeNotes bool) (GraphPayload, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	pages, err := s.garden.ListPages("")
	if err != nil {
		return GraphPayload{}, err
	}
	states, err := s.state.List()
	if err != nil {
		return GraphPayload{}, err
	}
	stateMap := make(map[string]model.UnderstandingLevel, len(states))
	for _, st := range states {
		stateMap[st.Slug] = st.Level
	}

	filterSlug := ""
	if trimmed := strings.TrimSpace(projectFilter); trimmed != "" {
		if entry, ok, err := s.reg.Resolve(trimmed, ""); err == nil && ok {
			filterSlug = entry.ProjectSlug
		} else {
			filterSlug = model.NormalizeSlug(trimmed)
		}
	}

	pageBySlug := make(map[string]model.Page, len(pages))
	for _, p := range pages {
		pageBySlug[p.Slug] = p
	}

	// Determine allowed node slugs when filtered to a single project.
	allowedSlugs := make(map[string]bool)
	if filterSlug != "" {
		allowedSlugs[filterSlug] = true
		for _, p := range pages {
			if p.Type == model.PageTypeUsage && p.Project == filterSlug && p.Target != "" {
				allowedSlugs[p.Target] = true
			}
			for _, rel := range p.Relations {
				if p.Slug == filterSlug {
					allowedSlugs[rel.Target] = true
				}
				if rel.Target == filterSlug {
					allowedSlugs[p.Slug] = true
				}
			}
			if includeNotes && (p.Type == model.PageTypeNote || p.Type == model.PageTypeRequestedNote) {
				if slices.Contains(p.LinkedProjects, filterSlug) {
					allowedSlugs[p.Slug] = true
				}
			}
		}
	}

	isIncludedNode := func(p model.Page) bool {
		if p.Type == model.PageTypeUsage {
			return false // Usages are rendered as rich edges between project and target.
		}
		if !includeNotes && (p.Type == model.PageTypeNote || p.Type == model.PageTypeRequestedNote) {
			return false
		}
		if filterSlug != "" {
			return allowedSlugs[p.Slug]
		}
		return true
	}

	nodes := make([]GraphNode, 0, len(pages))
	includedSlugs := make(map[string]bool)
	for _, p := range pages {
		if !isIncludedNode(p) {
			continue
		}
		lvl := stateMap[p.Slug]
		if lvl == "" && (p.Type == model.PageTypeTechnology || p.Type == model.PageTypeConcept || (p.Type == model.PageTypeProject && s.cfg.ProjectLevelsEnabled)) {
			lvl = model.LevelNew
		}
		needsStudy := (p.Type == model.PageTypeTechnology || p.Type == model.PageTypeConcept) &&
			(lvl == model.LevelNew || lvl == model.LevelSeen)

		nodes = append(nodes, GraphNode{
			Slug:               p.Slug,
			Title:              p.Title,
			Type:               p.Type,
			Category:           p.Category,
			TrustLabel:         p.TrustLabel(),
			UnderstandingLevel: lvl,
			NeedsStudy:         needsStudy,
		})
		includedSlugs[p.Slug] = true
	}

	isES := s.cfg.UILanguage == config.LangSpanish
	edges := make([]GraphEdge, 0)
	seenEdge := make(map[string]bool)

	addEdge := func(e GraphEdge) {
		if !includedSlugs[e.Source] || !includedSlugs[e.Target] || e.Source == e.Target {
			return
		}
		if seenEdge[e.ID] {
			return
		}
		seenEdge[e.ID] = true
		edges = append(edges, e)
	}

	for _, p := range pages {
		// 1. Usage links (Project -> Technology/Concept)
		if p.Type == model.PageTypeUsage && p.Project != "" && p.Target != "" {
			label := "uses"
			if isES {
				label = "usa"
			}
			reason := strings.TrimSpace(p.Body)
			if len(p.Decisions) > 0 {
				latest := p.Decisions[len(p.Decisions)-1]
				if isES {
					reason = fmt.Sprintf("%s — %s", latest.Chosen, latest.Why)
				} else {
					reason = fmt.Sprintf("%s — %s", latest.Chosen, latest.Why)
				}
			}
			addEdge(GraphEdge{
				ID:            fmt.Sprintf("usage:%s->%s", p.Project, p.Target),
				Source:        p.Project,
				Target:        p.Target,
				Kind:          "usage",
				Label:         label,
				Reason:        reason,
				DecisionCount: len(p.Decisions),
			})
			continue
		}

		// 2. Directed typed relations
		for _, rel := range p.Relations {
			if _, ok := pageBySlug[rel.Target]; !ok {
				continue
			}
			addEdge(GraphEdge{
				ID:     fmt.Sprintf("rel:%s:%s->%s", rel.Type, p.Slug, rel.Target),
				Source: p.Slug,
				Target: rel.Target,
				Kind:   "relation",
				Label:  rel.Type,
				Reason: rel.Reason,
			})
		}

		// 3. Optional note links
		if includeNotes && (p.Type == model.PageTypeNote || p.Type == model.PageTypeRequestedNote) {
			noteLabel := "notes"
			noteReason := fmt.Sprintf("Note %q linked to this specimen.", p.Title)
			if isES {
				noteLabel = "nota"
				noteReason = fmt.Sprintf("Nota %q asociada a esta entrada.", p.Title)
			}
			for _, target := range append(append([]string{}, p.LinkedProjects...), append(p.LinkedTechnologies, p.LinkedConcepts...)...) {
				addEdge(GraphEdge{
					ID:     fmt.Sprintf("note:%s->%s", p.Slug, target),
					Source: p.Slug,
					Target: target,
					Kind:   "note_link",
					Label:  noteLabel,
					Reason: noteReason,
				})
			}
		}
	}

	return GraphPayload{Nodes: nodes, Edges: edges}, nil
}
