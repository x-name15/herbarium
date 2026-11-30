import { useState } from "preact/hooks";
import { EUILanguage, EUITheme } from "../models";
import { ITranslations } from "../i18n";
import { isWailsDesktop, selectGardenDirectory } from "../services/api";

type TOnboardingViewProps = {
  t: ITranslations;
  language: EUILanguage;
  theme: EUITheme;
  mcpUrl: string;
  onChangeLanguage: (lang: EUILanguage) => void;
  onChangeTheme: (theme: EUITheme) => void;
  onOpenGarden: (gardenDir: string) => Promise<void>;
};

/**
 * First-run onboarding screen modeled on primera_apertura_onboarding_herbarium_v0.1.0.
 *
 * @param props - Language, theme, MCP endpoint, and garden initialization callback.
 * @returns Onboarding screen element.
 */
export function OnboardingView({
  t,
  language,
  theme,
  mcpUrl,
  onChangeLanguage,
  onChangeTheme,
  onOpenGarden,
}: TOnboardingViewProps) {
  const [gardenPath, setGardenPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const wails = isWailsDesktop();

  async function handleBrowse() {
    const picked = await selectGardenDirectory();
    if (picked) {
      setGardenPath(picked);
    }
  }

  async function handleStart(e: Event) {
    e.preventDefault();
    if (!gardenPath.trim()) {
      return;
    }
    setBusy(true);
    try {
      await onOpenGarden(gardenPath.trim());
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyMcp() {
    await navigator.clipboard.writeText(mcpUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div class="max-w-4xl mx-auto px-6 py-10 flex flex-col gap-6">
      <section class="bg-surface-low border border-hairline rounded-xl p-8">
        <div class="font-mono text-[11px] uppercase tracking-wider text-primary flex items-center gap-2 mb-2">
          <span class="w-2 h-2 rounded-full bg-primary" />
          <span>Botanical Archive Initialization · v0.1.0</span>
        </div>
        <h1 class="font-serif text-4xl font-normal text-on-surface m-0">
          {t.onboardingWelcome}
        </h1>
        <p class="text-sm text-on-surface-variant mt-2 max-w-2xl leading-relaxed">
          {t.onboardingSubtitle}
        </p>
        <div class="flex flex-wrap gap-2 mt-4 font-mono text-[11px]">
          <span class="px-2 py-1 rounded bg-surface-container text-on-surface-variant border border-hairline">
            Markdown + YAML
          </span>
          <span class="px-2 py-1 rounded bg-surface-container text-on-surface-variant border border-hairline">
            SQLite FTS5 + state.db
          </span>
          <span class="px-2 py-1 rounded bg-tertiary-soft text-tertiary border border-tertiary-border">
            100% Local-First
          </span>
        </div>
      </section>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form
          onSubmit={handleStart}
          class="bg-surface-low border border-hairline rounded-xl p-6 flex flex-col justify-between gap-4"
        >
          <div>
            <div class="flex items-center justify-between mb-2">
              <span class="material-symbols-outlined text-primary text-[22px]">yard</span>
              <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-primary-soft text-primary">
                v0.1
              </span>
            </div>
            <h2 class="font-serif text-2xl text-on-surface m-0">{t.createNewGarden}</h2>
            <p class="text-xs text-on-surface-variant mt-2 leading-relaxed">
              Creates canonical folders, <code>vocabulary/relations.yaml</code>, and local SQLite databases inside <code>.herbarium/</code>.
            </p>
          </div>

          <div class="flex flex-col gap-3">
            <div class="flex gap-2">
              <input
                class="flex-1 bg-surface-lowest border border-hairline rounded-md px-3 py-2 font-mono text-xs text-on-surface focus:outline-none focus:border-primary"
                placeholder="C:\Users\you\herbarium-garden"
                value={gardenPath}
                onInput={(e) => setGardenPath((e.currentTarget as HTMLInputElement).value)}
              />
              {wails && (
                <button
                  type="button"
                  onClick={handleBrowse}
                  class="px-3 py-2 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:bg-surface-high cursor-pointer"
                >
                  Browse
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || !gardenPath.trim()}
              class="w-full py-2 px-4 rounded-md bg-primary text-on-primary font-medium text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {t.initializeGarden}
            </button>
          </div>
        </form>

        <div class="bg-surface-low border border-hairline rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <span class="material-symbols-outlined text-tertiary text-[22px]">folder_open</span>
            <h2 class="font-serif text-2xl text-on-surface mt-2 mb-1">{t.openExistingGarden}</h2>
            <p class="text-xs text-on-surface-variant leading-relaxed">
              Link an existing local or Git-cloned garden folder. Herbarium automatically rebuilds <code>index.db</code> from your Markdown files.
            </p>
          </div>

          <div class="bg-surface-lowest border border-hairline rounded-lg p-3 font-mono text-[11px] text-on-surface-variant space-y-1">
            <div>✓ .herbarium/config.yaml</div>
            <div>✓ vocabulary/relations.yaml</div>
            <div>✓ projects/ · technologies/ · concepts/</div>
          </div>

          <button
            type="button"
            onClick={handleBrowse}
            disabled={!wails}
            class="w-full py-2 px-4 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:bg-surface-high disabled:opacity-50 cursor-pointer"
          >
            {t.selectFolder}
          </button>
        </div>
      </div>

      <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 class="font-serif text-lg text-on-surface m-0">Preferences</h3>
          <p class="text-xs text-on-surface-variant m-0">
            Change language and color scheme anytime in Settings.
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onChangeLanguage(EUILanguage.Spanish)}
              class={`px-2.5 py-1 rounded cursor-pointer ${
                language === EUILanguage.Spanish
                  ? "bg-surface-lowest text-primary font-medium"
                  : "text-on-surface-variant"
              }`}
            >
              Español
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage(EUILanguage.English)}
              class={`px-2.5 py-1 rounded cursor-pointer ${
                language === EUILanguage.English
                  ? "bg-surface-lowest text-primary font-medium"
                  : "text-on-surface-variant"
              }`}
            >
              English
            </button>
          </div>

          <div class="inline-flex rounded-md border border-hairline bg-surface-container p-0.5 text-xs">
            {[EUITheme.System, EUITheme.Light, EUITheme.Dark].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeTheme(opt)}
                class={`px-2.5 py-1 rounded capitalize cursor-pointer ${
                  theme === opt
                    ? "bg-surface-lowest text-primary font-medium"
                    : "text-on-surface-variant"
                }`}
              >
                {opt === EUITheme.System
                  ? t.systemMode
                  : opt === EUITheme.Light
                    ? t.lightMode
                    : t.darkMode}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section class="bg-surface-low border border-hairline rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 class="font-serif text-lg text-on-surface m-0">Model Context Protocol (MCP)</h3>
          <p class="font-mono text-xs text-tertiary mt-1 mb-0">{mcpUrl}</p>
        </div>
        <button
          type="button"
          onClick={handleCopyMcp}
          class="px-3 py-1.5 rounded-md bg-surface-container border border-hairline text-xs text-on-surface hover:border-primary cursor-pointer"
        >
          {copied ? t.copied : t.copyMcpUrl}
        </button>
      </section>
    </div>
  );
}
