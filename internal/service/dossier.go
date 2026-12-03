package service

import (
	"fmt"
	"slices"
	"strings"

	"github.com/x-name15/herbarium/internal/config"
	"github.com/x-name15/herbarium/internal/index"
	"github.com/x-name15/herbarium/internal/model"
)

func (s *Service) linkedNotesForSlugLocked(targetSlug string) []index.PageSummary {
	var results []index.PageSummary
	for _, pt := range []model.PageType{model.PageTypeNote, model.PageTypeRequestedNote} {
		pages, err := s.garden.ListPages(pt)
		if err != nil {
			continue
		}
		for _, p := range pages {
			if slices.Contains(p.LinkedProjects, targetSlug) ||
				slices.Contains(p.LinkedTechnologies, targetSlug) ||
				slices.Contains(p.LinkedConcepts, targetSlug) {
				results = append(results, index.PageSummary{
					Slug:       p.Slug,
					Type:       p.Type,
					Title:      p.Title,
					Tags:       p.Tags,
					Author:     p.Author,
					Review:     p.Review,
					ReviewedBy: p.ReviewedBy,
					TrustLabel: p.TrustLabel(),
					Updated:    p.Updated,
				})
			}
		}
	}
	return results
}

// ExportProjectDossier compiles a self-contained Markdown Pliego/Dossier for a project,
// combining its overview, usages, architectural decisions, and associated notes/diagrams.
func (s *Service) ExportProjectDossier(slug string) (string, string, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	proj, err := s.garden.ReadPage(model.PageTypeProject, model.NormalizeSlug(slug))
	if err != nil {
		return "", "", err
	}

	isES := s.cfg.UILanguage == config.LangSpanish
	filename := proj.Slug + "-dossier.md"
	if isES {
		filename = proj.Slug + "-pliego.md"
	}

	var b strings.Builder
	b.WriteString("# " + proj.Title + "\n\n")
	if isES {
		fmt.Fprintf(&b, "> **Pliego de Herbarium** · Exportado el %s\n\n", s.now().Format("2006-01-02"))
	} else {
		fmt.Fprintf(&b, "> **Herbarium Dossier** · Exported on %s\n\n", s.now().Format("2006-01-02"))
	}

	if proj.Repository != nil && proj.Repository.Remote != "" {
		if isES {
			fmt.Fprintf(&b, "- **Repositorio:** `%s`\n", proj.Repository.Remote)
		} else {
			fmt.Fprintf(&b, "- **Repository:** `%s`\n", proj.Repository.Remote)
		}
		if proj.Repository.Subpath != "" {
			fmt.Fprintf(&b, "- **Subpath:** `%s`\n", proj.Repository.Subpath)
		}
		b.WriteString("\n")
	}

	if strings.TrimSpace(proj.Body) != "" {
		b.WriteString(strings.TrimSpace(proj.Body) + "\n\n")
	}

	usageSummaries, _ := s.index.UsagesForProject(proj.Slug)
	if len(usageSummaries) > 0 {
		if isES {
			b.WriteString("---\n\n## Stack y Decisiones Técnicas\n\n")
		} else {
			b.WriteString("---\n\n## Stack & Technical Decisions\n\n")
		}
		for _, us := range usageSummaries {
			uPage, err := s.garden.ReadPage(model.PageTypeUsage, us.Slug)
			if err != nil {
				continue
			}
			fmt.Fprintf(&b, "### %s\n\n", uPage.Title)
			if strings.TrimSpace(uPage.Body) != "" {
				b.WriteString(strings.TrimSpace(uPage.Body) + "\n\n")
			}
			for _, d := range uPage.Decisions {
				if isES {
					fmt.Fprintf(&b, "- **Elegido:** %s (%s)\n", d.Chosen, d.Date)
					fmt.Fprintf(&b, "  - **Por qué:** %s\n", d.Why)
					if len(d.Alternatives) > 0 {
						fmt.Fprintf(&b, "  - **Alternativas descartadas:** %s\n", strings.Join(d.Alternatives, ", "))
					}
					if len(d.Commits) > 0 {
						b.WriteString("  - **Commits clave:**\n")
						for _, c := range d.Commits {
							fmt.Fprintf(&b, "    - `%s` — %s\n", c.SHA, c.Summary)
						}
					}
				} else {
					fmt.Fprintf(&b, "- **Chosen:** %s (%s)\n", d.Chosen, d.Date)
					fmt.Fprintf(&b, "  - **Why:** %s\n", d.Why)
					if len(d.Alternatives) > 0 {
						fmt.Fprintf(&b, "  - **Alternatives:** %s\n", strings.Join(d.Alternatives, ", "))
					}
					if len(d.Commits) > 0 {
						b.WriteString("  - **Key commits:**\n")
						for _, c := range d.Commits {
							fmt.Fprintf(&b, "    - `%s` — %s\n", c.SHA, c.Summary)
						}
					}
				}
			}
			b.WriteString("\n")
		}
	}

	linkedSummaries := s.linkedNotesForSlugLocked(proj.Slug)
	if len(linkedSummaries) > 0 {
		if isES {
			b.WriteString("---\n\n## Notas y Diagramas Asociados\n\n")
		} else {
			b.WriteString("---\n\n## Associated Notes & Diagrams\n\n")
		}
		for _, ns := range linkedSummaries {
			nPage, err := s.garden.ReadPage(ns.Type, ns.Slug)
			if err != nil {
				continue
			}
			fmt.Fprintf(&b, "### %s\n\n", nPage.Title)
			b.WriteString(strings.TrimSpace(nPage.Body) + "\n\n")
		}
	}

	if len(proj.Sources) > 0 {
		if isES {
			b.WriteString("---\n\n## Fuentes del Proyecto\n\n")
		} else {
			b.WriteString("---\n\n## Project Sources\n\n")
		}
		for _, src := range proj.Sources {
			if src.Ref != "" {
				fmt.Fprintf(&b, "- `%s`: `%s`\n", src.Kind, src.Ref)
			} else {
				fmt.Fprintf(&b, "- `%s`\n", src.Kind)
			}
		}
	}

	return filename, b.String(), nil
}
