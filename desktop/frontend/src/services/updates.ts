export type TUpdateChannel = "stable" | "prerelease";

export type TUpdateCheckResult = {
  kind: "up_to_date" | "available" | "offline";
  latestTag?: string;
  url?: string;
};

/**
 * Checks GitHub Releases for a newer Herbarium version on the configured update channel.
 * Fails silently with `kind: "offline"` when offline or if GitHub cannot be reached within 4.5s.
 *
 * @param currentVersion - Currently running Herbarium version string.
 * @param channel - Configured update channel (`stable` or `prerelease`).
 * @returns Structured update check status.
 */
export async function checkForUpdates(
  currentVersion: string,
  channel: TUpdateChannel
): Promise<TUpdateCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const endpoint =
      channel === "prerelease"
        ? "https://api.github.com/repos/x-name15/herbarium/releases?per_page=1"
        : "https://api.github.com/repos/x-name15/herbarium/releases/latest";
    const resp = await fetch(endpoint, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { kind: "offline" };
    }
    const raw = await resp.json();
    const release = Array.isArray(raw)
      ? ((raw[0] ?? {}) as { tag_name?: string; html_url?: string })
      : (raw as { tag_name?: string; html_url?: string });
    const latestTag = (release.tag_name ?? "").trim();
    const latestClean = latestTag.replace(/^v/i, "");
    const currentClean = currentVersion.replace(/^v/i, "");
    const fallbackUrl =
      channel === "prerelease"
        ? "https://github.com/x-name15/herbarium/releases"
        : "https://github.com/x-name15/herbarium/releases/latest";

    if (latestClean && latestClean !== currentClean && currentClean !== "dev") {
      return {
        kind: "available",
        latestTag,
        url: release.html_url ?? fallbackUrl,
      };
    }
    return { kind: "up_to_date", latestTag: latestTag || `v${currentClean}` };
  } catch {
    return { kind: "offline" };
  } finally {
    clearTimeout(timer);
  }
}
