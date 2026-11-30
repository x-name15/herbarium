import { ETrustLabel, EUnderstandingLevel } from "../models";
import { ITranslations } from "../i18n";

type TTrustBadgeProps = {
  t: ITranslations;
  label: ETrustLabel;
  sourcesCount?: number;
};

/**
 * Renders the epistemic trust badge matching Botanical Knowledge Archive (Light)
 * and Nocturnal Herbarium (Dark) tokens.
 *
 * @param props - Translations, derived trust label, and optional source count.
 * @returns Trust badge element.
 */
export function TrustBadge({ t, label, sourcesCount }: TTrustBadgeProps) {
  let styleClass = "bg-tertiary-soft text-tertiary border-tertiary-border";
  let icon = "smart_toy";

  if (label === ETrustLabel.ReviewedByUser || label === ETrustLabel.ReviewedByAgent) {
    styleClass = "bg-primary-soft text-primary border-primary/30";
    icon = "verified";
  } else if (label === ETrustLabel.AgentNoSource) {
    styleClass = "bg-error-soft text-error border-error/30";
    icon = "help_outline";
  }

  return (
    <span
      class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono border ${styleClass}`}
    >
      <span class="material-symbols-outlined text-[13px]">{icon}</span>
      <span>{t.trustLabelText(label)}</span>
      {typeof sourcesCount === "number" && sourcesCount > 0 && (
        <span class="opacity-80">· {sourcesCount}</span>
      )}
    </span>
  );
}

type TLevelBadgeProps = {
  t: ITranslations;
  level?: EUnderstandingLevel;
};

const LEVEL_RANK: Record<EUnderstandingLevel, string> = {
  [EUnderstandingLevel.New]: "1/4",
  [EUnderstandingLevel.Seen]: "2/4",
  [EUnderstandingLevel.Understood]: "3/4",
  [EUnderstandingLevel.Mastered]: "4/4",
};

/**
 * Renders the cognitive understanding badge visually distinct from {@link TrustBadge}.
 *
 * @param props - Translations and optional understanding level.
 * @returns Level badge element or null.
 */
export function LevelBadge({ t, level }: TLevelBadgeProps) {
  if (!level) {
    return null;
  }
  const active =
    level === EUnderstandingLevel.Mastered || level === EUnderstandingLevel.Understood;
  const cls = active
    ? "bg-primary-container/20 text-primary border-primary/30"
    : "bg-surface-container text-on-surface-variant border-hairline";

  return (
    <span class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono border ${cls}`}>
      <span class="w-1.5 h-1.5 rounded-full bg-current opacity-75" />
      <span>{t.levelText(level)}</span>
      <span class="opacity-70">· {LEVEL_RANK[level]}</span>
    </span>
  );
}
