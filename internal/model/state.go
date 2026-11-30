package model

// UnderstandingLevel represents the user's self-reported mastery of a topic.
type UnderstandingLevel string

// Supported understanding levels.
const (
	LevelNew        UnderstandingLevel = "new"
	LevelSeen       UnderstandingLevel = "seen"
	LevelUnderstood UnderstandingLevel = "understood"
	LevelMastered   UnderstandingLevel = "mastered"
)

// Valid reports whether the understanding level is recognized.
func (l UnderstandingLevel) Valid() bool {
	switch l {
	case LevelNew, LevelSeen, LevelUnderstood, LevelMastered:
		return true
	default:
		return false
	}
}

// LearningState captures the current understanding level for a page slug.
type LearningState struct {
	Slug      string             `json:"slug"`
	Level     UnderstandingLevel `json:"level"`
	UpdatedAt string             `json:"updated_at"`
}

// StateHistoryEntry records a historical understanding-level change.
type StateHistoryEntry struct {
	Slug      string             `json:"slug"`
	Level     UnderstandingLevel `json:"level"`
	ChangedAt string             `json:"changed_at"`
}

// StateExport is the portable JSON backup representation of SQLite learning state.
type StateExport struct {
	ExportedAt string              `json:"exported_at"`
	States     []LearningState     `json:"states"`
	History    []StateHistoryEntry `json:"history"`
}
