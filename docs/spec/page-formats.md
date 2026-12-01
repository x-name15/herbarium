# Page Formats Specification

Every knowledge page in a Herbarium garden is a UTF-8 Markdown file with YAML frontmatter delimited by `---`.

## Directory layout

```text
<garden>/
  projects/<slug>.md
  technologies/<slug>.md
  concepts/<slug>.md
  usages/<project-slug>--<target-slug>.md
  requested-notes/<slug>.md
  notes/<slug>.md
  vocabulary/
    relations.yaml
  .herbarium/
    config.yaml
    AGENTS.md          # Optional per-garden override of embedded agent instructions
    registry.json
    proposals.json
    state.db
    index.db
```

## Canonical slugs

- Lowercase ASCII letters, digits, and single hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
- Usage slugs always use the double-hyphen separator `<project-slug>--<target-slug>`.
- The filename without `.md` MUST equal the frontmatter `slug`.

## Common frontmatter fields

```yaml
type: project | technology | concept | usage | requested_note | note
slug: mongodb
title: MongoDB
category: database # Optional; recommended for technology pages
aliases: [mongo]
author: agent | user
review: unreviewed | reviewed
reviewed_by: "" # "user" or "agent:<name>" when review == reviewed
sources:
  - kind: docs
    ref: https://www.mongodb.com/docs/
relations:
  - type: complements
    target: circuit-breaker
    reason: Stops retries when a dependency is clearly down.
created: "2026-11-30"
updated: "2026-11-30"
```

### Field rules

- `aliases`: optional list of normalized lowercase alternate names; cannot collide with any existing page slug or alias.
- `author`: set to `agent` automatically for all MCP writes and `user` for UI/manual writes.
- `review`: set to `unreviewed` automatically for all MCP writes.
- `reviewed_by`: empty when `review` is `unreviewed`; `"user"` or `"agent:<name>"` when `review` is `reviewed`.
- `created` / `updated`: ISO-8601 date (`YYYY-MM-DD`).

## Sources

Every write MUST declare at least one source.

| `kind` | Meaning | `ref` requirement |
| --- | --- | --- |
| `repo` | Code in the project repository | Required: file path and commit hash (e.g., `src/db/client.ts@a1b2c3d`) |
| `docs` | Official documentation | Required: HTTP(S) URL |
| `web` | External reference | Required: HTTP(S) URL |
| `agent_knowledge` | General agent knowledge without a verified external source | Empty |
| `user` | Written or stated by the user | Empty |

### Derived trust labels

| Condition | Trust label |
| --- | --- |
| `review == reviewed` and `reviewed_by == user` | `Reviewed by you` |
| `review == reviewed` and `reviewed_by` starts with `agent:` | `Reviewed by agent` |
| `review == unreviewed` and at least one source has `kind` in `{repo, docs, web, user}` | `Agent, sourced` |
| `review == unreviewed` and all sources have `kind == agent_knowledge` | `Agent, no source` |

## Page-type extensions

### Project (`projects/<slug>.md`)

```yaml
type: project
slug: genesis
title: Genesis
repository:
  remote: github.com/acme/genesis
  subpath: ""
```

Expected Markdown sections: `## Overview`, `## Architecture & Stack`, `## Key Conventions`. Decisions are aggregated dynamically from its usage pages.

### Technology (`technologies/<slug>.md`) and Concept (`concepts/<slug>.md`)

General knowledge only; never project-specific facts.
- **Technology (`category`):** optional normalized taxonomy key (`language`, `framework`, `database`, `devops`, `library`, `tool`, `protocol`, `cloud`, or `other`) used for catalog filtering and badges.
- **Expected Technology sections:** `## What it is`, `## Core Capabilities`, `## Trade-offs & Pitfalls`.
- **Expected Concept sections:** `## Definition`, `## How It Works`, `## When to Use / Avoid`.

### Usage (`usages/<project>--<target>.md`)

```yaml
type: usage
slug: genesis--mongodb
title: Genesis uses MongoDB
project: genesis
target: mongodb
decisions:
  - chosen: Use connection pooling with explicit timeouts
    why: Prevents socket exhaustion during burst traffic
    alternatives:
      - Per-request client connections
    ticket: GEN-142
    date: "2026-11-30"
    sources:
      - kind: repo
        ref: src/db/client.ts@a1b2c3d
```

Body describes how `<project>` uses `<target>`.

### Requested note (`requested-notes/<slug>.md`)

```yaml
type: requested_note
slug: genesis-auth-sequence
title: Genesis Authentication Sequence
linked_projects: [genesis]
linked_technologies: [jwt]
linked_concepts: [idempotency]
```

Body may contain standard Markdown plus fenced `mermaid` or `plantuml` code blocks.

## Relation vocabulary (`vocabulary/relations.yaml`)

```yaml
types:
  - name: uses
    meaning: Source uses target directly.
    inverse_label: used by
  - name: depends_on
    meaning: Source requires target to function.
    inverse_label: depended on by
  - name: implements
    meaning: Source implements the specification or contract defined by target.
    inverse_label: implemented by
  - name: part_of
    meaning: Source is a component or subset of target.
    inverse_label: contains
  - name: alternative_to
    meaning: Source can be chosen instead of target for a similar role.
    inverse_label: alternative to
  - name: complements
    meaning: Source works alongside target to improve a solution.
    inverse_label: complemented by
  - name: requires
    meaning: Source cannot be adopted without target.
    inverse_label: required by
```
