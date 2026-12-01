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
| `internal/config` | Loads and validates runtime configuration from `.herbarium/config.yaml`, environment variables, and CLI flags. |
| `internal/service` | Single business-rule layer shared by HTTP API and MCP. Enforces agent attribution, mandatory sources, deduplication, project isolation, and vocabulary checks. |
| `internal/mcp` | Thin MCP server over HTTP powered by `github.com/modelcontextprotocol/go-sdk`, translating tool calls into `internal/service` operations under an agent actor context. |
| `internal/api` | Thin HTTP JSON REST API (`/api/v1`) serving the local web interface under a user actor context. |
| `internal/server` | Wires `api`, `mcp`, and optional static handlers into one localhost `http.Server` with graceful shutdown. |
| `internal/tests` | Centralized black-box Go unit and integration test suite covering all packages. |
| `cmd/herbarium` | Headless CLI entry point (`init`, `serve`, `rebuild-index`, `version`). |
| `desktop/` | Wails v2 native desktop shell (`main.go`, `app.go`, `tray.go`, `frontend/`) bundling Preact + TypeScript + Tailwind with Windows system tray. |

## 4. Data flow

### Agent write flow (MCP)

```text
Coding Agent --(HTTP /mcp)--> internal/mcp (ActorAgent)
  --> internal/service (validate sources, slug/alias uniqueness, vocabulary, project isolation)
  --> internal/garden (atomic Markdown + YAML write)
  --> internal/index (incremental FTS5 & relation edge upsert)
```

Every agent write is forced to `author: agent` and `review: unreviewed`. Empty `sources` are rejected; unsupported claims must explicitly declare `kind: agent_knowledge`.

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

## 6. V1 (0.1.0) scope

Included in `0.1.0`:
- Projects, technologies, concepts, usage links with decisions, and requested-note storage/MCP creation.
- Source attribution and derived trust labels.
- Understanding levels (`state.db`) and on-demand JSON export.
- Git-based project registration (remote URL normalization, monorepo subpath, local ID fallback).
- Directed typed relations with automatic inverse lookup and proposal approval workflow.
- MCP over HTTP with all 10 initial tools.
- Local web interface for browsing, searching, reviewing, managing proposals, and setting understanding levels.

Explicitly deferred beyond `0.1.0`:
- Requested-note UI and Mermaid/PlantUML viewers (`0.2.0`).
- Free-form user notes UI (`0.3.0`).
- Interactive relationship map visualization (`0.4.0`).
- Automated cross-agent verification runner and dedicated ticket entity (Later).

## 7. Anti-bloat rule

Before adding any feature, dependency, or abstraction to core:

1. Is it strictly required for Herbarium's stated purpose as a local-first learning notebook?
2. Does it belong in core, or can it stay optional/external (such as a local PlantUML renderer)?
3. Does it make storage or domain packages aware of transport details (`api` or `mcp`)?

If (1) is no, (2) is optional/external, or (3) is yes, it does not belong in core.
