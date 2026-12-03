import { useEffect, useState } from "preact/hooks";
import { IPluginRecord, IPluginRunResult } from "../models";
import { ITranslations } from "../i18n";
import {
  deletePlugin,
  runPlugin,
  savePluginYAML,
  setPluginEnabled,
} from "../services/api";

type TPluginsViewProps = {
  t: ITranslations;
  plugins: IPluginRecord[];
  onRefreshPlugins: () => Promise<void>;
};

const GENERIC_PROJECT_TEMPLATE = `id: my-project-plugin
name: "My Project Plugin"
description: "Run a local CLI command on the active project"
enabled: false
scope: project
command: ""
args:
  - "{{project_path}}"
timeout_seconds: 60
output: markdown
`;

const GENERIC_GARDEN_TEMPLATE = `id: my-garden-plugin
name: "My Garden Plugin"
description: "Run a local CLI command on the active garden"
enabled: false
scope: garden
command: ""
args:
  - "{{garden_dir}}"
timeout_seconds: 60
output: text
`;

/**
 * Dedicated Local Plugins workspace mirroring Settings' quick-jump submenu.
 * Selecting a plugin displays a live YAML hot-editor and an enable/disable toggle.
 *
 * @param props - Translations, installed plugin records, and reload callback.
 * @returns Local plugins workspace element.
 */
export function PluginsView({ t, plugins, onRefreshPlugins }: TPluginsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(() => plugins[0]?.id ?? "");
  const [yamlDraft, setYamlDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [newPluginId, setNewPluginId] = useState("");
  const [newPluginYaml, setNewPluginYaml] = useState(GENERIC_PROJECT_TEMPLATE);
  const [confirmRun, setConfirmRun] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<IPluginRunResult | null>(null);

  const selected = plugins.find((p) => p.id === selectedId) ?? plugins[0] ?? null;

  useEffect(() => {
    if (selected) {
      if (selected.id !== selectedId) {
        setSelectedId(selected.id);
      }
      setYamlDraft(selected.raw_yaml);
      setErrorMsg(null);
      setConfirmDelete(false);
      setConfirmRun(false);
      setRunResult(null);
    }
  }, [selected?.id, selected?.hash]);

  useEffect(() => {
    if (!selected) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSaveYaml();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected?.id, yamlDraft]);

  async function handleSaveYaml() {
    if (!selected || saving) {
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await savePluginYAML(selected.id, yamlDraft);
      await onRefreshPlugins();
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save plugin.yaml");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEnabled() {
    if (!selected) {
      return;
    }
    setErrorMsg(null);
    try {
      await setPluginEnabled(selected.id, !selected.enabled);
      await onRefreshPlugins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to toggle plugin");
    }
  }

  async function handleDelete() {
    if (!selected) {
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setErrorMsg(null);
    try {
      await deletePlugin(selected.id);
      setConfirmDelete(false);
      await onRefreshPlugins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete plugin");
    }
  }

  async function handleCreatePlugin(e: Event) {
    e.preventDefault();
    const id = newPluginId.trim().toLowerCase();
    if (!id || !newPluginYaml.trim()) {
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const normalizedYaml = newPluginYaml.replace(/^id:\s*.+$/m, `id: ${id}`);
      await savePluginYAML(id, normalizedYaml);
      await onRefreshPlugins();
      setSelectedId(id);
      setShowNewPicker(false);
      setNewPluginId("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create plugin");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunGardenPlugin() {
    if (!selected || running) {
      return;
    }
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await runPlugin(selected.id, selected.hash);
      setRunResult(res);
      setConfirmRun(false);
      if (res.output_mode === "clipboard" && res.stdout) {
        await navigator.clipboard.writeText(res.stdout);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Plugin execution failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div class="max-w-4xl mx-auto px-6 py-7 flex flex-col gap-5">
      <header class="pb-4 border-b border-hairline flex flex-col gap-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
              {t.pluginsSection}
            </div>
            <h1 class="font-serif text-4xl font-normal text-on-surface m-0">{t.pluginsTitle}</h1>
            <p class="text-xs text-secondary mt-1 mb-0">{t.pluginsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowNewPicker((v) => !v);
              if (!newPluginId) {
                setNewPluginId("my-project-plugin");
                setNewPluginYaml(GENERIC_PROJECT_TEMPLATE);
              }
            }}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <span class="material-symbols-outlined text-[15px]">add</span>
            <span>{t.newPluginLabel}</span>
          </button>
        </div>

        {/* Submenu pills (mirroring Settings quick-jump bar) */}
        {plugins.length > 0 && (
          <nav class="flex flex-wrap gap-1.5 pt-1">
            {plugins.map((p) => {
              const active = selected?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setShowNewPicker(false);
                    setSelectedId(p.id);
                  }}
                  class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] transition-colors cursor-pointer ${
                    active
                      ? "bg-primary-soft border-primary/50 text-primary font-medium"
                      : "bg-surface-container border-hairline text-secondary hover:text-primary hover:border-primary/40"
                  }`}
                >
                  <span
                    class={`w-1.5 h-1.5 rounded-full ${
                      p.enabled ? "bg-primary" : "bg-secondary/40"
                    }`}
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {errorMsg && (
        <div class="px-4 py-2.5 rounded-lg bg-error-soft border border-error/30 text-error text-xs font-mono">
          {errorMsg}
        </div>
      )}

      {/* New Plugin starter panel */}
      {showNewPicker && (
        <form
          onSubmit={handleCreatePlugin}
          class="bg-surface-low border border-primary/40 rounded-xl p-5 flex flex-col gap-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-serif text-xl text-on-surface">{t.newPluginLabel}</span>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNewPluginId("my-project-plugin");
                  setNewPluginYaml(GENERIC_PROJECT_TEMPLATE);
                }}
                class="px-2.5 py-1 rounded bg-surface-container border border-hairline hover:border-primary font-mono text-[11px] text-on-surface cursor-pointer"
              >
                scope: project
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewPluginId("my-garden-plugin");
                  setNewPluginYaml(GENERIC_GARDEN_TEMPLATE);
                }}
                class="px-2.5 py-1 rounded bg-surface-container border border-hairline hover:border-primary font-mono text-[11px] text-on-surface cursor-pointer"
              >
                scope: garden
              </button>
            </div>
          </div>

          <input
            required
            value={newPluginId}
            onInput={(e) => setNewPluginId((e.currentTarget as HTMLInputElement).value)}
            placeholder="plugin-id (e.g. my-plugin)"
            class="bg-surface-lowest border border-hairline rounded-md px-3 py-1.5 font-mono text-xs text-on-surface"
          />
          <textarea
            required
            rows={11}
            value={newPluginYaml}
            onInput={(e) => setNewPluginYaml((e.currentTarget as HTMLTextAreaElement).value)}
            class="w-full bg-surface-lowest border border-hairline rounded-md p-3 font-mono text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewPicker(false)}
              class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-secondary cursor-pointer"
            >
              {t.cancelLabel}
            </button>
            <button
              type="submit"
              disabled={saving}
              class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium cursor-pointer"
            >
              {t.pluginSaveYamlLabel}
            </button>
          </div>
        </form>
      )}

      {!selected ? (
        <section class="bg-surface-low border border-hairline rounded-xl p-10 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-primary text-[34px]">extension</span>
          <p class="text-xs text-secondary m-0 max-w-md leading-relaxed">{t.pluginEmptyLabel}</p>
        </section>
      ) : (
        <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
          {/* Header with Enable/Disable toggle & Delete */}
          <div class="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="font-serif text-2xl text-on-surface m-0">{selected.name}</h2>
                <span class="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-surface-container border border-hairline text-secondary">
                  {selected.scope}
                </span>
              </div>
              {selected.description && (
                <p class="text-xs text-secondary mt-1 mb-0">{selected.description}</p>
              )}
              <div class="font-mono text-[10px] text-secondary mt-1">
                .herbarium/plugins/{selected.id}/plugin.yaml
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleEnabled()}
                class={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                  selected.enabled
                    ? "bg-primary-soft border-primary/40 text-primary"
                    : "bg-surface-container border-hairline text-secondary"
                }`}
              >
                <span class="material-symbols-outlined text-[15px]">
                  {selected.enabled ? "toggle_on" : "toggle_off"}
                </span>
                <span>{selected.enabled ? t.pluginEnabledLabel : t.pluginDisabledLabel}</span>
              </button>

              {selected.scope === "garden" && selected.enabled && (
                <button
                  type="button"
                  onClick={() => setConfirmRun(true)}
                  class="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-surface-container border border-hairline hover:border-primary text-xs text-on-surface cursor-pointer"
                >
                  <span class="material-symbols-outlined text-[15px] text-primary">play_arrow</span>
                  <span>{t.pluginRunNowLabel}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleDelete()}
                class={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer ${
                  confirmDelete
                    ? "bg-error-soft border-error/50 text-error font-medium"
                    : "bg-surface-container border-hairline text-secondary hover:text-error"
                }`}
              >
                <span class="material-symbols-outlined text-[14px]">delete</span>
                <span>{confirmDelete ? t.confirmDeleteLabel : t.deletePageLabel}</span>
              </button>
            </div>
          </div>

          {confirmRun && (
            <div class="bg-tertiary-soft border border-tertiary-border rounded-lg p-3.5 flex flex-col gap-2 text-xs">
              <div class="font-medium text-on-surface">{t.pluginConfirmRunTitle}</div>
              <p class="text-on-surface-variant m-0">{t.pluginConfirmRunBody}</p>
              <code class="font-mono text-[11px] bg-surface-lowest border border-hairline rounded px-2.5 py-1.5 text-on-surface">
                {selected.command} {(selected.args ?? []).join(" ")}
              </code>
              <div class="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRun(false)}
                  class="px-3 py-1 rounded bg-surface-container border border-hairline text-secondary cursor-pointer"
                >
                  {t.cancelLabel}
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => void handleRunGardenPlugin()}
                  class="px-3 py-1 rounded bg-tertiary text-white font-medium cursor-pointer"
                >
                  {running ? "..." : t.pluginConfirmRunAction}
                </button>
              </div>
            </div>
          )}

          {/* Live YAML hot-editor */}
          <div class="flex flex-col gap-2">
            <textarea
              rows={13}
              value={yamlDraft}
              onInput={(e) => setYamlDraft((e.currentTarget as HTMLTextAreaElement).value)}
              class="w-full bg-surface-lowest border border-hairline rounded-lg p-3.5 font-mono text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary"
            />
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] text-secondary">
                {savedFlag ? `✓ ${t.saved}` : `sha256: ${selected.hash.slice(0, 12)} · Ctrl+S`}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveYaml()}
                class="px-3.5 py-1.5 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {t.pluginSaveYamlLabel}
              </button>
            </div>
          </div>

          {runResult && (
            <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 flex flex-col gap-2 text-xs">
              <div class="flex items-center justify-between font-mono text-[11px]">
                <span class={runResult.exit_code === 0 ? "text-primary" : "text-error"}>
                  exit {runResult.exit_code} · {runResult.duration_ms}ms
                </span>
                {runResult.output_mode === "clipboard" && (
                  <span class="text-primary">✓ {t.pluginCopiedClipboardLabel}</span>
                )}
              </div>
              {runResult.stdout && (
                <pre class="m-0 max-h-64 overflow-auto font-mono text-[11px] text-on-surface whitespace-pre-wrap">
                  {runResult.stdout}
                </pre>
              )}
              {runResult.stderr && (
                <pre class="m-0 max-h-40 overflow-auto font-mono text-[11px] text-error whitespace-pre-wrap">
                  {runResult.stderr}
                </pre>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
