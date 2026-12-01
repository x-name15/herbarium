import { useEffect, useId, useState } from "preact/hooks";
import mermaid from "mermaid";

type TDiagramBlockProps = {
  lang: "mermaid" | "plantuml";
  code: string;
  mermaidEnabled: boolean;
  plantUmlUrl?: string;
  resolvedTheme: "light" | "dark";
};

const PLANTUML_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

function encode6bit(b: number): string {
  return PLANTUML_ALPHABET[b & 0x3f] ?? "?";
}

function encodePlantUmlBytes(data: Uint8Array): string {
  let out = "";
  for (let i = 0; i < data.length; i += 3) {
    const b1 = data[i] ?? 0;
    const b2 = i + 1 < data.length ? data[i + 1] : 0;
    const b3 = i + 2 < data.length ? data[i + 2] : 0;
    const c1 = b1 >> 2;
    const c2 = ((b1 & 0x3) << 4) | (b2 >> 4);
    const c3 = ((b2 & 0xf) << 2) | (b3 >> 6);
    const c4 = b3 & 0x3f;
    out += encode6bit(c1) + encode6bit(c2) + encode6bit(c3) + encode6bit(c4);
  }
  return out;
}

async function encodePlantUml(source: string): Promise<string> {
  const bytes = new TextEncoder().encode(source);
  if (typeof CompressionStream === "undefined") {
    return "";
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return encodePlantUmlBytes(compressed);
}

/**
 * Renders local offline Mermaid diagrams and optional local PlantUML server diagrams
 * with a Diagram/Source toggle, copy button, and zoom lightbox.
 *
 * @param props - Diagram language, source text, renderer settings, and active color theme.
 * @returns Rendered diagram card or graceful raw-source fallback.
 */
export function DiagramBlock({
  lang,
  code,
  mermaidEnabled,
  plantUmlUrl,
  resolvedTheme,
}: TDiagramBlockProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [plantImgUrl, setPlantImgUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const canRender =
    (lang === "mermaid" && mermaidEnabled) ||
    (lang === "plantuml" && Boolean(plantUmlUrl?.trim()));

  useEffect(() => {
    let cancelled = false;
    setRenderError(null);
    setSvgMarkup(null);
    setPlantImgUrl(null);

    if (!canRender) {
      return;
    }

    if (lang === "mermaid") {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: resolvedTheme === "dark" ? "dark" : "neutral",
        fontFamily: "Inter, system-ui, sans-serif",
        themeVariables:
          resolvedTheme === "dark"
            ? {
                primaryColor: "#26362B",
                primaryTextColor: "#F2F4F0",
                primaryBorderColor: "#7FA886",
                lineColor: "#7FA886",
                secondaryColor: "#1B221D",
                tertiaryColor: "#141916",
              }
            : {
                primaryColor: "#EBF2EC",
                primaryTextColor: "#1D261F",
                primaryBorderColor: "#2D5A3D",
                lineColor: "#2D5A3D",
                secondaryColor: "#F6F4EF",
                tertiaryColor: "#FFFFFF",
              },
      });

      const renderId = `herbarium-mmd-${uid}-${Date.now()}`;
      mermaid
        .render(renderId, code)
        .then(({ svg }) => {
          if (!cancelled) {
            setSvgMarkup(svg);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setRenderError(err instanceof Error ? err.message : "Mermaid syntax error");
          }
        });
    } else if (lang === "plantuml" && plantUmlUrl?.trim()) {
      const base = plantUmlUrl.trim().replace(/\/+$/, "");
      encodePlantUml(code)
        .then((encoded) => {
          if (!cancelled && encoded) {
            setPlantImgUrl(`${base}/svg/${encoded}`);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRenderError("PlantUML encoding failed");
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [lang, code, canRender, plantUmlUrl, resolvedTheme, uid]);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  function handleDownloadSvg() {
    if (!svgMarkup) {
      return;
    }
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `herbarium-${lang}-diagram.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div class="my-3 bg-surface-lowest border border-hairline rounded-lg overflow-hidden">
      <div class="flex items-center justify-between gap-2 px-3 py-1.5 bg-surface-container border-b border-hairline">
        <span class="font-mono text-[10px] uppercase tracking-wider text-primary font-medium">
          {lang}
        </span>
        <div class="flex items-center gap-1.5">
          {canRender && (
            <button
              type="button"
              onClick={() => setShowSource((v) => !v)}
              class="px-2 py-0.5 rounded text-[11px] font-mono bg-surface-low border border-hairline text-on-surface-variant hover:border-primary cursor-pointer"
            >
              {showSource ? "Diagram" : "Source"}
            </button>
          )}
          {canRender && !showSource && svgMarkup && (
            <button
              type="button"
              onClick={handleDownloadSvg}
              title="Download SVG"
              class="p-0.5 rounded text-secondary hover:text-primary cursor-pointer bg-transparent border-0"
            >
              <span class="material-symbols-outlined text-[15px]">download</span>
            </button>
          )}
          {canRender && !showSource && (svgMarkup || plantImgUrl) && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title="Zoom"
              class="p-0.5 rounded text-secondary hover:text-primary cursor-pointer bg-transparent border-0"
            >
              <span class="material-symbols-outlined text-[15px]">open_in_full</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy"
            class="p-0.5 rounded text-secondary hover:text-primary cursor-pointer bg-transparent border-0"
          >
            <span class="material-symbols-outlined text-[15px]">
              {copied ? "check" : "content_copy"}
            </span>
          </button>
        </div>
      </div>

      {!canRender || showSource || renderError ? (
        <div class="p-3.5">
          {renderError && (
            <div class="mb-2 px-2.5 py-1.5 rounded bg-error-soft border border-error/30 text-error font-mono text-[11px]">
              {renderError}
            </div>
          )}
          <pre class="overflow-x-auto font-mono text-xs text-on-surface m-0">
            <code>{code}</code>
          </pre>
        </div>
      ) : lang === "mermaid" && svgMarkup ? (
        <div
          class="p-4 overflow-x-auto flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          // Mermaid runs with securityLevel: "strict" locally offline.
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : lang === "plantuml" && plantImgUrl ? (
        <div class="p-4 overflow-x-auto flex justify-center">
          <img
            src={plantImgUrl}
            alt="PlantUML diagram"
            class="max-w-full h-auto"
            onError={() => setRenderError("Unable to reach local PlantUML renderer")}
          />
        </div>
      ) : (
        <div class="p-4 font-mono text-xs text-secondary">Rendering {lang}...</div>
      )}

      {expanded && (svgMarkup || plantImgUrl) && (
        <div
          class="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6"
          onClick={() => setExpanded(false)}
        >
          <div
            class="bg-surface-low border border-hairline rounded-xl max-w-[92vw] max-h-[90vh] w-full overflow-auto p-6 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs uppercase text-primary">{lang}</span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                class="px-2.5 py-1 rounded-md bg-surface-container border border-hairline text-xs text-on-surface cursor-pointer"
              >
                ✕
              </button>
            </div>
            {svgMarkup ? (
              <div
                class="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              plantImgUrl && (
                <img src={plantImgUrl} alt="PlantUML diagram" class="max-w-full h-auto mx-auto" />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
