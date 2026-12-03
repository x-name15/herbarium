package service

import (
	"fmt"
	"strings"

	"github.com/x-name15/herbarium/internal/model"
)

// GardenHealthIssue represents a single diagnostic finding inside the garden.
type GardenHealthIssue struct {
	Slug    string         `json:"slug"`
	Title   string         `json:"title"`
	Type    model.PageType `json:"type"`
	Detail  string         `json:"detail,omitempty"`
}

// GardenHealthReport summarizes curation diagnostics for the local garden.
type GardenHealthReport struct {
	TotalPages     int                 `json:"total_pages"`
	OrphanPages    []GardenHealthIssue `json:"orphan_pages"`
	BrokenLinks    []GardenHealthIssue `json:"broken_links"`
	UnsourcedPages []GardenHealthIssue `json:"unsourced_pages"`
}

// BuildProjectAIContext generates a token-efficient XML/Markdown project briefing designed
// for pasting into external AI chats or coding agents that do not have Herbarium MCP attached.
func (s *Service) BuildProjectAIContext(slug string) (string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	proj, err := s.garden.ReadPage(model.PageTypeProject, model.NormalizeSlug(slug))
	if err != nil {
		return "", err
	}

	var b strings.Builder
	repoAttr := ""
	if proj.Repository != nil && proj.Repository.Remote != "" {
		repoAttr = fmt.Sprintf(` repo="%s"`, proj.Repository.Remote)
	}
	fmt.Fprintf(&b, "<project_context name=%q slug=%q%s>\n", proj.Title, proj.Slug, repoAttr)

	if strings.TrimSpace(proj.Body) != "" {
		b.WriteString("<overview>\n")
		b.WriteString(strings.TrimSpace(proj.Body) + "\n")
		b.WriteString("</overview>\n")
	}

	usageSummaries, _ := s.index.UsagesForProject(proj.Slug)
	if len(usageSummaries) > 0 {
		b.WriteString("<stack_and_decisions>\n")
		for _, us := range usageSummaries {
			uPage, err := s.garden.ReadPage(model.PageTypeUsage, us.Slug)
			if err != nil {
				continue
			}
			fmt.Fprintf(&b, "- %s (%s)\n", uPage.Target, uPage.Title)
			for _, d := range uPage.Decisions {
				fmt.Fprintf(&b, "  * [%s] %s — %s\n", d.Date, d.Chosen, d.Why)
				if len(d.Alternatives) > 0 {
					fmt.Fprintf(&b, "    alternatives: %s\n", strings.Join(d.Alternatives, "; "))
				}
				for _, c := range d.Commits {
					fmt.Fprintf(&b, "    commit %s: %s\n", c.SHA, c.Summary)
				}
			}
		}
		b.WriteString("</stack_and_decisions>\n")
	}

	linkedNotes := s.linkedNotesForSlugLocked(proj.Slug)
	if len(linkedNotes) > 0 {
		b.WriteString("<associated_notes>\n")
		for _, n := range linkedNotes {
			tagSuffix := ""
			if len(n.Tags) > 0 {
				tagSuffix = " [" + strings.Join(n.Tags, ", ") + "]"
			}
			fmt.Fprintf(&b, "- %s (%s)%s\n", n.Title, n.Slug, tagSuffix)
		}
		b.WriteString("</associated_notes>\n")
	}

	b.WriteString("</project_context>\n")
	return b.String(), nil
}

// CheckGardenHealth scans all pages in the garden and reports orphan technologies/concepts,
// broken cross-page links, and unsourced agent-authored entries.
func (s *Service) CheckGardenHealth() (GardenHealthReport, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	var pages []model.Page
	for _, pt := range []model.PageType{
		model.PageTypeProject,
		model.PageTypeTechnology,
		model.PageTypeConcept,
		model.PageTypeUsage,
		model.PageTypeRequestedNote,
		model.PageTypeNote,
	} {
		list, err := s.garden.ListPages(pt)
		if err != nil {
			return GardenHealthReport{}, err
		}
		pages = append(pages, list...)
	}

	report := GardenHealthReport{
		TotalPages:     len(pages),
		OrphanPages:    []GardenHealthIssue{},
		BrokenLinks:    []GardenHealthIssue{},
		UnsourcedPages: []GardenHealthIssue{},
	}

	existing := make(map[string]model.Page, len(pages))
	connected := make(map[string]bool, len(pages))
	for _, p := range pages {
		existing[p.Slug] = p
	}

	for _, p := range pages {
		if p.Type == model.PageTypeUsage {
			if p.Project != "" {
				connected[p.Project] = true
			}
			if p.Target != "" {
				connected[p.Target] = true
			}
		}
		for _, rel := range p.Relations {
			connected[p.Slug] = true
			connected[rel.Target] = true
			if _, ok := existing[rel.Target]; !ok {
				report.BrokenLinks = append(report.BrokenLinks, GardenHealthIssue{
					Slug:   p.Slug,
					Title:  p.Title,
					Type:   p.Type,
					Detail: fmt.Sprintf("relation %q -> missing %q", rel.Type, rel.Target),
				})
			}
		}
		checkLinked := func(kind string, slugs []string) {
			for _, target := range slugs {
				if _, ok := existing[target]; !ok {
					report.BrokenLinks = append(report.BrokenLinks, GardenHealthIssue{
						Slug:   p.Slug,
						Title:  p.Title,
						Type:   p.Type,
						Detail: fmt.Sprintf("%s -> missing %q", kind, target),
					})
				} else {
					connected[target] = true
				}
			}
		}
		checkLinked("project", p.LinkedProjects)
		checkLinked("technology", p.LinkedTechnologies)
		checkLinked("concept", p.LinkedConcepts)

		if p.TrustLabel() == model.TrustAgentNoSource {
			report.UnsourcedPages = append(report.UnsourcedPages, GardenHealthIssue{
				Slug:  p.Slug,
				Title: p.Title,
				Type:  p.Type,
			})
		}
	}

	for _, p := range pages {
		if (p.Type == model.PageTypeTechnology || p.Type == model.PageTypeConcept) && !connected[p.Slug] {
			report.OrphanPages = append(report.OrphanPages, GardenHealthIssue{
				Slug:  p.Slug,
				Title: p.Title,
				Type:  p.Type,
			})
		}
	}

	return report, nil
}
