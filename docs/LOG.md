# Engineering Log

## 2026-11-30: Single Go binary with pure-Go SQLite (`modernc.org/sqlite`)

**Context:** Herbarium must run locally on Windows, macOS, and Linux as a single executable without requiring users to install a C compiler, database daemon, or Node.js runtime at execution time.
**Options considered:**
- Go + `mattn/go-sqlite3` (requires CGO and platform C toolchains).
- Go + `modernc.org/sqlite` (pure Go, built-in FTS5 support, zero CGO).
- Node.js/TypeScript backend + embedded SQLite (requires Node runtime or heavy packaging).
**Decision:** Use Go with `modernc.org/sqlite` and embed the built frontend via `//go:embed`.
**Consequences:** Cross-platform builds remain simple and self-contained. All database queries stay standard SQLite + FTS5 without CGO build friction.

---

## 2026-11-30: Official Go MCP SDK over HTTP in the same process

**Context:** Multiple coding agents must connect to Herbarium without file-locking races against the web UI.
**Options considered:**
- Separate stdio MCP binary plus a separate web server (introduces concurrent writers on Markdown and SQLite).
- Custom hand-rolled JSON-RPC 2.0 handler over HTTP.
- Official `github.com/modelcontextprotocol/go-sdk` mounted over HTTP inside `internal/server`.
**Decision:** Embed the official Go MCP SDK over HTTP (`/mcp`) in the same process as `/api/v1` and the embedded UI.
**Consequences:** Single writer owns garden files and SQLite connections, preventing lock contention, while maintaining protocol compliance with MCP clients.

---

## 2026-11-30: Preact + Vite + TypeScript for the embedded web interface

**Context:** The web interface focuses on fast reading, source inspection, and catalog browsing rather than heavy rich-text editing.
**Options considered:**
- React + Vite (larger bundle size for a lightweight embedded UI).
- Preact + Vite + TypeScript (minimal bundle, familiar component model, strict typing).
- Server-rendered Go HTML templates (harder to support interactive proposal approval, search, and future graph visualization).
**Decision:** Use Preact + Vite + TypeScript with domain models under `web/src/models` following Hungarian notation (`I*`, `E*`, `T*`).
**Consequences:** Small embedded static bundle inside the Go binary with clean separation between API transport (`web/src/services`) and views.

---

## 2026-11-30: Include `create_requested_note` tool in `0.1.0`

**Context:** `README.md` specifies 10 initial MCP tools including `create_requested_note`, while the requested-notes UI and diagram viewers are scheduled for `0.2.0`.
**Options considered:**
- Defer `create_requested_note` to `0.2.0` (ships 9 tools in `0.1.0` and changes the MCP surface later).
- Implement `create_requested_note` at the storage, service, and MCP layers in `0.1.0` and build its UI/viewers in `0.2.0`.
**Decision:** Ship all 10 initial MCP tools in `0.1.0`.
**Consequences:** The MCP contract documented in `docs/agents/AGENTS.md` and `docs/spec/mcp-tools.md` is stable from the first release.

---

## 2026-11-30: Wails desktop shell with system tray for upcoming UI phase

**Context:** Herbarium should feel like a dedicated desktop app while keeping its local `/mcp` server reachable for coding agents even when the user closes the window, without Electron's memory overhead.
**Options considered:**
- Electron + Node wrapper (high RAM footprint and separate runtime).
- Standalone CLI + browser tab (minimal footprint, weaker desktop UX).
- Wails (Go + native OS WebView + Preact) with system tray support and native installers (NSIS/DMG).
**Decision:** Target Wails + Preact for the upcoming UI phase while keeping the Go core (`internal/*`) completely decoupled from any UI shell.
**Consequences:** The backend can ship, test, and run standalone now, and Wails wraps the same `internal/service` and HTTP/MCP server once UI mockups are finalized.
