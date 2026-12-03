# Local Plugins Guide

Herbarium includes an optional, **100% local-first plugin engine** (`internal/plugins/`) that lets you connect any external CLI tool you already use on your machine—Node.js (`npx`), Python (`uvx`), Go, Rust, or custom scripts—without embedding heavy runtimes into Herbarium's single Go binary.

---

## 1. Where plugins live

Each plugin is a single declarative YAML manifest stored inside your garden directory:

```text
<garden>/.herbarium/plugins/<plugin-id>/plugin.yaml
```

You can create, edit in real time, enable/disable, or delete plugins directly from the **Plugins** section in the Herbarium Desktop sidebar.

---

## 2. Manifest schema (`plugin.yaml`)

```yaml
id: my-project-plugin
name: "My Project Plugin"
description: "Run a local CLI command on the active project"
enabled: true
scope: project           # project | garden
command: ""              # executable name or absolute path (no shell interpolation)
args:
  - "{{project_path}}"
timeout_seconds: 60      # default: 60, max: 300
output: markdown         # markdown | text | clipboard | note
```

| Field | Required | Allowed values / notes |
| :--- | :--- | :--- |
| `id` | Yes | Slug matching `^[a-z0-9][a-z0-9_-]{0,63}$`; must match folder name. |
| `name` | Yes | Human-readable label displayed in the Plugins submenu and Project `•••` menu. |
| `description` | No | Short summary shown in the Plugins workspace. |
| `enabled` | Yes | `true` or `false`. Disabled plugins are hidden from runners and rejected by the API. |
| `scope` | Yes | `project` (runs from a Project's `•••` menu) or `garden` (runs from the Plugins view). |
| `command` | Yes | Direct executable name on `PATH` or absolute binary path. **Never** run via `sh -c` or `cmd /c`. |
| `args` | No | List of individual argument strings passed directly to `exec.CommandContext`. |
| `timeout_seconds` | No | Execution timeout in seconds (default `60`, capped at `300`). |
| `output` | No | `markdown` (default), `text`, `clipboard`, or `note`. |

---

## 3. Template variables

Herbarium safely substitutes the following placeholders inside each item of `args`:

| Variable | Resolves to |
| :--- | :--- |
| `{{project_path}}` | The project's saved local checkout directory (`repository.local_path`). |
| `{{project_slug}}` | Canonical slug of the active project. |
| `{{garden_dir}}` | Absolute path to your active Herbarium garden folder. |

> **Tip:** If a `scope: project` plugin uses `{{project_path}}` and the project does not have a `local_path` configured yet, Herbarium prompts you to pick the folder using the native OS folder picker before running.

---

## 4. Output modes

- **`markdown`** — Renders `stdout` in an in-app modal using Herbarium's Markdown & diagram viewer, with one-click **Copy** and **Save as Note** (linked to the active project).
- **`text`** — Displays `stdout`/`stderr` in a clean monospace viewer with **Copy** and **Save as Note**.
- **`clipboard`** — Copies `stdout` directly to your clipboard and shows a confirmation badge (ideal for repository packers or prompt generators).
- **`note`** — Displays output ready to save as an associated user note linked to the project.

---

## 5. Security model

Because local plugins execute real commands on your machine, Herbarium enforces strict defense-in-depth:

1. **Zero MCP access:** AI coding agents connected to `/mcp` can **never** list, create, edit, enable, or execute plugins.
2. **No shell invocation:** Go executes `exec.CommandContext(ctx, command, args...)` directly—shell metacharacters (`;`, `|`, `&&`, `` ` ``) are never interpreted.
3. **Explicit SHA-256 confirmation:** Every run requires the UI to pass the current `plugin.yaml` SHA-256 hash after displaying the exact resolved command and arguments for human approval.
4. **Localhost hardening:** All `/api/v1/plugins/*` routes require strict loopback `Host` (`127.0.0.1` / `localhost` / `::1` / `wails.localhost`), allowed local `Origin`, and the ephemeral in-memory `X-Herbarium-Token` exposed exclusively via Wails Desktop bindings.
5. **Output & time caps:** `stdout` and `stderr` are capped at 2 MiB each, and every run is bounded by `timeout_seconds` (max 300s).

---

## 6. Example recipes (user-defined)

Herbarium does not bundle or hardcode any third-party tool. Below are generic examples showing how you can wire your own CLI tools:

### Repository context packer to clipboard (`npx`)
```yaml
id: repo-pack
name: "Repo Context Pack"
description: "Compress the active project into an AI-ready XML bundle"
enabled: true
scope: project
command: npx
args:
  - "--yes"
  - "repomix"
  - "--stdout"
  - "{{project_path}}"
timeout_seconds: 120
output: clipboard
```

### Quick Git status check (`git`)
```yaml
id: git-status
name: "Git Status"
description: "Inspect working tree status for the active project"
enabled: true
scope: project
command: git
args:
  - "status"
  - "--short"
timeout_seconds: 15
output: text
```
