import { useState } from "preact/hooks";
import { EPageType, IPageSummary, ISearchResult } from "../models";
import { ITranslations } from "../i18n";
import { TrustBadge } from "../components/Badges";
import { searchPages } from "../services/api";

type TSearchViewProps = {
  t: ITranslations;
  projects: IPageSummary[];
  onSelectSlug: (slug: string) => void;
};

const TYPE_CHIPS: Array<{ label: string; value: EPageType | "" }> = [
  { label: "All", value: "" },
  { label: "Projects", value: EPageType.Project },
  { label: "Technologies", value: EPageType.Technology },
  { label: "Concepts", value: EPageType.Concept },
  { label: "Usages", value: EPageType.Usage },
];

/**
 * Global FTS5 search screen with active project context and explicit PRECEDENT
 * labeling modeled on b_squeda_global_fts5_con_precedents_herbarium_v0.1.0.
 *
 * @param props - Translations, registered projects for context, and navigation callback.
 * @returns Search view element.
 */
export function SearchView({ t, projects, onSelectSlug }: TSearchViewProps) {
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState<EPageType | "">("");
  const [currentProject, setCurrentProject] = useState("");
  const [results, setResults] = useState<ISearchResult[]>([]);
  const [searched, setSearched] = useState(false);

  async function runSearch(nextQuery: string, nextType: EPageType | "", nextProj: string) {
    const trimmed = nextQuery.trim();
    if (!trimmed) {
      setResults([]);
      setSearched(false);
      return;
    }
    const hits = await searchPages(
      trimmed,
      nextType === "" ? undefined : nextType,
      nextProj || undefined
    );
    setResults(hits);
    setSearched(true);
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    await runSearch(query, filterType, currentProject);
  }

  return (
    <div class="max-w-5xl mx-auto px-6 py-7 flex flex-col gap-5">
      <form
        onSubmit={handleSubmit}
        class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-col gap-3"
      >
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-primary text-[22px]">search</span>
          <input
            autoFocus
            type="search"
            value={query}
            onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
            placeholder={t.searchPlaceholder}
            class="flex-1 bg-transparent font-serif text-2xl text-on-surface focus:outline-none placeholder:text-secondary"
          />
          <span class="font-mono text-[11px] px-2.5 py-1 rounded bg-surface-container border border-hairline text-secondary">
            SQLite FTS5
          </span>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
          <div class="flex flex-wrap gap-1.5">
            {TYPE_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  setFilterType(chip.value);
                  void runSearch(query, chip.value, currentProject);
                }}
                class={`px-2.5 py-1 rounded text-xs font-mono cursor-pointer ${
                  filterType === chip.value
                    ? "bg-primary-soft text-primary border border-primary/30"
                    : "bg-surface-container text-on-surface-variant"
                }`}
              >
                {chip.value === "" ? t.allFilter : t.pageTypeName(chip.value)}
              </button>
            ))}
          </div>

          <label class="flex items-center gap-2 text-xs font-mono text-secondary">
            <span>{t.contextProjectLabel}:</span>
            <select
              value={currentProject}
              onChange={(e) => {
                const val = (e.currentTarget as HTMLSelectElement).value;
                setCurrentProject(val);
                void runSearch(query, filterType, val);
              }}
              class="bg-surface-lowest border border-hairline rounded px-2 py-1 text-xs text-on-surface"
            >
              <option value="">{t.noneOption}</option>
              {projects.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </form>

      <div class="flex flex-col gap-3">
        {searched && results.length === 0 && (
          <div class="bg-surface-low border border-hairline rounded-xl p-8 text-center text-sm text-secondary">
            {t.noSearchResults(query)}
          </div>
        )}

        {results.map((hit) => (
          <article
            key={hit.slug}
            onClick={() => onSelectSlug(hit.slug)}
            class={`bg-surface-low rounded-xl p-5 cursor-pointer transition-colors border ${
              hit.precedent
                ? "border-tertiary-border border-l-4 border-l-tertiary"
                : "border-hairline hover:border-primary/50"
            }`}
          >
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                  {t.pageTypeName(hit.type)}
                </span>
                <TrustBadge t={t} label={hit.trust_label} />
                {hit.precedent && (
                  <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-tertiary-soft text-tertiary border border-tertiary-border">
                    {t.precedentBadge}
                  </span>
                )}
              </div>
              <span class="font-mono text-[11px] text-secondary">{hit.slug}</span>
            </div>

            <h2 class="font-serif text-2xl text-on-surface m-0">{hit.title}</h2>

            {hit.precedent && (
              <div class="mt-2.5 p-2.5 rounded-lg bg-tertiary-soft border border-tertiary-border text-xs text-tertiary">
                {hit.precedent_note || t.precedentInfo}
              </div>
            )}

            {hit.snippet && (
              <p class="text-sm text-on-surface-variant mt-2 mb-0 font-mono text-xs leading-relaxed">
                {hit.snippet}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
