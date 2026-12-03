# <img src="desktop/build/appicon.png" alt="Herbarium" width="55" align="absmiddle" /> Herbarium

> A living knowledge collection, written by the agent that writes your code.

Herbarium is a local-first, single-user learning notebook that AI coding agents populate while working on your real tickets. It records what technologies and concepts you touch, how each project uses them, and why technical decisions were made — always with explicit sources — so you learn on the go without being left out of the process.

**Current status:** `0.5.0` — 100% offline-first Wails desktop app & Go CLI with localhost security hardening (`Host`/`Origin` + ephemeral desktop session token), External Local Plugin System (`.herbarium/plugins/*/plugin.yaml`), side-by-side `alternative_to` Comparator, one-click `.zip` Garden Backup, project-scoped Relationship Map, nested Decision Commits, AI Context export, Garden Health diagnostics, free user notes, inline Markdown editing, offline Mermaid & PlantUML diagrams, and 10 MCP tools.

![Herbarium v0.4 Desktop Preview](.github/images/herbarium_0.4.0.png)

<details>
<summary><strong>Explore more views (Relationship Map · Offline Mermaid Viewer · Concepts)</strong></summary>
<br />

| Interactive Relationship Map | Offline Mermaid & Diagram Viewer |
| :---: | :---: |
| ![Relationship Map](.github/images/relation_map.png) | ![Offline Mermaid Viewer](.github/images/mermaid_viewer.png) |

| Concepts & Specimen Folio |
| :---: |
| ![Concepts View](.github/images/concepts.png) |

</details>

---

## Core principles

- **Curation over noise:** pages grow from real tickets, not abstract note-taking.
- **Every connection has a reason:** directed relations explain *what* connects and *why*.
- **Evidence over authority:** every agent write carries explicit sources (`repo`, `docs`, `web`, or `agent_knowledge`), separating **trust** from your personal **understanding level**.
- **Strict project isolation:** facts from project A are never mixed into project B (cross-project search hits are explicitly labeled as `precedent`).
- **Your data stays yours:** local-first plain Markdown + YAML frontmatter, portable SQLite learning state with JSON export, no accounts, no cloud.

---

## What it is not

- Not a general-purpose Notion/Obsidian replacement — the agent writes most of the catalog.
- Not a SaaS or hosted product — everything runs on `localhost`.
- Not a replacement for reading source code — the repository remains the source of truth.

---

## Inspiration

- **Special Herbs (Metal Fingers / MF DOOM):** individual pieces with their own identity inside a larger curated collection (conceptual inspiration only; no music, artwork, or branding is reproduced).
- **Botanical herbariums:** preserving each specimen together with its classification, origin, date, and references.
- **Mycelium:** exploring knowledge through meaningful, reasoned connections rather than folders alone.

See the full origin story in [`docs/DESIGN.md`](docs/DESIGN.md).

---

## Quick start

Requires **Go 1.26+**. No CGO or external database daemon is required (`modernc.org/sqlite` with FTS5).

```bash
# Build the binary
go build -o bin/herbarium ./cmd/herbarium

# Initialize a new garden wherever you want your data to live
./bin/herbarium init --garden ./my-garden

# Start the local HTTP API and MCP server
./bin/herbarium serve --garden ./my-garden --addr 127.0.0.1:4321
```

Available endpoints when running:
- **HTTP JSON API:** `http://127.0.0.1:4321/api/v1/health`
- **MCP Server (Streamable HTTP):** `http://127.0.0.1:4321/mcp`

### Connecting an AI coding agent

Herbarium uses **Streamable HTTP MCP** (configured by URL, not `command`/`args`). Keep Herbarium Desktop or `herbarium serve` running, then add it to your client's `mcpServers`:

```json
{
  "mcpServers": {
    "herbarium": {
      "serverUrl": "http://127.0.0.1:4321/mcp",
      "alwaysAllow": [
        "get_project_context",
        "search_pages",
        "check_pages",
        "get_page"
      ]
    }
  }
}
```

See [`docs/agents/MCP-SETUP.md`](docs/agents/MCP-SETUP.md) for Antigravity, Cursor, Windsurf, VS Code, and Claude Code examples. Herbarium also sends its embedded [`internal/agents/AGENTS.md`](internal/agents/AGENTS.md) instructions automatically on MCP initialization (and provides a one-click copy button in Settings).

---

## Configuration

User preferences live in `<garden>/.herbarium/config.yaml` (auto-created on `init`) and can be overridden via environment variables or updated through `GET/PUT /api/v1/settings`:

- **Interface:** `ui_language` (`en`, `es`), `theme` (`system`, `light`, `dark`), `vault_title`
- **Desktop & Updates:** `desktop.minimize_to_tray`, `desktop.start_on_login`, `desktop.update_channel` (`stable`, `prerelease`)
- **Verification & MCP:** `verification_mode` (`manual`, `agent`), `verifier_agent`, `tools_policy`
- **Learning & Search:** `project_levels_enabled`, `default_search_limit`
- **Diagrams:** `diagrams.mermaid_enabled` (default `true`, bundled offline), `diagrams.plantuml_renderer_url` (optional local renderer)
- **Automation (optional):** `webhooks` (`url`, `events`, `enabled`) for self-hosted n8n or local scripts
- **Server:** `listen_addr`, `read_timeout`, `write_timeout`, `idle_timeout`, `shutdown_timeout`

---

## Development & testing

```bash
# Static analysis
go vet ./...

# Run full test suite (all Go tests live in internal/tests)
go test -race -count=1 ./...

# Rebuild FTS5 index from Markdown files
go run ./cmd/herbarium rebuild-index --garden ./my-garden
# Install the automatic Herbarium skill for your coding agent
go run ./cmd/herbarium install-skill antigravity   # or: claude | cursor | codex
```

---

## Repository layout

```text
herbarium/
  cmd/herbarium/        CLI entry point (init, serve, rebuild-index, install-skill, version)
  desktop/              Wails v2 native desktop app (Preact + TypeScript + Tailwind CSS v4, offline assets)
  skills/herbarium/     Portable SKILL.md for automatic agent detection
  internal/
    agents/             Embedded AGENTS.md, SKILL.md, and skill installer
    model/              Domain types, slug/source validation, trust labels, typed errors
    garden/             Atomic Markdown + YAML frontmatter storage
    registry/           Git remote URL normalization, monorepo subpaths, local IDs
    vocabulary/         Approved relation types (relations.yaml) and proposal queue
    state/              SQLite understanding levels (state.db) + JSON export
    index/              Rebuildable SQLite + FTS5 search, tags/categories, and inverse relations
    config/             User settings, webhooks, update channels, and OS app.json launcher
    plugins/            Declarative local CLI plugin engine (.herbarium/plugins/*/plugin.yaml)
    service/            Unified business rules, SSE live events, webhooks, Pliego/AI Context, Health & .zip backup
    mcp/                MCP over HTTP server (official Go MCP SDK, 10 initial tools)
    api/                Hardened HTTP JSON REST + SSE API (/api/v1/*, Host/Origin + X-Herbarium-Token)
    server/             Single-process HTTP wiring and graceful shutdown
    version/            Build-time version metadata
    tests/              Centralized Go unit, security, plugin, and integration test suite
  docs/
    GUIDE.md            User Guide / Mini-Wiki covering all v0.5.0 workspaces and shortcuts
    PLUGINS.md          Local Plugins guide (schema, security model, and CLI recipes)
    DESIGN.md           Master conceptual design document
    ARCHITECTURE.md     System architecture, security model, data flow, and error hierarchy
    ROADMAP.md          Versioned milestones
    LOG.md              Engineering decision log
    spec/               Page format and MCP tool contracts
    agents/MCP-SETUP.md Client MCP setup guide
  CHANGELOG.md          Single source of truth for release versions
```

---

## Documentation & Mini-Wiki

- **[User Guide / Mini-Wiki](docs/GUIDE.md)** — complete walkthrough of Projects, Nested Commits, Relationship Map, Comparator, Notes, Garden Health, Backups, and shortcuts
- **[Local Plugins Guide](docs/PLUGINS.md)** — `.herbarium/plugins/*/plugin.yaml` schema, template variables, output modes, security model, and CLI recipes
- [MCP Setup Guide](docs/agents/MCP-SETUP.md) — client configuration snippets (Antigravity, Cursor, Windsurf, VS Code, Claude Code)
- [Architecture](docs/ARCHITECTURE.md) — packages, localhost security hardening, data flow, and anti-bloat rule
- [Master Design Document](docs/DESIGN.md) — full origin, philosophy, and domain design
- [Roadmap](docs/ROADMAP.md) — `0.1.0` through `0.5.0` milestones
- [Engineering Log](docs/LOG.md) — key technical decisions and trade-offs
- [Page Formats Specification](docs/spec/page-formats.md) — frontmatter schemas and trust labels
- [MCP Tools Specification](docs/spec/mcp-tools.md) — all 10 initial MCP tools
- [Agent Instructions](internal/agents/AGENTS.md) — embedded low-token 4-step agent protocol
- [Changelog](CHANGELOG.md) — release history
- [Contributing](.github/CONTRIBUTING.md)

---

## License

Licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).
