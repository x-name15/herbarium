// Package vocabulary manages approved relation types in vocabulary/relations.yaml and pending proposals.
package vocabulary

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/x-name15/herbarium/internal/garden"
	"github.com/x-name15/herbarium/internal/model"
)

// Store reads and updates the garden's relation vocabulary and pending proposal queue.
type Store struct {
	vocabPath     string
	proposalsPath string
}

// NewStore creates a vocabulary Store rooted at the given garden directory.
func NewStore(gardenRoot string) *Store {
	return &Store{
		vocabPath:     filepath.Join(gardenRoot, "vocabulary", "relations.yaml"),
		proposalsPath: filepath.Join(gardenRoot, ".herbarium", "proposals.json"),
	}
}

// EnsureDefault writes the seven initial relation types if vocabulary/relations.yaml does not exist.
func (s *Store) EnsureDefault() error {
	if _, err := os.Stat(s.vocabPath); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("stat vocabulary file: %w", err)
	}
	return s.Save(model.Vocabulary{Types: model.DefaultRelationTypes()})
}

// Load reads vocabulary/relations.yaml, falling back to the seven default types if not yet written.
func (s *Store) Load() (model.Vocabulary, error) {
	raw, err := os.ReadFile(s.vocabPath)
	if err != nil {
		if os.IsNotExist(err) {
			return model.Vocabulary{Types: model.DefaultRelationTypes()}, nil
		}
		return model.Vocabulary{}, fmt.Errorf("read vocabulary: %w", err)
	}
	var vocab model.Vocabulary
	if err := yaml.Unmarshal(raw, &vocab); err != nil {
		return model.Vocabulary{}, model.NewDomainError("invalid_vocabulary", model.ErrValidation, fmt.Sprintf("decode vocabulary YAML: %v", err))
	}
	return vocab, nil
}

// Save atomically persists vocabulary/relations.yaml.
func (s *Store) Save(vocab model.Vocabulary) error {
	if err := os.MkdirAll(filepath.Dir(s.vocabPath), 0o755); err != nil {
		return fmt.Errorf("create vocabulary directory: %w", err)
	}
	raw, err := yaml.Marshal(&vocab)
	if err != nil {
		return fmt.Errorf("encode vocabulary YAML: %w", err)
	}
	return garden.WriteFileAtomic(s.vocabPath, raw, 0o644)
}

// LookupType checks whether a relation type name exists in the approved vocabulary.
func (s *Store) LookupType(name string) (model.RelationTypeDef, bool, error) {
	vocab, err := s.Load()
	if err != nil {
		return model.RelationTypeDef{}, false, err
	}
	normalized := normalizeTypeName(name)
	for _, def := range vocab.Types {
		if normalizeTypeName(def.Name) == normalized {
			return def, true, nil
		}
	}
	return model.RelationTypeDef{}, false, nil
}

// ListProposals returns all stored relation type proposals.
func (s *Store) ListProposals() ([]model.RelationProposal, error) {
	raw, err := os.ReadFile(s.proposalsPath)
	if err != nil {
		if os.IsNotExist(err) {
			return []model.RelationProposal{}, nil
		}
		return nil, fmt.Errorf("read proposals: %w", err)
	}
	var proposals []model.RelationProposal
	if err := json.Unmarshal(raw, &proposals); err != nil {
		return nil, fmt.Errorf("decode proposals: %w", err)
	}
	return proposals, nil
}

// AddProposal appends a new pending relation type proposal.
func (s *Store) AddProposal(p model.RelationProposal) (model.RelationProposal, error) {
	p.Name = normalizeTypeName(p.Name)
	if p.Name == "" || strings.TrimSpace(p.Meaning) == "" || strings.TrimSpace(p.InverseLabel) == "" || strings.TrimSpace(p.Example) == "" {
		return model.RelationProposal{}, model.NewDomainError("invalid_proposal", model.ErrValidation, "proposal requires name, meaning, inverse_label, and example")
	}
	if _, exists, err := s.LookupType(p.Name); err != nil {
		return model.RelationProposal{}, err
	} else if exists {
		return model.RelationProposal{}, model.NewDomainError("relation_type_exists", model.ErrDuplicateSlug, fmt.Sprintf("relation type %q already exists in vocabulary", p.Name))
	}

	proposals, err := s.ListProposals()
	if err != nil {
		return model.RelationProposal{}, err
	}
	if p.ID == "" {
		p.ID = fmt.Sprintf("prop-%d-%s", time.Now().UTC().UnixNano(), p.Name)
	}
	if p.CreatedAt == "" {
		p.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}
	p.Status = model.ProposalPending
	proposals = append(proposals, p)

	if err := s.saveProposals(proposals); err != nil {
		return model.RelationProposal{}, err
	}
	return p, nil
}

// ApproveProposal marks a pending proposal as approved and adds the type to vocabulary/relations.yaml.
func (s *Store) ApproveProposal(id, resolvedAt string) (model.RelationProposal, error) {
	proposals, err := s.ListProposals()
	if err != nil {
		return model.RelationProposal{}, err
	}
	idx := -1
	for i := range proposals {
		if proposals[i].ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return model.RelationProposal{}, model.NewDomainError("proposal_not_found", model.ErrNotFound, fmt.Sprintf("proposal %q not found", id))
	}
	if proposals[idx].Status != model.ProposalPending {
		return model.RelationProposal{}, model.NewDomainError("proposal_resolved", model.ErrValidation, fmt.Sprintf("proposal %q is already %s", id, proposals[idx].Status))
	}

	vocab, err := s.Load()
	if err != nil {
		return model.RelationProposal{}, err
	}
	exists := false
	for _, def := range vocab.Types {
		if normalizeTypeName(def.Name) == normalizeTypeName(proposals[idx].Name) {
			exists = true
			break
		}
	}
	if !exists {
		vocab.Types = append(vocab.Types, model.RelationTypeDef{
			Name:         proposals[idx].Name,
			Meaning:      proposals[idx].Meaning,
			InverseLabel: proposals[idx].InverseLabel,
		})
		if err := s.Save(vocab); err != nil {
			return model.RelationProposal{}, err
		}
	}

	if resolvedAt == "" {
		resolvedAt = time.Now().UTC().Format(time.RFC3339)
	}
	proposals[idx].Status = model.ProposalApproved
	proposals[idx].ResolvedAt = resolvedAt
	if err := s.saveProposals(proposals); err != nil {
		return model.RelationProposal{}, err
	}
	return proposals[idx], nil
}

// RejectProposal marks a pending proposal as rejected without modifying vocabulary/relations.yaml.
func (s *Store) RejectProposal(id, resolvedAt string) (model.RelationProposal, error) {
	proposals, err := s.ListProposals()
	if err != nil {
		return model.RelationProposal{}, err
	}
	idx := -1
	for i := range proposals {
		if proposals[i].ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		return model.RelationProposal{}, model.NewDomainError("proposal_not_found", model.ErrNotFound, fmt.Sprintf("proposal %q not found", id))
	}
	if proposals[idx].Status != model.ProposalPending {
		return model.RelationProposal{}, model.NewDomainError("proposal_resolved", model.ErrValidation, fmt.Sprintf("proposal %q is already %s", id, proposals[idx].Status))
	}
	if resolvedAt == "" {
		resolvedAt = time.Now().UTC().Format(time.RFC3339)
	}
	proposals[idx].Status = model.ProposalRejected
	proposals[idx].ResolvedAt = resolvedAt
	if err := s.saveProposals(proposals); err != nil {
		return model.RelationProposal{}, err
	}
	return proposals[idx], nil
}

func (s *Store) saveProposals(proposals []model.RelationProposal) error {
	if err := os.MkdirAll(filepath.Dir(s.proposalsPath), 0o755); err != nil {
		return fmt.Errorf("create proposals directory: %w", err)
	}
	raw, err := json.MarshalIndent(proposals, "", "  ")
	if err != nil {
		return fmt.Errorf("encode proposals: %w", err)
	}
	return garden.WriteFileAtomic(s.proposalsPath, raw, 0o644)
}

func normalizeTypeName(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, " ", "_")
	s = strings.ReplaceAll(s, "-", "_")
	return s
}
