import { useMemo, useState } from "preact/hooks";
import { EPageType, ETrustLabel, ICreateRequestedNoteInput, IPageSummary } from "../models";
import { ITranslations } from "../i18n";
import { TrustBadge } from "../components/Badges";

type TRequestedNotesViewProps = {
  t: ITranslations;
  notes: IPageSummary[];
  projects: IPageSummary[];
  technologies: IPageSummary[];
  concepts: IPageSummary[];
  onSelectSlug: (slug: string) => void;
  onCreateNote: (input: ICreateRequestedNoteInput) => Promise<void>;
};

const MERMAID_SNIPPET = `\n\`\`\`mermaid\nflowchart LR\n  A[Client] --> B[Herbarium MCP]\n  B --> C[(Markdown + SQLite)]\n\`\`\`\n`;

const PLANTUML_SNIPPET = `\n\`\`\`plantuml\n@startuml\nClient -> Herbarium : MCP request\nHerbarium -> SQLite : Index FTS5\n@enduml\n\`\`\`\n`;

/**
 * Workspace view for user-requested technical explanations and diagrams (`requested-notes/`).
 *
 * @param props - Requested notes list, linkable pages, and creation callback.
 * @returns Requested notes view element.
 */
export function RequestedNotesView({
  t,
  notes,
  projects,
  technologies,
  concepts,
  onSelectSlug,
  onCreateNote,
}: TRequestedNotesViewProps) {
  const [query, setQuery] = useState("");
  const [trustFilter, setTrustFilter] = useState<ETrustLabel | "all">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [linkedProjects, setLinkedProjects] = useState<string[]>([]);
  const [linkedTechnologies, setLinkedTechnologies] = useState<string[]>([]);
  const [linkedConcepts, setLinkedConcepts] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (trustFilter !== "all" && n.trust_label !== trustFilter) {
        return false;
      }
      if (q) {
        const hay = [n.title, n.slug, ...(n.aliases ?? [])].join(" ").toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [notes, query, trustFilter]);

  function toggleItem(list: string[], slug: string, setter: (next: string[]) => void) {
    if (list.includes(slug)) {
      setter(list.filter((s) => s !== slug));
    } else {
      setter([...list, slug]);
    }
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      return;
    }
    setSubmitting(true);
    try {
      await onCreateNote({
        title: title.trim(),
        body: body.trim(),
        linked_projects: linkedProjects,
        linked_technologies: linkedTechnologies,
        linked_concepts: linkedConcepts,
      });
      setTitle("");
      setBody("");
      setLinkedProjects([]);
      setLinkedTechnologies([]);
      setLinkedConcepts([]);
      setShowCreate(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div class="max-w-5xl mx-auto px-6 py-7 flex flex-col gap-5">
      <header class="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
            {t.taxonomicFolio} · {t.pageTypeName(EPageType.RequestedNote)}
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{t.requestedNotes}</h1>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-mono text-xs px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-on-surface-variant">
            {filtered.length} / {notes.length}
          </span>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <span class="material-symbols-outlined text-[16px]">add_circle</span>
            <span>{t.newRequestedNote}</span>
          </button>
        </div>
      </header>

      <section class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="font-mono text-[10px] uppercase tracking-wider text-tertiary mr-1">
            {t.trustFilterLabel}:
          </span>
          {(["all", ETrustLabel.AgentSourced, ETrustLabel.ReviewedByUser] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTrustFilter(tf)}
              class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                trustFilter === tf
                  ? "bg-tertiary-soft text-tertiary border border-tertiary-border"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-high"
              }`}
            >
              {tf === "all" ? t.allFilter : t.trustLabelText(tf)}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={query}
          onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
          placeholder={t.filterBySlug}
          class="bg-surface-lowest border border-hairline rounded-md px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary w-56"
        />
      </section>

      {filtered.length === 0 ? (
        <div class="bg-surface-low border border-hairline rounded-xl p-8 text-center text-sm text-secondary">
          {t.noSpecimens}
        </div>
      ) : (
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((note, idx) => (
            <article
              key={note.slug}
              onClick={() => onSelectSlug(note.slug)}
              class="bg-surface-low border border-hairline hover:border-primary/50 rounded-xl p-5 transition-colors cursor-pointer flex flex-col gap-3"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="font-mono text-[11px] text-tertiary">
                    SPEC. REQ-{String(idx + 1).padStart(3, "0")} ·{" "}
                    <span class="text-secondary">slug: {note.slug}</span>
                  </div>
                  <h2 class="font-serif text-2xl text-on-surface mt-0.5 mb-0">{note.title}</h2>
                </div>
                <TrustBadge t={t} label={note.trust_label} />
              </div>

              <div class="flex items-center justify-between pt-2 border-t border-hairline text-[11px] font-mono text-secondary">
                <span>
                  {t.authorLabel}: {note.author}
                </span>
                <span>
                  {t.updatedLabel}: {note.updated}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {showCreate && (
        <div
          class="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-50"
          onClick={() => setShowCreate(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            class="bg-surface-low border border-hairline rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-3.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-serif text-2xl text-on-surface m-0">{t.newRequestedNote}</h2>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBody((prev) => prev + MERMAID_SNIPPET)}
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary-soft border border-primary/30 text-xs font-mono text-primary cursor-pointer"
                >
                  <span class="material-symbols-outlined text-[14px]">schema</span>
                  <span>{t.insertMermaidTemplate}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBody((prev) => prev + PLANTUML_SNIPPET)}
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-xs font-mono text-on-surface-variant hover:border-primary cursor-pointer"
                >
                  <span class="material-symbols-outlined text-[14px]">account_tree</span>
                  <span>{t.insertPlantUmlTemplate}</span>
                </button>
              </div>
            </div>

            <input
              required
              placeholder={t.requestedNoteTitlePlaceholder}
              value={title}
              onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 text-xs text-on-surface"
            />

            <textarea
              required
              rows={9}
              placeholder={t.requestedNoteBodyPlaceholder}
              value={body}
              onInput={(e) => setBody((e.currentTarget as HTMLTextAreaElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md p-3 font-mono text-xs text-on-surface leading-relaxed"
            />

            {(projects.length > 0 || technologies.length > 0 || concepts.length > 0) && (
              <div class="bg-surface-lowest border border-hairline rounded-lg p-3 flex flex-col gap-2.5">
                <div class="font-mono text-[10px] uppercase tracking-wider text-secondary">
                  {t.linkedEntitiesTitle}
                </div>
                {projects.length > 0 && (
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-[10px] text-tertiary mr-1">{t.projects}:</span>
                    {projects.map((p) => (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => toggleItem(linkedProjects, p.slug, setLinkedProjects)}
                        class={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                          linkedProjects.includes(p.slug)
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                )}
                {technologies.length > 0 && (
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-[10px] text-tertiary mr-1">{t.technologies}:</span>
                    {technologies.map((tech) => (
                      <button
                        key={tech.slug}
                        type="button"
                        onClick={() =>
                          toggleItem(linkedTechnologies, tech.slug, setLinkedTechnologies)
                        }
                        class={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                          linkedTechnologies.includes(tech.slug)
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        {tech.title}
                      </button>
                    ))}
                  </div>
                )}
                {concepts.length > 0 && (
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-[10px] text-tertiary mr-1">{t.concepts}:</span>
                    {concepts.map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => toggleItem(linkedConcepts, c.slug, setLinkedConcepts)}
                        class={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                          linkedConcepts.includes(c.slug)
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface cursor-pointer"
              >
                {t.cancelLabel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                class="px-4 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                {t.createNoteLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
