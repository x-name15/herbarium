import { useEffect, useState } from "preact/hooks";
import {
  EUILanguage,
  EUITheme,
  EVerificationMode,
  IGardenHealthReport,
  ISkillTarget,
  IUserSettings,
} from "../models";
import { ITranslations } from "../i18n";
import {
  fetchAgentInstructions,
  fetchAgentSkill,
  fetchGardenHealth,
  getGardenBackupUrl,
  getStateExportUrl,
  installAgentSkill,
  isWailsDesktop,
  openDesktopGarden,
  openExternalUrl,
  openGardenInFileManager,
  rebuildIndex,
  resetAgentInstructions,
  saveAgentInstructions,
  selectGardenDirectory,
  testWebhook,
} from "../services/api";
import { checkForUpdates, TUpdateCheckResult } from "../services/updates";

type TSettingsViewProps = {
  t: ITranslations;
  settings: IUserSettings;
  gardenDir: string;
  mcpUrl: string;
  currentVersion: string;
  onSave: (next: IUserSettings) => Promise<void>;
  onGardenChanged?: () => Promise<void>;
  onSelectSlug?: (slug: string) => void;
};

const WEBHOOK_EVENT_OPTIONS = [
  "page_created",
  "page_updated",
  "page_deleted",
  "decision_recorded",
  "proposal_created",
  "requested_note_created",
] as const;

/**
 * Eight-section Notion-style Settings panel localized in English and Spanish.
 *
 * @param props - Current settings, garden metadata, and persistence callback.
 * @returns Settings view element.
 */
export function SettingsView({
  t,
  settings,
  gardenDir,
  mcpUrl,
  currentVersion,
  onSave,
  onGardenChanged,
  onSelectSlug,
}: TSettingsViewProps) {
  const [draft, setDraft] = useState<IUserSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [reindexMsg, setReindexMsg] = useState<string | null>(null);
  const [healthReport, setHealthReport] = useState<IGardenHealthReport | null>(null);
  const [scanningHealth, setScanningHealth] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [confirmingPrerelease, setConfirmingPrerelease] = useState(false);
  const [showAgentEditor, setShowAgentEditor] = useState(false);
  const [agentPromptDraft, setAgentPromptDraft] = useState("");
  const [agentPromptCustomized, setAgentPromptCustomized] = useState(false);
  const [savingAgentPrompt, setSavingAgentPrompt] = useState(false);
  const [savedAgentPrompt, setSavedAgentPrompt] = useState(false);
  const [skillContent, setSkillContent] = useState("");
  const [skillTargets, setSkillTargets] = useState<ISkillTarget[]>([]);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [skillInstallMsg, setSkillInstallMsg] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  const [webhookTestResults, setWebhookTestResults] = useState<Record<number, string>>({});
  const [updateStatus, setUpdateStatus] = useState<TUpdateCheckResult | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    void fetchAgentInstructions()
      .then((res) => {
        setAgentPromptDraft(res.instructions);
        setAgentPromptCustomized(res.customized);
      })
      .catch(() => {
        // Ignore if instructions fail to preload.
      });
    void fetchAgentSkill()
      .then((res) => {
        setSkillContent(res.skill);
        setSkillTargets(res.targets ?? []);
      })
      .catch(() => {
        // Ignore if skill metadata fails to preload.
      });
  }, []);

  async function handleSave(e: Event) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  async function handleRebuild() {
    const count = await rebuildIndex();
    setReindexMsg(t.settingsIndexedPages(count));
    setTimeout(() => setReindexMsg(null), 3000);
  }

  async function handleScanHealth() {
    setScanningHealth(true);
    try {
      const report = await fetchGardenHealth();
      setHealthReport(report);
    } finally {
      setScanningHealth(false);
    }
  }

  async function handleCopyMcp() {
    await navigator.clipboard.writeText(mcpUrl);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 1800);
  }

  async function handleCopyMcpConfig() {
    const tools = [
      "get_project_context",
      "search_pages",
      "check_pages",
      "get_page",
      ...(draft.tools_policy.create_page ? ["create_page"] : []),
      ...(draft.tools_policy.update_page ? ["update_page"] : []),
      ...(draft.tools_policy.link_pages ? ["link_pages"] : []),
      "propose_relation_type",
      ...(draft.tools_policy.record_decision ? ["record_decision"] : []),
      "create_requested_note",
    ];
    const snippet = JSON.stringify(
      {
        herbarium: {
          serverUrl: mcpUrl,
          alwaysAllow: tools,
        },
      },
      null,
      2
    );
    await navigator.clipboard.writeText(snippet);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 1800);
  }

  async function handleCopyAgentPrompt() {
    const res = await fetchAgentInstructions();
    await navigator.clipboard.writeText(res.instructions);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  }

  async function handleSaveAgentPrompt() {
    setSavingAgentPrompt(true);
    try {
      const res = await saveAgentInstructions(agentPromptDraft);
      setAgentPromptDraft(res.instructions);
      setAgentPromptCustomized(res.customized);
      setSavedAgentPrompt(true);
      setTimeout(() => setSavedAgentPrompt(false), 2000);
    } finally {
      setSavingAgentPrompt(false);
    }
  }

  async function handleResetAgentPrompt() {
    setSavingAgentPrompt(true);
    try {
      const res = await resetAgentInstructions();
      setAgentPromptDraft(res.instructions);
      setAgentPromptCustomized(res.customized);
    } finally {
      setSavingAgentPrompt(false);
    }
  }

  async function handleCopySkill() {
    if (!skillContent) {
      return;
    }
    await navigator.clipboard.writeText(skillContent);
    setCopiedSkill(true);
    setTimeout(() => setCopiedSkill(false), 1800);
  }

  async function handleInstallSkill(targetId: string) {
    const res = await installAgentSkill(targetId);
    setSkillInstallMsg(t.installedAtLabel(res.installed_path));
    setTimeout(() => setSkillInstallMsg(null), 4000);
  }

  const updateChannel = draft.desktop.update_channel === "prerelease" ? "prerelease" : "stable";

  async function handleCheckUpdates() {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      const result = await checkForUpdates(currentVersion, updateChannel);
      setUpdateStatus(result);
    } finally {
      setCheckingUpdate(false);
    }
  }

  function handleAddWebhook() {
    const trimmed = newWebhookUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      return;
    }
    const current = draft.webhooks ?? [];
    setDraft({
      ...draft,
      webhooks: [...current, { url: trimmed, enabled: true }],
    });
    setNewWebhookUrl("");
  }

  async function handleTestWebhook(idx: number, url: string) {
    setWebhookTestResults((prev) => ({ ...prev, [idx]: "..." }));
    try {
      const res = await testWebhook(url);
      setWebhookTestResults((prev) => ({
        ...prev,
        [idx]: res.ok ? `✓ ${res.status_code}` : `HTTP ${res.status_code}`,
      }));
    } catch {
      setWebhookTestResults((prev) => ({ ...prev, [idx]: "✗ Error" }));
    }
    setTimeout(() => {
      setWebhookTestResults((prev) => {
        const copy = { ...prev };
        delete copy[idx];
        return copy;
      });
    }, 3500);
  }

  return (
    <form onSubmit={handleSave} class="max-w-4xl mx-auto px-6 py-7 flex flex-col gap-6">
      <header class="pb-4 border-b border-hairline flex flex-col gap-3">
        <div>
          <div class="font-mono text-[11px] text-secondary mb-1">.herbarium/config.yaml</div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{t.settings}</h1>
        </div>
        <nav class="flex flex-wrap gap-1.5">
          {[
            { id: "sec-appearance", label: t.settingsSecAppearance },
            { id: "sec-mcp", label: t.settingsSecDesktopMcp },
            { id: "sec-garden", label: t.settingsSecGardenData },
            { id: "sec-agents", label: t.settingsSecAgentsVerif },
            { id: "sec-learning", label: t.settingsSecLearning },
            { id: "sec-diagrams", label: t.settingsSecDiagrams },
            { id: "sec-webhooks", label: t.settingsSecWebhooks },
            { id: "sec-updates", label: t.settingsSecUpdates },
          ].map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() =>
                document.getElementById(sec.id)?.scrollIntoView({ behavior: "smooth" })
              }
              class="px-2.5 py-1 rounded-md bg-surface-low border border-hairline hover:border-primary text-[11px] font-mono text-on-surface-variant hover:text-primary cursor-pointer transition-colors"
            >
              {sec.label}
            </button>
          ))}
        </nav>
      </header>

      {/* 1. Appearance & Language */}
      <section id="sec-appearance" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecAppearance}</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5">
            <div class="font-mono text-[11px] uppercase text-secondary mb-2">
              {t.settingsLanguageLabel}
            </div>
            <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-xs">
              {[
                { label: "Español", value: EUILanguage.Spanish },
                { label: "English", value: EUILanguage.English },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft({ ...draft, ui_language: opt.value })}
                  class={`px-3 py-1 rounded cursor-pointer ${
                    draft.ui_language === opt.value
                      ? "bg-primary text-on-primary font-medium"
                      : "text-on-surface-variant"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5">
            <div class="font-mono text-[11px] uppercase text-secondary mb-2">
              {t.settingsThemeLabel}
            </div>
            <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-xs">
              {[
                { label: t.systemMode, value: EUITheme.System },
                { label: t.lightMode, value: EUITheme.Light },
                { label: t.darkMode, value: EUITheme.Dark },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDraft({ ...draft, theme: opt.value })}
                  class={`px-3 py-1 rounded cursor-pointer ${
                    draft.theme === opt.value
                      ? "bg-primary text-on-primary font-medium"
                      : "text-on-surface-variant"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label class="flex flex-col gap-1.5 text-xs">
          <span class="font-mono uppercase text-[11px] text-secondary">
            {t.settingsVaultTitleLabel}
          </span>
          <input
            class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface focus:outline-none focus:border-primary"
            value={draft.vault_title}
            onInput={(e) =>
              setDraft({ ...draft, vault_title: (e.currentTarget as HTMLInputElement).value })
            }
          />
        </label>
      </section>

      {/* 2. App & MCP */}
      <section id="sec-mcp" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecDesktopMcp}</h2>
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="font-mono text-[11px] uppercase text-secondary">
              {t.settingsMcpEndpointLabel}
            </div>
            <div class="font-mono text-xs text-primary mt-0.5">{mcpUrl}</div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyMcp}
              class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
            >
              {copiedMcp ? t.copied : t.copyMcpUrl}
            </button>
            <button
              type="button"
              onClick={handleCopyMcpConfig}
              class="px-3 py-1.5 rounded-md bg-primary-soft border border-primary/30 text-xs text-primary font-medium hover:opacity-90 cursor-pointer"
            >
              {copiedConfig ? t.copied : t.copyMcpConfig}
            </button>
          </div>
        </div>

        <label class="flex items-center justify-between bg-surface-lowest border border-hairline rounded-lg p-3.5 text-xs cursor-pointer">
          <div>
            <div class="font-medium text-on-surface">{t.settingsMinimizeTrayTitle}</div>
            <div class="text-secondary">{t.settingsMinimizeTrayDesc}</div>
          </div>
          <input
            type="checkbox"
            checked={draft.desktop.minimize_to_tray}
            onChange={(e) =>
              setDraft({
                ...draft,
                desktop: {
                  ...draft.desktop,
                  minimize_to_tray: (e.currentTarget as HTMLInputElement).checked,
                },
              })
            }
          />
        </label>
      </section>

      {/* 3. Garden & Data */}
      <section id="sec-garden" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecGardenData}</h2>
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span class="font-mono text-xs text-on-surface break-all">{gardenDir}</span>
          {isWailsDesktop() && (
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const picked = await selectGardenDirectory();
                  if (picked) {
                    await openDesktopGarden(picked);
                    if (onGardenChanged) {
                      await onGardenChanged();
                    }
                  }
                }}
                class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
              >
                {t.settingsChangeGarden}
              </button>
              <button
                type="button"
                onClick={() => void openGardenInFileManager()}
                class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
              >
                {t.settingsOpenFolder}
              </button>
            </div>
          )}
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleRebuild()}
            class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
          >
            {t.rebuildIndex}
          </button>
          <a
            href={getStateExportUrl()}
            download="herbarium-learning-state.json"
            class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary no-underline"
          >
            {t.exportJson}
          </a>
          <a
            href={getGardenBackupUrl()}
            download="herbarium-backup.zip"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary no-underline"
          >
            <span class="material-symbols-outlined text-[14px] text-primary">folder_zip</span>
            <span>{t.exportBackupZipLabel}</span>
          </a>
          <button
            type="button"
            disabled={scanningHealth}
            onClick={() => void handleScanHealth()}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary-soft border border-primary/30 text-xs text-primary font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <span class="material-symbols-outlined text-[14px]">health_and_safety</span>
            <span>{t.scanGardenHealthLabel}</span>
          </button>
          {reindexMsg && <span class="font-mono text-xs text-primary">{reindexMsg}</span>}
        </div>

        {healthReport && (
          <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-col gap-2.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-on-surface">{t.gardenHealthTitle}</span>
              <span class="font-mono text-[11px] text-secondary">
                {t.settingsIndexedPages(healthReport.total_pages)}
              </span>
            </div>
            {healthReport.orphan_pages.length === 0 &&
            healthReport.broken_links.length === 0 &&
            healthReport.unsourced_pages.length === 0 ? (
              <div class="text-primary font-mono text-[11px]">✓ {t.healthAllCleanLabel}</div>
            ) : (
              <div class="flex flex-col gap-2">
                {healthReport.orphan_pages.length > 0 && (
                  <div class="flex flex-col gap-1">
                    <div class="font-mono text-[10px] uppercase text-tertiary">
                      {t.healthOrphansLabel} ({healthReport.orphan_pages.length})
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      {healthReport.orphan_pages.map((item) => (
                        <button
                          key={`orphan-${item.slug}`}
                          type="button"
                          onClick={() => onSelectSlug?.(item.slug)}
                          class="px-2 py-0.5 rounded bg-surface-container border border-hairline hover:border-primary font-mono text-[11px] text-on-surface cursor-pointer"
                        >
                          {item.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {healthReport.broken_links.length > 0 && (
                  <div class="flex flex-col gap-1">
                    <div class="font-mono text-[10px] uppercase text-error">
                      {t.healthBrokenLinksLabel} ({healthReport.broken_links.length})
                    </div>
                    {healthReport.broken_links.map((item, i) => (
                      <button
                        key={`broken-${item.slug}-${i}`}
                        type="button"
                        onClick={() => onSelectSlug?.(item.slug)}
                        class="text-left px-2 py-1 rounded bg-surface-container border border-hairline hover:border-primary font-mono text-[11px] text-on-surface cursor-pointer"
                      >
                        {item.title} · <span class="text-secondary">{item.detail}</span>
                      </button>
                    ))}
                  </div>
                )}
                {healthReport.unsourced_pages.length > 0 && (
                  <div class="flex flex-col gap-1">
                    <div class="font-mono text-[10px] uppercase text-tertiary">
                      {t.healthUnsourcedLabel} ({healthReport.unsourced_pages.length})
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      {healthReport.unsourced_pages.map((item) => (
                        <button
                          key={`unsourced-${item.slug}`}
                          type="button"
                          onClick={() => onSelectSlug?.(item.slug)}
                          class="px-2 py-0.5 rounded bg-surface-container border border-hairline hover:border-primary font-mono text-[11px] text-on-surface cursor-pointer"
                        >
                          {item.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Agents & Verification */}
      <section id="sec-agents" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecAgentsVerif}</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() =>
              setDraft({ ...draft, verification_mode: EVerificationMode.Manual })
            }
            class={`text-left p-4 rounded-lg border cursor-pointer ${
              draft.verification_mode === EVerificationMode.Manual
                ? "bg-primary-soft border-primary"
                : "bg-surface-lowest border-hairline"
            }`}
          >
            <div class="font-medium text-sm text-on-surface">{t.settingsManualTitle}</div>
            <div class="text-xs text-secondary mt-1">{t.settingsManualDesc}</div>
          </button>

          <button
            type="button"
            onClick={() =>
              setDraft({ ...draft, verification_mode: EVerificationMode.Agent })
            }
            class={`text-left p-4 rounded-lg border cursor-pointer ${
              draft.verification_mode === EVerificationMode.Agent
                ? "bg-primary-soft border-primary"
                : "bg-surface-lowest border-hairline"
            }`}
          >
            <div class="flex items-center justify-between gap-2">
              <div class="font-medium text-sm text-on-surface">{t.settingsAgentVerifTitle}</div>
              <span class="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-tertiary-soft border border-tertiary-border text-tertiary shrink-0">
                {t.comingSoonBadge}
              </span>
            </div>
            <div class="text-xs text-secondary mt-1">{t.settingsAgentVerifDesc}</div>
            <div class="text-[11px] text-tertiary mt-1.5 leading-snug">
              {t.agentVerifComingSoonNote}
            </div>
          </button>
        </div>

        {draft.verification_mode === EVerificationMode.Agent && (
          <label class="flex flex-col gap-1.5 text-xs">
            <span class="font-mono uppercase text-[11px] text-secondary">
              {t.settingsVerifierAgentLabel}
            </span>
            <input
              required
              class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
              placeholder="claude-verifier"
              value={draft.verifier_agent ?? ""}
              onInput={(e) =>
                setDraft({
                  ...draft,
                  verifier_agent: (e.currentTarget as HTMLInputElement).value,
                })
              }
            />
          </label>
        )}

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
          {(["create_page", "update_page", "link_pages", "record_decision"] as const).map(
            (key) => (
              <label
                key={key}
                class="flex items-center justify-between bg-surface-lowest border border-hairline rounded-lg px-3.5 py-2.5 text-xs font-mono cursor-pointer"
              >
                <span class="text-on-surface">{t.settingsAllowMcpTool(key)}</span>
                <input
                  type="checkbox"
                  checked={draft.tools_policy[key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      tools_policy: {
                        ...draft.tools_policy,
                        [key]: (e.currentTarget as HTMLInputElement).checked,
                      },
                    })
                  }
                />
              </label>
            )
          )}
        </div>

        {/* Editable AGENTS.md instructions */}
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-col gap-3 mt-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs text-on-surface font-medium">AGENTS.md</span>
              <span
                class={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
                  agentPromptCustomized
                    ? "bg-primary-soft text-primary border-primary/30"
                    : "bg-surface-container text-secondary border-hairline"
                }`}
              >
                {agentPromptCustomized ? t.customAgentBadge : t.defaultAgentBadge}
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowAgentEditor((v) => !v)}
                class="px-3 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
              >
                {showAgentEditor ? t.hideAgentPrompt : t.editAgentPrompt}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyAgentPrompt()}
                class="px-3 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
              >
                {copiedPrompt ? t.copied : t.copyAgentPrompt}
              </button>
            </div>
          </div>

          {showAgentEditor && (
            <div class="flex flex-col gap-2.5">
              <textarea
                rows={12}
                value={agentPromptDraft}
                onInput={(e) =>
                  setAgentPromptDraft((e.currentTarget as HTMLTextAreaElement).value)
                }
                class="w-full bg-surface border border-hairline rounded-md p-3 font-mono text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary"
              />
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-mono text-[11px] text-secondary">
                  {savedAgentPrompt ? `✓ ${t.saved}` : ".herbarium/AGENTS.md"}
                </span>
                <div class="flex items-center gap-2">
                  {agentPromptCustomized && (
                    <button
                      type="button"
                      disabled={savingAgentPrompt}
                      onClick={() => void handleResetAgentPrompt()}
                      class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-secondary hover:text-on-surface cursor-pointer"
                    >
                      {t.resetAgentPrompt}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingAgentPrompt}
                    onClick={() => void handleSaveAgentPrompt()}
                    class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {t.saveAgentPrompt}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* One-click Automatic Agent Skill installer */}
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-col gap-3">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="font-medium text-xs text-on-surface">{t.installSkillTitle}</div>
              <div class="text-[11px] text-secondary mt-0.5">{t.installSkillDesc}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopySkill()}
              class="px-3 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer shrink-0"
            >
              {copiedSkill ? t.copied : t.copySkillLabel}
            </button>
          </div>
          {skillTargets.length > 0 && (
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
              {skillTargets.map((target) => (
                <div
                  key={target.id}
                  class="flex items-center justify-between gap-2 bg-surface border border-hairline rounded-md px-3 py-2"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-medium text-on-surface">{target.label}</div>
                    <div class="font-mono text-[10px] text-secondary truncate" title={target.path}>
                      {target.path}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInstallSkill(target.id)}
                    class="px-2.5 py-1 rounded bg-primary-soft border border-primary/30 text-[11px] font-medium text-primary hover:opacity-90 cursor-pointer shrink-0"
                  >
                    {t.installLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
          {skillInstallMsg && (
            <div class="font-mono text-[11px] text-primary break-all">✓ {skillInstallMsg}</div>
          )}
          <div class="pt-2 border-t border-hairline flex justify-end">
            <a
              href="https://github.com/x-name15/herbarium/issues/new?template=agent_support.md"
              onClick={(e) => {
                e.preventDefault();
                openExternalUrl(
                  "https://github.com/x-name15/herbarium/issues/new?template=agent_support.md"
                );
              }}
              class="inline-flex items-center gap-1.5 text-xs text-secondary hover:text-primary no-underline transition-colors cursor-pointer"
            >
              <span>{t.requestAgentSupportLabel}</span>
              <span class="material-symbols-outlined text-[14px]">open_in_new</span>
            </a>
          </div>
        </div>
      </section>

      {/* 5. Learning */}
      <section id="sec-learning" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-3">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecLearning}</h2>
        <label class="flex items-center justify-between bg-surface-lowest border border-hairline rounded-lg p-3.5 text-xs cursor-pointer">
          <div>
            <div class="font-medium text-on-surface">{t.settingsProjectLevelsTitle}</div>
            <div class="text-secondary">{t.settingsProjectLevelsDesc}</div>
          </div>
          <input
            type="checkbox"
            checked={draft.project_levels_enabled}
            onChange={(e) =>
              setDraft({
                ...draft,
                project_levels_enabled: (e.currentTarget as HTMLInputElement).checked,
              })
            }
          />
        </label>
      </section>

      {/* 6. Diagrams */}
      <section id="sec-diagrams" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecDiagrams}</h2>
        <label class="flex items-center justify-between bg-surface-lowest border border-hairline rounded-lg p-3.5 text-xs cursor-pointer">
          <span class="text-on-surface font-medium">{t.settingsMermaidLabel}</span>
          <input
            type="checkbox"
            checked={draft.diagrams.mermaid_enabled}
            onChange={(e) =>
              setDraft({
                ...draft,
                diagrams: {
                  ...draft.diagrams,
                  mermaid_enabled: (e.currentTarget as HTMLInputElement).checked,
                },
              })
            }
          />
        </label>
        <label class="flex flex-col gap-1.5 text-xs">
          <span class="font-mono uppercase text-[11px] text-secondary">
            {t.settingsPlantUmlLabel}
          </span>
          <input
            class="bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface"
            placeholder="http://127.0.0.1:8080"
            value={draft.diagrams.plantuml_renderer_url ?? ""}
            onInput={(e) =>
              setDraft({
                ...draft,
                diagrams: {
                  ...draft.diagrams,
                  plantuml_renderer_url: (e.currentTarget as HTMLInputElement).value,
                },
              })
            }
          />
          <span class="text-[11px] text-secondary leading-snug">{t.settingsPlantUmlHint}</span>
        </label>
      </section>

      {/* 7. Webhooks & Automation */}
      <section id="sec-webhooks" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecWebhooks}</h2>
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-col gap-3 text-xs">
          <div>
            <div class="font-medium text-on-surface">{t.webhooksTitle}</div>
            <div class="text-[11px] text-secondary mt-0.5">{t.webhooksDesc}</div>
          </div>
          <div class="flex flex-wrap gap-2">
            <input
              type="url"
              placeholder={t.webhookUrlPlaceholder}
              value={newWebhookUrl}
              onInput={(e) => setNewWebhookUrl((e.currentTarget as HTMLInputElement).value)}
              class="flex-1 min-w-[220px] bg-surface border border-hairline rounded-md px-3 py-1.5 font-mono text-xs text-on-surface focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={handleAddWebhook}
              class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
            >
              {t.addWebhookLabel}
            </button>
          </div>
          {(draft.webhooks ?? []).length > 0 && (
            <div class="flex flex-col gap-2">
              {(draft.webhooks ?? []).map((wh, idx) => {
                const selectedEvents = wh.events ?? [];
                const toggleWebhookEvent = (evName: string) => {
                  const next = [...(draft.webhooks ?? [])];
                  const cur = next[idx].events ?? [];
                  const updated = cur.includes(evName)
                    ? cur.filter((e) => e !== evName)
                    : [...cur, evName];
                  next[idx] = { ...wh, events: updated };
                  setDraft({ ...draft, webhooks: next });
                };
                return (
                  <div
                    key={`${wh.url}-${idx}`}
                    class="flex flex-col gap-2 bg-surface border border-hairline rounded-md px-3 py-2 font-mono text-[11px]"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <label class="flex items-center gap-2 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={wh.enabled}
                          onChange={(e) => {
                            const next = [...(draft.webhooks ?? [])];
                            next[idx] = {
                              ...wh,
                              enabled: (e.currentTarget as HTMLInputElement).checked,
                            };
                            setDraft({ ...draft, webhooks: next });
                          }}
                        />
                        <span class="truncate text-on-surface">{wh.url}</span>
                      </label>
                      <div class="flex items-center gap-2 shrink-0">
                        {webhookTestResults[idx] && (
                          <span
                            class={`text-[10px] ${
                              webhookTestResults[idx].startsWith("✓")
                                ? "text-primary"
                                : "text-tertiary"
                            }`}
                          >
                            {webhookTestResults[idx]}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleTestWebhook(idx, wh.url)}
                          class="px-2 py-0.5 rounded bg-surface-container border border-hairline text-[10px] text-on-surface hover:border-primary cursor-pointer"
                        >
                          {t.testWebhookLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (draft.webhooks ?? []).filter((_, i) => i !== idx);
                            setDraft({ ...draft, webhooks: next });
                          }}
                          class="text-secondary hover:text-error cursor-pointer bg-transparent border-0 text-[11px]"
                        >
                          {t.removeLabel}
                        </button>
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1 pt-1 border-t border-hairline/60">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...(draft.webhooks ?? [])];
                          next[idx] = { ...wh, events: [] };
                          setDraft({ ...draft, webhooks: next });
                        }}
                        class={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                          selectedEvents.length === 0
                            ? "bg-primary-soft text-primary border border-primary/30"
                            : "bg-surface-container text-secondary"
                        }`}
                      >
                        {t.webhookAllEvents}
                      </button>
                      {WEBHOOK_EVENT_OPTIONS.map((evName) => {
                        const active = selectedEvents.includes(evName);
                        return (
                          <button
                            key={evName}
                            type="button"
                            onClick={() => toggleWebhookEvent(evName)}
                            class={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                              active
                                ? "bg-primary-soft text-primary border border-primary/30"
                                : "bg-surface-container text-secondary hover:text-on-surface"
                            }`}
                          >
                            {evName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 8. Updates & About */}
      <section id="sec-updates" class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
        <h2 class="font-serif text-2xl text-on-surface m-0">{t.settingsSecUpdates}</h2>
        <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-2 font-mono">
            <span class="text-on-surface">Herbarium v{currentVersion}</span>
            {updateStatus?.kind === "up_to_date" && (
              <span class="text-primary">· {t.upToDateLabel(currentVersion)}</span>
            )}
            {updateStatus?.kind === "available" && (
              <a
                href={updateStatus.url}
                onClick={(e) => {
                  e.preventDefault();
                  if (updateStatus.url) {
                    openExternalUrl(updateStatus.url);
                  }
                }}
                class="text-tertiary underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{t.updateAvailableLabel(updateStatus.latestTag ?? "")}</span>
                <span class="material-symbols-outlined text-[13px]">open_in_new</span>
              </a>
            )}
            {updateStatus?.kind === "offline" && (
              <span class="text-secondary">· {t.updatesOfflineLabel}</span>
            )}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-[11px]">
              {(
                [
                  { id: "stable", label: t.channelStable },
                  { id: "prerelease", label: t.channelPrerelease },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    if (ch.id === "prerelease" && updateChannel !== "prerelease") {
                      setConfirmingPrerelease(true);
                      return;
                    }
                    setConfirmingPrerelease(false);
                    setUpdateStatus(null);
                    setDraft({
                      ...draft,
                      desktop: { ...draft.desktop, update_channel: ch.id },
                    });
                  }}
                  class={`px-2.5 py-0.5 rounded cursor-pointer ${
                    updateChannel === ch.id
                      ? "bg-primary text-on-primary font-medium"
                      : "text-on-surface-variant"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdates()}
              class="px-3 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary disabled:opacity-50 cursor-pointer"
            >
              {checkingUpdate ? t.checkingUpdatesLabel : t.checkUpdatesLabel}
            </button>
          </div>
        </div>

        {confirmingPrerelease && (
          <div class="bg-tertiary-soft border border-tertiary-border rounded-lg p-3.5 flex flex-col gap-2.5 text-xs">
            <div class="flex items-start gap-2">
              <span class="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5">
                warning
              </span>
              <div class="flex flex-col gap-1">
                <div class="font-medium text-on-surface">{t.prereleaseConfirmTitle}</div>
                <p class="text-on-surface-variant leading-relaxed m-0">
                  {t.prereleaseConfirmBody}
                </p>
              </div>
            </div>
            <div class="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingPrerelease(false)}
                class="px-3 py-1 rounded-md bg-surface-container border border-hairline text-xs text-secondary hover:text-on-surface cursor-pointer"
              >
                {t.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingPrerelease(false);
                  setUpdateStatus(null);
                  setDraft({
                    ...draft,
                    desktop: { ...draft.desktop, update_channel: "prerelease" },
                  });
                }}
                class="px-3 py-1 rounded-md bg-tertiary text-white text-xs font-medium hover:opacity-90 cursor-pointer"
              >
                {t.prereleaseConfirmAction}
              </button>
            </div>
          </div>
        )}
      </section>

      <div class="sticky bottom-4 bg-surface-low border border-hairline rounded-xl px-5 py-3 flex items-center justify-between shadow-lg">
        <span class="font-mono text-xs text-secondary">
          {savedFlag ? `✓ ${t.saved}` : ".herbarium/config.yaml"}
        </span>
        <button
          type="submit"
          disabled={saving}
          class="px-4 py-2 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {t.saveChanges}
        </button>
      </div>
    </form>
  );
}
