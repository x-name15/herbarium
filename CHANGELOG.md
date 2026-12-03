# Changelog

All notable changes to Herbarium are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.0] - 2026-12-03 — Localhost Security Hardening, External Local Plugins, Alternatives Comparator, and Full `.zip` Garden Backup

### Security
- **Localhost `Host` / `Origin` validation (`internal/api/router.go`, `internal/server/server.go`):** Rejects non-loopback `Host` headers (`403 Forbidden`, defending against DNS rebinding on both `/api/*` and `/mcp*`) and blocks external `Origin` headers on mutating API requests.
- **Ephemeral Desktop session token (`X-Herbarium-Token`):** Herbarium Desktop generates a 32-byte in-memory cryptographic token on startup exposed only via Wails native bindings (`GetStatus()`), required on all mutating `/api/v1/*` requests, all `/api/v1/plugins/*` routes, and `/api/v1/garden/backup`.
- **Strict MCP plugin isolation:** Local plugins are never exposed to `/mcp`, execute directly via `exec.CommandContext` without a shell, and require explicit UI confirmation matching the current `plugin.yaml` SHA-256 hash.

### Added
- **External Local Plugin System (`internal/plugins/`, `PluginsView.tsx`, `Sidebar.tsx`, `PageDetailView.tsx`):**
  - Dedicated **Plugins** sidebar workspace with quick-jump submenu pills, generic `project`/`garden` YAML templates, a **live YAML hot-editor** (`plugin.yaml` with `Ctrl+S`), and an **enable/disable toggle**.
  - Optional `local_path` on Projects (with Wails native folder picker) so project-scoped plugins resolve `{{project_path}}` cleanly from the Project `•••` menu, routing output to `clipboard`, an in-app `markdown`/`text` viewer, or saving directly as an associated Note.
- **Side-by-Side Alternatives Comparator (`ComparatorModal.tsx`):** Technologies and Concepts linked via `alternative_to` display a **Compare** button opening a two-column comparison of both pages alongside their recorded project decisions.
- **One-Click Full `.zip` Garden Backup (`GET /api/v1/garden/backup`, `SettingsView.tsx`):** Streams a portable `.zip` snapshot of all Markdown files, vocabulary, learning `state.db`, config, and plugins (excluding rebuildable `index.db`).

### Changed
- **Settings transparency (`SettingsView.tsx`):** Added an explicit **`Coming soon`** badge and note on the *Agent-assisted verifier* card (`verification_mode: agent`) clarifying that it currently stores the preference only while manual review remains active.

---

## [0.4.2] - 2026-12-03 — Nested Decision Commits, Project Mastery Bar, Manual Relations, AI Context, and Garden Health

### Added
- **Nested key commits under Decisions (`model.CommitRef`, MCP `record_decision`, `POST /api/v1/usages/{slug}/decisions/{index}/commits`):** Important Git commits (`sha`, `summary`, `date`) can be nested under architectural decisions via MCP or inline **`+ Commit`** in the UI, rendered as a clean sub-tree with clickable GitHub/GitLab/Bitbucket commit links (opened in the OS default browser) and included in exported Project Pliegos/Dossiers.
- **Project Study Progress Bar (`PageDetailView.tsx`):** Displays live mastery progress (`understood` / `mastered` vs total used technologies & concepts) directly in Project headers.
- **Manual Relation creation from UI (`+ Relation`):** Create directed relations directly on Technology and Concept pages using the garden's Approved Vocabulary (including custom approved types).
- **Project Timeline quick filters:** Filter chronological decisions by technology and search text, ticket ID, or commit SHA.
- **Copy AI Context (`GET /api/v1/projects/{slug}/ai-context`):** One-click token-efficient `<project_context>` XML/Markdown briefing on Project pages for pasting into external AI chats without MCP.
- **Garden Health Diagnostics (`GET /api/v1/health/garden`, `SettingsView.tsx`):** One-click scan in *Settings -> 3. Garden & Data* surfacing clickable orphan technologies/concepts, broken note/relation links, and unsourced agent entries.
- **Runbook / Commands note template (`NotesView.tsx`):** Added a third quick template for recurring project commands and troubleshooting steps.

---

## [0.4.1] - 2026-12-03 — Project-scoped Relationship Map polish, smart navigation, startup update check, and Pre-release confirmation

### Added
- **Silent startup update check (`services/updates.ts`, `App.tsx`, `Sidebar.tsx`):** On app launch, Herbarium quietly checks GitHub Releases against your configured update channel (`stable` or `prerelease`); if a newer build exists, a dismissible upgrade pill appears in the sidebar footer (and does nothing silently when offline).
- **Smart back-navigation history (`App.tsx`, `PageDetailView.tsx`):** Pressing **Back**, `Esc`, or `Alt+←` now returns to the exact previous screen or specimen (Relationship Map, Review Queue, Search, parent Project, etc.) with a contextual label.
- **Project-to-Map shortcut, SVG export, and Usage edge toggle:** Added a **Map** button in Project headers to jump straight to that project's graph, an **SVG** download button in the Relationship Map toolbar, and a **Usage** edge-layer toggle pill.

### Changed
- **Project-scoped Relationship Map (`RelationshipMapView.tsx`):** Removed the cluttered whole-garden graph option so the map always focuses cleanly on a selected project; added a subtle dot-grid canvas, styled toggle pills (`Needs study`, `Notes`), localized node/edge counters and human-readable relation labels, a `Re-layout` button, and a live Project Map Overview list in the right inspector when no node or edge is selected.
- **Agent curation instructions (`AGENTS.md`, `SKILL.md`):** Documented explicit stack-agnostic architectural granularity rules forbidding transitive dependency-tree / lockfile dumps from any package manager and guiding first-level libraries/packages to `technology` (`category: library`/`tool`).

### Fixed
- **Bidirectional edge label overlap:** Fixed quadratic Bézier curve offset math in `RelationshipMapView.tsx` to use a canonical normal vector so opposite-direction edges between the same node pair always bend apart cleanly without colliding labels, and added smart auto-fit centering (up to 145% zoom) on load, Re-layout, and Fit.
- **Pre-release channel safety (`SettingsView.tsx`):** Switching from **Stable** to **Pre-release** now requires an explicit confirmation step warning that pre-release builds may contain experimental changes or bugs.
- **Long pre-release version overflow (`Sidebar.tsx`):** Compacted pre-release tags in the sidebar header (`vX.Y.Z-pre` with full version tooltip) and added `overflow-x-hidden` so long pre-release strings never trigger a horizontal scrollbar.
- **External links in Desktop mode (`openExternalUrl`):** Community, repository, release, source, and Markdown links now open in the user's default OS browser via Wails `BrowserOpenURL` instead of spawning an embedded WebView2 child window.

---

## [0.4.0] - 2026-12-02 — Interactive Relationship Map and Chronological Project Decision History

### Added
- **Interactive Relationship Map (`Mapa de Relaciones`):** Unlocked sidebar route backed by `GET /api/v1/graph` (`internal/service/graph.go`) and a pure-SVG offline mycelium graph (`RelationshipMapView.tsx`) featuring:
  - Deterministic force-directed layout with node dragging, canvas panning, mouse-wheel zoom, and `+` / `-` / `Fit` controls.
  - Project scope filter (`Entire garden` or per-project isolation), optional `Show notes` toggle, instant node search spotlight, and 1-hop hover neighborhood focus.
  - Curved multi-edge separation with directional arrowheads, relation labels, and clickable edge/node inspector showing explicit connection reasons and one-click navigation.
  - Visual **Needs study** dashed amber halo around technologies and concepts still in `new` or `seen` understanding stages.
- **Chronological Project Decision History (*Archivo Histórico de Decisiones*):** Added a **By Technology / Timeline** switcher inside Project pages (`PageDetailView.tsx`) displaying all architectural decisions in reverse-chronological order with date, ticket, clickable technology/concept badge, rationale, and discarded alternatives.

---

## [0.3.0] - 2026-12-01 — Free User Notes, bidirectional Associated Notes, inline Markdown editor, and Project Pliego export

### Added
- **Free User Notes (`Notas` / `notes/`):** Unlocked sidebar workspace with live SSE counter, `NotesView` with free-form `#tags` filtering, quick 1-click templates (*Meeting / Context*, *Debug / Finding*, *Mermaid*, *PlantUML*), and links to Projects, Technologies, and Concepts.
- **Bidirectional Associated Notes (`Notas asociadas`):** Projects, Technologies, and Concepts now display all linked `note` and `requested_note` pages in their detail sidebar with a **`+ New note here`** shortcut pre-linking the current page; `get_project_context` (MCP) also surfaces lightweight `linked_notes` summaries without body bloat.
- **Inline Markdown Editor (`PageDetailView`):** Edit any page's title, category, tags, and Markdown body right inside Herbarium with a live **Write / Preview** toggle (including live Mermaid rendering); saving as the human user automatically marks the page as **Reviewed by you** (`reviewed_by: user`).
- **One-click Project Pliego / Dossier Export (`GET /api/v1/projects/{slug}/dossier`):** Compiles a self-contained localized Markdown document (`<slug>-pliego.md` / `<slug>-dossier.md`) combining project overview, stack & architectural decisions, associated notes/diagrams, and sources.

---

## [0.2.3] - 2026-12-01 — Page deletion, webhook event filters, and Settings quick-jump navigation

### Added
- **Delete page** support (`DELETE /api/v1/pages/{slug}` + `Service.DeletePage`) with a two-step **Delete / Confirm** button in `PageDetailView` that removes the Markdown file, cleans `index.db`, and broadcasts `page_deleted` over SSE.
- Per-webhook **event filter chips** (`All events`, `page_created`, `page_updated`, `page_deleted`, `decision_recorded`, `proposal_created`, `requested_note_created`) in **Settings -> 7. Webhooks & Automation**.
- Quick-jump section navigation pills in the Settings header for instant scrolling across all 8 sections.

### Changed
- Split **Webhooks & Automation** (`7.`) and **Updates & About** (`8.`) into dedicated Settings sections, keeping **2. Desktop App & MCP Server** focused on the MCP endpoint and system tray.

---

## [0.2.2] - 2026-12-01 — Community links, Review Queue, stale specimen indicator, outbound webhooks, and update channels

### Added
- **Community** sidebar section with direct **Feedback & Ideas** (GitHub issue template chooser) and **GitHub & Releases** links.
- **Review Queue (`Por revisar`)** workspace under **Curation** with live pending badge, filters (*All* / *Unreviewed* / *New* / *Stale >90d*), stale specimen age badges, and one-click **Mark reviewed** and understanding progression actions.
- One-click **Copy Markdown** button on specimen detail headers and **Download SVG** export button on rendered Mermaid diagrams.
- Optional outbound local **Webhooks** (`webhooks` in `.herbarium/config.yaml`) dispatching live `POST` JSON events to self-hosted n8n workflows or local automation scripts (disabled by default), with a one-click **Test** button (`POST /api/v1/webhooks/test`).
- **Stable / Pre-release** update channel selector (`desktop.update_channel`) paired with the manual, opt-in **Check for updates** button in **Settings -> Desktop App & MCP Server**.
- `Esc` keyboard shortcut to dismiss open detail sheets and modals quickly alongside `Ctrl+K`.

---

## [0.2.1] - 2026-12-01 — Agent support feedback link, PlantUML UX hints, trust bar polish, and Vitest security bump

### Added
- GitHub issue template (`.github/ISSUE_TEMPLATE/agent_support.md`) and a direct **"Want support for another coding agent? Send us feedback"** link inside **Settings -> Automatic Agent Skill**.
- **Insert PlantUML** starter button in the **New Requested Note** modal and a clear local PlantUML server setup hint in **Settings -> Diagrams**.

### Changed
- Grouped the trust badge and **Mark reviewed** button together in single-column specimen headers and moved the explanatory caption outside the inner box to eliminate excessive whitespace.
- Upgraded `vitest` devDependency to `^5.1.2` to resolve `@vitest/mocker` and `tinypool` audit advisories (`0 vulnerabilities`).

---

## [0.2.0] - 2026-12-01 — Requested notes UI, offline Mermaid & local PlantUML diagrams, and agent skill installer

### Added
- **Requested Notes workspace (`Notas solicitadas`):** Unlocked sidebar navigation with live SSE counter, `RequestedNotesView` (search, trust filter, linked pages selector, and **New Requested Note** modal with Mermaid starter button), clickable linked entity chips in `PageDetailView`, and `POST /api/v1/requested-notes`.
- **100% offline Mermaid diagram viewer (`DiagramBlock.tsx`):** Local bundled `mermaid` rendering inside `MarkdownView` with Light/Dark botanical theme alignment, **Diagram / Source** toggle, copy button, and fullscreen zoom lightbox (enabled by default).
- **Optional local PlantUML renderer:** Renders `` ```plantuml `` blocks via standard deflate+base64 encoding against the user's configured `diagrams.plantuml_renderer_url`, with graceful raw-source fallback.
- **One-click Agent Skill installer (`SKILL.md`):** Added `GET /api/v1/agents/skill`, `POST /api/v1/agents/skill/install`, CLI `herbarium install-skill <antigravity|claude|cursor|codex>`, and an in-app installer card in **Settings -> Agents & Verification**.

### Changed
- Injected the garden's active `ui_language` (`es` / `en`) into MCP `ServerOptions.Instructions` and `get_project_context` responses so coding agents automatically write notes, titles, and decisions in the user's configured language.
- Localized auto-generated usage page titles/bodies (`"%s usa %s"` / `"Cómo %s usa %s."` in Spanish) and completed the `es`/`en` Spanglish cleanup across modals, loading states, and Settings labels.

---

## [0.1.5] - 2026-12-01 — Rich Markdown rendering, technology categories, and portable agent skill

### Added
- Optional `category` taxonomy (`language`, `framework`, `database`, `devops`, `library`, `tool`, `protocol`, `cloud`, `other`) for technology pages across Markdown frontmatter, SQLite index (with automatic column migration), MCP tool schemas, and localized category filter pills & badges in `CatalogView` and `PageDetailView`.
- Portable agent skill (`skills/herbarium/SKILL.md`) for automatic Herbarium detection in Antigravity, Claude Code, Cursor, and Codex.

### Changed
- Upgraded `MarkdownView` to render `**bold**`, `*italic*`, nested inline `` `code` ``, `[links](url)`, ordered lists, horizontal rules, and language-tagged fenced code blocks cleanly without `dangerouslySetInnerHTML`.
- Hid the empty **Relations** inspector card on Project and Concept pages when no directed/inverse relations exist, keeping it always visible on Technologies.
- Removed the duplicate **Copy AGENTS.md** button from Settings Section 2 (kept alongside **Edit AGENTS.md** in Section 4) and aligned the Epistemic Trust badge/button row cleanly in two-column layouts.

---

## [0.1.4] - 2026-12-01 — Offline fonts, real-time MCP sync, editable AGENTS.md, and instant Windows splash

### Added
- Pure-Go native Win32 startup splash window (`desktop/splash_windows.go`) launched before Wails/WebView2 initialization and dismissed automatically on `OnDomReady`, giving immediate visual feedback on double-click during Windows cold-start.
- Real-time garden synchronization via Server-Sent Events (`GET /api/v1/events`) so pages, usages, and proposals written by MCP agents appear live in the UI, alongside a manual **Refresh** button in the sidebar.
- Editable per-garden `AGENTS.md` instructions (`.herbarium/AGENTS.md`) via `GET/PUT/DELETE /api/v1/agents/instructions` and an in-app **Edit AGENTS.md** editor with **Reset to default** in **Settings -> Agents & Verification**; new MCP sessions automatically serve the customized prompt.
- Offline-bundled `@fontsource` typography (`EB Garamond`, `Inter`, `JetBrains Mono`, `Manrope`) and `material-symbols` icons embedded directly inside the desktop binary so Herbarium works 100% offline with local AI agents.
- Clickable `repo` source links in specimen detail views (resolving `path@commit` against GitHub/GitLab/Bitbucket remotes) plus one-click copy for local paths.
- Explicit `jsonschema` descriptions for `model.Source` (`repo`, `docs`, `web`, `agent_knowledge`, `user`) and `service.CreatePageInput` fields so MCP agents see valid source kinds and page types directly in tool schemas.

### Changed
- Upgraded built-in `internal/agents/AGENTS.md` with structured Markdown templates per page type (`project`, `technology`, `concept`) and explicit source-kind rules for higher-quality, scannable agent notes.
- Started the system tray before `wails.Run` and removed all external Google Fonts CDN links from `desktop/frontend/index.html`.
- Tightened the Epistemic Trust card layout on specimen detail pages to eliminate excess whitespace.
- Renamed Settings display title label from `"Vault Display Title"` to `"Cured Herbarium Title"` (`en`) / `"Nombre del herbario curado"` (`es`) to match the *Special Herbs* botanical inspiration.

### Fixed
- Injected `internal/version.Version`, `Commit`, and `BuildDate` via `-ldflags` during `wails build` in `.github/workflows/release.yml` so desktop releases display the real version instead of `vdev`.
- Automatically registered `project` pages created via `create_page` (MCP or API) in `.herbarium/registry.json` so subsequent `get_project_context` and `record_decision` calls recognize them immediately.

---

## [0.1.3] - 2026-12-01 — Embedded agent instructions, localized tray, instant startup, and clean quit

### Added
- Embedded canonical agent protocol (`internal/agents/AGENTS.md`) delivered automatically in MCP `ServerOptions.Instructions`, exposed at `GET /api/v1/agents/instructions`, and copyable in one click via **Copy AGENTS.md** in Settings.
- **Switch Garden** button in **Settings -> Garden & Data** to change the active garden folder without editing `app.json`.
- Herbarium botanical logo in `README.md`.

### Changed
- Localized Windows/macOS/Linux system tray menu (`es` / `en`) synchronized automatically with `ui_language`.
- Made desktop garden startup non-blocking so the window opens immediately with a localized loader while polling `ready` status.
- Cached last-used `ui_language` and `theme` in `localStorage` to eliminate default theme/language flashes on startup before `.herbarium/config.yaml` finishes loading.
- Synced `docs/ARCHITECTURE.md` and `docs/ROADMAP.md` with the Wails desktop layout and `0.1.x` release state.

### Fixed
- Pinned Windows WebView2 user data directory (`WebviewUserDataPath`) to `%APPDATA%\Herbarium\webview2` so versioned portable executables reuse one shared folder instead of creating a new folder per release.
- Ensured **Quit Herbarium** from the system tray stops the HTTP/MCP server, closes SQLite handles, and terminates the process cleanly without lingering in Task Manager.
- Added `bindings` to desktop Go build tags (`//go:build desktop || bindings`) so Wails v2 binding generation succeeds cleanly.

---

## [0.1.2] - 2026-12-01 — System tray, Wails CORS fix, startup loader, and dynamic MCP config copy

### Added
- Native Windows/macOS/Linux system tray (`desktop/tray.go`) with Herbarium leaf icon and actions to restore the window, inspect the live MCP endpoint, or quit cleanly.
- Wails `SingleInstanceLock` so reopening the desktop executable focuses the existing hidden window instead of starting a conflicting instance.
- Startup loading screen while connecting to the local garden and a dynamic **Copy MCP JSON** button in Settings reflecting active `tools_policy` permissions.

### Changed
- Renamed headless CLI release assets to `herbarium-cli_<version>_<os>_<arch>` to distinguish them cleanly from `herbarium-installer` and `herbarium-portable`.

### Fixed
- Allowed Wails WebView local origins (`http://wails.localhost`, `https://wails.localhost`, `wails://wails.localhost`) in `internal/api` CORS middleware so Settings and persisted `.herbarium/config.yaml` preferences load properly in the desktop binary.
- Bound the HTTP/MCP TCP listener synchronously during `OpenGarden` (`internal/server`) to eliminate startup races and synced `minimize_to_tray` updates to OS `app.json`.

---

## [0.1.1] - 2026-12-01 — Botanical app icon, Windows installer naming, and MCP setup guide

### Added
- Official Herbarium botanical application icon (`desktop/build/appicon.png`) and web favicon (`desktop/frontend/public/favicon.png`).
- Dedicated MCP client setup guide in `docs/agents/MCP-SETUP.md` with copy-pasteable Streamable HTTP configurations for Antigravity, Cursor, Windsurf, VS Code, and Claude Code.

### Changed
- Renamed Windows desktop release assets to `herbarium-installer_<version>_windows_amd64.exe` and `herbarium-portable_<version>_windows_amd64.exe` to clearly distinguish the NSIS installer from the standalone portable binary.
- Updated `develop` pre-release tags to include the UTC build date (`v<version>-pre.<YYYYMMDD>.<short-sha>`).
- Renamed the sidebar relation proposals entry to `Vocabulary` / `Vocabulario` while keeping the pending proposals badge.

### Fixed
- Built `desktop/frontend` prior to `wails build` and installed NSIS on the Windows release runner so both the NSIS installer and portable binary are packaged reliably.
- Ignored `.vite/` development cache directories in `.gitignore`.

---

## [0.1.0] - 2026-11-30 — Core knowledge garden, MCP server, HTTP API, and Wails desktop app

### Added
- Hybrid local-first storage engine combining Markdown with YAML frontmatter (`internal/garden`), SQLite learning state (`state.db`) with JSON export (`internal/state`), and a rebuildable SQLite FTS5 search and relation index (`index.db`, `internal/index`).
- Git-based project registration using normalized remote URLs, monorepo subpaths, and garden-scoped local identifiers (`internal/registry`).
- Extensible relation vocabulary (`vocabulary/relations.yaml`) and pending proposal queue (`internal/vocabulary`).
- Persistent user configuration (`.herbarium/config.yaml`, OS launcher `app.json`, environment overrides, and `/api/v1/settings`) covering vault title, interface language (`en`/`es`), theme (`system`/`light`/`dark`), configured agents, verification mode and verifier agent, fine-grained MCP `tools_policy`, desktop tray preferences, optional project understanding levels, search limit, timeouts, and optional diagram renderer URLs (`internal/config`).
- Unified business rule layer (`internal/service`) enforcing agent attribution, mandatory source declarations, canonical slug and alias deduplication, project isolation with cross-project `precedent` labeling on search, and vocabulary-governed relations.
- MCP server over HTTP (`/mcp`) using the official Go MCP SDK (`github.com/modelcontextprotocol/go-sdk`) with all 10 initial tools (`get_project_context`, `search_pages`, `check_pages`, `get_page`, `create_page`, `update_page`, `link_pages`, `propose_relation_type`, `record_decision`, `create_requested_note`) and user-configurable mutation permissions.
- Local HTTP JSON API (`/api/v1/*`) and CLI entry point (`cmd/herbarium`: `init`, `serve`, `rebuild-index`, `version`).
- Wails v2 desktop application (`desktop/`) with Preact + TypeScript + Tailwind CSS v4 frontend, dual Light (`Botanical Knowledge Archive`) and Dark (`Nocturnal Herbarium`) themes, English/Spanish i18n, and all v0.1.0 workspace views (Onboarding, Catalogs, Specimen Detail, Global FTS5 Search with `precedent` callouts, Relation Proposals, and Notion-style Settings).
- GitHub Actions CI (`herbarium Entry Gate`) verifying Go and frontend builds/tests, plus automated `herbarium Release` workflow publishing cross-platform CLI binaries and Windows Wails NSIS installers (`develop` pre-releases and `main` releases).
- Centralized Go test suite under `internal/tests`, low-token agent protocol in `docs/agents/AGENTS.md`, master design and specifications in `docs/`, and a sample garden in `examples/garden/`.
