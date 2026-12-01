// Package agents embeds Herbarium's canonical low-token agent instructions (AGENTS.md)
// so the MCP server handshake, HTTP API, and desktop UI share a single source of truth.
package agents

import (
	_ "embed"
	"strings"
)

//go:embed AGENTS.md
var rawInstructions string

// Instructions returns the embedded AGENTS.md protocol text.
func Instructions() string {
	return strings.TrimSpace(rawInstructions)
}
