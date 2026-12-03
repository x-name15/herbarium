# Herbarium User Guide (Mini-Wiki)

Welcome to the Herbarium handbook. This guide summarizes every workspace, curation workflow, keyboard shortcut, and data tool available in **`v0.5.0`**.

---

## 1. Workspace Areas

### Projects (`projects/`)
Each registered repository has its own isolated Project page:
- **Mastery Progress Bar:** Shows at a glance how many technologies and concepts used by the project have reached `understood` or `mastered`.
- **Usages & Decision History:** Toggle between **By Technology** and **Timeline** (reverse-chronological) with instant filters by technology, text, ticket ID, or commit SHA.
- **Nested Key Commits:** Architectural decisions can nest important Git commits (`sha`, `summary`) added via MCP `record_decision` or inline **`+ Commit`**. Conventional Commit prefixes (`feat`, `fix`, `refactor`, `perf`, `chore`, etc.) automatically render colored semantic badges, and clicking any short SHA opens the commit in your OS default browser (GitHub, GitLab, or Bitbucket).
- **Quick Actions:** Jump straight to the project's **Relationship Map** (`Map`), edit inline (`Edit`), or open **`•••`** for **Copy AI Context** (`<project_context>` XML/Markdown briefing for external AI chats without MCP), **Export Dossier / Pliego** (full Markdown document), **Copy Markdown**, **Local Plugins**, or **Delete**.

### Technologies & Concepts (`technologies/`, `concepts/`)
- **Epistemic vs. Cognitive Axes:** Source trust (`Agent, sourced`, `Agent, no source`, `Reviewed by you`) is stored in Markdown frontmatter and is always independent from your personal understanding level (`new`, `seen`, `understood`, `mastered`) stored in `state.db`.
- **Category Taxonomy:** Technologies support optional categories (`language`, `framework`, `database`, `devops`, `library`, `tool`, `protocol`, `cloud`, `other`) with filter pills in the catalog.
- **Manual Relations (`+ Relation`):** Connect technologies or concepts directly from the UI using your Approved Vocabulary (including custom approved relation types).
- **Side-by-Side Alternatives Comparator:** Any outgoing or incoming `alternative_to` relation displays a **Compare** button opening a two-column side-by-side view with both pages and their recorded project decisions.

### Requested Notes & Free User Notes (`requested-notes/`, `notes/`)
- **Requested Notes:** Explanations or diagrams you explicitly ask your coding agent to write (`create_requested_note`), with **100% offline bundled Mermaid** rendering (zoom lightbox + SVG download) and optional local PlantUML support.
- **Free User Notes (`notes/`):** Personal notes with free-form `#tags` filtering and one-click starter templates (*Meeting / Context*, *Debug / Finding*, *Runbook / Commands*, *Mermaid*, *PlantUML*).
- **Bidirectional Associated Notes:** Linking a note to a Project, Technology, or Concept automatically surfaces it in that page's **Associated Notes** sidebar (and in MCP `get_project_context`). Use **`+ New note here`** to create a pre-linked note in one click.

---

## 2. Curation Tools

### Review Queue (*Por revisar*)
Centralizes pages that need your attention: `unreviewed` agent entries, `new` topics, and stale entries (`>90 days` since last update).

### Vocabulary & Relation Proposals (*Vocabulario*)
Herbarium ships with 7 canonical relation types (`uses`, `depends_on`, `implements`, `part_of`, `alternative_to`, `complements`, `requires`). When an agent needs a new relation type, it submits a proposal for you to **Approve** or **Reject**—approved custom types immediately appear in the Relationship Map and manual `+ Relation` form.

### Project-Scoped Relationship Map (*Mapa de Relaciones*)
Pure-SVG, 100% offline interactive dependency map scoped per project:
- Canonical curved multi-edge separation (bidirectional links never overlap).
- Auto-fit centered zoom (up to 145%), drag-to-arrange nodes, pan/zoom, **Re-layout**, and **SVG** export.
- Toggle pills for **Needs study** (amber dashed halo on `new`/`seen` nodes), **Usage** edges, and **Notes**, plus a live **Project Map Overview** inspector.

### Local Plugins (*Plugins*)
Connect any external CLI tool via `.herbarium/plugins/<id>/plugin.yaml` with a quick-jump submenu, live YAML hot-editor (`Ctrl+S`), and enable/disable toggle. See [`docs/PLUGINS.md`](PLUGINS.md) for the full schema, security model, and recipes.

---

## 3. Data, Health, Updates & Automation (Settings)

- **Garden Health Diagnostics (*Settings -> 3. Garden & Data*):** One-click scan detecting orphan technologies/concepts, broken note/relation links, and unsourced agent entries with clickable navigation.
- **Portability & Backups:**
  - **Export Backup (`.zip`):** Full portable snapshot of your garden (Markdown, vocabulary, `state.db`, config, plugins—excluding rebuildable `index.db`).
  - **Export JSON:** Portable learning-state export (`state.db`).
  - **Rebuild FTS5 Index:** Reconstruct `index.db` from plain Markdown files at any time.
- **Agents & Skill Installer (*Settings -> 4. Agents & Verification*):** Edit `.herbarium/AGENTS.md` live, copy MCP JSON config, or install the automatic `SKILL.md` in one click for Antigravity, Claude Code, Cursor, or Codex CLI. *(Note: `verification_mode: agent` is marked **Coming soon**—manual review remains active.)*
- **Webhooks (optional):** Forward live garden events (`POST JSON`) with per-event filters and a **Test** button to self-hosted n8n or local scripts.
- **Updates:** Choose **Stable** or **Pre-release** (with explicit confirmation warning). Herbarium performs a silent, non-intrusive update check on startup and shows a dismissible badge in the sidebar footer when a newer build is available (silent no-op when offline).

---

## 4. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` / `Cmd+K` | Open global FTS5 Search |
| `Esc` | Smart Back (returns to previous view or specimen) / close modal |
| `Alt+←` | Smart Back navigation |
| `Ctrl+S` / `Cmd+S` | Save while editing a page inline or editing `plugin.yaml` |
