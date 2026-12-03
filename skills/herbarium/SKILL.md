---
name: herbarium
description: Automatic local-first technical notebook workflow using the Herbarium MCP server. Activate whenever the `herbarium` MCP server is connected and the task involves a real engineering ticket, architectural trade-off, or non-trivial technology/concept.
---

# Herbarium Automatic Notebook Protocol

When the `herbarium` MCP server is available, follow this low-token workflow automatically without waiting for the user to ask:

## 1. Hard Rules
- **Repository first:** Never let a Herbarium page contradict actual code in the repository.
- **Never block delivery:** Solve the user's task first (or batch Herbarium writes right after decisions settle).
- **Match garden language:** Check `ui_language` returned by `get_project_context` (or the MCP server instructions) and write all page titles, bodies, decision explanations, and relation reasons in that language (`es` or `en`).
- **Skip trivial work & transitive sub-packages:** Do NOT write for typo fixes, formatting, minor renames, passing mentions of ubiquitous tools (`git`, `json`, `http`), or transitive dependency trees / lockfiles from any package manager (npm, pip/uv/poetry, Go modules, Cargo, Maven/Gradle, etc.). Only document first-level libraries/packages the developer directly uses or studies (`technology` with `category: library`/`tool`).
- **Valid `sources[].kind` values only:** `repo` (`path/to/file.ext` or `path@sha`), `docs` (`https://...`), `web` (`https://...`), `agent_knowledge`, or `user`.

## 2. 4-Step Low-Token Flow
1. **Start of ticket (1 call):** Call `get_project_context` once using the repository's Git remote URL (and subpath if in a monorepo). If the project is not registered yet, do not guess another project—continue working and ask at the end if the user wants to register it.
2. **Batched check (1 call):** Once key technologies/concepts are clear, call `check_pages` once with the full list of candidate names.
3. **Create only missing pages:** For missing technologies or concepts that pass the curation gate, call `create_page` once using structured Markdown (`## Overview` / `## What it is`, bullet points with bold lead-ins, `## Trade-offs & Pitfalls` — never a plain wall of text). For `technology` pages, always set `category` (`language`, `framework`, `database`, `devops`, `library`, `tool`, `protocol`, `cloud`, or `other`). Never rewrite existing pages.
4. **Record real decisions:** Call `record_decision` only when a real architectural choice, library selection, or trade-off occurred (include `chosen`, `why`, `alternatives`, optional `ticket`, and concrete `sources`). Use `link_pages` for tech/concept relations (never `project -> tech/concept`).
