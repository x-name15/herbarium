// Package agents embeds Herbarium's canonical low-token agent instructions (AGENTS.md)
// and portable agent skill (SKILL.md) so the MCP server, HTTP API, CLI, and desktop UI share a single source of truth.
package agents

import (
	_ "embed"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

//go:embed AGENTS.md
var rawInstructions string

//go:embed SKILL.md
var rawSkill string

// SkillTarget describes a supported coding agent where Herbarium's portable skill can be installed.
type SkillTarget struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Path  string `json:"path"`
}

// Instructions returns the embedded AGENTS.md protocol text.
func Instructions() string {
	return strings.TrimSpace(rawInstructions)
}

// Skill returns the embedded portable SKILL.md text.
func Skill() string {
	return strings.TrimSpace(rawSkill)
}

// SkillTargets returns the resolved install paths for supported coding agents in the current user's home directory.
func SkillTargets() ([]SkillTarget, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, fmt.Errorf("resolve user home dir: %w", err)
	}
	return []SkillTarget{
		{
			ID:    "antigravity",
			Label: "Antigravity (Gemini)",
			Path:  filepath.Join(home, ".gemini", "config", "skills", "herbarium", "SKILL.md"),
		},
		{
			ID:    "claude",
			Label: "Claude Code",
			Path:  filepath.Join(home, ".claude", "skills", "herbarium", "SKILL.md"),
		},
		{
			ID:    "cursor",
			Label: "Cursor",
			Path:  filepath.Join(home, ".cursor", "rules", "herbarium.mdc"),
		},
		{
			ID:    "codex",
			Label: "Codex CLI",
			Path:  filepath.Join(home, ".codex", "skills", "herbarium", "SKILL.md"),
		},
	}, nil
}

// InstallSkill writes the embedded Herbarium skill to the target coding agent's global skills/rules directory.
func InstallSkill(targetID string) (SkillTarget, error) {
	targets, err := SkillTargets()
	if err != nil {
		return SkillTarget{}, err
	}
	id := strings.ToLower(strings.TrimSpace(targetID))
	for _, t := range targets {
		if t.ID == id {
			if err := os.MkdirAll(filepath.Dir(t.Path), 0o755); err != nil {
				return SkillTarget{}, fmt.Errorf("create skill directory: %w", err)
			}
			content := Skill() + "\n"
			if t.ID == "cursor" {
				content = "---\ndescription: Automatic local-first technical notebook workflow using the Herbarium MCP server.\nalwaysApply: true\n---\n\n" + stripFrontmatter(Skill()) + "\n"
			}
			if err := os.WriteFile(t.Path, []byte(content), 0o644); err != nil {
				return SkillTarget{}, fmt.Errorf("write skill file: %w", err)
			}
			return t, nil
		}
	}
	return SkillTarget{}, errors.New("unsupported skill target: expected antigravity, claude, cursor, or codex")
}

func stripFrontmatter(md string) string {
	if !strings.HasPrefix(md, "---\n") && !strings.HasPrefix(md, "---\r\n") {
		return md
	}
	normalized := strings.ReplaceAll(md, "\r\n", "\n")
	parts := strings.SplitN(normalized, "\n---\n", 2)
	if len(parts) == 2 {
		return strings.TrimSpace(parts[1])
	}
	return md
}
