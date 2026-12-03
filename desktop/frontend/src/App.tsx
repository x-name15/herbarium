import { useEffect, useRef, useState } from "preact/hooks";
import {
  EPageType,
  EProposalStatus,
  EReviewStatus,
  EUILanguage,
  EUITheme,
  EUnderstandingLevel,
  IHealthResponse,
  IPageDetail,
  IPageSummary,
  IPluginRecord,
  IRelationProposal,
  IRelationTypeDef,
  IUserSettings,
  TWorkspaceRoute,
} from "./models";
import { getTranslations } from "./i18n";
import {
  approveProposal,
  createRequestedNote,
  createUserNote,
  deletePage,
  fetchDesktopStatus,
  fetchHealth,
  fetchPageDetail,
  fetchPages,
  fetchPlugins,
  fetchProposals,
  fetchSettings,
  fetchVocabulary,
  getEventsStreamUrl,
  markPageReviewed,
  openDesktopGarden,
  registerProject,
  rejectProposal,
  updateDesktopPrefs,
  updatePageInline,
  updateSettings,
  updateUnderstandingLevel,
} from "./services/api";
import { Sidebar } from "./components/Sidebar";
import { OnboardingView } from "./pages/OnboardingView";
import { CatalogView } from "./pages/CatalogView";
import { PageDetailView } from "./pages/PageDetailView";
import { SearchView } from "./pages/SearchView";
import { ProposalsView } from "./pages/ProposalsView";
import { SettingsView } from "./pages/SettingsView";
import { RequestedNotesView } from "./pages/RequestedNotesView";
import { NotesView, TPrelinkTarget } from "./pages/NotesView";
import {
  daysSinceUpdated,
  ReviewQueueView,
  STALE_THRESHOLD_DAYS,
} from "./pages/ReviewQueueView";
import { RelationshipMapView } from "./pages/RelationshipMapView";
import { PluginsView } from "./pages/PluginsView";
import { checkForUpdates } from "./services/updates";

type TNavHistoryEntry = {
  route: TWorkspaceRoute;
  slug: string | null;
  label?: string;
};

const LS_LANG_KEY = "herbarium:ui_language";
const LS_THEME_KEY = "herbarium:theme";

function loadCachedLanguage(): EUILanguage {
  try {
    const v = localStorage.getItem(LS_LANG_KEY);
    if (v === EUILanguage.Spanish || v === EUILanguage.English) {
      return v;
    }
  } catch {
    // Ignore storage errors.
  }
  return EUILanguage.English;
}

function loadCachedTheme(): EUITheme {
  try {
    const v = localStorage.getItem(LS_THEME_KEY);
    if (v === EUITheme.Light || v === EUITheme.Dark || v === EUITheme.System) {
      return v;
    }
  } catch {
    // Ignore storage errors.
  }
  return EUITheme.System;
}

function resolveTheme(theme: EUITheme): "light" | "dark" {
  if (theme === EUITheme.Light || theme === EUITheme.Dark) {
    return theme;
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

/**
 * Root Herbarium Desktop application integrating Wails bindings, dual Light/Dark
 * botanical themes, English/Spanish i18n, and all v0.1.0 workspace views.
 *
 * @returns Root Preact layout element.
 */
export function App() {
  const [route, setRoute] = useState<TWorkspaceRoute>("projects");
  const [health, setHealth] = useState<IHealthResponse | null>(null);
  const [settings, setSettings] = useState<IUserSettings | null>(null);
  const [language, setLanguage] = useState<EUILanguage>(loadCachedLanguage);
  const [theme, setTheme] = useState<EUITheme>(loadCachedTheme);

  const [projects, setProjects] = useState<IPageSummary[]>([]);
  const [technologies, setTechnologies] = useState<IPageSummary[]>([]);
  const [concepts, setConcepts] = useState<IPageSummary[]>([]);
  const [requestedNotes, setRequestedNotes] = useState<IPageSummary[]>([]);
  const [userNotes, setUserNotes] = useState<IPageSummary[]>([]);
  const [prelinkNote, setPrelinkNote] = useState<TPrelinkTarget | null>(null);
  const [proposals, setProposals] = useState<IRelationProposal[]>([]);
  const [vocabulary, setVocabulary] = useState<IRelationTypeDef[]>([]);
  const [pluginsList, setPluginsList] = useState<IPluginRecord[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<IPageDetail | null>(null);
  const selectedSlugRef = useRef<string | null>(null);
  const [navHistory, setNavHistory] = useState<TNavHistoryEntry[]>([]);
  const [graphProjectSlug, setGraphProjectSlug] = useState<string | undefined>(undefined);
  const [availableUpdate, setAvailableUpdate] = useState<{ latestTag: string; url: string } | null>(
    null
  );
  const startupUpdateCheckedRef = useRef(false);
  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveSynced, setLiveSynced] = useState(false);
  const [graphRefreshSignal, setGraphRefreshSignal] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [projTitle, setProjTitle] = useState("");
  const [projSlug, setProjSlug] = useState("");
  const [projRemote, setProjRemote] = useState("");
  const [projSubpath, setProjSubpath] = useState("");
  const [projSummary, setProjSummary] = useState("");

  const resolvedTheme = resolveTheme(theme);
  const t = getTranslations(language);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
  }, [resolvedTheme]);

  const handleBackRef = useRef<() => void>(() => setSelectedDetail(null));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setNavHistory([]);
        setSelectedDetail(null);
        setRoute("search");
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        handleBackRef.current();
        return;
      }
      if (e.key === "Escape") {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea") {
          return;
        }
        if (showRegisterModal) {
          setShowRegisterModal(false);
          return;
        }
        handleBackRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showRegisterModal]);

  async function refreshAll() {
    setErrorMsg(null);
    try {
      const desktopStatus = await fetchDesktopStatus();
      if (desktopStatus && !desktopStatus.has_garden) {
        setRoute("onboarding");
        setBooting(false);
        return;
      }
      if (desktopStatus && desktopStatus.has_garden && !desktopStatus.ready) {
        setTimeout(() => void refreshAll(), 200);
        return;
      }

      const [h, s, prj, tech, cpt, reqNotes, notesList, propsList, vocab, pluginsData] = await Promise.all([
        fetchHealth(),
        fetchSettings(),
        fetchPages(EPageType.Project),
        fetchPages(EPageType.Technology),
        fetchPages(EPageType.Concept),
        fetchPages(EPageType.RequestedNote),
        fetchPages(EPageType.Note),
        fetchProposals(),
        fetchVocabulary(),
        fetchPlugins().catch(() => [] as IPluginRecord[]),
      ]);

      setHealth(h);
      setSettings(s);
      setLanguage(s.ui_language);
      setTheme(s.theme);
      try {
        localStorage.setItem(LS_LANG_KEY, s.ui_language);
        localStorage.setItem(LS_THEME_KEY, s.theme);
      } catch {
        // Ignore storage errors.
      }
      setProjects(prj);
      setTechnologies(tech);
      setConcepts(cpt);
      setRequestedNotes(reqNotes);
      setUserNotes(notesList);
      setProposals(propsList);
      setVocabulary(vocab);
      setPluginsList(pluginsData);
      setGraphRefreshSignal((n) => n + 1);
      setBooting(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to connect to Herbarium backend");
      setBooting(false);
    }
  }

  useEffect(() => {
    selectedSlugRef.current = selectedDetail?.page.slug ?? null;
  }, [selectedDetail]);

  useEffect(() => {
    void refreshAll();
  }, []);

  // Silent startup update check respecting the user's configured channel (no-op when offline).
  useEffect(() => {
    if (startupUpdateCheckedRef.current || !health?.version || !settings) {
      return;
    }
    startupUpdateCheckedRef.current = true;
    const channel = settings.desktop.update_channel === "prerelease" ? "prerelease" : "stable";
    void checkForUpdates(health.version, channel).then((res) => {
      if (res.kind === "available" && res.latestTag && res.url) {
        setAvailableUpdate({ latestTag: res.latestTag, url: res.url });
      }
    });
  }, [health?.version, settings]);

  useEffect(() => {
    if (booting || route === "onboarding") {
      return;
    }
    const streamUrl = getEventsStreamUrl();
    const source = new EventSource(streamUrl);
    const onChanged = () => {
      setLiveSynced(true);
      setTimeout(() => setLiveSynced(false), 2400);
      void refreshAll();
      if (selectedSlugRef.current) {
        void openPage(selectedSlugRef.current, false);
      }
    };
    source.addEventListener("garden_changed", onChanged);
    return () => {
      source.removeEventListener("garden_changed", onChanged);
      source.close();
    };
  }, [booting, route]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      await refreshAll();
      if (selectedSlugRef.current) {
        await openPage(selectedSlugRef.current, false);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function openPage(slug: string, recordHistory = true) {
    setErrorMsg(null);
    const prevSlug = selectedSlugRef.current;
    const prevTitle = selectedDetail?.page.title;
    try {
      const detail = await fetchPageDetail(slug);
      if (recordHistory && prevSlug !== slug) {
        setNavHistory((prev) => [
          ...prev.slice(-19),
          { route, slug: prevSlug, label: prevTitle },
        ]);
      }
      setSelectedDetail(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load specimen");
    }
  }

  function handleSmartBack() {
    if (navHistory.length === 0) {
      setSelectedDetail(null);
      return;
    }
    const prev = navHistory[navHistory.length - 1];
    setNavHistory((stack) => stack.slice(0, -1));
    setRoute(prev.route);
    if (prev.slug) {
      void openPage(prev.slug, false);
    } else {
      setSelectedDetail(null);
    }
  }
  handleBackRef.current = handleSmartBack;

  function resolveBackLabel(): string {
    if (navHistory.length === 0) {
      return t.backToCatalog;
    }
    const prev = navHistory[navHistory.length - 1];
    if (prev.slug && prev.label) {
      return t.backToLabel(prev.label);
    }
    const routeNameMap: Record<TWorkspaceRoute, string> = {
      onboarding: t.projects,
      projects: t.projects,
      technologies: t.technologies,
      concepts: t.concepts,
      "requested-notes": t.requestedNotes,
      notes: t.notes,
      "review-queue": t.reviewQueue,
      proposals: t.relationProposals,
      graph: t.relationshipMap,
      plugins: t.pluginsSection,
      search: t.searchPlaceholder,
      settings: t.settings,
    };
    return t.backToLabel(routeNameMap[prev.route] ?? t.projects);
  }

  async function handleSaveSettings(next: IUserSettings) {
    const saved = await updateSettings(next);
    await updateDesktopPrefs(saved.desktop.minimize_to_tray, saved.desktop.start_on_login);
    setSettings(saved);
    setLanguage(saved.ui_language);
    setTheme(saved.theme);
    try {
      localStorage.setItem(LS_LANG_KEY, saved.ui_language);
      localStorage.setItem(LS_THEME_KEY, saved.theme);
    } catch {
      // Ignore storage errors.
    }
  }

  async function handleQuickThemeToggle(nextTheme: EUITheme) {
    setTheme(nextTheme);
    if (settings) {
      await handleSaveSettings({ ...settings, theme: nextTheme });
    }
  }

  async function handleRegisterProject(e: Event) {
    e.preventDefault();
    try {
      await registerProject({
        slug: projSlug,
        title: projTitle,
        remote: projRemote,
        subpath: projSubpath,
        summary: projSummary,
      });
      setShowRegisterModal(false);
      setProjTitle("");
      setProjSlug("");
      setProjRemote("");
      setProjSubpath("");
      setProjSummary("");
      await refreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to register project");
    }
  }

  const listenAddr = health?.listen_addr ?? "127.0.0.1:4321";
  const mcpUrl = `http://${listenAddr}/mcp`;
  const pendingProposals = proposals.filter((p) => p.status === EProposalStatus.Pending).length;
  const reviewQueueItems = [...projects, ...technologies, ...concepts, ...requestedNotes].filter(
    (p) =>
      p.review !== EReviewStatus.Reviewed ||
      p.understanding_level === EUnderstandingLevel.New ||
      daysSinceUpdated(p.updated) >= STALE_THRESHOLD_DAYS
  );

  async function handleCopyMcpUrl() {
    await navigator.clipboard.writeText(mcpUrl);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 1800);
  }

  return (
    <div class="flex min-h-screen bg-surface text-on-surface">
      {route !== "onboarding" && (
        <Sidebar
          t={t}
          route={route}
          vaultTitle={settings?.vault_title ?? health?.vault_title ?? "main-garden"}
          version={health?.version ?? "0.1.0"}
          listenAddr={listenAddr}
          counts={{
            projects: projects.length,
            technologies: technologies.length,
            concepts: concepts.length,
            requestedNotes: requestedNotes.length,
            notes: userNotes.length,
            reviewQueue: reviewQueueItems.length,
            pendingProposals,
            enabledPlugins: pluginsList.filter((p) => p.enabled).length,
          }}
          resolvedTheme={resolvedTheme}
          onNavigate={(next) => {
            setNavHistory([]);
            setSelectedDetail(null);
            setRoute(next);
          }}
          onToggleTheme={(next) => void handleQuickThemeToggle(next)}
          onCopyMcpUrl={() => void handleCopyMcpUrl()}
          copiedMcp={copiedMcp}
          onRefresh={() => void handleManualRefresh()}
          refreshing={refreshing}
          liveSynced={liveSynced}
          availableUpdate={availableUpdate}
          onDismissUpdate={() => setAvailableUpdate(null)}
        />
      )}

      <main class="flex-1 min-w-0">
        {errorMsg && (
          <div class="mx-6 mt-4 px-4 py-2.5 rounded-lg bg-error-soft border border-error/30 text-error text-xs font-mono">
            {errorMsg}
          </div>
        )}

        {booting ? (
          <div class="min-h-screen flex flex-col items-center justify-center gap-3 text-secondary">
            <span class="material-symbols-outlined text-primary text-[32px] animate-pulse">eco</span>
            <div class="font-serif text-2xl text-on-surface">Herbarium</div>
            <div class="font-mono text-xs">{t.startingMessage}</div>
          </div>
        ) : route === "onboarding" ? (
          <OnboardingView
            t={t}
            language={language}
            theme={theme}
            mcpUrl={mcpUrl}
            onChangeLanguage={setLanguage}
            onChangeTheme={setTheme}
            onOpenGarden={async (dir) => {
              await openDesktopGarden(dir);
              setRoute("projects");
              await refreshAll();
            }}
          />
        ) : selectedDetail ? (
          <PageDetailView
            t={t}
            detail={selectedDetail}
            projectLevelsEnabled={settings?.project_levels_enabled ?? false}
            mermaidEnabled={settings?.diagrams.mermaid_enabled ?? true}
            plantUmlUrl={settings?.diagrams.plantuml_renderer_url}
            resolvedTheme={resolvedTheme}
            backLabel={resolveBackLabel()}
            vocabulary={vocabulary}
            allSpecimens={[...projects, ...technologies, ...concepts]}
            projectPlugins={pluginsList.filter((p) => p.enabled && p.scope === "project")}
            onBack={handleSmartBack}
            onNavigateSlug={(slug) => void openPage(slug)}
            onRefreshCurrent={async () => {
              if (selectedSlugRef.current) {
                await openPage(selectedSlugRef.current, false);
              }
              await refreshAll();
            }}
            onOpenInGraph={(projectSlug) => {
              setGraphProjectSlug(projectSlug);
              setNavHistory((prev) => [
                ...prev.slice(-19),
                { route, slug: selectedDetail.page.slug, label: selectedDetail.page.title },
              ]);
              setSelectedDetail(null);
              setRoute("graph");
            }}
            onMarkReviewed={async (slug) => {
              await markPageReviewed(slug);
              await openPage(slug, false);
              await refreshAll();
            }}
            onChangeLevel={async (slug, level: EUnderstandingLevel) => {
              await updateUnderstandingLevel(slug, level);
              await openPage(slug, false);
              await refreshAll();
            }}
            onUpdatePage={async (slug, input) => {
              await updatePageInline(slug, input);
              await openPage(slug, false);
              await refreshAll();
            }}
            onDeletePage={async (slug) => {
              await deletePage(slug);
              setNavHistory([]);
              setSelectedDetail(null);
              await refreshAll();
            }}
            onAddNoteForPage={(type, slug) => {
              setSelectedDetail(null);
              setPrelinkNote({ type, slug });
              setRoute("notes");
            }}
          />
        ) : route === "notes" ? (
          <NotesView
            t={t}
            notes={userNotes}
            projects={projects}
            technologies={technologies}
            concepts={concepts}
            initialPrelink={prelinkNote}
            onClearPrelink={() => setPrelinkNote(null)}
            onSelectSlug={(slug) => void openPage(slug)}
            onCreateNote={async (input) => {
              await createUserNote(input);
              await refreshAll();
            }}
          />
        ) : route === "requested-notes" ? (
          <RequestedNotesView
            t={t}
            notes={requestedNotes}
            projects={projects}
            technologies={technologies}
            concepts={concepts}
            onSelectSlug={(slug) => void openPage(slug)}
            onCreateNote={async (input) => {
              await createRequestedNote(input);
              await refreshAll();
            }}
          />
        ) : route === "graph" ? (
          <RelationshipMapView
            t={t}
            projects={projects}
            initialProjectSlug={graphProjectSlug}
            resolvedTheme={resolvedTheme}
            refreshSignal={graphRefreshSignal}
            onSelectSlug={(slug) => void openPage(slug)}
          />
        ) : route === "plugins" ? (
          <PluginsView
            t={t}
            plugins={pluginsList}
            onRefreshPlugins={async () => {
              const latest = await fetchPlugins();
              setPluginsList(latest);
            }}
          />
        ) : route === "review-queue" ? (
          <ReviewQueueView
            t={t}
            items={reviewQueueItems}
            onSelectSlug={(slug) => void openPage(slug)}
            onMarkReviewed={async (slug) => {
              await markPageReviewed(slug);
              await refreshAll();
            }}
            onChangeLevel={async (slug, level: EUnderstandingLevel) => {
              await updateUnderstandingLevel(slug, level);
              await refreshAll();
            }}
          />
        ) : route === "search" ? (
          <SearchView t={t} projects={projects} onSelectSlug={(slug) => void openPage(slug)} />
        ) : route === "proposals" ? (
          <ProposalsView
            t={t}
            vocabulary={vocabulary}
            proposals={proposals}
            onApprove={async (id) => {
              await approveProposal(id);
              await refreshAll();
            }}
            onReject={async (id) => {
              await rejectProposal(id);
              await refreshAll();
            }}
          />
        ) : route === "settings" ? (
          settings ? (
            <SettingsView
              t={t}
              settings={settings}
              gardenDir={health?.garden_dir ?? ""}
              mcpUrl={mcpUrl}
              currentVersion={health?.version ?? "0.2.2"}
              onSave={handleSaveSettings}
              onGardenChanged={refreshAll}
              onSelectSlug={(slug) => void openPage(slug)}
            />
          ) : (
            <div class="max-w-xl mx-auto px-6 py-12 text-center flex flex-col items-center gap-3">
              <div class="font-serif text-2xl text-on-surface">{t.settings}</div>
              <p class="text-xs text-secondary m-0">
                {errorMsg ?? t.loadingSettingsLabel}
              </p>
              <button
                type="button"
                onClick={() => void refreshAll()}
                class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium cursor-pointer"
              >
                {t.retryLabel}
              </button>
            </div>
          )
        ) : (
          <CatalogView
            t={t}
            pageType={
              route === "technologies"
                ? EPageType.Technology
                : route === "concepts"
                  ? EPageType.Concept
                  : EPageType.Project
            }
            pages={
              route === "technologies"
                ? technologies
                : route === "concepts"
                  ? concepts
                  : projects
            }
            onSelectSlug={(slug) => void openPage(slug)}
            onOpenRegisterProject={() => setShowRegisterModal(true)}
          />
        )}
      </main>

      {showRegisterModal && (
        <div
          class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={() => setShowRegisterModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegisterProject}
            class="bg-surface-low border border-hairline rounded-xl p-6 w-full max-w-md flex flex-col gap-3"
          >
            <h2 class="font-serif text-2xl text-on-surface m-0">{t.registerProject}</h2>
            <input
              required
              placeholder={t.projectTitlePlaceholder}
              value={projTitle}
              onInput={(e) => setProjTitle((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 text-xs text-on-surface"
            />
            <input
              placeholder={t.projectSlugPlaceholder}
              value={projSlug}
              onInput={(e) => setProjSlug((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
            />
            <input
              placeholder={t.projectRemotePlaceholder}
              value={projRemote}
              onInput={(e) => setProjRemote((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
            />
            <input
              placeholder={t.projectSubpathPlaceholder}
              value={projSubpath}
              onInput={(e) => setProjSubpath((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
            />
            <input
              placeholder={t.projectSummaryPlaceholder}
              value={projSummary}
              onInput={(e) => setProjSummary((e.currentTarget as HTMLInputElement).value)}
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 text-xs text-on-surface"
            />
            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface cursor-pointer"
              >
                {t.cancelLabel}
              </button>
              <button
                type="submit"
                class="px-4 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium cursor-pointer"
              >
                {t.registerProject}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
