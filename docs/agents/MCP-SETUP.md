# Connecting Herbarium to an MCP Client

Herbarium runs a **Streamable HTTP MCP server** inside the same process as the desktop app (or `herbarium serve`), listening by default on:

```text
http://127.0.0.1:4321/mcp
```

Unlike `stdio` MCP servers (which require `"command"` and `"args"` to spawn a subprocess), Herbarium stays running locally so a single owner writes to your Markdown files and SQLite databases. Because of this, you configure it by **URL**, not by `command`/`args`.

---

## Prerequisites

Make sure Herbarium is running first (either open **Herbarium Desktop** or run `herbarium serve --garden <path>`).

Verify the server is reachable:

```bash
curl http://127.0.0.1:4321/api/v1/health
```

---

## Antigravity (`mcp_config.json`)

Add `herbarium` inside your `"mcpServers"` object using `"serverUrl"`:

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

- The 4 tools above are **read-only** and safe to auto-allow.
- Add `"create_page"`, `"update_page"`, `"link_pages"`, `"propose_relation_type"`, `"record_decision"`, and `"create_requested_note"` to `alwaysAllow` if you want hands-free documentation writes (you can still toggle mutation permissions anytime in **Herbarium -> Settings -> Agents & Verification**).

---

## Cursor / Windsurf / VS Code

In clients that expect `"url"` for Streamable HTTP MCP servers:

```json
{
  "mcpServers": {
    "herbarium": {
      "url": "http://127.0.0.1:4321/mcp"
    }
  }
}
```

---

## Claude Code CLI

```bash
claude mcp add --transport http herbarium http://127.0.0.1:4321/mcp
```

---

## Agent Instructions & Automatic Skill (`SKILL.md`)

1. **MCP Handshake (`AGENTS.md`):** Herbarium sends its active [`AGENTS.md`](../../internal/agents/AGENTS.md) instructions plus the garden's configured `ui_language` (`es` / `en`) automatically during the MCP `initialize` handshake. You can inspect, edit (saved as `.herbarium/AGENTS.md`), reset, or copy it from **Settings -> 4. Agents & Verification**.
2. **Automatic Agent Skill (`SKILL.md`):** For clients that do not always prioritize MCP server instructions automatically, install Herbarium's lightweight global skill ([`skills/herbarium/SKILL.md`](../../skills/herbarium/SKILL.md)) in one click from **Settings -> 4. Agents & Verification -> Automatic Agent Skill**, or via CLI:

```bash
herbarium install-skill antigravity   # ~/.gemini/config/skills/herbarium/SKILL.md
herbarium install-skill claude        # ~/.claude/skills/herbarium/SKILL.md
herbarium install-skill cursor        # ~/.cursor/rules/herbarium.mdc
herbarium install-skill codex         # ~/.codex/skills/herbarium/SKILL.md
```

## Optional Outbound Webhooks (n8n / Automation)

To trigger self-hosted n8n workflows or local scripts whenever an agent records a page or decision, configure `webhooks` in **Settings -> 7. Webhooks & Automation** (or `.herbarium/config.yaml`). Each webhook supports optional per-event filters (`page_created`, `page_updated`, `page_deleted`, `decision_recorded`, `proposal_created`, `requested_note_created`) and a one-click **Test** button (`POST /api/v1/webhooks/test`). Webhooks are opt-in and disabled by default.

## Custom port

If you changed `listen_addr` in `<garden>/.herbarium/config.yaml` or via `--addr`, replace `127.0.0.1:4321` with your configured address.
