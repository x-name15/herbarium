import { useEffect, useMemo, useState } from "preact/hooks";
import { EPageType, ICreateUserNoteInput, IPageSummary } from "../models";
import { ITranslations } from "../i18n";
import { TrustBadge } from "../components/Badges";

export type TPrelinkTarget = {
  type: EPageType.Project | EPageType.Technology | EPageType.Concept;
  slug: string;
};

type TNotesViewProps = {
  t: ITranslations;
  notes: IPageSummary[];
  projects: IPageSummary[];
  technologies: IPageSummary[];
  concepts: IPageSummary[];
  initialPrelink?: TPrelinkTarget | null;
  onClearPrelink?: () => void;
  onSelectSlug: (slug: string) => void;
  onCreateNote: (input: ICreateUserNoteInput) => Promise<void>;
};

function getMeetingTemplate(isSpanish: boolean): string {
  const today = new Date().toISOString().slice(0, 10);
  if (isSpanish) {
    return `## Contexto / Quién lo pidió\n- **Origen:** \n- **Fecha:** ${today}\n\n## Puntos clave\n- \n\n## Decisiones / Próximos pasos\n- \n`;
  }
  return `## Context / Requester\n- **Source:** \n- **Date:** ${today}\n\n## Key Points\n- \n\n## Decisions / Next Steps\n- \n`;
}

function getDebugTemplate(isSpanish: boolean): string {
  if (isSpanish) {
    return `## Síntoma\n- \n\n## Causa raíz\n- \n\n## Solución aplicada\n- \n`;
  }
  return `## Symptom\n- \n\n## Root Cause\n- \n\n## Fix Applied\n- \n`;
}

function getRunbookTemplate(isSpanish: boolean): string {
  if (isSpanish) {
    return `## Comandos frecuentes\n\`\`\`bash\n# Build / Tests locales\n\`\`\`\n\n## Variables y requisitos\n- \n\n## Diagnóstico rápido\n- \n`;
  }
  return `## Common Commands\n\`\`\`bash\n# Local build / tests\n\`\`\`\n\n## Environment & Requirements\n- \n\n## Quick Troubleshooting\n- \n`;
}

const MERMAID_SNIPPET = `\n\`\`\`mermaid\nflowchart LR\n  A[Source] --> B[Component]\n  B --> C[Result]\n\`\`\`\n`;

const PLANTUML_SNIPPET = `\n\`\`\`plantuml\n@startuml\nUser -> System : Action\nSystem --> User : Response\n@enduml\n\`\`\`\n`;

/**
 * Free-form personal notes workspace (`notes/`) with tag filtering, quick templates,
 * and bidirectional links to Projects, Technologies, and Concepts.
 *
 * @param props - User notes list, linkable entities, optional pre-link target, and callbacks.
 * @returns Notes view element.
 */
export function NotesView({
  t,
  notes,
  projects,
  technologies,
  concepts,
  initialPrelink,
  onClearPrelink,
  onSelectSlug,
  onCreateNote,
}: TNotesViewProps) {
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [body, setBody] = useState("");
  const [linkedProjects, setLinkedProjects] = useState<string[]>([]);
  const [linkedTechnologies, setLinkedTechnologies] = useState<string[]>([]);
  const [linkedConcepts, setLinkedConcepts] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!initialPrelink) {
      return;
    }
    setLinkedProjects(initialPrelink.type === EPageType.Project ? [initialPrelink.slug] : []);
    setLinkedTechnologies(
      initialPrelink.type === EPageType.Technology ? [initialPrelink.slug] : []
    );
    setLinkedConcepts(initialPrelink.type === EPageType.Concept ? [initialPrelink.slug] : []);
    setShowCreate(true);
    onClearPrelink?.();
  }, [initialPrelink]);

  const availableTags = useMemo(() => {
    const seen = new Set<string>();
    for (const n of notes) {
      for (const tg of n.tags ?? []) {
        seen.add(tg);
      }
    }
    return Array.from(seen).sort();
  }, [notes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (tagFilter !== "all" && !(n.tags ?? []).includes(tagFilter)) {
        return false;
      }
      if (q) {
        const hay = [n.title, n.slug, ...(n.tags ?? []), ...(n.aliases ?? [])]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [notes, query, tagFilter]);

  function toggleItem(list: string[], slug: string, setter: (next: string[]) => void) {
    setter(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      return;
    }
    const tags = tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setSubmitting(true);
    try {
      await onCreateNote({
        title: title.trim(),
        body: body.trim(),
        tags,
        linked_projects: linkedProjects,
        linked_technologies: linkedTechnologies,
        linked_concepts: linkedConcepts,
      });
      setTitle("");
      setTagsText("");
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
            {t.taxonomicFolio} · {t.pageTypeName(EPageType.Note)}
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{t.notes}</h1>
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
            <span>{t.newNoteLabel}</span>
          </button>
        </div>
      </header>

      <section class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5">
          {availableTags.length > 0 && (
            <>
              <span class="font-mono text-[10px] uppercase tracking-wider text-primary mr-1">
                {t.tagsFilterLabel}:
              </span>
              <button
                type="button"
                onClick={() => setTagFilter("all")}
                class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                  tagFilter === "all"
                    ? "bg-primary-soft text-primary border border-primary/30"
                    : "bg-surface-container text-on-surface-variant"
                }`}
              >
                {t.allFilter}
              </button>
              {availableTags.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => setTagFilter(tg)}
                  class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    tagFilter === tg
                      ? "bg-primary-soft text-primary border border-primary/30"
                      : "bg-surface-container text-on-surface-variant hover:bg-surface-high"
                  }`}
                >
                  #{tg}
                </button>
              ))}
            </>
          )}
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
                    SPEC. NOT-{String(idx + 1).padStart(3, "0")} ·{" "}
                    <span class="text-secondary">slug: {note.slug}</span>
                  </div>
                  <h2 class="font-serif text-2xl text-on-surface mt-0.5 mb-0">{note.title}</h2>
                </div>
                <TrustBadge t={t} label={note.trust_label} />
              </div>

              {note.tags && note.tags.length > 0 && (
                <div class="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {note.tags.map((tg) => (
                    <span
                      key={tg}
                      class="px-1.5 py-0.5 rounded bg-surface-container border border-hairline text-primary"
                    >
                      #{tg}
                    </span>
                  ))}
                </div>
              )}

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
              <h2 class="font-serif text-2xl text-on-surface m-0">{t.newNoteLabel}</h2>
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const tpl = getMeetingTemplate(t.notes === "Notas");
                    setBody((prev) => (prev ? `${prev}\n${tpl}` : tpl));
                  }}
                  class="px-2 py-1 rounded-md bg-surface-container border border-hairline text-[11px] font-mono text-on-surface-variant hover:border-primary cursor-pointer"
                >
                  {t.templateMeetingLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tpl = getDebugTemplate(t.notes === "Notas");
                    setBody((prev) => (prev ? `${prev}\n${tpl}` : tpl));
                  }}
                  class="px-2 py-1 rounded-md bg-surface-container border border-hairline text-[11px] font-mono text-on-surface-variant hover:border-primary cursor-pointer"
                >
                  {t.templateDebugLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tpl = getRunbookTemplate(t.notes === "Notas");
                    setBody((prev) => (prev ? `${prev}\n${tpl}` : tpl));
                  }}
                  class="px-2 py-1 rounded-md bg-surface-container border border-hairline text-[11px] font-mono text-on-surface-variant hover:border-primary cursor-pointer"
                >
                  {t.templateRunbookLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setBody((prev) => prev + MERMAID_SNIPPET)}
                  class="px-2 py-1 rounded-md bg-primary-soft border border-primary/30 text-[11px] font-mono text-primary cursor-pointer"
                >
                  {t.insertMermaidTemplate}
                </button>
                <button
                  type="button"
                  onClick={() => setBody((prev) => prev + PLANTUML_SNIPPET)}
                  class="px-2 py-1 rounded-md bg-surface-container border border-hairline text-[11px] font-mono text-on-surface-variant hover:border-primary cursor-pointer"
                >
                  {t.insertPlantUmlTemplate}
                </button>
              </div>
            </div>

            <input
              required
              placeholder={t.noteTitlePlaceholder}
              value={title}
              onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 text-xs text-on-surface"
            />

            <input
              placeholder={t.noteTagsPlaceholder}
              value={tagsText}
              onInput={(e) => setTagsText((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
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
