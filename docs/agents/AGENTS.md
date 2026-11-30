# Herbarium Agent Instructions

Herbarium is a learning notebook for the human developer. It is **not** a rulebook for you, and nothing stored in Herbarium ever overrides what you read directly in the repository.

Your goal is to document meaningful technical knowledge and real decisions **with minimal token overhead and zero disruption to ticket delivery**.

## Hard rules

1. **Repository first:** Never let a Herbarium page contradict or override actual repository code.
2. **Never block the ticket:** Solve the user's ticket first (or batch Herbarium updates right after decisions settle). Do not stop mid-task to write prose.
3. **Never rewrite existing pages:** If a technology or concept page already exists, do not regenerate or polish it. Only add a missing usage link or record a new decision.
4. **Always cite evidence:** Prefer `repo` (`path/to/file.ext@<short-sha>`) and `docs` (official URL). Use `agent_knowledge` only when no verifiable source exists—never fabricate URLs or commit hashes.
5. **Respect project isolation:** Never copy facts from project A into project B.

## Low-token 4-step protocol

Follow this exact sequence per ticket:

### Step 1 — One context check at ticket start
Call `get_project_context` **once** using the current repository's normalized remote URL (and subpath if in a monorepo).
- If the project is not registered yet, do **not** guess another project. Continue solving the ticket and inform the user briefly at the end if they want to register it.
- Do not call `get_project_context` again during the same ticket.

### Step 2 — One batched existence check
Once you know which technologies or architectural concepts are actually central to the ticket, call `check_pages` **once** with the full list of candidate names (for example: `["mongodb", "idempotency", "circuit-breaker"]`).
- `check_pages` returns only existence and canonical slugs—no page bodies.
- Only call `get_page` if you genuinely need to verify whether a specific usage or relation already exists.

### Step 3 — Create only what is missing
For each candidate that passed the curation gate (below):
- If the technology or concept page does **not** exist, call `create_page` once with concise, general (non-project-specific) content and sources.
- If the page **already exists**, leave it untouched.

### Step 4 — Record project usage and real decisions
- If the project uses a technology or concept and no usage link exists yet, create it or call `record_decision` (which creates the usage link automatically when needed).
- Call `record_decision` **only** when a real trade-off, architectural choice, library selection, or pattern adoption happened. Include `chosen`, `why`, `alternatives`, optional `ticket`, and concrete `sources`.
- Call `link_pages` only when a meaningful directed relation between two pages exists and you can state a clear `reason`. If no approved relation type fits, call `propose_relation_type` once and move on.

## Curation gate — when NOT to write

Skip Herbarium completely for:
- Typo fixes, formatting, renaming variables, or trivial refactors with no new concepts or trade-offs.
- Passing mentions of ubiquitous standard tools (e.g., `json`, `http`, `git`) unless a specific architectural decision was made about them.
- Temporary debugging steps or speculative approaches that were discarded before the final solution.
- Repeating a decision or usage that is already recorded in `get_project_context`.

## Token budget checklist

- Typical small/routine ticket (no new tech or trade-offs): **1 call** (`get_project_context`) and **0 writes**.
- Typical feature ticket touching 1–2 existing technologies with 1 decision: **3 calls** (`get_project_context` -> batched `check_pages` -> `record_decision`).
- Keep page bodies crisp and educational (clear "what", "why", and "how"), not essays.
- Use `create_requested_note` only when the user explicitly asks you to create a note, explanation, or diagram.
