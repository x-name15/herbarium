import { useEffect, useRef, useState } from "preact/hooks";
import {
  EPageType,
  EReviewStatus,
  ESourceKind,
  EUnderstandingLevel,
  ICommitRef,
  IPageDetail,
  IPageSummary,
  IPluginRecord,
  IPluginRunResult,
  IRelationTypeDef,
  ISource,
  IUpdatePageInput,
} from "../models";
import { ITranslations } from "../i18n";
import { TrustBadge } from "../components/Badges";
import { MarkdownView, renderInlineCode } from "../components/MarkdownView";
import { ComparatorModal } from "../components/ComparatorModal";
import {
  attachDecisionCommit,
  createManualRelation,
  createUserNote,
  fetchProjectAIContext,
  getProjectDossierUrl,
  isWailsDesktop,
  openExternalUrl,
  runPlugin,
  selectGardenDirectory,
  setProjectLocalPath,
} from "../services/api";

type TPageDetailViewProps = {
  t: ITranslations;
  detail: IPageDetail;
  projectLevelsEnabled: boolean;
  mermaidEnabled: boolean;
  plantUmlUrl?: string;
  resolvedTheme: "light" | "dark";
  backLabel?: string;
  vocabulary?: IRelationTypeDef[];
  allSpecimens?: IPageSummary[];
  projectPlugins?: IPluginRecord[];
  onBack: () => void;
  onNavigateSlug: (slug: string) => void;
  onOpenInGraph?: (projectSlug: string) => void;
  onRefreshCurrent?: () => Promise<void>;
  onMarkReviewed: (slug: string) => Promise<void>;
  onChangeLevel: (slug: string, level: EUnderstandingLevel) => Promise<void>;
  onUpdatePage?: (slug: string, input: IUpdatePageInput) => Promise<void>;
  onDeletePage?: (slug: string) => Promise<void>;
  onAddNoteForPage?: (
    type: EPageType.Project | EPageType.Technology | EPageType.Concept,
    slug: string
  ) => void;
};

const STAGES: EUnderstandingLevel[] = [
  EUnderstandingLevel.New,
  EUnderstandingLevel.Seen,
  EUnderstandingLevel.Understood,
  EUnderstandingLevel.Mastered,
];

function toExternalHref(raw?: string): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

function resolveRepoFileHref(ref?: string, repoRemote?: string): string | null {
  if (!ref || !repoRemote) {
    return null;
  }
  const direct = toExternalHref(ref);
  if (direct) {
    return direct;
  }
  const remoteHref = toExternalHref(repoRemote);
  if (!remoteHref) {
    return null;
  }
  const cleanRemote = remoteHref.replace(/\.git$/i, "").replace(/\/+$/, "");
  const [rawPath, rawCommit] = ref.trim().split("@");
  const cleanPath = rawPath.replace(/^\/+/, "");
  if (!cleanPath) {
    return null;
  }
  const branchOrCommit = rawCommit && /^[a-f0-9]{6,40}$/i.test(rawCommit) ? rawCommit : "HEAD";
  if (/gitlab\.com/i.test(cleanRemote)) {
    return `${cleanRemote}/-/blob/${branchOrCommit}/${cleanPath}`;
  }
  if (/bitbucket\.org/i.test(cleanRemote)) {
    return `${cleanRemote}/src/${branchOrCommit}/${cleanPath}`;
  }
  return `${cleanRemote}/blob/${branchOrCommit}/${cleanPath}`;
}

function resolveCommitHref(sha: string, repoRemote?: string): string | null {
  const cleanRemote = toExternalHref(repoRemote)?.replace(/\.git$/i, "").replace(/\/$/, "");
  const cleanSha = sha.trim();
  if (!cleanRemote || !cleanSha) {
    return null;
  }
  if (/gitlab\.com/i.test(cleanRemote)) {
    return `${cleanRemote}/-/commit/${cleanSha}`;
  }
  if (/bitbucket\.org/i.test(cleanRemote)) {
    return `${cleanRemote}/commits/${cleanSha}`;
  }
  return `${cleanRemote}/commit/${cleanSha}`;
}

function parseSemanticCommit(summary: string): {
  kind: string | null;
  breaking: boolean;
  text: string;
} {
  const m = /^(feat|fix|refactor|perf|chore|docs|build|ci|test)(\([^)]+\))?(!)?:\s*(.+)$/i.exec(
    summary.trim()
  );
  if (!m) {
    return { kind: null, breaking: false, text: summary };
  }
  return {
    kind: m[1].toLowerCase(),
    breaking: Boolean(m[3]),
    text: m[4].trim(),
  };
}

function commitKindBadgeClass(kind: string, breaking: boolean): string {
  if (breaking) {
    return "bg-error-soft text-error border-error/40";
  }
  if (kind === "feat") {
    return "bg-primary-soft text-primary border-primary/35";
  }
  if (kind === "fix") {
    return "bg-tertiary-soft text-tertiary border-tertiary-border";
  }
  if (kind === "refactor" || kind === "perf") {
    return "bg-surface-container text-primary border-primary/25";
  }
  return "bg-surface-container text-secondary border-hairline";
}

function resolveSourceHref(src: ISource, repoRemote?: string): string | null {
  if (src.kind === ESourceKind.Docs || src.kind === ESourceKind.Web) {
    return toExternalHref(src.ref);
  }
  if (src.kind === ESourceKind.Repo) {
    return resolveRepoFileHref(src.ref, repoRemote);
  }
  return toExternalHref(src.ref);
}

/**
 * Full specimen detail sheet with proportional epistemic & cognitive axes,
 * clickable repository/source links, and localized labels.
 *
 * @param props - Page detail data and interactive review/level callbacks.
 * @returns Specimen detail view element.
 */
export function PageDetailView({
  t,
  detail,
  projectLevelsEnabled,
  mermaidEnabled,
  plantUmlUrl,
  resolvedTheme,
  backLabel,
  vocabulary = [],
  allSpecimens = [],
  projectPlugins = [],
  onBack,
  onNavigateSlug,
  onOpenInGraph,
  onRefreshCurrent,
  onMarkReviewed,
  onChangeLevel,
  onUpdatePage,
  onDeletePage,
  onAddNoteForPage,
}: TPageDetailViewProps) {
  const { page } = detail;
  const [copiedSourceIdx, setCopiedSourceIdx] = useState<number | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copiedAiContext, setCopiedAiContext] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTab, setEditTab] = useState<"write" | "preview">("write");
  const [editTitle, setEditTitle] = useState(page.title);
  const [editCategory, setEditCategory] = useState(page.category ?? "");
  const [editTags, setEditTags] = useState((page.tags ?? []).join(", "));
  const [editBody, setEditBody] = useState(page.body);
  const [savingEdit, setSavingEdit] = useState(false);
  const [usageViewMode, setUsageViewMode] = useState<"by_tech" | "timeline">("by_tech");
  const [timelineTechFilter, setTimelineTechFilter] = useState<string>("all");
  const [timelineQuery, setTimelineQuery] = useState("");
  const [addingCommitKey, setAddingCommitKey] = useState<string | null>(null);
  const [commitShaDraft, setCommitShaDraft] = useState("");
  const [commitSummaryDraft, setCommitSummaryDraft] = useState("");
  const [savingCommit, setSavingCommit] = useState(false);
  const [showAddRelation, setShowAddRelation] = useState(false);
  const [relTarget, setRelTarget] = useState("");
  const [relType, setRelType] = useState("");
  const [relReason, setRelReason] = useState("");
  const [savingRelation, setSavingRelation] = useState(false);
  const [compareSlug, setCompareSlug] = useState<string | null>(null);
  const [pendingPlugin, setPendingPlugin] = useState<IPluginRecord | null>(null);
  const [localPathDraft, setLocalPathDraft] = useState("");
  const [runningPlugin, setRunningPlugin] = useState(false);
  const [pluginError, setPluginError] = useState<string | null>(null);
  const [pluginOutput, setPluginOutput] = useState<{
    plugin: IPluginRecord;
    result: IPluginRunResult;
  } | null>(null);
  const [pluginToast, setPluginToast] = useState<string | null>(null);

  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
    setShowActionsMenu(false);
    setAddingCommitKey(null);
    setShowAddRelation(false);
    setTimelineTechFilter("all");
    setTimelineQuery("");
    setCompareSlug(null);
    setPendingPlugin(null);
    setPluginOutput(null);
    setPluginError(null);
  }, [page.slug]);

  function pluginRequiresLocalPath(p: IPluginRecord): boolean {
    return (p.args ?? []).some((a) => a.includes("{{project_path}}"));
  }

  async function handlePickProjectLocalPath() {
    if (isWailsDesktop()) {
      const picked = await selectGardenDirectory();
      if (picked) {
        setLocalPathDraft(picked);
        await setProjectLocalPath(page.slug, picked);
        if (onRefreshCurrent) {
          await onRefreshCurrent();
        }
      }
    }
  }

  async function handleConfirmRunPlugin() {
    if (!pendingPlugin || runningPlugin) {
      return;
    }
    setPluginError(null);
    const effectivePath = (page.repository?.local_path || localPathDraft).trim();
    if (pluginRequiresLocalPath(pendingPlugin) && !effectivePath) {
      setPluginError(t.pluginNeedsLocalPath);
      return;
    }
    setRunningPlugin(true);
    try {
      if (effectivePath && effectivePath !== (page.repository?.local_path ?? "")) {
        await setProjectLocalPath(page.slug, effectivePath);
        if (onRefreshCurrent) {
          await onRefreshCurrent();
        }
      }
      const res = await runPlugin(pendingPlugin.id, pendingPlugin.hash, page.slug);
      const ranPlugin = pendingPlugin;
      setPendingPlugin(null);
      if (res.output_mode === "clipboard" && res.stdout) {
        await navigator.clipboard.writeText(res.stdout);
        setPluginToast(t.pluginCopiedClipboardLabel);
        setTimeout(() => setPluginToast(null), 2600);
      } else {
        setPluginOutput({ plugin: ranPlugin, result: res });
      }
    } catch (err) {
      setPluginError(err instanceof Error ? err.message : "Plugin execution failed");
    } finally {
      setRunningPlugin(false);
    }
  }

  async function handleSavePluginOutputAsNote() {
    if (!pluginOutput) {
      return;
    }
    const { plugin, result } = pluginOutput;
    const today = new Date().toISOString().slice(0, 10);
    const body =
      result.output_mode === "markdown"
        ? result.stdout
        : `\`\`\`\n${result.stdout || result.stderr}\n\`\`\``;
    await createUserNote({
      title: `${plugin.name} — ${page.title} (${today})`,
      body,
      tags: ["plugin", plugin.id],
      linked_projects: [page.slug],
    });
    setPluginOutput(null);
    if (onRefreshCurrent) {
      await onRefreshCurrent();
    }
  }

  useEffect(() => {
    if (!showActionsMenu) {
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setShowActionsMenu(false);
        setConfirmDelete(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [showActionsMenu]);

  async function handleCopyAiContext() {
    const text = await fetchProjectAIContext(page.slug);
    await navigator.clipboard.writeText(text);
    setCopiedAiContext(true);
    setTimeout(() => setCopiedAiContext(false), 1800);
  }

  async function handleAttachCommit(usageSlug: string, decisionIdx: number, e: Event) {
    e.preventDefault();
    if (!commitShaDraft.trim() || !commitSummaryDraft.trim() || savingCommit) {
      return;
    }
    setSavingCommit(true);
    try {
      await attachDecisionCommit(usageSlug, decisionIdx, {
        sha: commitShaDraft.trim(),
        summary: commitSummaryDraft.trim(),
      });
      setCommitShaDraft("");
      setCommitSummaryDraft("");
      setAddingCommitKey(null);
      if (onRefreshCurrent) {
        await onRefreshCurrent();
      }
    } finally {
      setSavingCommit(false);
    }
  }

  async function handleCreateManualRelation(e: Event) {
    e.preventDefault();
    if (!relTarget || !relType || !relReason.trim() || savingRelation) {
      return;
    }
    setSavingRelation(true);
    try {
      await createManualRelation(page.slug, relTarget, relType, relReason.trim());
      setRelTarget("");
      setRelReason("");
      setShowAddRelation(false);
      if (onRefreshCurrent) {
        await onRefreshCurrent();
      }
    } finally {
      setSavingRelation(false);
    }
  }

  function renderCommitsBlock(
    usageSlug: string,
    decisionIdx: number,
    commits: ICommitRef[] | undefined,
    formKey: string
  ) {
    const isAdding = addingCommitKey === formKey;
    return (
      <div class="flex flex-col gap-1.5 mt-1">
        {commits && commits.length > 0 && (
          <div class="flex flex-col gap-1 pl-2.5 border-l border-hairline">
            <div class="font-mono text-[10px] uppercase tracking-wider text-secondary">
              {t.keyCommitsLabel}
            </div>
            {commits.map((c, cIdx) => {
              const href = resolveCommitHref(c.sha, page.repository?.remote);
              const shortSha = c.sha.slice(0, 7);
              const parsed = parseSemanticCommit(c.summary);
              return (
                <div
                  key={`${c.sha}-${cIdx}`}
                  class="flex items-start gap-2 text-[11px] leading-snug"
                >
                  {href ? (
                    <a
                      href={href}
                      onClick={(ev) => {
                        ev.preventDefault();
                        openExternalUrl(href);
                      }}
                      class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container border border-hairline text-primary hover:border-primary no-underline shrink-0 cursor-pointer"
                    >
                      {shortSha}
                    </a>
                  ) : (
                    <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container border border-hairline text-primary shrink-0">
                      {shortSha}
                    </span>
                  )}
                  {parsed.kind && (
                    <span
                      class={`font-mono text-[9px] uppercase px-1.5 py-0.5 rounded border shrink-0 ${commitKindBadgeClass(parsed.kind, parsed.breaking)}`}
                    >
                      {parsed.kind}
                      {parsed.breaking ? "!" : ""}
                    </span>
                  )}
                  <span class="text-on-surface-variant">{parsed.text}</span>
                </div>
              );
            })}
          </div>
        )}
        {isAdding ? (
          <form
            onSubmit={(ev) => void handleAttachCommit(usageSlug, decisionIdx, ev)}
            class="flex flex-wrap items-center gap-1.5 pt-1"
          >
            <input
              required
              value={commitShaDraft}
              onInput={(ev) => setCommitShaDraft((ev.currentTarget as HTMLInputElement).value)}
              placeholder={t.commitShaPlaceholder}
              class="bg-surface border border-hairline rounded px-2 py-1 font-mono text-[11px] text-on-surface w-36"
            />
            <input
              required
              value={commitSummaryDraft}
              onInput={(ev) => setCommitSummaryDraft((ev.currentTarget as HTMLInputElement).value)}
              placeholder={t.commitSummaryPlaceholder}
              class="bg-surface border border-hairline rounded px-2 py-1 text-[11px] text-on-surface flex-1 min-w-[160px]"
            />
            <button
              type="submit"
              disabled={savingCommit}
              class="px-2 py-1 rounded bg-primary text-on-primary text-[11px] font-medium cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setAddingCommitKey(null)}
              class="px-2 py-1 rounded bg-surface-container border border-hairline text-[11px] text-secondary cursor-pointer"
            >
              ×
            </button>
          </form>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => {
                setAddingCommitKey(formKey);
                setCommitShaDraft("");
                setCommitSummaryDraft("");
              }}
              class="inline-flex items-center gap-0.5 text-[10px] font-mono text-secondary hover:text-primary bg-transparent border-0 p-0 cursor-pointer"
            >
              <span class="material-symbols-outlined text-[12px]">commit</span>
              <span>+ {t.addCommitLabel}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  const projectMastery = (() => {
    if (page.type !== EPageType.Project || !detail.usages || detail.usages.length === 0) {
      return null;
    }
    const targetSlugs = Array.from(
      new Set(detail.usages.map((u) => u.target).filter((s): s is string => Boolean(s)))
    );
    if (targetSlugs.length === 0) {
      return null;
    }
    const specMap = new Map(allSpecimens.map((s) => [s.slug, s]));
    let understood = 0;
    for (const slug of targetSlugs) {
      const lvl = specMap.get(slug)?.understanding_level;
      if (lvl === EUnderstandingLevel.Understood || lvl === EUnderstandingLevel.Mastered) {
        understood++;
      }
    }
    return {
      understood,
      total: targetSlugs.length,
      pct: Math.round((understood / targetSlugs.length) * 100),
    };
  })();

  useEffect(() => {
    if (!editing) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveInlineChanges();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, editTitle, editCategory, editTags, editBody]);

  function startEditing() {
    setEditTitle(page.title);
    setEditCategory(page.category ?? "");
    setEditTags((page.tags ?? []).join(", "));
    setEditBody(page.body);
    setEditTab("write");
    setEditing(true);
  }

  async function saveInlineChanges() {
    if (!onUpdatePage || savingEdit || !editTitle.trim() || !editBody.trim()) {
      return;
    }
    setSavingEdit(true);
    try {
      const payload: IUpdatePageInput = {
        title: editTitle.trim(),
        body: editBody,
      };
      if (page.type === EPageType.Technology && editCategory.trim()) {
        payload.category = editCategory.trim();
      }
      if (page.type === EPageType.Note) {
        payload.tags = editTags
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      await onUpdatePage(page.slug, payload);
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSaveEdit(e: Event) {
    e.preventDefault();
    await saveInlineChanges();
  }

  async function handleCopyMarkdown() {
    const md = `# ${page.title}\n\n${page.body}\n`;
    await navigator.clipboard.writeText(md);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 1800);
  }
  const showLevelAxis =
    page.type === EPageType.Technology ||
    page.type === EPageType.Concept ||
    (page.type === EPageType.Project && projectLevelsEnabled);

  const repoHref = toExternalHref(page.repository?.remote);

  async function handleCopySource(idx: number, ref: string) {
    await navigator.clipboard.writeText(ref);
    setCopiedSourceIdx(idx);
    setTimeout(() => setCopiedSourceIdx(null), 1600);
  }

  return (
    <div class="max-w-5xl mx-auto px-6 py-7 flex flex-col gap-5">
      <div class="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
        >
          <span class="material-symbols-outlined text-[15px]">arrow_back</span>
          <span>{backLabel || t.backToCatalog}</span>
          <kbd class="font-mono text-[10px] px-1 py-0.5 rounded bg-surface-lowest text-secondary">
            Esc
          </kbd>
        </button>

        <span class="font-mono text-[11px] text-secondary truncate">
          {t.pageTypeName(page.type)} / {page.slug}.md
        </span>
      </div>

      {/* Specimen Header */}
      <header class="bg-surface-low border border-hairline rounded-xl p-6 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 font-mono text-[11px]">
            <span class="px-2 py-0.5 rounded bg-primary-soft text-primary uppercase font-medium">
              {t.pageTypeName(page.type)}
            </span>
            {page.category && (
              <span class="px-2 py-0.5 rounded bg-surface-container border border-hairline text-on-surface-variant">
                {t.categoryName(page.category)}
              </span>
            )}
            <span class="text-secondary">slug: {page.slug}</span>
          </div>

          <div class="flex items-center gap-1.5">
            {(copiedAiContext || copiedMarkdown || pluginToast) && (
              <span class="font-mono text-[11px] text-primary mr-1">
                ✓ {pluginToast || t.copied}
              </span>
            )}
            {page.type === EPageType.Project && onOpenInGraph && (
              <button
                type="button"
                onClick={() => onOpenInGraph(page.slug)}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-[11px] text-on-surface hover:border-primary cursor-pointer"
              >
                <span class="material-symbols-outlined text-[14px] text-primary">account_tree</span>
                <span>{t.viewInMapLabel}</span>
              </button>
            )}
            {onUpdatePage && !editing && (
              <button
                type="button"
                onClick={startEditing}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-[11px] text-on-surface hover:border-primary cursor-pointer"
              >
                <span class="material-symbols-outlined text-[14px]">edit</span>
                <span>{t.editPageLabel}</span>
              </button>
            )}

            {/* Overflow menu (•••) keeping the specimen header crisp and uncluttered */}
            <div ref={actionsMenuRef} class="relative">
              <button
                type="button"
                onClick={() => {
                  setShowActionsMenu((v) => !v);
                  setConfirmDelete(false);
                }}
                aria-label="More actions"
                class={`inline-flex items-center justify-center px-2 py-1 rounded-md border text-on-surface hover:border-primary cursor-pointer ${
                  showActionsMenu
                    ? "bg-primary-soft border-primary/40 text-primary"
                    : "bg-surface-container border-hairline text-secondary hover:text-on-surface"
                }`}
              >
                <span class="material-symbols-outlined text-[16px]">more_horiz</span>
              </button>

              {showActionsMenu && (
                <div class="absolute right-0 mt-1.5 w-52 bg-surface-low border border-hairline rounded-lg shadow-xl py-1.5 z-30 flex flex-col text-xs">
                  {page.type === EPageType.Project && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          void handleCopyAiContext();
                        }}
                        class="w-full text-left px-3 py-1.5 flex items-center gap-2 text-on-surface hover:bg-surface-high cursor-pointer bg-transparent border-0"
                      >
                        <span class="material-symbols-outlined text-[15px] text-primary">
                          smart_toy
                        </span>
                        <span>{t.copyAiContextLabel}</span>
                      </button>
                      <a
                        href={getProjectDossierUrl(page.slug)}
                        download={`${page.slug}-pliego.md`}
                        onClick={() => setShowActionsMenu(false)}
                        class="w-full text-left px-3 py-1.5 flex items-center gap-2 text-on-surface hover:bg-surface-high no-underline"
                      >
                        <span class="material-symbols-outlined text-[15px] text-primary">
                          menu_book
                        </span>
                        <span>{t.exportDossierLabel}</span>
                      </a>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      void handleCopyMarkdown();
                    }}
                    class="w-full text-left px-3 py-1.5 flex items-center gap-2 text-on-surface hover:bg-surface-high cursor-pointer bg-transparent border-0"
                  >
                    <span class="material-symbols-outlined text-[15px] text-secondary">
                      content_copy
                    </span>
                    <span>{t.copyMarkdownLabel}</span>
                  </button>

                  {page.type === EPageType.Project && projectPlugins.length > 0 && (
                    <>
                      <div class="my-1 border-t border-hairline" />
                      <div class="px-3 py-1 font-mono text-[9px] uppercase tracking-wider text-secondary">
                        {t.pluginsSection}
                      </div>
                      {projectPlugins.map((plg) => (
                        <button
                          key={plg.id}
                          type="button"
                          onClick={() => {
                            setShowActionsMenu(false);
                            setPluginError(null);
                            setLocalPathDraft(page.repository?.local_path ?? "");
                            setPendingPlugin(plg);
                          }}
                          class="w-full text-left px-3 py-1.5 flex items-center gap-2 text-on-surface hover:bg-surface-high cursor-pointer bg-transparent border-0"
                        >
                          <span class="material-symbols-outlined text-[15px] text-primary">
                            extension
                          </span>
                          <span class="truncate">{plg.name}</span>
                        </button>
                      ))}
                    </>
                  )}

                  {onDeletePage && (
                    <>
                      <div class="my-1 border-t border-hairline" />
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmDelete) {
                            setConfirmDelete(true);
                            return;
                          }
                          setShowActionsMenu(false);
                          void onDeletePage(page.slug);
                        }}
                        class={`w-full text-left px-3 py-1.5 flex items-center gap-2 cursor-pointer border-0 ${
                          confirmDelete
                            ? "bg-error-soft text-error font-medium"
                            : "bg-transparent text-secondary hover:bg-error-soft hover:text-error"
                        }`}
                      >
                        <span class="material-symbols-outlined text-[15px]">delete</span>
                        <span>{confirmDelete ? t.confirmDeleteLabel : t.deletePageLabel}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{page.title}</h1>

        {page.tags && page.tags.length > 0 && (
          <div class="flex flex-wrap items-center gap-1.5 font-mono text-xs text-secondary">
            <span>{t.tagsFilterLabel}:</span>
            {page.tags.map((tg) => (
              <span
                key={tg}
                class="px-2 py-0.5 rounded bg-surface-container border border-hairline text-primary"
              >
                #{tg}
              </span>
            ))}
          </div>
        )}

        {page.aliases && page.aliases.length > 0 && (
          <div class="flex flex-wrap items-center gap-1.5 font-mono text-xs text-secondary">
            <span>{t.aliasesLabel}:</span>
            {page.aliases.map((al) => (
              <span
                key={al}
                class="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant"
              >
                {al}
              </span>
            ))}
          </div>
        )}

        {page.repository && (
          <div class="mt-1 px-3.5 py-2.5 rounded-lg bg-surface-lowest border border-hairline font-mono text-xs flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="material-symbols-outlined text-[16px] text-primary shrink-0">code</span>
              {repoHref ? (
                <a
                  href={repoHref}
                  onClick={(e) => {
                    e.preventDefault();
                    openExternalUrl(repoHref);
                  }}
                  class="text-on-surface hover:text-primary underline inline-flex items-center gap-1.5 truncate cursor-pointer"
                >
                  <span class="truncate">{page.repository.remote}</span>
                  <span class="material-symbols-outlined text-[14px] shrink-0">open_in_new</span>
                </a>
              ) : (
                <span class="text-on-surface-variant truncate">
                  {page.repository.remote || page.repository.local_id}
                </span>
              )}
              {page.repository.subpath && (
                <span class="text-secondary">subpath: {page.repository.subpath}</span>
              )}
            </div>
            {repoHref && (
              <a
                href={repoHref}
                onClick={(e) => {
                  e.preventDefault();
                  openExternalUrl(repoHref);
                }}
                class="text-[11px] text-primary hover:underline no-underline shrink-0 cursor-pointer"
              >
                {t.openRepository}
              </a>
            )}
          </div>
        )}

        {projectMastery && (
          <div class="mt-1 flex items-center gap-3 text-xs">
            <span class="font-mono text-[11px] text-secondary shrink-0">
              {t.projectMasteryLabel(projectMastery.understood, projectMastery.total)}
            </span>
            <div class="flex-1 h-2 rounded-full bg-surface-container overflow-hidden border border-hairline/60">
              <div
                class="h-full bg-primary transition-all duration-300"
                style={{ width: `${projectMastery.pct}%` }}
              />
            </div>
            <span class="font-mono text-[11px] text-primary font-medium shrink-0">
              {projectMastery.pct}%
            </span>
          </div>
        )}
      </header>

      {/* Proportional Epistemic & Cognitive Axes */}
      <div class={`grid grid-cols-1 gap-4 items-stretch ${showLevelAxis ? "lg:grid-cols-2" : ""}`}>
        <section class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-col gap-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] uppercase tracking-wider text-secondary">
              {t.trustAxisTitle}
            </span>
            <span class="font-mono text-[11px] text-secondary shrink-0">
              {t.sourcesCount(page.sources.length)}
            </span>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 bg-surface-lowest border border-hairline rounded-lg px-3 py-2">
            <div class="flex flex-wrap items-center gap-2.5">
              <TrustBadge t={t} label={detail.trust_label} sourcesCount={page.sources.length} />
              {page.review !== EReviewStatus.Reviewed && (
                <button
                  type="button"
                  onClick={() => void onMarkReviewed(page.slug)}
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span class="material-symbols-outlined text-[14px]">check_circle</span>
                  <span>{t.markReviewed}</span>
                </button>
              )}
            </div>
            {!showLevelAxis && (
              <div class="flex flex-wrap items-center gap-3 font-mono text-[11px] text-secondary">
                <span>
                  {t.authorLabel}: <strong class="text-on-surface-variant font-medium">{page.author}</strong>
                </span>
                <span>·</span>
                <span>
                  {t.updatedLabel}: <strong class="text-on-surface-variant font-medium">{page.updated}</strong>
                </span>
              </div>
            )}
          </div>
          <p class="text-[11px] text-secondary m-0 leading-snug">
            {page.review === EReviewStatus.Reviewed
              ? t.trustReviewedHint
              : t.trustUnreviewedHint}
          </p>
        </section>

        {showLevelAxis && (
          <section class="bg-surface-low border border-hairline rounded-xl p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] uppercase tracking-wider text-secondary">
                {t.understandingAxisTitle}
              </span>
              <span class="font-mono text-[11px] text-primary shrink-0">
                {t.levelText(detail.understanding_level ?? EUnderstandingLevel.New)}
              </span>
            </div>
            <div class="grid grid-cols-4 gap-1 bg-surface-lowest border border-hairline rounded-lg p-1.5">
              {STAGES.map((stage) => {
                const active = (detail.understanding_level ?? EUnderstandingLevel.New) === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => void onChangeLevel(page.slug, stage)}
                    class={`py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                      active
                        ? "bg-primary text-on-primary font-medium"
                        : "text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {t.levelText(stage)}
                  </button>
                );
              })}
            </div>
            <p class="text-[11px] text-secondary m-0 leading-snug">{t.understandingDisclaimer}</p>
          </section>
        )}
      </div>

      {/* Main Content + Inspector Sidebar */}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-8 flex flex-col gap-5">
          {editing ? (
            <form
              onSubmit={handleSaveEdit}
              class="bg-surface-low border border-primary/50 rounded-xl p-5 flex flex-col gap-3.5"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setEditTab("write")}
                    class={`px-3 py-1 rounded cursor-pointer ${
                      editTab === "write"
                        ? "bg-primary text-on-primary font-medium"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {t.writeTabLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab("preview")}
                    class={`px-3 py-1 rounded cursor-pointer ${
                      editTab === "preview"
                        ? "bg-primary text-on-primary font-medium"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {t.previewTabLabel}
                  </button>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface cursor-pointer"
                  >
                    {t.cancelLabel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {t.saveChanges}
                  </button>
                </div>
              </div>

              {editTab === "write" ? (
                <>
                  <input
                    required
                    value={editTitle}
                    onInput={(e) => setEditTitle((e.currentTarget as HTMLInputElement).value)}
                    class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 text-sm font-medium text-on-surface"
                  />
                  {page.type === EPageType.Technology && (
                    <input
                      value={editCategory}
                      onInput={(e) => setEditCategory((e.currentTarget as HTMLInputElement).value)}
                      placeholder="language / framework / database / devops / library / tool"
                      class="bg-surface-lowest border border-hairline rounded-md px-3 py-1.5 font-mono text-xs text-on-surface"
                    />
                  )}
                  {page.type === EPageType.Note && (
                    <input
                      value={editTags}
                      onInput={(e) => setEditTags((e.currentTarget as HTMLInputElement).value)}
                      placeholder={t.noteTagsPlaceholder}
                      class="bg-surface-lowest border border-hairline rounded-md px-3 py-1.5 font-mono text-xs text-on-surface"
                    />
                  )}
                  <textarea
                    required
                    rows={14}
                    value={editBody}
                    onInput={(e) => setEditBody((e.currentTarget as HTMLTextAreaElement).value)}
                    class="bg-surface-lowest border border-hairline rounded-md p-3 font-mono text-xs text-on-surface leading-relaxed"
                  />
                </>
              ) : (
                <div class="bg-surface-lowest border border-hairline rounded-lg p-5">
                  <MarkdownView
                    content={editBody}
                    mermaidEnabled={mermaidEnabled}
                    plantUmlUrl={plantUmlUrl}
                    resolvedTheme={resolvedTheme}
                  />
                </div>
              )}
            </form>
          ) : (
            <article class="bg-surface-low border border-hairline rounded-xl p-6">
              <MarkdownView
                content={page.body}
                mermaidEnabled={mermaidEnabled}
                plantUmlUrl={plantUmlUrl}
                resolvedTheme={resolvedTheme}
              />
            </article>
          )}

          {detail.usages && detail.usages.length > 0 && (
            <section class="bg-surface-low border border-hairline rounded-xl p-6 flex flex-col gap-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <h2 class="font-serif text-2xl text-on-surface m-0">
                  {page.type === EPageType.Project ? t.usagesTitle : t.usedInProjectsTitle}
                </h2>
                {page.type === EPageType.Project && (
                  <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setUsageViewMode("by_tech")}
                      class={`px-2.5 py-1 rounded cursor-pointer ${
                        usageViewMode === "by_tech"
                          ? "bg-primary text-on-primary font-medium"
                          : "text-on-surface-variant"
                      }`}
                    >
                      {t.viewByTechLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setUsageViewMode("timeline")}
                      class={`px-2.5 py-1 rounded cursor-pointer ${
                        usageViewMode === "timeline"
                          ? "bg-primary text-on-primary font-medium"
                          : "text-on-surface-variant"
                      }`}
                    >
                      {t.viewTimelineLabel}
                    </button>
                  </div>
                )}
              </div>

              {page.type === EPageType.Project && usageViewMode === "timeline" ? (
                <div class="flex flex-col gap-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <select
                      value={timelineTechFilter}
                      onChange={(ev) =>
                        setTimelineTechFilter((ev.currentTarget as HTMLSelectElement).value)
                      }
                      class="bg-surface-lowest border border-hairline rounded-md px-2.5 py-1 font-mono text-[11px] text-on-surface"
                    >
                      <option value="all">{t.timelineFilterAllTech}</option>
                      {Array.from(
                        new Set(
                          detail.usages
                            .map((u) => u.target)
                            .filter((s): s is string => Boolean(s))
                        )
                      ).map((slug) => (
                        <option key={slug} value={slug}>
                          {slug}
                        </option>
                      ))}
                    </select>
                    <input
                      type="search"
                      value={timelineQuery}
                      onInput={(ev) =>
                        setTimelineQuery((ev.currentTarget as HTMLInputElement).value)
                      }
                      placeholder={t.timelineSearchPlaceholder}
                      class="bg-surface-lowest border border-hairline rounded-md px-2.5 py-1 text-xs text-on-surface flex-1 min-w-[180px]"
                    />
                  </div>
                  <div class="relative border-l-2 border-primary/35 ml-2.5 pl-6 py-1 flex flex-col gap-4">
                    {detail.usages
                      .flatMap((u) =>
                        (u.decisions ?? []).map((dec, decIdx) => ({
                          key: `${u.slug}-${decIdx}`,
                          usageSlug: u.slug,
                          decisionIdx: decIdx,
                          targetSlug: u.target ?? u.slug,
                          usageTitle: u.title,
                          dec,
                        }))
                      )
                      .filter((entry) => {
                        if (timelineTechFilter !== "all" && entry.targetSlug !== timelineTechFilter) {
                          return false;
                        }
                        const q = timelineQuery.trim().toLowerCase();
                        if (!q) {
                          return true;
                        }
                        const hay = [
                          entry.targetSlug,
                          entry.dec.chosen,
                          entry.dec.why,
                          entry.dec.ticket ?? "",
                          ...(entry.dec.commits ?? []).map((c) => `${c.sha} ${c.summary}`),
                        ]
                          .join(" ")
                          .toLowerCase();
                        return hay.includes(q);
                      })
                      .sort((a, b) => (b.dec.date || "").localeCompare(a.dec.date || ""))
                      .map((entry, idx) => (
                        <div
                          key={entry.key}
                          class="bg-surface-lowest border border-hairline rounded-lg p-4 flex flex-col gap-2 relative"
                        >
                          <span
                            aria-hidden="true"
                            class={`absolute -left-[31px] top-5 w-3 h-3 rounded-full ${
                              idx === 0
                                ? "bg-primary ring-4 ring-primary/20"
                                : "bg-surface-low border-2 border-primary"
                            }`}
                          />
                          <span
                            aria-hidden="true"
                            class="absolute -left-[19px] top-[25px] w-[19px] h-px bg-primary/35"
                          />
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="font-mono text-[11px] text-tertiary font-medium">
                                {entry.dec.date}
                              </span>
                              {entry.dec.ticket && (
                                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container border border-hairline text-secondary">
                                  {entry.dec.ticket}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => onNavigateSlug(entry.targetSlug)}
                                class="font-mono text-[11px] px-2 py-0.5 rounded bg-primary-soft text-primary hover:underline cursor-pointer border-0"
                              >
                                {entry.targetSlug}
                              </button>
                            </div>
                          </div>
                          <div class="text-sm font-medium text-on-surface">{entry.dec.chosen}</div>
                          <p class="text-xs text-on-surface-variant m-0 leading-relaxed">
                            <strong>{t.whyLabel}:</strong> {entry.dec.why}
                          </p>
                          {entry.dec.alternatives && entry.dec.alternatives.length > 0 && (
                            <p class="text-xs text-secondary m-0">
                              <strong>{t.alternativesLabel}:</strong>{" "}
                              {entry.dec.alternatives.join(" · ")}
                            </p>
                          )}
                          {renderCommitsBlock(
                            entry.usageSlug,
                            entry.decisionIdx,
                            entry.dec.commits,
                            `tl-${entry.key}`
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                detail.usages.map((usage) => (
                  <div
                    key={usage.slug}
                    class="bg-surface-lowest border border-hairline rounded-lg p-4 flex flex-col gap-3"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateSlug(
                            page.type === EPageType.Project
                              ? usage.target ?? usage.slug
                              : usage.project ?? usage.slug
                          )
                        }
                        class="font-serif text-xl text-primary hover:underline cursor-pointer bg-transparent border-0 p-0 text-left"
                      >
                        {usage.title}
                      </button>
                      <span class="font-mono text-[11px] text-secondary">{usage.slug}</span>
                    </div>

                    {usage.body && (
                      <p class="text-sm text-on-surface-variant m-0 leading-relaxed">
                        {renderInlineCode(usage.body)}
                      </p>
                    )}

                    {usage.decisions && usage.decisions.length > 0 && (
                      <div class="flex flex-col gap-2.5 pt-2 border-t border-hairline">
                        {usage.decisions.map((dec, idx) => (
                          <div
                            key={idx}
                            class="border-l-2 border-primary pl-3.5 py-1 flex flex-col gap-1"
                          >
                            <div class="flex flex-wrap items-center justify-between gap-2">
                              <span class="text-sm font-medium text-on-surface">{dec.chosen}</span>
                              <span class="font-mono text-[11px] text-tertiary">
                                {dec.ticket ? `${dec.ticket} · ` : ""}
                                {dec.date}
                              </span>
                            </div>
                            <p class="text-xs text-on-surface-variant m-0">
                              <strong>{t.whyLabel}:</strong> {dec.why}
                            </p>
                            {dec.alternatives && dec.alternatives.length > 0 && (
                              <p class="text-xs text-secondary m-0">
                                <strong>{t.alternativesLabel}:</strong>{" "}
                                {dec.alternatives.join(" · ")}
                              </p>
                            )}
                            {renderCommitsBlock(usage.slug, idx, dec.commits, `grp-${usage.slug}-${idx}`)}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>
          )}
        </div>

        <aside class="lg:col-span-4 flex flex-col gap-4">
          {/* Associated Notes Card (bidirectional on Projects, Technologies, Concepts) */}
          {(page.type === EPageType.Project ||
            page.type === EPageType.Technology ||
            page.type === EPageType.Concept) && (
            <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-serif text-lg text-on-surface m-0">{t.associatedNotesTitle}</h3>
                {onAddNoteForPage && (
                  <button
                    type="button"
                    onClick={() => onAddNoteForPage(page.type as EPageType.Project | EPageType.Technology | EPageType.Concept, page.slug)}
                    class="inline-flex items-center gap-1 px-2 py-1 rounded bg-primary-soft border border-primary/30 text-[11px] font-mono text-primary hover:opacity-90 cursor-pointer"
                  >
                    <span class="material-symbols-outlined text-[13px]">add</span>
                    <span>{t.addNoteHereLabel}</span>
                  </button>
                )}
              </div>
              {detail.linked_notes && detail.linked_notes.length > 0 ? (
                <div class="flex flex-col gap-2">
                  {detail.linked_notes.map((ln) => (
                    <button
                      key={ln.slug}
                      type="button"
                      onClick={() => onNavigateSlug(ln.slug)}
                      class="w-full text-left bg-surface-lowest border border-hairline hover:border-primary rounded-lg p-2.5 cursor-pointer flex flex-col gap-1 transition-colors"
                    >
                      <div class="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span class="uppercase text-primary">{t.pageTypeName(ln.type)}</span>
                        <span class="text-secondary">{ln.updated}</span>
                      </div>
                      <span class="text-xs font-medium text-on-surface">{ln.title}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p class="text-xs text-secondary m-0">{t.noSpecimens}</p>
              )}
            </section>
          )}

          {/* Linked Entities Card (for requested notes / notes) */}
          {((page.linked_projects && page.linked_projects.length > 0) ||
            (page.linked_technologies && page.linked_technologies.length > 0) ||
            (page.linked_concepts && page.linked_concepts.length > 0)) && (
            <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-2.5">
              <h3 class="font-serif text-lg text-on-surface m-0">{t.linkedEntitiesTitle}</h3>
              <div class="flex flex-wrap gap-1.5">
                {[
                  ...(page.linked_projects ?? []),
                  ...(page.linked_technologies ?? []),
                  ...(page.linked_concepts ?? []),
                ].map((linkedSlug) => (
                  <button
                    key={linkedSlug}
                    type="button"
                    onClick={() => onNavigateSlug(linkedSlug)}
                    class="px-2 py-1 rounded bg-surface-lowest border border-hairline hover:border-primary font-mono text-xs text-primary cursor-pointer"
                  >
                    {linkedSlug}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Relations Card: shown on Technologies/Concepts (supports manual + Relation), or on Projects when populated */}
          {(page.type === EPageType.Technology ||
            page.type === EPageType.Concept ||
            (page.relations && page.relations.length > 0) ||
            (detail.inverse_relations && detail.inverse_relations.length > 0)) && (
            <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <h3 class="font-serif text-lg text-on-surface m-0">{t.relationsTitle}</h3>
                {(page.type === EPageType.Technology || page.type === EPageType.Concept) &&
                  vocabulary.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddRelation((v) => !v);
                        if (!relType && vocabulary.length > 0) {
                          setRelType(vocabulary[0].name);
                        }
                      }}
                      class="inline-flex items-center gap-1 px-2 py-1 rounded bg-primary-soft border border-primary/30 text-[11px] font-mono text-primary hover:opacity-90 cursor-pointer"
                    >
                      <span class="material-symbols-outlined text-[13px]">add</span>
                      <span>{t.addRelationLabel}</span>
                    </button>
                  )}
              </div>

              {showAddRelation && (
                <form
                  onSubmit={(ev) => void handleCreateManualRelation(ev)}
                  class="bg-surface-lowest border border-primary/40 rounded-lg p-3 flex flex-col gap-2 text-xs"
                >
                  <select
                    required
                    value={relType}
                    onChange={(ev) => setRelType((ev.currentTarget as HTMLSelectElement).value)}
                    class="bg-surface border border-hairline rounded px-2 py-1.5 font-mono text-[11px] text-on-surface"
                  >
                    {vocabulary.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({t.graphRelationLabel(v.name)})
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={relTarget}
                    onChange={(ev) => setRelTarget((ev.currentTarget as HTMLSelectElement).value)}
                    class="bg-surface border border-hairline rounded px-2 py-1.5 font-mono text-[11px] text-on-surface"
                  >
                    <option value="">{t.relationTargetLabel}...</option>
                    {allSpecimens
                      .filter((s) => s.slug !== page.slug)
                      .map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.title} ({s.slug})
                        </option>
                      ))}
                  </select>
                  <input
                    required
                    value={relReason}
                    onInput={(ev) => setRelReason((ev.currentTarget as HTMLInputElement).value)}
                    placeholder={t.relationReasonPlaceholder}
                    class="bg-surface border border-hairline rounded px-2 py-1.5 text-xs text-on-surface"
                  />
                  <div class="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAddRelation(false)}
                      class="px-2.5 py-1 rounded bg-surface-container border border-hairline text-[11px] text-secondary cursor-pointer"
                    >
                      {t.cancelLabel}
                    </button>
                    <button
                      type="submit"
                      disabled={savingRelation}
                      class="px-2.5 py-1 rounded bg-primary text-on-primary text-[11px] font-medium cursor-pointer"
                    >
                      {t.saveChanges}
                    </button>
                  </div>
                </form>
              )}
              {(!page.relations || page.relations.length === 0) &&
              (!detail.inverse_relations || detail.inverse_relations.length === 0) ? (
                <p class="text-xs text-secondary m-0">{t.noRelations}</p>
              ) : (
                <div class="flex flex-col gap-2.5">
                  {page.relations?.map((rel, idx) => (
                    <div
                      key={`out-${idx}`}
                      class="bg-surface-lowest border border-hairline rounded-lg p-3 text-xs"
                    >
                      <div class="flex items-center justify-between gap-2 mb-1">
                        <div class="font-mono text-[10px] uppercase text-primary">
                          {rel.type} · {t.outgoingLabel}
                        </div>
                        {rel.type === "alternative_to" && (
                          <button
                            type="button"
                            onClick={() => setCompareSlug(rel.target)}
                            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary-soft border border-primary/30 font-mono text-[10px] text-primary hover:opacity-90 cursor-pointer"
                          >
                            <span class="material-symbols-outlined text-[12px]">compare_arrows</span>
                            <span>{t.compareLabel}</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSlug(rel.target)}
                        class="font-mono text-xs text-on-surface hover:text-primary underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        {rel.target}
                      </button>
                      <p class="text-on-surface-variant mt-1 mb-0">{rel.reason}</p>
                    </div>
                  ))}
                  {detail.inverse_relations?.map((inv, idx) => (
                    <div
                      key={`in-${idx}`}
                      class="bg-surface-lowest border border-hairline rounded-lg p-3 text-xs"
                    >
                      <div class="flex items-center justify-between gap-2 mb-1">
                        <div class="font-mono text-[10px] uppercase text-tertiary">
                          {inv.inverse_label} · {t.inverseLabel}
                        </div>
                        {inv.type === "alternative_to" && (
                          <button
                            type="button"
                            onClick={() => setCompareSlug(inv.source_slug)}
                            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary-soft border border-primary/30 font-mono text-[10px] text-primary hover:opacity-90 cursor-pointer"
                          >
                            <span class="material-symbols-outlined text-[12px]">compare_arrows</span>
                            <span>{t.compareLabel}</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateSlug(inv.source_slug)}
                        class="font-mono text-xs text-on-surface hover:text-primary underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        {inv.source_title}
                      </button>
                      <p class="text-on-surface-variant mt-1 mb-0">{inv.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Sources Card */}
          <section class="bg-surface-low border border-hairline rounded-xl p-5">
            <h3 class="font-serif text-lg text-on-surface mt-0 mb-3">{t.sourcesTitle}</h3>
            <div class="flex flex-col gap-2">
              {page.sources.map((src, idx) => {
                const href = resolveSourceHref(src, page.repository?.remote);
                return (
                  <div
                    key={idx}
                    class="bg-surface-lowest border border-hairline rounded-lg px-3 py-2 text-xs font-mono break-all flex items-start justify-between gap-2"
                  >
                    <div class="min-w-0">
                      <span class="uppercase text-[10px] text-primary mr-2">{src.kind}</span>
                      {href ? (
                        <a
                          href={href}
                          onClick={(e) => {
                            e.preventDefault();
                            openExternalUrl(href);
                          }}
                          class="text-on-surface hover:text-primary underline cursor-pointer"
                        >
                          {src.ref}
                        </a>
                      ) : src.ref ? (
                        <span class="text-on-surface-variant">{src.ref}</span>
                      ) : (
                        <span class="text-secondary">{t.noExternalRef}</span>
                      )}
                    </div>
                    {href ? (
                      <a
                        href={href}
                        onClick={(e) => {
                          e.preventDefault();
                          openExternalUrl(href);
                        }}
                        class="text-secondary hover:text-primary shrink-0 mt-0.5 cursor-pointer"
                        title={href}
                      >
                        <span class="material-symbols-outlined text-[14px]">open_in_new</span>
                      </a>
                    ) : (
                      src.ref && (
                        <button
                          type="button"
                          onClick={() => void handleCopySource(idx, src.ref!)}
                          class="text-secondary hover:text-primary shrink-0 mt-0.5 cursor-pointer bg-transparent border-0 p-0"
                          title={copiedSourceIdx === idx ? t.copied : t.copySourcePath}
                        >
                          <span class="material-symbols-outlined text-[14px]">
                            {copiedSourceIdx === idx ? "check" : "content_copy"}
                          </span>
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {compareSlug && (
        <ComparatorModal
          t={t}
          leftDetail={detail}
          rightSlug={compareSlug}
          mermaidEnabled={mermaidEnabled}
          plantUmlUrl={plantUmlUrl}
          resolvedTheme={resolvedTheme}
          onClose={() => setCompareSlug(null)}
          onNavigateSlug={onNavigateSlug}
        />
      )}

      {pendingPlugin && (
        <div
          class="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
          onClick={() => setPendingPlugin(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            class="bg-surface-low border border-hairline rounded-xl p-6 w-full max-w-lg flex flex-col gap-3.5 text-xs shadow-2xl"
          >
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-tertiary text-[20px]">extension</span>
              <h3 class="font-serif text-xl text-on-surface m-0">
                {pendingPlugin.name} — {t.pluginConfirmRunTitle}
              </h3>
            </div>
            <p class="text-on-surface-variant m-0 leading-relaxed">{t.pluginConfirmRunBody}</p>

            {pluginRequiresLocalPath(pendingPlugin) && (
              <div class="flex flex-col gap-1.5">
                <label class="font-mono text-[10px] uppercase text-secondary">
                  {t.setLocalPathLabel} ({`{{project_path}}`})
                </label>
                <div class="flex gap-2">
                  <input
                    value={localPathDraft}
                    onInput={(e) => setLocalPathDraft((e.currentTarget as HTMLInputElement).value)}
                    placeholder="/path/to/project"
                    class="flex-1 bg-surface-lowest border border-hairline rounded-md px-2.5 py-1.5 font-mono text-xs text-on-surface"
                  />
                  {isWailsDesktop() && (
                    <button
                      type="button"
                      onClick={() => void handlePickProjectLocalPath()}
                      class="px-2.5 py-1.5 rounded-md bg-surface-container border border-hairline hover:border-primary text-xs text-on-surface cursor-pointer shrink-0"
                    >
                      {t.selectFolder}
                    </button>
                  )}
                </div>
              </div>
            )}

            <code class="font-mono text-[11px] bg-surface-lowest border border-hairline rounded-lg px-3 py-2 text-on-surface break-all">
              {pendingPlugin.command}{" "}
              {(pendingPlugin.args ?? [])
                .map((a) =>
                  a
                    .replace(/\{\{project_path\}\}/g, localPathDraft || "<project_path>")
                    .replace(/\{\{project_slug\}\}/g, page.slug)
                )
                .join(" ")}
            </code>

            {pluginError && (
              <div class="px-3 py-2 rounded bg-error-soft border border-error/30 text-error font-mono text-[11px]">
                {pluginError}
              </div>
            )}

            <div class="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingPlugin(null)}
                class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-secondary cursor-pointer"
              >
                {t.cancelLabel}
              </button>
              <button
                type="button"
                disabled={runningPlugin}
                onClick={() => void handleConfirmRunPlugin()}
                class="px-3.5 py-1.5 rounded-md bg-tertiary text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {runningPlugin ? "..." : t.pluginConfirmRunAction}
              </button>
            </div>
          </div>
        </div>
      )}

      {pluginOutput && (
        <div
          class="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
          onClick={() => setPluginOutput(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            class="bg-surface-low border border-hairline rounded-xl p-6 w-full max-w-3xl max-h-[88vh] flex flex-col gap-3 text-xs shadow-2xl"
          >
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-hairline">
              <div>
                <h3 class="font-serif text-xl text-on-surface m-0">{pluginOutput.plugin.name}</h3>
                <div class="font-mono text-[10px] text-secondary mt-0.5">
                  exit {pluginOutput.result.exit_code} · {pluginOutput.result.duration_ms}ms
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(pluginOutput.result.stdout)}
                  class="px-2.5 py-1 rounded-md bg-surface-container border border-hairline hover:border-primary text-xs text-on-surface cursor-pointer"
                >
                  {t.copyMarkdownLabel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSavePluginOutputAsNote()}
                  class="px-2.5 py-1 rounded-md bg-primary text-on-primary text-xs font-medium cursor-pointer"
                >
                  {t.pluginSaveAsNoteLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setPluginOutput(null)}
                  class="px-2 py-1 rounded-md bg-surface-container border border-hairline text-xs text-secondary cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
            <div class="overflow-y-auto flex-1 bg-surface-lowest border border-hairline rounded-lg p-4">
              {pluginOutput.result.output_mode === "markdown" && pluginOutput.result.stdout ? (
                <MarkdownView
                  content={pluginOutput.result.stdout}
                  mermaidEnabled={mermaidEnabled}
                  plantUmlUrl={plantUmlUrl}
                  resolvedTheme={resolvedTheme}
                />
              ) : (
                <pre class="m-0 font-mono text-[11px] text-on-surface whitespace-pre-wrap">
                  {pluginOutput.result.stdout || pluginOutput.result.stderr}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
