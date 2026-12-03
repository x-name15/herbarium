import { useEffect, useState } from "preact/hooks";
import { IPageDetail } from "../models";
import { ITranslations } from "../i18n";
import { fetchPageDetail } from "../services/api";
import { LevelBadge, TrustBadge } from "./Badges";
import { MarkdownView } from "./MarkdownView";

type TComparatorModalProps = {
  t: ITranslations;
  leftDetail: IPageDetail;
  rightSlug: string;
  mermaidEnabled: boolean;
  plantUmlUrl?: string;
  resolvedTheme: "light" | "dark";
  onClose: () => void;
  onNavigateSlug: (slug: string) => void;
};

/**
 * Side-by-side two-column comparator for technologies or concepts linked by `alternative_to`,
 * surfacing their overview, epistemic/cognitive badges, and recorded project decisions.
 *
 * @param props - Current page detail, alternative target slug, theme, and close/navigation callbacks.
 * @returns Comparator modal overlay element.
 */
export function ComparatorModal({
  t,
  leftDetail,
  rightSlug,
  mermaidEnabled,
  plantUmlUrl,
  resolvedTheme,
  onClose,
  onNavigateSlug,
}: TComparatorModalProps) {
  const [rightDetail, setRightDetail] = useState<IPageDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPageDetail(rightSlug)
      .then((res) => {
        if (!cancelled) {
          setRightDetail(res);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rightSlug]);

  function renderColumn(detail: IPageDetail) {
    const { page } = detail;
    const decisions = (detail.usages ?? []).flatMap((u) =>
      (u.decisions ?? []).map((dec) => ({
        project: u.project ?? u.title,
        dec,
      }))
    );

    return (
      <div class="bg-surface-lowest border border-hairline rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 font-mono text-[10px]">
            <span class="px-2 py-0.5 rounded bg-primary-soft text-primary uppercase">
              {t.pageTypeName(page.type)}
            </span>
            {page.category && (
              <span class="px-2 py-0.5 rounded bg-surface-container border border-hairline text-secondary">
                {t.categoryName(page.category)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateSlug(page.slug);
            }}
            class="font-mono text-[11px] text-primary hover:underline bg-transparent border-0 p-0 cursor-pointer"
          >
            {t.graphOpenPage} →
          </button>
        </div>

        <h3 class="font-serif text-2xl text-on-surface m-0">{page.title}</h3>
        <div class="flex flex-wrap items-center gap-1.5">
          <TrustBadge t={t} label={detail.trust_label} />
          <LevelBadge t={t} level={detail.understanding_level} />
        </div>

        <div class="pt-2 border-t border-hairline text-xs max-h-[260px] overflow-y-auto pr-1">
          <MarkdownView
            content={page.body}
            mermaidEnabled={mermaidEnabled}
            plantUmlUrl={plantUmlUrl}
            resolvedTheme={resolvedTheme}
          />
        </div>

        <div class="pt-3 border-t border-hairline flex flex-col gap-2">
          <div class="font-mono text-[10px] uppercase tracking-wider text-secondary">
            {t.comparatorDecisionsTitle} ({decisions.length})
          </div>
          {decisions.length === 0 ? (
            <p class="text-xs text-secondary m-0">{t.comparatorNoDecisions}</p>
          ) : (
            <div class="flex flex-col gap-2">
              {decisions.map((item, idx) => (
                <div
                  key={idx}
                  class="bg-surface-low border border-hairline rounded-lg p-2.5 text-xs flex flex-col gap-1"
                >
                  <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span class="text-primary">{item.project}</span>
                    <span class="text-tertiary">{item.dec.date}</span>
                  </div>
                  <div class="font-medium text-on-surface">{item.dec.chosen}</div>
                  <div class="text-on-surface-variant leading-snug">{item.dec.why}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      class="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="bg-surface-low border border-hairline rounded-2xl p-6 w-full max-w-5xl max-h-[90vh] overflow-y-auto flex flex-col gap-4 shadow-2xl"
      >
        <div class="flex items-center justify-between gap-3 pb-3 border-b border-hairline">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-primary text-[22px]">compare_arrows</span>
            <h2 class="font-serif text-2xl text-on-surface m-0">{t.comparatorTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            class="px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-xs text-secondary hover:text-on-surface cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {renderColumn(leftDetail)}
          {loading ? (
            <div class="bg-surface-lowest border border-hairline rounded-xl p-10 text-center font-mono text-xs text-secondary">
              ...
            </div>
          ) : rightDetail ? (
            renderColumn(rightDetail)
          ) : null}
        </div>
      </div>
    </div>
  );
}
