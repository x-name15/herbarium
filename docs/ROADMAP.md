# Herbarium — Roadmap

## Version map

| Version | Focus | Status |
| --- | --- | --- |
| `0.1.x` | Core garden, SQLite state + FTS5 index, unified rules, 10 MCP tools, HTTP API, Wails desktop app (Light/Dark + tray + NSIS installer) | Released |
| `0.2.x` | Requested notes UI, offline Mermaid & local PlantUML viewers, agent skill installer, Review Queue, Community links, and outbound webhooks | Released |
| `0.3.0` | Free-form user notes area (`notes/`), bidirectional Associated Notes, inline Markdown editor, and Project Pliego/Dossier export | Released |
| `0.4.x` | Project-scoped interactive relationship map, chronological Project Decision History timeline, guarded Pre-release channel confirmation, and agent package-granularity rules | Released |
| Later | Automated agent verification mode, optional project-level understanding setting, dedicated ticket entity if needed | Deferred |

---

## 0.1.0 — First working version

**What gets built:**
- Hybrid storage: Markdown + YAML frontmatter (`internal/garden`), SQLite learning state + JSON export (`internal/state`), rebuildable SQLite FTS5 index (`internal/index`).
- Git identity normalization and explicit project registration (`internal/registry`).
- Relation vocabulary (`vocabulary/relations.yaml`) with 7 default directed types, automatic inverse display, and pending proposal workflow (`internal/vocabulary`).
- Unified business rule layer (`internal/service`) enforcing agent attribution, mandatory sources, slug/alias deduplication, and project isolation.
- MCP server over HTTP (`internal/mcp`) with all 10 initial tools and embedded `internal/agents/AGENTS.md` prompt.
- HTTP JSON API (`internal/api`) and Wails v2 native desktop interface (`desktop/frontend/`) with offline fonts/icons, system tray, and NSIS installer.

**Done when:**
- `go vet ./...`, `go test -race ./...`, and `go build ./cmd/herbarium` pass with zero errors.
- Running `herbarium init` and `herbarium serve` starts a single binary serving `/api/v1`, `/mcp`, and the embedded UI.
- An MCP client can run `get_project_context`, `check_pages`, `create_page`, `record_decision`, `link_pages`, `propose_relation_type`, and `create_requested_note` against a live garden and see results immediately in the web UI.

---

## 0.2.x — Requested notes, offline diagrams, and curation UX

**What was built:**
- Requested notes workspace view (`RequestedNotesView`), creation modal, linked entity chips, and `POST /api/v1/requested-notes`.
- 100% offline Mermaid diagram renderer (`DiagramBlock`) with theme sync, zoom lightbox, and SVG download, plus optional local PlantUML server support.
- One-click `SKILL.md` installer (UI + `herbarium install-skill` CLI) and automatic `ui_language` alignment for MCP agents.
- Review Queue (`Por revisar`) with stale specimen (`>90d`) detection, Community feedback links, 1-click Markdown copy, two-step page deletion (`DELETE /api/v1/pages/{slug}`), `Esc` navigation shortcut, Stable/Pre-release update check, and optional outbound local webhooks with per-event filters & one-click Test dispatch (n8n / automation).

**Done when:**
- A user can request or view a note containing Mermaid blocks rendered locally with no external network calls, review pending/stale entries in one place, and optionally wire local webhooks.

---

## 0.3.0 — Free user notes & Project Dossier (*Pliego*)

**What gets built:**
- Free-form user notes (`notes/`) creation, inline editing, and optional linking to projects, technologies, and concepts in the UI.
- One-click **Project Dossier (*Pliego*)** Markdown export combining a project's overview, used technologies, recorded decisions, and diagrams into a single portable document.

**Done when:**
- User notes are indexed in FTS5, editable in the UI, and stored as plain Markdown with `author: user`, and any project can be exported as a self-contained Markdown dossier.

---

## 0.4.x — Project-scoped Relationship map & Decision History timeline

**What was built:**
- Project-scoped interactive mycelium relationship graph (`GET /api/v1/graph` + `RelationshipMapView.tsx`) built from indexed directed relations, project usage links, and optional note links, with canonical curved multi-edge separation, dot-grid canvas, localized relation labels, `Re-layout`, and a live Project Map Overview inspector.
- Visual **Needs study** dashed halo for pages whose understanding level is not yet `understood` or `mastered`.
- Chronological **Project Decision History** timeline aggregating `decisions[]` across a project's usage pages (date, ticket, chosen option, rationale, and rejected alternatives).
- Explicit confirmation prompt before switching to the **Pre-release** update channel in Settings, and explicit anti-transitive-dependency rules in `AGENTS.md` / `SKILL.md`.

**Done when:**
- Users can inspect each project's dependency and relation map without whole-garden clutter, read relation reasons on edges without label overlap, navigate directly to any node page, review a project's chronological architecture decision history with nested key commits, create manual relations from the UI, copy token-efficient AI project context, and run local Garden Health diagnostics.

---

## 0.5.0 — Localhost Hardening, External Local Plugins, Alternatives Comparator & `.zip` Backup

**What was built:**
- **Localhost Security Hardening:** Strict loopback `Host` validation (DNS rebinding defense on `/api/*` and `/mcp*`), `Origin` checks on mutating endpoints, and an in-memory ephemeral `X-Herbarium-Token` passed exclusively through Wails Desktop bindings.
- **External Local Plugin System (`internal/plugins/` + `PluginsView.tsx`):** Declarative manifests in `.herbarium/plugins/<name>/plugin.yaml` executed on-demand via Go `exec.CommandContext` (no shell, never exposed to MCP, explicit SHA-256 hash confirmation). Works with any local CLI (`npx @mrjacket/smile`, `npx repomix`, Python/Go/Rust tools) with a dedicated **Plugins** sidebar workspace (quick-jump submenu, live YAML hot-editor, enable/disable toggle) and optional `local_path` per project.
- **Side-by-Side Alternatives Comparator (`alternative_to`):** Two-column visual comparison of technologies/concepts linked via `alternative_to`, surfacing recorded project decisions side by side.
- **One-Click Full Garden `.zip` Backup:** Portable `.zip` export of the garden directly from Settings (excluding rebuildable `index.db`).
- **Settings Transparency:** Clear `Coming soon` badge on `verification_mode: agent`.

**Done when:**
- Developers can safely run local CLI plugins (`@mrjacket/smile`, `repomix`, etc.) from Herbarium Desktop with `Host`/`Origin`/token hardening, compare `alternative_to` technologies side by side, and export full `.zip` garden backups offline.
