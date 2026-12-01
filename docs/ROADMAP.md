# Herbarium — Roadmap

## Version map

| Version | Focus | Status |
| --- | --- | --- |
| `0.1.x` | Core garden, SQLite state + FTS5 index, unified rules, 10 MCP tools, HTTP API, Wails desktop app (Light/Dark + tray + NSIS installer) | Released |
| `0.2.0` | Requested notes UI, offline Mermaid & optional local PlantUML diagram viewers, and agent skill installer | Released |
| `0.3.0` | Free-form user notes area (`notes/`) | Planned |
| `0.4.0` | Interactive navigable relationship map filterable by project | Planned |
| Later | Automated agent verification mode, optional project-level understanding setting, dedicated ticket entity if needed | Deferred |

---

## 0.1.0 — First working version

**What gets built:**
- Hybrid storage: Markdown + YAML frontmatter (`internal/garden`), SQLite learning state + JSON export (`internal/state`), rebuildable SQLite FTS5 index (`internal/index`).
- Git identity normalization and explicit project registration (`internal/registry`).
- Relation vocabulary (`vocabulary/relations.yaml`) with 7 default directed types, automatic inverse display, and pending proposal workflow (`internal/vocabulary`).
- Unified business rule layer (`internal/service`) enforcing agent attribution, mandatory sources, slug/alias deduplication, and project isolation.
- MCP server over HTTP (`internal/mcp`) with all 10 initial tools and a low-token `docs/agents/AGENTS.md` prompt.
- HTTP JSON API (`internal/api`) and embedded Preact + TypeScript web interface (`web/`).

**Done when:**
- `go vet ./...`, `go test -race ./...`, and `go build ./cmd/herbarium` pass with zero errors.
- Running `herbarium init` and `herbarium serve` starts a single binary serving `/api/v1`, `/mcp`, and the embedded UI.
- An MCP client can run `get_project_context`, `check_pages`, `create_page`, `record_decision`, `link_pages`, `propose_relation_type`, and `create_requested_note` against a live garden and see results immediately in the web UI.

---

## 0.2.0 — Requested notes and diagrams

**What gets built:**
- Requested notes workspace view and creation form in the web UI.
- In-browser Mermaid diagram renderer.
- Optional local PlantUML renderer integration configured by the user.

**Done when:**
- A user can request or view a note containing Mermaid blocks rendered locally with no external network calls.

---

## 0.3.0 — Free user notes

**What gets built:**
- Free-form user notes (`notes/`) creation, editing, and optional linking to projects, technologies, and concepts in the web UI.

**Done when:**
- User notes are indexed in FTS5, editable in the UI, and stored as plain Markdown with `author: user`.

---

## 0.4.0 — Relationship map

**What gets built:**
- Interactive mycelium relationship graph built from indexed directed relations and usage links.
- Project filter and visual distinction for pages whose understanding level is not yet `understood` or `mastered`.

**Done when:**
- Users can filter the graph by project, inspect relation reasons on edges, and navigate directly to any node page.
