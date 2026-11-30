package model

// RelationTypeDef describes one approved directed relation type in vocabulary/relations.yaml.
type RelationTypeDef struct {
	Name         string `yaml:"name" json:"name"`
	Meaning      string `yaml:"meaning" json:"meaning"`
	InverseLabel string `yaml:"inverse_label" json:"inverse_label"`
}

// Vocabulary holds the user-approved list of directed relation types.
type Vocabulary struct {
	Types []RelationTypeDef `yaml:"types" json:"types"`
}

// ProposalStatus tracks the lifecycle of an agent-proposed relation type.
type ProposalStatus string

// Supported proposal states.
const (
	ProposalPending  ProposalStatus = "pending"
	ProposalApproved ProposalStatus = "approved"
	ProposalRejected ProposalStatus = "rejected"
)

// RelationProposal represents a pending or resolved agent proposal for a new relation type.
type RelationProposal struct {
	ID           string         `json:"id"`
	Name         string         `json:"name"`
	Meaning      string         `json:"meaning"`
	InverseLabel string         `json:"inverse_label"`
	Example      string         `json:"example"`
	SourceSlug   string         `json:"source_slug,omitempty"`
	TargetSlug   string         `json:"target_slug,omitempty"`
	Reason       string         `json:"reason,omitempty"`
	Status       ProposalStatus `json:"status"`
	CreatedAt    string         `json:"created_at"`
	ResolvedAt   string         `json:"resolved_at,omitempty"`
}

// DefaultRelationTypes returns the seven initial relation types defined by Herbarium.
func DefaultRelationTypes() []RelationTypeDef {
	return []RelationTypeDef{
		{
			Name:         "uses",
			Meaning:      "Source uses target directly.",
			InverseLabel: "used by",
		},
		{
			Name:         "depends_on",
			Meaning:      "Source requires target to function.",
			InverseLabel: "depended on by",
		},
		{
			Name:         "implements",
			Meaning:      "Source implements the specification or contract defined by target.",
			InverseLabel: "implemented by",
		},
		{
			Name:         "part_of",
			Meaning:      "Source is a component or subset of target.",
			InverseLabel: "contains",
		},
		{
			Name:         "alternative_to",
			Meaning:      "Source can be chosen instead of target for a similar role.",
			InverseLabel: "alternative to",
		},
		{
			Name:         "complements",
			Meaning:      "Source works alongside target to improve a solution.",
			InverseLabel: "complemented by",
		},
		{
			Name:         "requires",
			Meaning:      "Source cannot be adopted without target.",
			InverseLabel: "required by",
		},
	}
}
