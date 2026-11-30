// Package version exposes build-time version metadata for Herbarium.
package version

import "fmt"

// Version, Commit, and BuildDate are populated at build time via -ldflags.
var (
	Version   = "dev"
	Commit    = "none"
	BuildDate = "unknown"
)

// Info returns a human-readable version string.
func Info() string {
	return fmt.Sprintf("herbarium %s (commit: %s, built: %s)", Version, Commit, BuildDate)
}
