# Changelog

All notable changes to Herbarium are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
