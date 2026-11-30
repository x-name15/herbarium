# Herbarium

> A living knowledge collection, written by the agent that writes your code.

**Version:** 0.3.3
**Status:** Defined, pre-development

---

## The idea

Herbarium is a learning notebook that the agent writes while it works on your tickets, so that you, as an intern and computer science student, understand what was done, why, and how it connects to what you already know.

Special Herbs provides the philosophy (individual pieces with their own identity inside a curated collection). The real problem is a personal one: learning on the go, without the agent leaving you out of the process.

---

## Where it comes from

### The problem

A ticket arrives and gets handed to an AI agent. Besides getting the work done, the goal is to understand:

- Why the agent makes each decision.
- Why it uses a particular tool, library or approach.
- What relates to what, and why.
- What it is actually doing.

In short: learn on the go.

### The inspiration

**Special Herbs, produced by Metal Fingers (MF DOOM).**
A collection of instrumentals released as individual volumes. Each piece has its own identity and can be appreciated on its own, yet all of them belong to a larger curated collection. Herbarium borrows that philosophy and applies it to technical knowledge: individually meaningful pieces that become more interesting as part of a larger body of work.
The inspiration is conceptual only. The project does not reproduce the music, artwork or branding.

**Botanical herbariums.**
A traditional herbarium preserves specimens together with their context: name, classification, origin, collection date, references. Herbarium preserves technical knowledge in the same way.

**Mycelium.**
The network that connects organisms in an ecosystem. It names the relationship layer: knowledge is explored through meaningful connections, not only through folders.

---

## What it is not

- Not a glorified Notion or Obsidian for taking notes. Most of the content is written by the agent, not by the user.
- Not a SaaS or a hosted product. There are no accounts, no servers run by the project and no subscription.
- Not a command-line tool. It needs a usable interface.
- Not a replacement for reading the code. It records the why and the concepts, the repository remains the source of truth for how a project works.

---

## Nature of the project

Herbarium is an open-source personal tool. It is designed around one person's learning, but anyone can run their own copy.

- **Self-hosted and single-user.** Each person runs it on their own machine with their own garden.
- **No central server.** Nothing leaves the user's machine unless the user connects an agent or an external renderer.
- **Not driven by a market.** The author's own use case leads the roadmap. Contributions and forks are welcome.
- **Configurable where users differ,** such as which agents they use, how verification works, or whether levels apply to projects, so it does not hard-code the author's setup.

**Who it is for.** Developers who delegate work to AI agents and want to understand what was done, especially students, interns and anyone learning a new stack.

---

## Principles

1. **Curation.** Not everything deserves a page. The collection grows from real tickets, not from abstract note-taking.
2. **Every connection has a reason.** A link says what the relationship is and why it exists.
3. **Evidence over authority.** The user is still learning and cannot always judge whether the agent is right, so every claim carries its source.
4. **Isolation by project.** A fact about project X is never mixed up with project Y.
5. **The data belongs to the user.** Local-first, plain text, portable, no cloud dependency.

---

## Workspace structure

The interface is organized in five areas:

1. **Projects.** What the project is, its tech stack, what it does and how it works. The agent records its discoveries here as tickets arrive (for example, a ticket lands in project "Genesis").
2. **Technologies.** One page per technology the user will touch (for example, MongoDB): what it is, what it does, which projects use it and how it is generally used.
3. **Concepts.** Ideas that are not technologies or projects (for example, idempotency, exponential backoff, CQRS).
4. **Requested notes.** Everything the user explicitly asks the agent to produce: quick notes, diagrams, and so on. Each one can be linked to a project, a technology, a concept, any combination, or none. They can be requested by the agent through Herbarium or by the user from the interface itself.
5. **Notes.** Free notes written by the user.

**Usage links.** How a specific project uses a specific technology or concept (for example, how Genesis uses MongoDB) lives on both pages, each referencing the other. The usage link is also where decisions are recorded.

**Diagrams.** Diagrams delivered by the agent (Mermaid or PlantUML) are stored as text and rendered by a viewer inside the interface.

---

## Data model

Every page is a markdown file with YAML frontmatter. The filename is the page's canonical slug.

### Common fields

```yaml
type: project | technology | concept | usage | requested_note | note
slug: mongodb
title: MongoDB
aliases: [mongo]
author: agent | user
review: unreviewed | reviewed
reviewed_by: user | agent:<name>
sources: []
relations: []
created: 2026-11-30
updated: 2026-11-30
```

### Sources

Each source states where a claim comes from.

| Kind | Meaning | Reference |
|---|---|---|
| `repo` | Code in the project repository | file path and commit, for example `src/db/client.ts@a1b2c3d` |
| `docs` | Official documentation | URL |
| `web` | Any other external reference | URL |
| `agent_knowledge` | The agent's general knowledge, no source found | none |
| `user` | Written or stated by the user | none |

The interface shows a trust label derived from these fields: **Agent, sourced**, **Agent, no source**, **Reviewed by you**, or **Reviewed by agent**.

### Verification

Whether and how content gets verified is a user setting. Some users prefer to check everything by hand; others prefer to ask another agent, or another instance of the same agent, to verify it.

- `manual`: the user checks the sources and marks the page as reviewed.
- `agent`: the user picks an agent or instance that cross-checks the page and its sources. Its result is stored with `reviewed_by: agent:<name>`, so it is never confused with the user's own review.

### Relations

Typed links between pages. Every relation requires a reason.

```yaml
relations:
  - type: complements
    target: circuit-breaker
    reason: Stops retries when a dependency is clearly down.
```

Relation types: `uses`, `depends_on`, `implements`, `part_of`, `alternative_to`, `complements`, `requires`.

Relations are directed. The target page shows the inverse automatically (for example, `uses` appears there as "used by").

Projects can relate to other projects from the first version (for example, `genesis` `depends_on` `auth-api`). A project's link to a technology or concept is not a relation: it is a usage link.

The vocabulary can grow, under the user's control. The agent proposes a new type when none of the existing ones fits, with its meaning, its inverse label and an example. The user approves or rejects it in the interface. Until then, the relation that needed it waits as pending and does not appear on the map. If the type is rejected, the user picks an existing type or discards the relation.

The vocabulary lives in `vocabulary/relations.yaml`. Each type defines its name, its meaning and its inverse label.

### Page types

**Project.** Identified by its git repository.

```yaml
type: project
slug: genesis
repository:
  remote: github.com/acme/genesis
  subpath: ""
```

Sections: summary, how it works, stack, decisions (collected from its usage links).

**Technology.** General knowledge, never specific to a project.
Sections: what it is, what it does, how it is generally used, used in (derived from usage links).

**Concept.** Same shape as a technology, for ideas rather than tools.

**Usage.** One per project and technology or concept pair.

```yaml
type: usage
project: genesis
target: mongodb
```

Holds how the project uses the target, plus a list of decisions. Each decision records what was chosen, why, the alternatives considered, an optional ticket reference (free text or URL), its date, and its sources.

**Requested note.** Created on explicit request, with optional links to a project, a technology, a concept, any combination, or none. May contain Mermaid or PlantUML blocks.

**Note.** Free text written by the user, with optional links.

### Understanding levels

Each technology and concept has a level: `new`, `seen`, `understood`, `mastered`. The user sets it by hand. Levels can optionally be enabled for projects through a user setting.

A level means "I understood what this page says", not "this page is true". Trust and understanding are two separate axes.

---

## Storage

Hybrid.

- **Markdown files hold the content.** Plain text in a folder, versioned with git, editable in any editor.
- **SQLite holds the learning state:** understanding levels and the dates they changed. This is not derivable from the files, so it can be exported to a plain JSON file on demand for backup.
- **A derived index** (SQLite with FTS5) powers search and the relationship map. It can be rebuilt from the files at any time.

```text
garden/
  projects/genesis.md
  technologies/mongodb.md
  concepts/idempotency.md
  usages/genesis--mongodb.md
  requested-notes/
  notes/
  vocabulary/relations.yaml
  .herbarium/
    state.db       learning state
    index.db       derived, rebuildable
```

---

## Projects and git

- A project is identified by the normalized remote URL of its repository. The local path is only a hint, so the same project works across machines.
- A monorepo can register several projects, each with its own `subpath`.
- A repository with no remote gets a local identifier stored in the garden registry, never written into the user's repository.
- Registering a project is explicit. The agent never decides which project it is in; it receives the project from the repository it is working in.

---

## Agent integration

An MCP server exposed over HTTP by the same process that serves the interface, so a single owner writes the data. Several different agents can connect; nothing depends on a single provider.

Initial tools:

| Tool | Purpose |
|---|---|
| `get_project_context` | Everything known about a project. Requires the project. Answers "nothing yet" instead of guessing from another project. |
| `search_pages` | Search by name, alias or text, optionally by type. |
| `check_pages` | Cheap existence check for a list of names. Returns the slug if a page exists, with no content. |
| `get_page` | Read one page. |
| `create_page` | Create a page. Fails if the slug or an alias already exists. |
| `update_page` | Add or change sections of a page. |
| `link_pages` | Create a relation, with type and reason. |
| `propose_relation_type` | Propose a new relation type when none of the existing ones fits, with its meaning, inverse label and an example. |
| `record_decision` | Add a decision to a usage link. |
| `create_requested_note` | Create a requested note, including diagrams. |

Rules enforced by the server:

- Everything written by an agent is stored with `author: agent` and `review: unreviewed`.
- Every write must declare its sources. Content without a source must say so explicitly with `agent_knowledge`.
- Agents must search before creating. Duplicate concepts are avoided through canonical slugs and `aliases`.
- Information from other projects can be returned only as labeled precedent, never as a fact about the current project.
- Agents can only use relation types that exist in the vocabulary. New types go through a proposal that the user approves.

### How agents use Herbarium

Herbarium is a notebook for the user, not a set of instructions for the agent. The agent does not need to read it to do its work, and what it reads there never overrides what it sees in the repository.

The agent documents only what is missing:

1. At the start of a ticket it asks for the project context (one call).
2. For each technology or concept it touches or decides on, it runs a cheap existence check by name.
3. If the page exists, it does not rewrite it. It only checks whether this project's usage link exists, and adds the usage link or a decision if it does not.
4. If the page does not exist, it creates it with sources.

A technology that appears in project after project is documented once. Each new project adds only its own usage link.

The user can also create requested notes from the interface itself.

---

## Interface

A local web interface with a Notion-like feel, focused on reading and exploring rather than editing.

- Pages for projects, technologies and concepts, with trust labels, sources, usage links and the understanding level.
- A viewer for Mermaid, rendered in the browser. PlantUML is optional through a local renderer, to respect local-first.
- A relationship map, filterable by project, where items the user has not understood yet look different.

Visual identity: botanical encyclopedias and specimen catalogs, paper-like backgrounds, serif typography and catalog numbering. Code and data use direct names (project, technology, concept); the metaphor lives in the interface and the brand.

---

## Stack

- **Backend:** Go, a single binary that serves the interface and the MCP server.
- **Storage:** markdown files plus SQLite (`modernc.org/sqlite`, no CGO) with FTS5.
- **Frontend:** TypeScript, embedded in the Go binary. Leaning towards Preact, to be confirmed along the way.
- **Agents:** MCP over HTTP.
- Everything on localhost, no accounts, no cloud.

---

## Project structure

This is the structure of the source repository. It is separate from the garden (the user's own data), which lives wherever the user chooses.

```text
herbarium/
  cmd/
    herbarium/
      main.go              entry point, `herbarium serve`
  internal/
    model/                 domain types: pages, usages, relations, sources
    garden/                read and write markdown pages and frontmatter
    registry/              project registration and git identity
    vocabulary/            relation types and proposals
    state/                 understanding levels (SQLite) and JSON export
    index/                 derived SQLite and FTS5 index, rebuildable
    service/               business rules shared by the API and MCP
    mcp/                   MCP server and tool handlers
    api/                   HTTP JSON API for the interface
    config/                user settings
    server/                wires everything into one process
  web/
    src/
      components/
      pages/
      models/              interfaces, enums and types
      services/            API client
    embed.go               embeds the built interface in the binary
    index.html
    package.json
    vite.config.ts
  docs/
    spec/                  page formats and MCP tool contracts
    agents/
      AGENTS.md            base instructions any agent can copy
  examples/
    garden/                sample garden for development and tests
  CHANGELOG.md
  CONTRIBUTING.md
  LICENSE
  Makefile
  README.md
  go.mod
```

Notes:

- **One rule layer.** The rules that protect the data (sources required, project isolation, duplicate checks, approved relation types) live in `internal/service`. The HTTP API and the MCP server are thin layers that call it, so the same rules apply whether the change comes from an agent or from the interface.
- **Dependencies point inward.** `garden`, `state` and `index` know nothing about `api` or `mcp`.
- **`internal/` on purpose.** Nothing is exposed as a public Go library for now.
- **TypeScript conventions.** Types, interfaces and enums live in `web/src/models` with Hungarian notation (`IPage`, `EPageType`, `TRelation`).
- **Build.** `make` builds the interface into `web/dist`, which Go embeds into a single binary. During development the interface runs on its own dev server and talks to the Go server.
- **Agent instructions** live in `docs/agents/AGENTS.md`, so they are versioned together with the tool contracts they describe.
- **Fixtures.** `examples/garden` doubles as test data and as a sample for newcomers.

---

## Roadmap

**0.1: First version**
- Projects, technologies and concepts.
- Usage links with decisions.
- Sources and trust labels.
- Understanding levels.
- MCP server with the initial tools.
- Git-based project registration.
- Typed relations between pages, including project to project.

**0.2: Requested notes and diagrams**
- Requested notes, from the agent and from the interface.
- Mermaid viewer, optional PlantUML.

**0.3: Notes**
- Free notes written by the user.

**0.4: Relationship map**
- Navigable graph, filterable by project.

**Later**
- A dedicated ticket entity, if the usage-link decisions turn out not to be enough.
- Verification setting (manual, or by another agent or instance). The `review` and `reviewed_by` fields exist from 0.1.
- Understanding levels for projects as a user setting, if wanted.

---

## License

Licensed under the GNU General Public License v3.0 (GPL-3.0).

---

## Assumptions to revisit

These are working defaults, to be reviewed after using the first version on real tickets.

- **Ticket log.** There is no ticket page. Decisions live on the usage link and carry an optional ticket reference.
- **Learning-state backup.** SQLite with an on-demand JSON export, chosen by the author. Revisit if exporting by hand proves easy to forget.
- **Relation vocabulary.** Starts with seven types, with no generic "related to", on purpose. New types are proposed by agents and approved by the user.
- **Check questions.** Left out of the first version.
- **Interface framework.** Leaning towards Preact, to be confirmed while building.

---

## Open questions

None for now. The assumptions above are what to revisit after using the first version on real tickets.
