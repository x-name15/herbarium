package model

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

// PageType identifies the workspace category of a Herbarium page.
type PageType string

// Supported Herbarium page types.
const (
	PageTypeProject       PageType = "project"
	PageTypeTechnology    PageType = "technology"
	PageTypeConcept       PageType = "concept"
	PageTypeUsage         PageType = "usage"
	PageTypeRequestedNote PageType = "requested_note"
	PageTypeNote          PageType = "note"
)

// Valid reports whether the page type is a recognized Herbarium type.
func (t PageType) Valid() bool {
	switch t {
	case PageTypeProject, PageTypeTechnology, PageTypeConcept, PageTypeUsage, PageTypeRequestedNote, PageTypeNote:
		return true
	default:
		return false
	}
}

// DirName returns the garden subdirectory where pages of this type are stored.
func (t PageType) DirName() (string, error) {
	switch t {
	case PageTypeProject:
		return "projects", nil
	case PageTypeTechnology:
		return "technologies", nil
	case PageTypeConcept:
		return "concepts", nil
	case PageTypeUsage:
		return "usages", nil
	case PageTypeRequestedNote:
		return "requested-notes", nil
	case PageTypeNote:
		return "notes", nil
	default:
		return "", NewDomainError("invalid_page_type", ErrValidation, fmt.Sprintf("unknown page type %q", t))
	}
}

// Author identifies whether a page was authored by an agent or the user.
type Author string

// Supported page authors.
const (
	AuthorAgent Author = "agent"
	AuthorUser  Author = "user"
)

// Valid reports whether the author value is recognized.
func (a Author) Valid() bool {
	return a == AuthorAgent || a == AuthorUser
}

// ReviewStatus tracks whether a page has been verified.
type ReviewStatus string

// Supported review states.
const (
	ReviewUnreviewed ReviewStatus = "unreviewed"
	ReviewReviewed   ReviewStatus = "reviewed"
)

// Valid reports whether the review status is recognized.
func (r ReviewStatus) Valid() bool {
	return r == ReviewUnreviewed || r == ReviewReviewed
}

// TrustLabel is the user-facing trust indicator derived from authorship, review state, and sources.
type TrustLabel string

// Derived trust labels displayed in the interface and API responses.
const (
	TrustAgentSourced    TrustLabel = "Agent, sourced"
	TrustAgentNoSource   TrustLabel = "Agent, no source"
	TrustReviewedByUser  TrustLabel = "Reviewed by you"
	TrustReviewedByAgent TrustLabel = "Reviewed by agent"
)

// SourceKind classifies where a claim comes from.
type SourceKind string

// Supported evidence source kinds.
const (
	SourceRepo           SourceKind = "repo"
	SourceDocs           SourceKind = "docs"
	SourceWeb            SourceKind = "web"
	SourceAgentKnowledge SourceKind = "agent_knowledge"
	SourceUser           SourceKind = "user"
)

// Valid reports whether the source kind is recognized.
func (k SourceKind) Valid() bool {
	switch k {
	case SourceRepo, SourceDocs, SourceWeb, SourceAgentKnowledge, SourceUser:
		return true
	default:
		return false
	}
}

// Source records the provenance of a technical claim.
type Source struct {
	Kind SourceKind `yaml:"kind" json:"kind" jsonschema:"Evidence source kind: repo, docs, web, agent_knowledge, or user."`
	Ref  string     `yaml:"ref,omitempty" json:"ref,omitempty" jsonschema:"Source reference (file path with optional @commit for repo, URL for docs/web); optional for agent_knowledge and user."`
}

// Validate checks that a source has a valid kind and required reference format.
func (s Source) Validate() error {
	if !s.Kind.Valid() {
		return NewDomainError("invalid_source_kind", ErrValidation, fmt.Sprintf("unknown source kind %q", s.Kind))
	}
	ref := strings.TrimSpace(s.Ref)
	switch s.Kind {
	case SourceRepo:
		if ref == "" {
			return NewDomainError("invalid_source_ref", ErrValidation, "repo source requires a file path reference")
		}
	case SourceDocs, SourceWeb:
		parsed, err := url.ParseRequestURI(ref)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return NewDomainError("invalid_source_ref", ErrValidation, fmt.Sprintf("%s source requires a valid http(s) URL", s.Kind))
		}
	case SourceAgentKnowledge, SourceUser:
		if ref != "" {
			return NewDomainError("invalid_source_ref", ErrValidation, fmt.Sprintf("%s source must not include a ref", s.Kind))
		}
	}
	return nil
}

// ValidateSources ensures at least one valid source is present.
func ValidateSources(sources []Source) error {
	if len(sources) == 0 {
		return NewDomainError("missing_sources", ErrMissingSources, "at least one source is required")
	}
	for i, src := range sources {
		if err := src.Validate(); err != nil {
			return NewDomainError("invalid_source", ErrValidation, fmt.Sprintf("source[%d]: %v", i, err))
		}
	}
	return nil
}

// DeriveTrustLabel computes the UI trust label from frontmatter metadata.
func DeriveTrustLabel(author Author, review ReviewStatus, reviewedBy string, sources []Source) TrustLabel {
	if review == ReviewReviewed {
		if strings.HasPrefix(reviewedBy, "agent:") {
			return TrustReviewedByAgent
		}
		return TrustReviewedByUser
	}
	for _, src := range sources {
		if src.Kind == SourceRepo || src.Kind == SourceDocs || src.Kind == SourceWeb || src.Kind == SourceUser {
			return TrustAgentSourced
		}
	}
	if author == AuthorUser {
		return TrustReviewedByUser
	}
	return TrustAgentNoSource
}

// Relation represents a directed, typed link between two pages with an explicit reason.
type Relation struct {
	Type   string `yaml:"type" json:"type"`
	Target string `yaml:"target" json:"target"`
	Reason string `yaml:"reason" json:"reason"`
}

// Validate checks that a relation has non-empty type, target, and reason.
func (r Relation) Validate() error {
	if strings.TrimSpace(r.Type) == "" {
		return NewDomainError("invalid_relation", ErrValidation, "relation type is required")
	}
	if strings.TrimSpace(r.Target) == "" {
		return NewDomainError("invalid_relation", ErrValidation, "relation target is required")
	}
	if strings.TrimSpace(r.Reason) == "" {
		return NewDomainError("invalid_relation", ErrValidation, "relation reason is required")
	}
	return nil
}

// InverseRelation represents an incoming directed relation rendered on the target page.
type InverseRelation struct {
	Type         string `json:"type"`
	InverseLabel string `json:"inverse_label"`
	SourceSlug   string `json:"source_slug"`
	SourceTitle  string `json:"source_title"`
	Reason       string `json:"reason"`
}

// RepositoryRef identifies a project's Git repository, optional monorepo subpath, and optional local checkout directory.
type RepositoryRef struct {
	Remote    string `yaml:"remote,omitempty" json:"remote,omitempty"`
	Subpath   string `yaml:"subpath,omitempty" json:"subpath,omitempty"`
	LocalID   string `yaml:"local_id,omitempty" json:"local_id,omitempty"`
	LocalPath string `yaml:"local_path,omitempty" json:"local_path,omitempty"`
}

// CommitRef references an important Git commit that materialized or refined a decision.
type CommitRef struct {
	SHA     string `yaml:"sha" json:"sha" jsonschema:"Git commit SHA (short or full, e.g. 45783a1)."`
	Summary string `yaml:"summary" json:"summary" jsonschema:"One-line summary of what this commit changed or delivered."`
	Date    string `yaml:"date,omitempty" json:"date,omitempty" jsonschema:"Optional commit date (YYYY-MM-DD)."`
}

// Decision records a technical choice on a project's usage link.
type Decision struct {
	Chosen       string      `yaml:"chosen" json:"chosen"`
	Why          string      `yaml:"why" json:"why"`
	Alternatives []string    `yaml:"alternatives,omitempty" json:"alternatives,omitempty"`
	Ticket       string      `yaml:"ticket,omitempty" json:"ticket,omitempty"`
	Date         string      `yaml:"date" json:"date"`
	Sources      []Source    `yaml:"sources" json:"sources"`
	Commits      []CommitRef `yaml:"commits,omitempty" json:"commits,omitempty"`
}

// Validate checks required decision fields and sources.
func (d Decision) Validate() error {
	if strings.TrimSpace(d.Chosen) == "" {
		return NewDomainError("invalid_decision", ErrValidation, "decision chosen is required")
	}
	if strings.TrimSpace(d.Why) == "" {
		return NewDomainError("invalid_decision", ErrValidation, "decision why is required")
	}
	if strings.TrimSpace(d.Date) == "" {
		return NewDomainError("invalid_decision", ErrValidation, "decision date is required")
	}
	return ValidateSources(d.Sources)
}

// Page represents a Markdown knowledge page and its YAML frontmatter.
type Page struct {
	Type               PageType       `yaml:"type" json:"type"`
	Slug               string         `yaml:"slug" json:"slug"`
	Title              string         `yaml:"title" json:"title"`
	Category           string         `yaml:"category,omitempty" json:"category,omitempty"`
	Tags               []string       `yaml:"tags,omitempty" json:"tags,omitempty"`
	Aliases            []string       `yaml:"aliases,omitempty" json:"aliases,omitempty"`
	Author             Author         `yaml:"author" json:"author"`
	Review             ReviewStatus   `yaml:"review" json:"review"`
	ReviewedBy         string         `yaml:"reviewed_by,omitempty" json:"reviewed_by,omitempty"`
	Sources            []Source       `yaml:"sources" json:"sources"`
	Relations          []Relation     `yaml:"relations,omitempty" json:"relations,omitempty"`
	Created            string         `yaml:"created" json:"created"`
	Updated            string         `yaml:"updated" json:"updated"`
	Repository         *RepositoryRef `yaml:"repository,omitempty" json:"repository,omitempty"`
	Project            string         `yaml:"project,omitempty" json:"project,omitempty"`
	Target             string         `yaml:"target,omitempty" json:"target,omitempty"`
	Decisions          []Decision     `yaml:"decisions,omitempty" json:"decisions,omitempty"`
	LinkedProjects     []string       `yaml:"linked_projects,omitempty" json:"linked_projects,omitempty"`
	LinkedTechnologies []string       `yaml:"linked_technologies,omitempty" json:"linked_technologies,omitempty"`
	LinkedConcepts     []string       `yaml:"linked_concepts,omitempty" json:"linked_concepts,omitempty"`
	Body               string         `yaml:"-" json:"body"`
}

// TrustLabel returns the derived trust label for this page.
func (p Page) TrustLabel() TrustLabel {
	return DeriveTrustLabel(p.Author, p.Review, p.ReviewedBy, p.Sources)
}

var (
	standardSlugPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	usageSlugPattern    = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*--[a-z0-9]+(?:-[a-z0-9]+)*$`)
	nonSlugChars        = regexp.MustCompile(`[^a-z0-9-]+`)
	multiHyphen         = regexp.MustCompile(`-{2,}`)
)

// NormalizeSlug converts a human-readable name into a canonical lowercase hyphenated slug.
func NormalizeSlug(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, "_", "-")
	s = strings.ReplaceAll(s, " ", "-")
	s = strings.ReplaceAll(s, "/", "-")
	s = nonSlugChars.ReplaceAllString(s, "-")
	s = multiHyphen.ReplaceAllString(s, "-")
	return strings.Trim(s, "-")
}

// UsageSlug builds the canonical usage page slug from project and target slugs.
func UsageSlug(projectSlug, targetSlug string) string {
	return NormalizeSlug(projectSlug) + "--" + NormalizeSlug(targetSlug)
}

// ValidateSlug verifies that a slug conforms to canonical formatting for the given page type.
func ValidateSlug(pageType PageType, slug string) error {
	if pageType == PageTypeUsage {
		if !usageSlugPattern.MatchString(slug) {
			return NewDomainError("invalid_slug", ErrValidation, fmt.Sprintf("usage slug %q must follow <project>--<target> format", slug))
		}
		return nil
	}
	if !standardSlugPattern.MatchString(slug) {
		return NewDomainError("invalid_slug", ErrValidation, fmt.Sprintf("slug %q must be lowercase alphanumeric with single hyphens", slug))
	}
	return nil
}
