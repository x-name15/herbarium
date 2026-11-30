package tests_test

import (
	"errors"
	"testing"

	"github.com/x-name15/herbarium/internal/model"
)

func TestNormalizeAndValidateSlug(t *testing.T) {
	cases := []struct {
		name     string
		input    string
		expected string
	}{
		{name: "mixed case and spaces", input: "Circuit Breaker", expected: "circuit-breaker"},
		{name: "underscores and slashes", input: "auth_api/v2", expected: "auth-api-v2"},
		{name: "punctuation collapse", input: "  MongoDB (NoSQL)!! ", expected: "mongodb-nosql"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := model.NormalizeSlug(tc.input)
			if got != tc.expected {
				t.Fatalf("NormalizeSlug(%q) = %q, want %q", tc.input, got, tc.expected)
			}
			if err := model.ValidateSlug(model.PageTypeTechnology, got); err != nil {
				t.Fatalf("ValidateSlug(%q) returned unexpected error: %v", got, err)
			}
		})
	}

	usage := model.UsageSlug("Genesis", "MongoDB")
	if usage != "genesis--mongodb" {
		t.Fatalf("UsageSlug = %q, want genesis--mongodb", usage)
	}
	if err := model.ValidateSlug(model.PageTypeUsage, usage); err != nil {
		t.Fatalf("ValidateSlug(usage) failed: %v", err)
	}
	if err := model.ValidateSlug(model.PageTypeUsage, "genesis-mongodb"); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid usage slug, got %v", err)
	}
	if err := model.ValidateSlug(model.PageTypeConcept, "Invalid_Slug"); !errors.Is(err, model.ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid concept slug, got %v", err)
	}
}

func TestValidateSources(t *testing.T) {
	if err := model.ValidateSources(nil); !errors.Is(err, model.ErrMissingSources) {
		t.Fatalf("expected ErrMissingSources, got %v", err)
	}

	validCases := []model.Source{
		{Kind: model.SourceRepo, Ref: "src/db/client.ts@a1b2c3d"},
		{Kind: model.SourceDocs, Ref: "https://go.dev/doc/"},
		{Kind: model.SourceWeb, Ref: "https://example.com/article"},
		{Kind: model.SourceAgentKnowledge},
		{Kind: model.SourceUser},
	}
	if err := model.ValidateSources(validCases); err != nil {
		t.Fatalf("valid sources rejected: %v", err)
	}

	invalidCases := []model.Source{
		{Kind: model.SourceRepo, Ref: ""},
		{Kind: model.SourceDocs, Ref: "not-a-url"},
		{Kind: model.SourceWeb, Ref: "ftp://example.com"},
		{Kind: model.SourceAgentKnowledge, Ref: "unexpected"},
		{Kind: model.SourceKind("unknown")},
	}
	for _, src := range invalidCases {
		if err := src.Validate(); !errors.Is(err, model.ErrValidation) {
			t.Fatalf("source %+v: expected ErrValidation, got %v", src, err)
		}
	}
}

func TestDeriveTrustLabel(t *testing.T) {
	cases := []struct {
		name       string
		author     model.Author
		review     model.ReviewStatus
		reviewedBy string
		sources    []model.Source
		want       model.TrustLabel
	}{
		{
			name:    "agent with repo source",
			author:  model.AuthorAgent,
			review:  model.ReviewUnreviewed,
			sources: []model.Source{{Kind: model.SourceRepo, Ref: "main.go@1234567"}},
			want:    model.TrustAgentSourced,
		},
		{
			name:    "agent with only agent_knowledge",
			author:  model.AuthorAgent,
			review:  model.ReviewUnreviewed,
			sources: []model.Source{{Kind: model.SourceAgentKnowledge}},
			want:    model.TrustAgentNoSource,
		},
		{
			name:       "reviewed by user",
			author:     model.AuthorAgent,
			review:     model.ReviewReviewed,
			reviewedBy: "user",
			sources:    []model.Source{{Kind: model.SourceAgentKnowledge}},
			want:       model.TrustReviewedByUser,
		},
		{
			name:       "reviewed by agent",
			author:     model.AuthorAgent,
			review:     model.ReviewReviewed,
			reviewedBy: "agent:verifier",
			sources:    []model.Source{{Kind: model.SourceDocs, Ref: "https://go.dev/"}},
			want:       model.TrustReviewedByAgent,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := model.DeriveTrustLabel(tc.author, tc.review, tc.reviewedBy, tc.sources)
			if got != tc.want {
				t.Fatalf("DeriveTrustLabel = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestDomainErrorUnwrap(t *testing.T) {
	sentinels := []error{
		model.ErrNotFound,
		model.ErrDuplicateSlug,
		model.ErrDuplicateAlias,
		model.ErrMissingSources,
		model.ErrInvalidRelationType,
		model.ErrProjectIsolation,
		model.ErrInvalidInput,
		model.ErrValidation,
	}
	for _, sentinel := range sentinels {
		err := model.NewDomainError("test_code", sentinel, "details")
		if !errors.Is(err, sentinel) {
			t.Fatalf("DomainError did not unwrap to %v", sentinel)
		}
		if err.Error() == "" {
			t.Fatalf("DomainError.Error() returned empty string")
		}
	}
}

func TestUnderstandingLevelsAndVocabularyDefaults(t *testing.T) {
	for _, lvl := range []model.UnderstandingLevel{model.LevelNew, model.LevelSeen, model.LevelUnderstood, model.LevelMastered} {
		if !lvl.Valid() {
			t.Fatalf("level %q should be valid", lvl)
		}
	}
	if model.UnderstandingLevel("expert").Valid() {
		t.Fatal("unexpected valid level for expert")
	}

	defaults := model.DefaultRelationTypes()
	if len(defaults) != 7 {
		t.Fatalf("expected 7 default relation types, got %d", len(defaults))
	}
}
