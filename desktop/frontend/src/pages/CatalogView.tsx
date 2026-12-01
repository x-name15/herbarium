import { useMemo, useState } from "preact/hooks";
import { EPageType, ETrustLabel, EUnderstandingLevel, IPageSummary } from "../models";
import { ITranslations } from "../i18n";
import { LevelBadge, TrustBadge } from "../components/Badges";
import { getStateExportUrl } from "../services/api";

type TCatalogViewProps = {
  t: ITranslations;
  pageType: EPageType.Project | EPageType.Technology | EPageType.Concept;
  pages: IPageSummary[];
  onSelectSlug: (slug: string) => void;
  onOpenRegisterProject?: () => void;
};

const SPEC_PREFIX: Record<EPageType.Project | EPageType.Technology | EPageType.Concept, string> = {
  [EPageType.Project]: "PRJ",
  [EPageType.Technology]: "TEC",
  [EPageType.Concept]: "CPT",
};

const TRUST_FILTERS: ETrustLabel[] = [
  ETrustLabel.AgentSourced,
  ETrustLabel.AgentNoSource,
  ETrustLabel.ReviewedByUser,
  ETrustLabel.ReviewedByAgent,
];

const LEVEL_FILTERS: EUnderstandingLevel[] = [
  EUnderstandingLevel.New,
  EUnderstandingLevel.Seen,
  EUnderstandingLevel.Understood,
  EUnderstandingLevel.Mastered,
];

const CATEGORY_ORDER = [
  "language",
  "framework",
  "database",
  "devops",
  "library",
  "tool",
  "protocol",
  "cloud",
  "other",
];

/**
 * Editorial specimen catalog view modeled on cat_logo_de_tecnolog_as_herbarium_v0.1.0,
 * reused seamlessly for Projects, Technologies, and Concepts in both Light and Dark themes.
 *
 * @param props - Section type, indexed pages, and selection callbacks.
 * @returns Catalog view element.
 */
export function CatalogView({
  t,
  pageType,
  pages,
  onSelectSlug,
  onOpenRegisterProject,
}: TCatalogViewProps) {
  const [trustFilter, setTrustFilter] = useState<ETrustLabel | "all">("all");
  const [levelFilter, setLevelFilter] = useState<EUnderstandingLevel | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const availableCategories = useMemo(() => {
    if (pageType !== EPageType.Technology) {
      return [];
    }
    const seen = new Set<string>();
    for (const p of pages) {
      seen.add(p.category || "other");
    }
    const ordered = CATEGORY_ORDER.filter((c) => seen.has(c));
    for (const c of seen) {
      if (!ordered.includes(c)) {
        ordered.push(c);
      }
    }
    return ordered;
  }, [pageType, pages]);

  const heading =
    pageType === EPageType.Project
      ? t.projects
      : pageType === EPageType.Technology
        ? t.technologies
        : t.concepts;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pages.filter((p) => {
      if (trustFilter !== "all" && p.trust_label !== trustFilter) {
        return false;
      }
      if (levelFilter !== "all" && p.understanding_level !== levelFilter) {
        return false;
      }
      if (
        pageType === EPageType.Technology &&
        categoryFilter !== "all" &&
        (p.category || "other") !== categoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay = [p.title, p.slug, p.category ?? "", ...(p.aliases ?? [])].join(" ").toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [pages, pageType, trustFilter, levelFilter, categoryFilter, query]);

  const distribution = useMemo(() => {
    const counts: Record<EUnderstandingLevel, number> = {
      [EUnderstandingLevel.New]: 0,
      [EUnderstandingLevel.Seen]: 0,
      [EUnderstandingLevel.Understood]: 0,
      [EUnderstandingLevel.Mastered]: 0,
    };
    for (const p of pages) {
      if (p.understanding_level) {
        counts[p.understanding_level]++;
      }
    }
    return counts;
  }, [pages]);

  return (
    <div class="max-w-6xl mx-auto px-6 py-7 flex flex-col gap-5">
      <header class="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
            {t.taxonomicFolio} · {t.pageTypeName(pageType)}
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{heading}</h1>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-mono text-xs px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-on-surface-variant">
            {filtered.length} / {pages.length}
          </span>
          {pageType === EPageType.Project && onOpenRegisterProject && (
            <button
              type="button"
              onClick={onOpenRegisterProject}
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
            >
              <span class="material-symbols-outlined text-[16px]">add_circle</span>
              <span>{t.registerProject}</span>
            </button>
          )}
        </div>
      </header>

      <section class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-[10px] uppercase tracking-wider text-tertiary mr-1">
              {t.trustFilterLabel}:
            </span>
            <button
              type="button"
              onClick={() => setTrustFilter("all")}
              class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                trustFilter === "all"
                  ? "bg-tertiary-soft text-tertiary border border-tertiary-border"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              {t.allFilter}
            </button>
            {TRUST_FILTERS.map((tf) => (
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
                {t.trustLabelText(tf)}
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
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <span class="font-mono text-[10px] uppercase tracking-wider text-primary mr-1">
            {t.levelFilterLabel}:
          </span>
          <button
            type="button"
            onClick={() => setLevelFilter("all")}
            class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
              levelFilter === "all"
                ? "bg-primary-soft text-primary border border-primary/30"
                : "bg-surface-container text-on-surface-variant"
            }`}
          >
            {t.allFilter}
          </button>
          {LEVEL_FILTERS.map((lf) => (
            <button
              key={lf}
              type="button"
              onClick={() => setLevelFilter(lf)}
              class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                levelFilter === lf
                  ? "bg-primary-soft text-primary border border-primary/30"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-high"
              }`}
            >
              {t.levelText(lf)}
            </button>
          ))}
        </div>

        {pageType === EPageType.Technology && availableCategories.length > 0 && (
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-[10px] uppercase tracking-wider text-secondary mr-1">
              {t.categoryFilterLabel}:
            </span>
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                categoryFilter === "all"
                  ? "bg-primary-soft text-primary border border-primary/30"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              {t.allFilter}
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                class={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-primary-soft text-primary border border-primary/30"
                    : "bg-surface-container text-on-surface-variant hover:bg-surface-high"
                }`}
              >
                {t.categoryName(cat)}
              </button>
            ))}
          </div>
        )}
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-8 flex flex-col gap-3">
          {filtered.length === 0 ? (
            <div class="bg-surface-low border border-hairline rounded-xl p-8 text-center text-sm text-secondary">
              {t.noSpecimens}
            </div>
          ) : (
            filtered.map((item, idx) => (
              <article
                key={item.slug}
                onClick={() => onSelectSlug(item.slug)}
                class="bg-surface-low border border-hairline hover:border-primary/50 rounded-xl p-5 transition-colors cursor-pointer flex flex-col gap-2.5"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-tertiary">
                      <span>
                        SPEC. {SPEC_PREFIX[pageType]}-{String(idx + 1).padStart(3, "0")} ·{" "}
                        <span class="text-secondary">slug: {item.slug}</span>
                      </span>
                      {pageType === EPageType.Technology && item.category && (
                        <span class="px-1.5 py-0.5 rounded bg-surface-container border border-hairline text-[10px] text-on-surface-variant">
                          {t.categoryName(item.category)}
                        </span>
                      )}
                    </div>
                    <h2 class="font-serif text-2xl text-on-surface mt-0.5 mb-0">{item.title}</h2>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <TrustBadge t={t} label={item.trust_label} />
                    <LevelBadge t={t} level={item.understanding_level} />
                  </div>
                </div>

                {item.aliases && item.aliases.length > 0 && (
                  <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-secondary">
                    <span>{t.aliasesLabel}:</span>
                    {item.aliases.map((al) => (
                      <span
                        key={al}
                        class="px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant"
                      >
                        {al}
                      </span>
                    ))}
                  </div>
                )}

                <div class="flex items-center justify-between pt-2 border-t border-hairline text-[11px] font-mono text-secondary">
                  <span>
                    {t.authorLabel}: {item.author}
                  </span>
                  <span>
                    {t.updatedLabel}: {item.updated}
                  </span>
                </div>
              </article>
            ))
          )}
        </div>

        <aside class="lg:col-span-4 flex flex-col gap-4">
          <div class="bg-surface-low border border-hairline rounded-xl p-5">
            <div class="flex items-center justify-between mb-3">
              <h3 class="font-mono text-[11px] uppercase tracking-wider text-secondary m-0">
                {t.cognitiveDistribution}
              </h3>
              <span class="font-mono text-[11px] text-on-surface-variant">{pages.length}</span>
            </div>
            <div class="space-y-2.5">
              {[
                EUnderstandingLevel.Mastered,
                EUnderstandingLevel.Understood,
                EUnderstandingLevel.Seen,
                EUnderstandingLevel.New,
              ].map((lvl) => {
                const count = distribution[lvl];
                const pct = pages.length > 0 ? Math.round((count / pages.length) * 100) : 0;
                return (
                  <div key={lvl} class="text-xs">
                    <div class="flex justify-between font-mono text-[11px] mb-1">
                      <span class="text-on-surface-variant capitalize">{t.levelText(lvl)}</span>
                      <span class="text-secondary">{count}</span>
                    </div>
                    <div class="h-1.5 rounded-full bg-surface-container overflow-hidden">
                      <div class="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div class="bg-surface-low border border-hairline rounded-xl p-4 flex items-center justify-between">
            <span class="font-mono text-xs text-on-surface-variant">state.db (.json)</span>
            <a
              href={getStateExportUrl()}
              download="herbarium-learning-state.json"
              class="px-2.5 py-1 rounded bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary no-underline"
            >
              {t.exportJson}
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
