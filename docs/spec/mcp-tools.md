# MCP Tools Specification

Herbarium exposes an MCP server over HTTP at `/mcp` using the official Go MCP SDK (`github.com/modelcontextprotocol/go-sdk`).

Every MCP tool executes through `internal/service` with `ActorAgent`, enforcing:
- `author: agent` and `review: unreviewed` on all writes.
- At least one valid source on every create/update/decision write (`repo`, `docs`, `web`, `agent_knowledge`, or `user`).
- Canonical slug and alias deduplication.
- Strict project isolation: data from other projects is never returned as fact for the requested project (only explicitly labeled as `precedent` when applicable).
- Relation types must exist in `vocabulary/relations.yaml`.
- Dynamic `ServerOptions.Instructions`: each MCP session serves the garden's active `AGENTS.md` (`.herbarium/AGENTS.md` override or embedded default) plus an **Active Garden Language** directive matching `ui_language` (`es` or `en`).

## Initial 10 tools

### 1. `get_project_context`
Returns everything known about a registered project. If the project is unknown or has no documented pages yet, returns `registered: false` or empty collections instead of guessing from other projects.

- **Input:** `{ "project": "slug-or-remote-url", "subpath": "" }`
- **Output:** `{ "registered": bool, "ui_language": "en|es", "entry": RegistryEntry | null, "project": Page | null, "usages": Page[], "inverse_relations": InverseRelation[], "message": string }`

### 2. `search_pages`
Full-text and alias search over the FTS5 index, optionally filtered by page type. When `current_project` is supplied, results belonging to other projects are explicitly marked with `precedent: true` and `precedent_note`.

- **Input:** `{ "query": string, "type": "project|technology|concept|usage|requested_note|note" (optional), "current_project": string (optional), "limit": int (optional) }`
- **Output:** `{ "results": [{ "slug", "type", "title", "aliases", "trust_label", "project", "snippet", "precedent", "precedent_note" }] }`

### 3. `check_pages`
Low-token batched existence check for a list of names or aliases. Returns matched slugs only, with no page bodies.

- **Input:** `{ "names": string[] }`
- **Output:** `{ "matches": { "<input_name>": { "exists": bool, "slug": string, "type": string } } }`

### 4. `get_page`
Reads a single page by slug, including frontmatter metadata, trust label, Markdown body, usages (for projects/technologies/concepts), and forward/inverse relations.

- **Input:** `{ "slug": string }`
- **Output:** Full page representation or `ErrNotFound`.

### 5. `create_page`
Creates a new `project`, `technology`, `concept`, or `usage` page. Fails with `ErrDuplicateSlug` or `ErrDuplicateAlias` if the slug or any alias already exists. Creating a `project` page also registers it automatically in `.herbarium/registry.json`.

- **Input:** `{ "type": string, "slug": string (optional, derived from title if omitted), "title": string, "category": string (optional for technology: language|framework|database|devops|library|tool|protocol|cloud|other), "aliases": string[], "body": string, "sources": Source[], "project": string (required for usage), "target": string (required for usage), "repository": { "remote": string, "subpath": string } (optional for project) }`
- **Output:** Created page summary (`slug`, `type`, `title`, `trust_label`).

### 6. `update_page`
Updates the body, title, category, aliases, or appends sources to an existing page. Resets `review` to `unreviewed` on agent modification.

- **Input:** `{ "slug": string, "title": string (optional), "category": string (optional), "aliases": string[] (optional), "body": string (optional), "sources": Source[] (required) }`
- **Output:** Updated page summary.

### 7. `link_pages`
Creates a directed typed relation between two existing pages. Fails with `ErrInvalidRelationType` if `type` is not in `vocabulary/relations.yaml` or `ErrValidation` if `reason` is empty. Rejects project-to-technology/concept links (those must be usage pages).

- **Input:** `{ "source_slug": string, "target_slug": string, "type": string, "reason": string }`
- **Output:** Created relation entry.

### 8. `propose_relation_type`
Proposes a new relation type when none of the approved vocabulary types fits. Stored as pending until approved or rejected by the user in the UI.

- **Input:** `{ "name": string, "meaning": string, "inverse_label": string, "example": string, "source_slug": string (optional), "target_slug": string (optional), "reason": string (optional) }`
- **Output:** Created proposal summary (`id`, `status: "pending"`).

### 9. `record_decision`
Appends a technical decision to a project's usage page (`<project>--<target>`), creating the usage page first if it does not yet exist (provided both project and target pages exist).

- **Input:** `{ "project": string, "target": string, "chosen": string, "why": string, "alternatives": string[], "ticket": string (optional), "sources": Source[], "usage_body": string (optional, used if usage page is created) }`
- **Output:** Updated usage slug and decision count.

### 10. `create_requested_note`
Creates a requested note in `requested-notes/`, optionally linked to projects, technologies, and/or concepts, supporting Markdown and Mermaid/PlantUML diagram blocks.

- **Input:** `{ "title": string, "slug": string (optional), "body": string, "sources": Source[], "linked_projects": string[], "linked_technologies": string[], "linked_concepts": string[] }`
- **Output:** Created requested note summary (`slug`, `trust_label`).
