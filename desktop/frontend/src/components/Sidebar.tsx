import { EUITheme, TWorkspaceRoute } from "../models";
import { ITranslations } from "../i18n";
import { openExternalUrl } from "../services/api";

function formatShortVersion(version: string): string {
  const preIdx = version.indexOf("-pre.");
  if (preIdx !== -1) {
    return `${version.slice(0, preIdx)}-pre`;
  }
  return version;
}

type TSidebarProps = {
  t: ITranslations;
  route: TWorkspaceRoute;
  vaultTitle: string;
  version: string;
  listenAddr: string;
  counts: {
    projects: number;
    technologies: number;
    concepts: number;
    requestedNotes: number;
    notes: number;
    reviewQueue: number;
    pendingProposals: number;
    enabledPlugins: number;
  };
  resolvedTheme: "light" | "dark";
  onNavigate: (route: TWorkspaceRoute) => void;
  onToggleTheme: (next: EUITheme) => void;
  onCopyMcpUrl: () => void;
  copiedMcp: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  liveSynced: boolean;
  availableUpdate?: { latestTag: string; url: string } | null;
  onDismissUpdate?: () => void;
};

/**
 * Persistent left archival navigation tree modeled directly on the Herbarium
 * Botanical Knowledge Archive & Nocturnal Herbarium mockups.
 *
 * @param props - Navigation state, live specimen counts, and theme/MCP callbacks.
 * @returns Sidebar element.
 */
export function Sidebar({
  t,
  route,
  vaultTitle,
  version,
  listenAddr,
  counts,
  resolvedTheme,
  onNavigate,
  onToggleTheme,
  onCopyMcpUrl,
  copiedMcp,
  onRefresh,
  refreshing,
  liveSynced,
  availableUpdate,
  onDismissUpdate,
}: TSidebarProps) {
  const port = listenAddr.includes(":") ? listenAddr.split(":").pop() : "4321";

  const navItemClass = (active: boolean) =>
    `w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
      active
        ? "bg-primary-soft text-primary font-medium border-l-2 border-primary"
        : "text-on-surface-variant hover:bg-surface-high hover:text-on-surface"
    }`;

  return (
    <aside class="w-64 shrink-0 h-screen sticky top-0 bg-surface-low border-r border-hairline flex flex-col justify-between select-none overflow-x-hidden">
      <div class="p-4 flex flex-col gap-3 overflow-y-auto overflow-x-hidden">
        <div class="flex items-baseline justify-between gap-2 min-w-0">
          <div class="flex items-center gap-2 shrink-0">
            <span class="material-symbols-outlined text-primary text-[20px]">eco</span>
            <span class="font-serif text-xl font-medium text-on-surface tracking-tight">
              Herbarium
            </span>
          </div>
          <span
            title={`v${version}`}
            class="font-mono text-[11px] text-secondary truncate min-w-0"
          >
            v{formatShortVersion(version)}
          </span>
        </div>

        <div class="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-container border border-hairline text-xs font-mono text-on-surface-variant">
          <span class="flex items-center gap-1.5 truncate">
            <span class="material-symbols-outlined text-[14px] text-primary">folder_open</span>
            <span class="truncate">{vaultTitle}</span>
          </span>
          <button
            type="button"
            onClick={onRefresh}
            title={liveSynced ? t.liveSyncNotice : t.refreshLabel}
            class={`shrink-0 inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors cursor-pointer ${
              liveSynced
                ? "text-primary bg-primary-soft"
                : "text-secondary hover:text-primary"
            }`}
          >
            <span
              class={`material-symbols-outlined text-[15px] ${refreshing ? "animate-spin" : ""}`}
            >
              refresh
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("search")}
          class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-surface-lowest border border-hairline text-xs text-secondary hover:border-primary/50 transition-colors cursor-pointer"
        >
          <span class="flex items-center gap-1.5 truncate">
            <span class="material-symbols-outlined text-[15px]">search</span>
            <span class="truncate">{t.searchPlaceholder}</span>
          </span>
          <kbd class="font-mono text-[10px] px-1 py-0.5 rounded bg-surface-container text-secondary">
            Ctrl+K
          </kbd>
        </button>

        <div class="mt-2">
          <div class="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-secondary">
            {t.workspaceAreas}
          </div>
          <nav class="flex flex-col gap-0.5">
            <button
              type="button"
              class={navItemClass(route === "projects")}
              onClick={() => onNavigate("projects")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">folder_open</span>
                <span>{t.projects}</span>
              </span>
              <span class="font-mono text-[11px] px-1.5 rounded bg-surface-container text-secondary">
                {counts.projects}
              </span>
            </button>

            <button
              type="button"
              class={navItemClass(route === "technologies")}
              onClick={() => onNavigate("technologies")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">memory</span>
                <span>{t.technologies}</span>
              </span>
              <span class="font-mono text-[11px] px-1.5 rounded bg-surface-container text-secondary">
                {counts.technologies}
              </span>
            </button>

            <button
              type="button"
              class={navItemClass(route === "concepts")}
              onClick={() => onNavigate("concepts")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">lightbulb</span>
                <span>{t.concepts}</span>
              </span>
              <span class="font-mono text-[11px] px-1.5 rounded bg-surface-container text-secondary">
                {counts.concepts}
              </span>
            </button>

            <button
              type="button"
              class={navItemClass(route === "requested-notes")}
              onClick={() => onNavigate("requested-notes")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">draw</span>
                <span>{t.requestedNotes}</span>
              </span>
              <span class="font-mono text-[11px] px-1.5 rounded bg-surface-container text-secondary">
                {counts.requestedNotes}
              </span>
            </button>

            <button
              type="button"
              class={navItemClass(route === "notes")}
              onClick={() => onNavigate("notes")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">article</span>
                <span>{t.notes}</span>
              </span>
              <span class="font-mono text-[11px] px-1.5 rounded bg-surface-container text-secondary">
                {counts.notes}
              </span>
            </button>
          </nav>
        </div>

        <div class="mt-2">
          <div class="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-secondary">
            {t.curationSection}
          </div>
          <nav class="flex flex-col gap-0.5">
            <button
              type="button"
              class={navItemClass(route === "review-queue")}
              onClick={() => onNavigate("review-queue")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">fact_check</span>
                <span>{t.reviewQueue}</span>
              </span>
              {counts.reviewQueue > 0 && (
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-primary-soft text-primary border border-primary/30">
                  {counts.reviewQueue}
                </span>
              )}
            </button>

            <button
              type="button"
              class={navItemClass(route === "proposals")}
              onClick={() => onNavigate("proposals")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">hub</span>
                <span>{t.relationProposals}</span>
              </span>
              {counts.pendingProposals > 0 && (
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-tertiary-soft text-tertiary border border-tertiary-border">
                  {counts.pendingProposals}
                </span>
              )}
            </button>

            <button
              type="button"
              class={navItemClass(route === "graph")}
              onClick={() => onNavigate("graph")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">account_tree</span>
                <span>{t.relationshipMap}</span>
              </span>
            </button>

            <button
              type="button"
              class={navItemClass(route === "plugins")}
              onClick={() => onNavigate("plugins")}
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">extension</span>
                <span>{t.pluginsSection}</span>
              </span>
              {counts.enabledPlugins > 0 && (
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-secondary">
                  {counts.enabledPlugins}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div class="mt-2">
          <div class="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-secondary">
            {t.communitySection}
          </div>
          <nav class="flex flex-col gap-0.5">
            <a
              href="https://github.com/x-name15/herbarium/issues/new/choose"
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl("https://github.com/x-name15/herbarium/issues/new/choose");
              }}
              class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] text-on-surface-variant hover:bg-surface-high hover:text-on-surface transition-colors no-underline cursor-pointer"
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">forum</span>
                <span>{t.feedbackIdeas}</span>
              </span>
              <span class="material-symbols-outlined text-[13px] text-secondary">open_in_new</span>
            </a>

            <a
              href="https://github.com/x-name15/herbarium"
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl("https://github.com/x-name15/herbarium");
              }}
              class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] text-on-surface-variant hover:bg-surface-high hover:text-on-surface transition-colors no-underline cursor-pointer"
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[16px]">code</span>
                <span>{t.githubRepo}</span>
              </span>
              <span class="material-symbols-outlined text-[13px] text-secondary">open_in_new</span>
            </a>
          </nav>
        </div>
      </div>

      <div class="p-3 border-t border-hairline flex flex-col gap-2 bg-surface-low">
        {availableUpdate && (
          <div class="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md bg-tertiary-soft border border-tertiary-border text-[11px] font-mono">
            <a
              href={availableUpdate.url}
              title={t.updateAvailableLabel(availableUpdate.latestTag)}
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl(availableUpdate.url);
              }}
              class="flex items-center gap-1.5 text-tertiary hover:underline truncate min-w-0 cursor-pointer no-underline"
            >
              <span class="material-symbols-outlined text-[14px] shrink-0">upgrade</span>
              <span class="truncate">{formatShortVersion(availableUpdate.latestTag)}</span>
            </a>
            {onDismissUpdate && (
              <button
                type="button"
                onClick={onDismissUpdate}
                class="text-secondary hover:text-on-surface cursor-pointer bg-transparent border-0 p-0 shrink-0 leading-none"
                aria-label="Dismiss update notice"
              >
                <span class="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}
          </div>
        )}
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-surface-container border border-hairline">
          <span class="flex items-center gap-1.5 font-mono text-[11px] text-on-surface">
            <span class="w-2 h-2 rounded-full bg-primary" />
            <span>
              {t.mcpActive} :{port}
            </span>
          </span>
          <button
            type="button"
            onClick={onCopyMcpUrl}
            title={t.copyMcpUrl}
            class="text-secondary hover:text-primary transition-colors cursor-pointer"
          >
            <span class="material-symbols-outlined text-[15px]">
              {copiedMcp ? "check" : "content_copy"}
            </span>
          </button>
        </div>

        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              onToggleTheme(resolvedTheme === "dark" ? EUITheme.Light : EUITheme.Dark)
            }
            class="flex items-center gap-1.5 px-2 py-1 rounded text-xs text-on-surface-variant hover:bg-surface-high transition-colors cursor-pointer"
          >
            <span class="material-symbols-outlined text-[15px]">
              {resolvedTheme === "dark" ? "light_mode" : "dark_mode"}
            </span>
            <span>{resolvedTheme === "dark" ? t.lightMode : t.darkMode}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("settings")}
            class={`flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors cursor-pointer ${
              route === "settings"
                ? "bg-primary-soft text-primary font-medium"
                : "text-on-surface-variant hover:bg-surface-high"
            }`}
          >
            <span class="material-symbols-outlined text-[15px]">settings</span>
            <span>{t.settings}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
