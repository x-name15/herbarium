# Herbarium Architecture

## 1. What is this project?

Herbarium is a local-first, single-user learning notebook served as a single Go binary. While an AI coding agent works on real tickets in your repositories, it records what technologies and concepts were touched, how each project uses them, and why technical decisions were made, always attaching evidence sources. You browse the resulting garden through a local web interface, inspect sources, approve new relation types, and track your own understanding level for every topic.

## 2. What is this project NOT?

- Not a general-purpose note-taking tool like Notion or Obsidian; the agent writes most of the technical catalog while you read, verify, and track understanding.
- Not a SaaS, multi-user service, or cloud product; there are no accounts, hosted servers, or telemetry.
- Not a command-line-only tool; reading and reviewing happen in a local web UI.
- Not a replacement for reading source code or a rulebook for the agent; the repository remains the sole source of truth for how code works.
- Not a public Go library; packages under `internal/` are private to the Herbarium binary.

## 3. Core abstractions

Dependencies point strictly inward. Storage packages never import `service`, `api`, or `mcp`.

| Package | Responsibility |
| --- | --- |
| `internal/model` | Pure domain structs, enums, slug normalization, trust-label derivation, and typed domain errors. |
| `internal/garden` | Atomic read/write persistence for Markdown pages with YAML frontmatter inside the user's garden folder. |
| `internal/vocabulary` | Loads and updates `vocabulary/relations.yaml` and persists pending relation type proposals. |
| `internal/registry` | Normalizes Git remote URLs, tracks monorepo subpaths, and assigns local IDs for repositories without remotes inside `.herbarium/registry.json`. |
| `internal/state` | Persists understanding levels and transition timestamps in `.herbarium/state.db` (`modernc.org/sqlite`, no CGO) and exports them to JSON. |
| `internal/index` | Maintains a rebuildable SQLite + FTS5 index (`.herbarium/index.db`) for full-text search, alias lookup, and forward/inverse relation queries. |
| `internal/config` | Loads and validates runtime configuration from `.herbarium/config.yaml` (including `tools_policy`, `desktop.update_channel`, `diagrams`, and optional `webhooks`), OS launcher `%APPDATA%/Herbarium/app.json`, environment variables, and CLI flags. |
| `internal/agents` | Embeds canonical low-token `AGENTS.md` instructions and portable `SKILL.md`, and installs global agent skills for Antigravity, Claude Code, Cursor, and Codex CLI. |
| `internal/plugins` | Discovers, validates, and executes declarative local CLI plugins stored in `.herbarium/plugins/<id>/plugin.yaml` via `exec.CommandContext` (no shell, SHA-256 hash confirmation, never exposed to MCP). |
| `internal/service` | Single business-rule layer shared by HTTP API and MCP. Enforces agent attribution, mandatory sources, deduplication, project isolation, vocabulary checks, per-garden `AGENTS.md` overrides, SSE live event fan-out, optional outbound webhook dispatch, Project Pliego/AI Context exports, Garden Health diagnostics, `.zip` backups, and local plugin orchestration. |
| `internal/mcp` | Thin Streamable HTTP MCP server powered by `github.com/modelcontextprotocol/go-sdk`, injecting active `AGENTS.md` + garden `ui_language` in `ServerOptions.Instructions` and translating tool calls into `internal/service` under `ActorAgent`. Never exposes plugin endpoints. |
| `internal/api` | Thin HTTP JSON REST + SSE API (`/api/v1/*`) protected by strict loopback `Host` validation (DNS rebinding defense), `Origin` checks on mutating routes, and an ephemeral in-memory `X-Herbarium-Token` in Desktop mode. |
| `internal/server` | Wires `api`, `mcp` (also wrapped with `WithLocalHostCheck`), and optional static handlers into one localhost `http.Server` with graceful shutdown. |
| `internal/tests` | Centralized black-box Go unit and integration test suite covering all packages. |
| `cmd/herbarium` | Headless CLI entry point (`init`, `serve`, `rebuild-index`, `install-skill`, `version`). |
| `desktop/` | Wails v2 native desktop shell (`main.go`, `app.go`, `tray.go`, `splash_windows.go`, `frontend/`) bundling Preact + TypeScript + Tailwind CSS v4 with 100% offline fonts/icons/Mermaid, native Win32 cold-start splash, and localized system tray. |

## 4. Data flow

### Agent write flow (MCP) & live event fan-out

```text
Coding Agent --(HTTP /mcp)--> internal/mcp (ActorAgent)
  --> internal/service (validate sources, slug/alias uniqueness, vocabulary, project isolation)
  --> internal/garden (atomic Markdown + YAML write)
  --> internal/index (incremental FTS5 & relation edge upsert)
  --> event bus:
        ├── SSE /api/v1/events --> Desktop UI refreshes live
        └── Optional outbound webhooks (config.yaml -> webhooks[]) --> n8n / local scripts
```

Every agent write is forced to `author: agent` and `review: unreviewed`. Empty `sources` are rejected; unsupported claims must explicitly declare `kind: agent_knowledge`. Creating a `project` page via `create_page` also registers it in `.herbarium/registry.json`.

### User read and review flow (Web UI)

```text
Browser --(HTTP /api/v1)--> internal/api (ActorUser)
  --> internal/service
  --> internal/index (search, list, inverse relations)
  --> internal/garden (full Markdown content)
  --> internal/state (understanding levels & JSON export)
  --> internal/vocabulary (approve/reject relation proposals)
```

### Trust vs. understanding axes

Trust (`Agent, sourced`, `Agent, no source`, `Reviewed by you`, `Reviewed by agent`) is derived solely from `author`, `review`, `reviewed_by`, and `sources` stored in Markdown frontmatter. Understanding (`new`, `seen`, `understood`, `mastered`) is personal learning state stored in `state.db`. The two axes are never conflated.

## 5. Error handling

`internal/model/errors.go` defines typed sentinel errors wrapped with structured context (`DomainError`):

- `ErrNotFound`: requested page, project, or proposal does not exist (HTTP 404).
- `ErrDuplicateSlug` / `ErrDuplicateAlias`: canonical slug or alias collision (HTTP 409).
- `ErrMissingSources`: write attempted without at least one valid source entry (HTTP 422).
- `ErrInvalidRelationType`: relation type is not approved in `vocabulary/relations.yaml` (HTTP 422).
- `ErrProjectIsolation`: operation attempted to read or attach data without a valid registered project scope (HTTP 400 / 403).
- `ErrValidation` / `ErrInvalidInput`: malformed slug, empty reason, invalid enum, or missing required field (HTTP 400).

`internal/api` maps these errors to deterministic JSON error payloads (`{"error": {"code": "...", "message": "..."}}`). `internal/mcp` returns structured MCP tool errors so agents can self-correct (for example, calling `propose_relation_type` on `ErrInvalidRelationType`).

## 6. Implemented scope (`0.1.x` – `0.5.0`) vs. upcoming milestones

Shipped in `0.1.x` – `0.5.0`:
- Projects (with Mastery progress bar, optional `local_path`, nested key commits on decisions with Conventional Commits badges, and Timeline quick filters), technologies (with `category` taxonomy and manual `+ Relation`), concepts, usage links, requested notes, and free-form user notes (`notes/`) with `#tags` and quick starter templates (*Meeting*, *Debug*, *Runbook*).
- Project-scoped interactive **Relationship Map** (`GET /api/v1/graph` + pure-SVG mycelium graph with canonical curved multi-edge separation, dot-grid canvas, auto-fit centered zoom, `Usage` / `Notes` / `Needs study` toggles, SVG export, and live overview inspector).
- **Side-by-Side Alternatives Comparator** (`alternative_to`) displaying both specimens alongside their recorded project decisions.
- **External Local Plugin System** (`internal/plugins/`, `.herbarium/plugins/*/plugin.yaml`) with dedicated **Plugins** sidebar workspace (quick-jump submenu, live YAML hot-editor, enable/disable toggle), zero shell execution, SHA-256 confirmation, and strict MCP isolation.
- **Localhost Security Hardening:** strict loopback `Host` check on `/api/*` and `/mcp*`, `Origin` validation on mutating requests, and an ephemeral in-memory `X-Herbarium-Token` passed exclusively through Wails Desktop bindings.
- **Garden Health Diagnostics** (`GET /api/v1/health/garden`), one-click **Project AI Context** (`<project_context>`), **Project Pliego / Dossier** Markdown export, and one-click full **`.zip` Garden Backup** (`GET /api/v1/garden/backup`).
- Bidirectional **Associated Notes**, inline Markdown editing (`Ctrl+S`), offline Mermaid & local PlantUML diagrams, Review Queue (`>90d` stale detection), Streamable HTTP MCP server (10 tools + dynamic `AGENTS.md` + `SKILL.md` installer), optional local webhooks (n8n), OS default browser external links (`BrowserOpenURL`), smart Back navigation history, and silent startup update checks (Stable / Pre-release).

Upcoming milestones:
- Automated cross-agent verification runner and dedicated ticket entity (Later).

## 7. Anti-bloat rule

Before adding any feature, dependency, or abstraction to core:

1. Is it strictly required for Herbarium's stated purpose as a local-first learning notebook?
2. Does it belong in core, or can it stay optional/external (such as a local PlantUML renderer)?
3. Does it make storage or domain packages aware of transport details (`api` or `mcp`)?

If (1) is no, (2) is optional/external, or (3) is yes, it does not belong in core.
