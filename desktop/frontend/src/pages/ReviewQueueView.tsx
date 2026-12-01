import { useMemo, useState } from "preact/hooks";
import {
  EPageType,
  EReviewStatus,
  EUnderstandingLevel,
  IPageSummary,
} from "../models";
import { ITranslations } from "../i18n";
import { LevelBadge, TrustBadge } from "../components/Badges";

type TReviewQueueViewProps = {
  t: ITranslations;
  items: IPageSummary[];
  onSelectSlug: (slug: string) => void;
  onMarkReviewed: (slug: string) => Promise<void>;
  onChangeLevel: (slug: string, level: EUnderstandingLevel) => Promise<void>;
};

type TQueueFilter = "all" | "unreviewed" | "new" | "stale";

export const STALE_THRESHOLD_DAYS = 90;

/**
 * Computes age in whole days since a YYYY-MM-DD page update date.
 *
 * @param updated - ISO date string (`YYYY-MM-DD`).
 * @returns Elapsed days, or 0 when unparseable.
 */
export function daysSinceUpdated(updated: string): number {
  const parsed = Date.parse(`${updated}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    return 0;
  }
  const diff = Date.now() - parsed;
  return diff > 0 ? Math.floor(diff / 86_400_000) : 0;
}

/**
 * Curated daily review queue surfacing unreviewed agent entries, newly added specimens,
 * and stale (>90d) specimens with one-click verification and understanding stage updates.
 *
 * @param props - Pending pages and quick curation callbacks.
 * @returns Review queue workspace view element.
 */
export function ReviewQueueView({
  t,
  items,
  onSelectSlug,
  onMarkReviewed,
  onChangeLevel,
}: TReviewQueueViewProps) {
  const [filter, setFilter] = useState<TQueueFilter>("all");

  const filtered = useMemo(() => {
    return items.filter((p) => {
      if (filter === "unreviewed") {
        return p.review !== EReviewStatus.Reviewed;
      }
      if (filter === "new") {
        return p.understanding_level === EUnderstandingLevel.New;
      }
      if (filter === "stale") {
        return daysSinceUpdated(p.updated) >= STALE_THRESHOLD_DAYS;
      }
      return true;
    });
  }, [items, filter]);

  return (
    <div class="max-w-5xl mx-auto px-6 py-7 flex flex-col gap-5">
      <header class="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
            {t.curationSection}
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{t.reviewQueue}</h1>
          <p class="text-xs text-secondary mt-1.5 mb-0">{t.reviewQueueSubtitle}</p>
        </div>
        <span class="font-mono text-xs px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-on-surface-variant">
          {filtered.length} / {items.length}
        </span>
      </header>

      <div class="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: t.allFilter },
            { id: "unreviewed", label: t.reviewFilterUnreviewed },
            { id: "new", label: t.reviewFilterNew },
            { id: "stale", label: t.reviewFilterStale },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            class={`px-2.5 py-1 rounded text-xs font-mono cursor-pointer ${
              filter === tab.id
                ? "bg-primary-soft text-primary border border-primary/30"
                : "bg-surface-container text-on-surface-variant hover:bg-surface-high"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div class="bg-surface-low border border-hairline rounded-xl p-10 text-center flex flex-col items-center gap-2">
          <span class="material-symbols-outlined text-primary text-[32px]">eco</span>
          <p class="text-sm text-secondary m-0">{t.reviewQueueEmpty}</p>
        </div>
      ) : (
        <div class="flex flex-col gap-3">
          {filtered.map((item) => {
            const supportsLevel =
              item.type === EPageType.Technology || item.type === EPageType.Concept;
            const ageDays = daysSinceUpdated(item.updated);
            const isStale = ageDays >= STALE_THRESHOLD_DAYS;
            return (
              <article
                key={item.slug}
                class="bg-surface-low border border-hairline hover:border-primary/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 transition-colors"
              >
                <div
                  onClick={() => onSelectSlug(item.slug)}
                  class="min-w-0 flex-1 cursor-pointer flex flex-col gap-1.5"
                >
                  <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span class="px-1.5 py-0.5 rounded bg-primary-soft text-primary uppercase text-[10px]">
                      {t.pageTypeName(item.type)}
                    </span>
                    <span class="text-secondary">{item.slug}</span>
                    <span class="text-secondary">· {item.updated}</span>
                    {isStale && (
                      <span class="px-1.5 py-0.5 rounded bg-tertiary-soft text-tertiary border border-tertiary-border text-[10px]">
                        {t.staleBadge(ageDays)}
                      </span>
                    )}
                  </div>
                  <h2 class="font-serif text-xl text-on-surface m-0 hover:text-primary transition-colors">
                    {item.title}
                  </h2>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <TrustBadge t={t} label={item.trust_label} />
                    <LevelBadge t={t} level={item.understanding_level} />
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  {supportsLevel && item.understanding_level === EUnderstandingLevel.New && (
                    <button
                      type="button"
                      onClick={() => void onChangeLevel(item.slug, EUnderstandingLevel.Seen)}
                      class="px-2.5 py-1.5 rounded-md bg-surface-container border border-hairline text-xs font-mono text-on-surface hover:border-primary cursor-pointer"
                    >
                      → {t.levelText(EUnderstandingLevel.Seen)}
                    </button>
                  )}
                  {item.review !== EReviewStatus.Reviewed && (
                    <button
                      type="button"
                      onClick={() => void onMarkReviewed(item.slug)}
                      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <span class="material-symbols-outlined text-[14px]">check_circle</span>
                      <span>{t.markReviewed}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
