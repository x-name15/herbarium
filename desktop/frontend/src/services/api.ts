import {
  EPageType,
  EUnderstandingLevel,
  ICommitRef,
  ICreateRequestedNoteInput,
  ICreateUserNoteInput,
  IDesktopStatus,
  IGardenHealthReport,
  IGraphPayload,
  IHealthResponse,
  IPageDetail,
  IPageSummary,
  IPluginRecord,
  IPluginRunResult,
  IRegisterProjectInput,
  IRelation,
  IRelationProposal,
  IRelationTypeDef,
  ISearchResult,
  ISkillTarget,
  IUpdatePageInput,
  IUserSettings,
  TApiError,
} from "../models";

interface IWailsAppBindings {
  GetStatus?: () => Promise<IDesktopStatus>;
  SelectGardenDirectory?: () => Promise<string>;
  OpenGarden?: (gardenDir: string) => Promise<void>;
  OpenGardenInFileManager?: () => Promise<void>;
  UpdateDesktopPrefs?: (minimizeToTray: boolean, startOnLogin: boolean) => Promise<void>;
}

declare global {
  interface Window {
    go?: {
      main?: {
        App?: IWailsAppBindings;
      };
    };
    runtime?: {
      BrowserOpenURL?: (url: string) => void;
    };
  }
}

/**
 * Opens an external HTTP(S) URL in the user's default OS browser when running inside Wails Desktop,
 * preventing WebView2 from spawning an embedded child window. Falls back to `window.open` in browser mode.
 *
 * @param url - Destination HTTP(S) URL.
 */
export function openExternalUrl(url: string): void {
  if (window.runtime?.BrowserOpenURL) {
    window.runtime.BrowserOpenURL(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

let apiBaseUrl = "";
let apiToken = "";

/**
 * Configures the base HTTP URL used for Herbarium API requests (set dynamically in Wails mode).
 *
 * @param baseUrl - Base server URL (e.g. `http://127.0.0.1:4321`) or empty string for same-origin proxy.
 */
export function setApiBaseUrl(baseUrl: string): void {
  apiBaseUrl = baseUrl.replace(/\/$/, "");
}

/**
 * Stores the ephemeral session token provided by Wails Desktop for authenticated local API calls.
 *
 * @param token - Hex token generated in memory by the desktop launcher.
 */
export function setApiToken(token: string): void {
  apiToken = token;
}

/**
 * Returns whether the app is currently running inside the native Wails desktop runtime.
 *
 * @returns True when Wails Go bindings are present on `window.go.main.App`.
 */
export function isWailsDesktop(): boolean {
  return Boolean(window.go?.main?.App?.GetStatus);
}

/**
 * Queries native desktop launcher status when running under Wails.
 *
 * @returns {@link IDesktopStatus} or null when running in a standard browser dev server.
 */
export async function fetchDesktopStatus(): Promise<IDesktopStatus | null> {
  const fn = window.go?.main?.App?.GetStatus;
  if (!fn) {
    return null;
  }
  const status = await fn();
  if (status.api_base_url) {
    setApiBaseUrl(status.api_base_url);
  }
  if (status.api_token) {
    setApiToken(status.api_token);
  }
  return status;
}

/**
 * Opens the native OS folder picker dialog via Wails.
 *
 * @returns Selected directory path or empty string if cancelled or unavailable.
 */
export async function selectGardenDirectory(): Promise<string> {
  const fn = window.go?.main?.App?.SelectGardenDirectory;
  if (!fn) {
    return "";
  }
  return fn();
}

/**
 * Initializes or opens a garden directory via the Wails desktop launcher.
 *
 * @param gardenDir - Absolute path to the garden folder.
 */
export async function openDesktopGarden(gardenDir: string): Promise<void> {
  const fn = window.go?.main?.App?.OpenGarden;
  if (!fn) {
    return;
  }
  await fn(gardenDir);
}

/**
 * Opens the active garden folder in the OS file explorer (Wails only).
 */
export async function openGardenInFileManager(): Promise<void> {
  const fn = window.go?.main?.App?.OpenGardenInFileManager;
  if (fn) {
    await fn();
  }
}

/**
 * Syncs desktop tray and login preferences into OS app.json when running in Wails.
 *
 * @param minimizeToTray - Keep local MCP server running in the tray on window close.
 * @param startOnLogin   - Launch Herbarium automatically at OS login.
 */
export async function updateDesktopPrefs(
  minimizeToTray: boolean,
  startOnLogin: boolean
): Promise<void> {
  const fn = window.go?.main?.App?.UpdateDesktopPrefs;
  if (fn) {
    await fn(minimizeToTray, startOnLogin);
  }
}

/**
 * Error thrown when the Herbarium HTTP API responds with a non-2xx status.
 */
export class HerbariumApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  /**
   * Constructs a typed API error.
   *
   * @param status - HTTP status code.
   * @param apiErr - Structured backend error payload.
   */
  constructor(status: number, apiErr: TApiError) {
    super(apiErr.message);
    this.name = "HerbariumApiError";
    this.status = status;
    this.code = apiErr.code;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(apiToken ? { "X-Herbarium-Token": apiToken } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let apiErr: TApiError = {
      code: "http_error",
      message: `Request failed with status ${response.status}`,
    };
    try {
      const body = (await response.json()) as { error?: TApiError };
      if (body.error) {
        apiErr = body.error;
      }
    } catch {
      // Fallback error retained when response is not JSON.
    }
    throw new HerbariumApiError(response.status, apiErr);
  }

  return (await response.json()) as T;
}

/**
 * Fetches server health, active garden path, and runtime metadata.
 *
 * @returns {@link IHealthResponse} payload.
 */
export function fetchHealth(): Promise<IHealthResponse> {
  return requestJson<IHealthResponse>("/api/v1/health");
}

/**
 * Fetches the active AGENTS.md instructions (custom override or embedded default).
 *
 * @returns Instructions markdown and whether a garden override is active.
 */
export async function fetchAgentInstructions(): Promise<{
  instructions: string;
  customized: boolean;
}> {
  return requestJson<{ instructions: string; customized: boolean }>("/api/v1/agents/instructions");
}

/**
 * Saves a customized AGENTS.md override into .herbarium/AGENTS.md.
 *
 * @param instructions - Full Markdown instructions content.
 * @returns Saved instructions payload.
 */
export async function saveAgentInstructions(instructions: string): Promise<{
  instructions: string;
  customized: boolean;
}> {
  return requestJson<{ instructions: string; customized: boolean }>("/api/v1/agents/instructions", {
    method: "PUT",
    body: JSON.stringify({ instructions }),
  });
}

/**
 * Resets AGENTS.md back to the built-in Herbarium default instructions.
 *
 * @returns Default instructions payload.
 */
export async function resetAgentInstructions(): Promise<{
  instructions: string;
  customized: boolean;
}> {
  return requestJson<{ instructions: string; customized: boolean }>("/api/v1/agents/instructions", {
    method: "DELETE",
  });
}

/**
 * Returns the SSE endpoint URL for real-time garden mutation events.
 *
 * @returns EventSource URL for `/api/v1/events`.
 */
export function getEventsStreamUrl(): string {
  return `${apiBaseUrl}/api/v1/events`;
}

/**
 * Fetches the embedded portable SKILL.md and supported coding-agent install paths.
 *
 * @returns Portable skill markdown and list of {@link ISkillTarget} destinations.
 */
export function fetchAgentSkill(): Promise<{ skill: string; targets: ISkillTarget[] }> {
  return requestJson<{ skill: string; targets: ISkillTarget[] }>("/api/v1/agents/skill");
}

/**
 * Installs the embedded Herbarium skill into a supported coding agent's global directory.
 *
 * @param target - Target agent ID (`antigravity`, `claude`, `cursor`, or `codex`).
 * @returns Installed file path metadata.
 */
export function installAgentSkill(
  target: string
): Promise<{ target: string; label: string; installed_path: string }> {
  return requestJson<{ target: string; label: string; installed_path: string }>(
    "/api/v1/agents/skill/install",
    {
      method: "POST",
      body: JSON.stringify({ target }),
    }
  );
}

/**
 * Creates a new requested note (optionally containing Mermaid or PlantUML diagrams).
 *
 * @param input - {@link ICreateRequestedNoteInput}.
 */
export async function createRequestedNote(input: ICreateRequestedNoteInput): Promise<void> {
  await requestJson("/api/v1/requested-notes", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Creates a free-form user note in `notes/` with optional tags and page links.
 *
 * @param input - {@link ICreateUserNoteInput}.
 */
export async function createUserNote(input: ICreateUserNoteInput): Promise<void> {
  await requestJson("/api/v1/pages", {
    method: "POST",
    body: JSON.stringify({
      type: EPageType.Note,
      ...input,
    }),
  });
}

/**
 * Updates an existing page inline as the human user (automatically marking it reviewed by user).
 *
 * @param slug  - Canonical page slug.
 * @param input - {@link IUpdatePageInput}.
 */
export async function updatePageInline(slug: string, input: IUpdatePageInput): Promise<void> {
  await requestJson(`/api/v1/pages/${encodeURIComponent(slug)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/**
 * Returns the download URL for a project's self-contained Markdown Pliego/Dossier.
 *
 * @param slug - Canonical project slug.
 * @returns Export endpoint URL.
 */
export function getProjectDossierUrl(slug: string): string {
  return `${apiBaseUrl}/api/v1/projects/${encodeURIComponent(slug)}/dossier`;
}

/**
 * Fetches the interactive mycelium relationship graph, optionally filtered by project.
 *
 * @param project      - Optional project slug filter.
 * @param includeNotes - Include user notes and requested notes as graph nodes.
 * @returns {@link IGraphPayload}.
 */
export function fetchGraph(project?: string, includeNotes = false): Promise<IGraphPayload> {
  const params = new URLSearchParams();
  if (project) {
    params.set("project", project);
  }
  if (includeNotes) {
    params.set("include_notes", "true");
  }
  const qs = params.toString();
  return requestJson<IGraphPayload>(`/api/v1/graph${qs ? `?${qs}` : ""}`);
}

/**
 * Sends a single `webhook_test` POST payload to verify a local webhook endpoint (e.g. n8n).
 *
 * @param url - Target webhook URL.
 * @returns HTTP status summary.
 */
export function testWebhook(url: string): Promise<{ ok: boolean; status_code: number }> {
  return requestJson<{ ok: boolean; status_code: number }>("/api/v1/webhooks/test", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

/**
 * Fetches persistent user settings from .herbarium/config.yaml.
 *
 * @returns {@link IUserSettings}.
 */
export function fetchSettings(): Promise<IUserSettings> {
  return requestJson<IUserSettings>("/api/v1/settings");
}

/**
 * Validates and persists updated user settings.
 *
 * @param settings - Full {@link IUserSettings} payload.
 * @returns Saved {@link IUserSettings}.
 */
export function updateSettings(settings: IUserSettings): Promise<IUserSettings> {
  return requestJson<IUserSettings>("/api/v1/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });
}

/**
 * Lists indexed pages optionally filtered by {@link EPageType}.
 *
 * @param type - Optional workspace type filter.
 * @returns Array of {@link IPageSummary}.
 */
export async function fetchPages(type?: EPageType): Promise<IPageSummary[]> {
  const query = type ? `?type=${encodeURIComponent(type)}` : "";
  const data = await requestJson<{ pages: IPageSummary[] }>(`/api/v1/pages${query}`);
  return data.pages ?? [];
}

/**
 * Reads full detail for one page by canonical slug.
 *
 * @param slug - Canonical page slug.
 * @returns Complete {@link IPageDetail}.
 */
export function fetchPageDetail(slug: string): Promise<IPageDetail> {
  return requestJson<IPageDetail>(`/api/v1/pages/${encodeURIComponent(slug)}`);
}

/**
 * Deletes a page's Markdown file and index entries permanently.
 *
 * @param slug - Canonical page slug.
 */
export async function deletePage(slug: string): Promise<void> {
  await requestJson(`/api/v1/pages/${encodeURIComponent(slug)}`, {
    method: "DELETE",
  });
}

/**
 * Queries the SQLite FTS5 index with optional type filter and active project precedent labeling.
 *
 * @param query          - Full-text or alias search query.
 * @param type           - Optional {@link EPageType} filter.
 * @param currentProject - Optional active project slug to mark other-project hits as precedent.
 * @returns Array of {@link ISearchResult}.
 */
export async function searchPages(
  query: string,
  type?: EPageType,
  currentProject?: string
): Promise<ISearchResult[]> {
  const params = new URLSearchParams({ q: query });
  if (type) {
    params.set("type", type);
  }
  if (currentProject) {
    params.set("current_project", currentProject);
  }
  const data = await requestJson<{ results: ISearchResult[] }>(`/api/v1/search?${params.toString()}`);
  return data.results ?? [];
}

/**
 * Marks a page as reviewed by the user.
 *
 * @param slug - Canonical page slug.
 */
export async function markPageReviewed(slug: string): Promise<void> {
  await requestJson(`/api/v1/pages/${encodeURIComponent(slug)}/review`, {
    method: "POST",
    body: JSON.stringify({ reviewed_by: "user" }),
  });
}

/**
 * Updates the user's understanding level for a page in state.db.
 *
 * @param slug  - Canonical page slug.
 * @param level - Target {@link EUnderstandingLevel}.
 */
export async function updateUnderstandingLevel(
  slug: string,
  level: EUnderstandingLevel
): Promise<void> {
  await requestJson(`/api/v1/state/${encodeURIComponent(slug)}/level`, {
    method: "PUT",
    body: JSON.stringify({ level }),
  });
}

/**
 * Fetches approved directed relation types from vocabulary/relations.yaml.
 *
 * @returns Array of {@link IRelationTypeDef}.
 */
export async function fetchVocabulary(): Promise<IRelationTypeDef[]> {
  const data = await requestJson<{ types: IRelationTypeDef[] }>("/api/v1/vocabulary");
  return data.types ?? [];
}

/**
 * Lists all agent-proposed relation types.
 *
 * @returns Array of {@link IRelationProposal}.
 */
export async function fetchProposals(): Promise<IRelationProposal[]> {
  const data = await requestJson<{ proposals: IRelationProposal[] }>("/api/v1/vocabulary/proposals");
  return data.proposals ?? [];
}

/**
 * Approves a pending relation type proposal.
 *
 * @param id - Proposal identifier.
 * @returns Updated {@link IRelationProposal}.
 */
export function approveProposal(id: string): Promise<IRelationProposal> {
  return requestJson<IRelationProposal>(
    `/api/v1/vocabulary/proposals/${encodeURIComponent(id)}/approve`,
    { method: "POST" }
  );
}

/**
 * Rejects a pending relation type proposal.
 *
 * @param id - Proposal identifier.
 * @returns Updated {@link IRelationProposal}.
 */
export function rejectProposal(id: string): Promise<IRelationProposal> {
  return requestJson<IRelationProposal>(
    `/api/v1/vocabulary/proposals/${encodeURIComponent(id)}/reject`,
    { method: "POST" }
  );
}

/**
 * Registers a project repository explicitly in the garden registry.
 *
 * @param input - {@link IRegisterProjectInput}.
 */
export async function registerProject(input: IRegisterProjectInput): Promise<void> {
  await requestJson("/api/v1/projects/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * Triggers a full rebuild of index.db from garden Markdown files.
 *
 * @returns Number of indexed pages.
 */
export async function rebuildIndex(): Promise<number> {
  const data = await requestJson<{ indexed_pages: number }>("/api/v1/index/rebuild", {
    method: "POST",
  });
  return data.indexed_pages;
}

/**
 * Returns the full download URL for the portable JSON learning state export.
 *
 * @returns Export endpoint URL.
 */
export function getStateExportUrl(): string {
  return `${apiBaseUrl}/api/v1/state/export`;
}

/**
 * Creates a directed typed relation between two pages using an approved vocabulary type.
 *
 * @param sourceSlug - Origin page slug.
 * @param targetSlug - Destination page slug.
 * @param type - Approved vocabulary relation type name.
 * @param reason - Explicit explanation for the relation.
 * @returns Created {@link IRelation}.
 */
export function createManualRelation(
  sourceSlug: string,
  targetSlug: string,
  type: string,
  reason: string
): Promise<IRelation> {
  return requestJson<IRelation>("/api/v1/relations", {
    method: "POST",
    body: JSON.stringify({
      source_slug: sourceSlug,
      target_slug: targetSlug,
      type,
      reason,
    }),
  });
}

/**
 * Attaches an important Git commit reference under an existing decision on a usage page.
 *
 * @param usageSlug - Canonical usage page slug (`<project>--<target>`).
 * @param decisionIndex - Zero-based index of the decision on that usage page.
 * @param commit - {@link ICommitRef} containing SHA and one-line summary.
 */
export async function attachDecisionCommit(
  usageSlug: string,
  decisionIndex: number,
  commit: ICommitRef
): Promise<void> {
  await requestJson(
    `/api/v1/usages/${encodeURIComponent(usageSlug)}/decisions/${decisionIndex}/commits`,
    {
      method: "POST",
      body: JSON.stringify(commit),
    }
  );
}

/**
 * Fetches a token-efficient XML/Markdown AI briefing for a project ready to paste into external AI chats.
 *
 * @param slug - Project slug.
 * @returns Compact project context string.
 */
export async function fetchProjectAIContext(slug: string): Promise<string> {
  const data = await requestJson<{ slug: string; context: string }>(
    `/api/v1/projects/${encodeURIComponent(slug)}/ai-context`
  );
  return data.context;
}

/**
 * Runs a local garden health diagnostic scan for orphan pages, broken links, and unsourced entries.
 *
 * @returns {@link IGardenHealthReport}.
 */
export function fetchGardenHealth(): Promise<IGardenHealthReport> {
  return requestJson<IGardenHealthReport>("/api/v1/health/garden");
}

/**
 * Returns the authenticated download URL for a full portable .zip backup of the garden.
 *
 * @returns Backup download URL.
 */
export function getGardenBackupUrl(): string {
  const qs = apiToken ? `?token=${encodeURIComponent(apiToken)}` : "";
  return `${apiBaseUrl}/api/v1/garden/backup${qs}`;
}

/**
 * Persists the optional local checkout directory on a Project page for local plugin execution.
 *
 * @param slug - Project slug.
 * @param localPath - Absolute local directory path.
 */
export async function setProjectLocalPath(slug: string, localPath: string): Promise<void> {
  await requestJson(`/api/v1/projects/${encodeURIComponent(slug)}/local-path`, {
    method: "PATCH",
    body: JSON.stringify({ local_path: localPath }),
  });
}

/**
 * Lists all local CLI plugins discovered in .herbarium/plugins/.
 *
 * @returns Array of {@link IPluginRecord}.
 */
export async function fetchPlugins(): Promise<IPluginRecord[]> {
  const data = await requestJson<{ plugins: IPluginRecord[] }>("/api/v1/plugins");
  return data.plugins ?? [];
}

/**
 * Validates and saves raw plugin.yaml content for a local plugin.
 *
 * @param id - Canonical plugin identifier.
 * @param rawYaml - Raw YAML manifest content.
 * @returns Saved {@link IPluginRecord}.
 */
export function savePluginYAML(id: string, rawYaml: string): Promise<IPluginRecord> {
  return requestJson<IPluginRecord>(`/api/v1/plugins/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ raw_yaml: rawYaml }),
  });
}

/**
 * Enables or disables an existing local plugin.
 *
 * @param id - Plugin identifier.
 * @param enabled - Target enabled state.
 * @returns Updated {@link IPluginRecord}.
 */
export function setPluginEnabled(id: string, enabled: boolean): Promise<IPluginRecord> {
  return requestJson<IPluginRecord>(`/api/v1/plugins/${encodeURIComponent(id)}/enabled`, {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  });
}

/**
 * Deletes a local plugin directory and its manifest.
 *
 * @param id - Plugin identifier.
 */
export async function deletePlugin(id: string): Promise<void> {
  await requestJson(`/api/v1/plugins/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/**
 * Executes an enabled local plugin after explicit user confirmation of its manifest SHA-256 hash.
 *
 * @param id - Plugin identifier.
 * @param confirmedHash - SHA-256 hash of the reviewed plugin.yaml.
 * @param projectSlug - Optional project slug for scope: project plugins.
 * @returns {@link IPluginRunResult}.
 */
export function runPlugin(
  id: string,
  confirmedHash: string,
  projectSlug?: string
): Promise<IPluginRunResult> {
  return requestJson<IPluginRunResult>(`/api/v1/plugins/${encodeURIComponent(id)}/run`, {
    method: "POST",
    body: JSON.stringify({
      confirmed_hash: confirmedHash,
      project_slug: projectSlug ?? "",
    }),
  });
}
