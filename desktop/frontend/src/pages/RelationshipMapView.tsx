import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { EPageType, IGraphEdge, IGraphNode, IGraphPayload, IPageSummary } from "../models";
import { ITranslations } from "../i18n";
import { fetchGraph } from "../services/api";
import { LevelBadge, TrustBadge } from "../components/Badges";

type TRelationshipMapViewProps = {
  t: ITranslations;
  projects: IPageSummary[];
  initialProjectSlug?: string;
  resolvedTheme: "light" | "dark";
  refreshSignal: number;
  onSelectSlug: (slug: string) => void;
};

type TPos = { x: number; y: number };

const CANVAS_W = 920;
const CANVAS_H = 580;

function computeLayout(
  nodes: IGraphNode[],
  edges: IGraphEdge[],
  centerProjectSlug: string
): Record<string, TPos> {
  const pos: Record<string, TPos> = {};
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;

  const byRing: Record<number, IGraphNode[]> = { 0: [], 1: [], 2: [], 3: [] };
  for (const n of nodes) {
    if (n.type === EPageType.Project) {
      byRing[0].push(n);
    } else if (n.type === EPageType.Technology) {
      byRing[1].push(n);
    } else if (n.type === EPageType.Concept) {
      byRing[2].push(n);
    } else {
      byRing[3].push(n);
    }
  }

  const radii = [110, 215, 275, 315];
  for (const ringIdx of [0, 1, 2, 3]) {
    const group = byRing[ringIdx];
    const r = group.length === 1 && ringIdx === 0 ? 0 : radii[ringIdx];
    group.forEach((node, idx) => {
      const angle =
        (2 * Math.PI * idx) / Math.max(group.length, 1) - Math.PI / 2 + ringIdx * 0.35;
      pos[node.slug] = {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      };
    });
  }

  // Deterministic force-directed relaxation with airy spacing and gentle center anchor for the active project.
  const vx: Record<string, number> = {};
  const vy: Record<string, number> = {};
  for (const n of nodes) {
    vx[n.slug] = 0;
    vy[n.slug] = 0;
  }

  const iterations = Math.min(150, 50 + nodes.length * 6);
  for (let step = 0; step < iterations; step++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i].slug;
      const pa = pos[a];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j].slug;
        const pb = pos[b];
        const dx = pa.x - pb.x;
        const dy = pa.y - pb.y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        const repulse = 19500 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        vx[a] += fx;
        vy[a] += fy;
        vx[b] -= fx;
        vy[b] -= fy;
        if (dist < 155) {
          const push = (155 - dist) * 0.14;
          vx[a] += (dx / dist) * push;
          vy[a] += (dy / dist) * push;
          vx[b] -= (dx / dist) * push;
          vy[b] -= (dy / dist) * push;
        }
      }
      const pull = a === centerProjectSlug ? 0.075 : 0.012;
      vx[a] += (cx - pa.x) * pull;
      vy[a] += (cy - pa.y) * pull;
    }

    for (const e of edges) {
      const ps = pos[e.source];
      const pt = pos[e.target];
      if (!ps || !pt) {
        continue;
      }
      const dx = pt.x - ps.x;
      const dy = pt.y - ps.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ideal = e.kind === "note_link" ? 215 : 205;
      const force = (dist - ideal) * 0.028;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      vx[e.source] += fx;
      vy[e.source] += fy;
      vx[e.target] -= fx;
      vy[e.target] -= fy;
    }

    for (const n of nodes) {
      const s = n.slug;
      vx[s] *= 0.8;
      vy[s] *= 0.8;
      pos[s].x = Math.max(84, Math.min(CANVAS_W - 84, pos[s].x + vx[s]));
      pos[s].y = Math.max(72, Math.min(CANVAS_H - 72, pos[s].y + vy[s]));
    }
  }

  return pos;
}

function truncateLabel(text: string, max = 22): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function computeFitViewport(pos: Record<string, TPos>): { zoom: number; pan: TPos } {
  const pts = Object.values(pos);
  if (pts.length === 0) {
    return { zoom: 1.35, pan: { x: 0, y: 0 } };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const padX = 110;
  const padY = 90;
  const spanX = Math.max(120, maxX - minX + padX * 2);
  const spanY = Math.max(120, maxY - minY + padY * 2);
  const fitZoom = Math.min(CANVAS_W / spanX, CANVAS_H / spanY);
  const clampedZoom = Number(Math.max(0.8, Math.min(1.45, fitZoom)).toFixed(2));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  return {
    zoom: clampedZoom,
    pan: {
      x: CANVAS_W / 2 - midX * clampedZoom,
      y: CANVAS_H / 2 - midY * clampedZoom,
    },
  };
}

/**
 * Project-scoped interactive SVG Relationship Map with canonical curved multi-edge separation,
 * study-status halo highlighting, node dragging, pan/zoom, and a live inspector panel.
 *
 * @param props - Localized translations, projects list, active theme, SSE refresh counter, and page navigation.
 * @returns Relationship map workspace view element.
 */
export function RelationshipMapView({
  t,
  projects,
  initialProjectSlug,
  resolvedTheme,
  refreshSignal,
  onSelectSlug,
}: TRelationshipMapViewProps) {
  const [projectFilter, setProjectFilter] = useState<string>(
    () => initialProjectSlug || projects[0]?.slug || ""
  );
  const [includeNotes, setIncludeNotes] = useState(false);
  const [showUsageEdges, setShowUsageEdges] = useState(true);
  const [highlightStudy, setHighlightStudy] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [graph, setGraph] = useState<IGraphPayload>({ nodes: [], edges: [] });
  const [positions, setPositions] = useState<Record<string, TPos>>({});
  const [loading, setLoading] = useState(false);

  const [selectedNodeSlug, setSelectedNodeSlug] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredNodeSlug, setHoveredNodeSlug] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1.35);
  const [pan, setPan] = useState<TPos>({ x: 0, y: 0 });
  const draggingNodeRef = useRef<string | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (initialProjectSlug && projects.some((p) => p.slug === initialProjectSlug)) {
      setProjectFilter(initialProjectSlug);
    }
  }, [initialProjectSlug, projects]);

  // Always keep a valid project selected whenever projects are available.
  useEffect(() => {
    if (projects.length === 0) {
      if (projectFilter !== "") {
        setProjectFilter("");
      }
      return;
    }
    if (!projectFilter || !projects.some((p) => p.slug === projectFilter)) {
      setProjectFilter(projects[0].slug);
    }
  }, [projects, projectFilter]);

  useEffect(() => {
    if (!projectFilter) {
      setGraph({ nodes: [], edges: [] });
      setPositions({});
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchGraph(projectFilter, includeNotes)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        setGraph(payload);
        const nextPositions = computeLayout(payload.nodes, payload.edges, projectFilter);
        setPositions(nextPositions);
        const fitted = computeFitViewport(nextPositions);
        setZoom(fitted.zoom);
        setPan(fitted.pan);
        setSelectedNodeSlug((prev) =>
          prev && payload.nodes.some((n) => n.slug === prev) ? prev : null
        );
        setSelectedEdgeId((prev) =>
          prev && payload.edges.some((e) => e.id === prev) ? prev : null
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectFilter, includeNotes, refreshSignal]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, IGraphNode>();
    for (const n of graph.nodes) {
      map.set(n.slug, n);
    }
    return map;
  }, [graph.nodes]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return new Set<string>();
    }
    const set = new Set<string>();
    for (const n of graph.nodes) {
      if (n.title.toLowerCase().includes(q) || n.slug.toLowerCase().includes(q)) {
        set.add(n.slug);
      }
    }
    return set;
  }, [graph.nodes, searchQuery]);

  const visibleEdges = useMemo(
    () => (showUsageEdges ? graph.edges : graph.edges.filter((e) => e.kind !== "usage")),
    [graph.edges, showUsageEdges]
  );

  const focusSlug = hoveredNodeSlug ?? selectedNodeSlug;
  const connectedToFocus = useMemo(() => {
    if (!focusSlug) {
      return null;
    }
    const set = new Set<string>([focusSlug]);
    for (const e of visibleEdges) {
      if (e.source === focusSlug) {
        set.add(e.target);
      } else if (e.target === focusSlug) {
        set.add(e.source);
      }
    }
    return set;
  }, [focusSlug, visibleEdges]);

  // Group edges between identical unordered node pairs so parallel/bidirectional edges curve strictly apart.
  const edgeCurveOffsets = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const e of visibleEdges) {
      const key = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
      const list = groups.get(key) ?? [];
      list.push(e.id);
      groups.set(key, list);
    }
    const offsets = new Map<string, number>();
    for (const ids of groups.values()) {
      const count = ids.length;
      ids.forEach((id, idx) => {
        if (count === 1) {
          offsets.set(id, 0);
        } else {
          const spread = (idx - (count - 1) / 2) * 68;
          offsets.set(id, spread);
        }
      });
    }
    return offsets;
  }, [visibleEdges]);

  const selectedNode = selectedNodeSlug ? nodeMap.get(selectedNodeSlug) ?? null : null;
  const selectedEdge = selectedEdgeId
    ? visibleEdges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const selectedNodeEdges = useMemo(() => {
    if (!selectedNode) {
      return [];
    }
    return visibleEdges.filter(
      (e) => e.source === selectedNode.slug || e.target === selectedNode.slug
    );
  }, [selectedNode, visibleEdges]);

  function handleExportSvg() {
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(CANVAS_W));
    clone.setAttribute("height", String(CANVAS_H));
    const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bgRect.setAttribute("width", String(CANVAS_W));
    bgRect.setAttribute("height", String(CANVAS_H));
    bgRect.setAttribute("fill", resolvedTheme === "dark" ? "#0E110F" : "#FAF8F4");
    clone.insertBefore(bgRect, clone.firstChild);
    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectFilter || "herbarium"}-map.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function clientToSvg(clientX: number, clientY: number): TPos {
    const svg = svgRef.current;
    if (!svg) {
      return { x: 0, y: 0 };
    }
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const sy = ((clientY - rect.top) / rect.height) * CANVAS_H;
    return {
      x: (sx - pan.x) / zoom,
      y: (sy - pan.y) / zoom,
    };
  }

  function handlePointerMove(e: PointerEvent) {
    if (draggingNodeRef.current) {
      const slug = draggingNodeRef.current;
      const pt = clientToSvg(e.clientX, e.clientY);
      setPositions((prev) => ({
        ...prev,
        [slug]: { x: pt.x, y: pt.y },
      }));
      return;
    }
    if (panningRef.current) {
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      setPan({
        x: panningRef.current.origX + dx,
        y: panningRef.current.origY + dy,
      });
    }
  }

  function handlePointerUp() {
    draggingNodeRef.current = null;
    panningRef.current = null;
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    setZoom((z) => Math.max(0.45, Math.min(2.4, Number((z * factor).toFixed(2)))));
  }

  const palette =
    resolvedTheme === "dark"
      ? {
          dotGrid: "#232925",
          projectFill: "#1E3325",
          projectStroke: "#83B38B",
          techFill: "#18252E",
          techStroke: "#78AED3",
          conceptFill: "#2C2419",
          conceptStroke: "#D9A86C",
          noteFill: "#222026",
          noteStroke: "#A7A0B3",
          studyHalo: "#E3A15B",
          edgeRelation: "#83B38B",
          edgeUsage: "#7FA6C4",
          edgeNote: "#858F87",
          labelBg: "#131715",
          labelBorder: "#2A332D",
          textPrimary: "#F0F3EE",
          textSecondary: "#A5B3A8",
        }
      : {
          dotGrid: "#DEDBD2",
          projectFill: "#E3EFE6",
          projectStroke: "#2D5A3D",
          techFill: "#E5EEF5",
          techStroke: "#2E6285",
          conceptFill: "#F5ECDC",
          conceptStroke: "#9A6728",
          noteFill: "#EFECEF",
          noteStroke: "#6B6475",
          studyHalo: "#C26D27",
          edgeRelation: "#2D5A3D",
          edgeUsage: "#3B6E8C",
          edgeNote: "#8A8F8B",
          labelBg: "#FAF8F4",
          labelBorder: "#D9D5CA",
          textPrimary: "#1D261F",
          textSecondary: "#556158",
        };

  function nodeColors(type: EPageType) {
    if (type === EPageType.Project) {
      return { fill: palette.projectFill, stroke: palette.projectStroke, r: 26 };
    }
    if (type === EPageType.Technology) {
      return { fill: palette.techFill, stroke: palette.techStroke, r: 21 };
    }
    if (type === EPageType.Concept) {
      return { fill: palette.conceptFill, stroke: palette.conceptStroke, r: 19 };
    }
    return { fill: palette.noteFill, stroke: palette.noteStroke, r: 16 };
  }

  return (
    <div class="max-w-7xl mx-auto px-6 py-6 flex flex-col gap-4">
      <header class="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-hairline">
        <div>
          <div class="font-mono text-[11px] uppercase tracking-wider text-tertiary mb-1">
            {t.curationSection}
          </div>
          <h1 class="font-serif text-4xl font-normal text-on-surface m-0">
            {t.relationshipMap}
          </h1>
          <p class="text-xs text-secondary mt-1 mb-0">{t.graphSubtitle}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2 font-mono text-xs text-secondary">
          <span class="px-2.5 py-1 rounded-md bg-surface-container border border-hairline">
            {t.graphNodesEdgesCount(graph.nodes.length, visibleEdges.length)}
          </span>
        </div>
      </header>

      {projects.length === 0 ? (
        <section class="bg-surface-low border border-hairline rounded-xl p-10 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-primary text-[36px]">account_tree</span>
          <p class="text-sm text-secondary m-0 max-w-md">{t.graphNoProjects}</p>
        </section>
      ) : (
        <>
          {/* Graph Controls */}
          <section class="bg-surface-low border border-hairline rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <label class="inline-flex items-center gap-2 bg-surface-lowest border border-hairline rounded-lg px-2.5 py-1 text-xs">
                <span class="material-symbols-outlined text-[15px] text-primary">folder_open</span>
                <span class="font-mono text-[10px] uppercase tracking-wider text-secondary">
                  {t.graphProjectSelectorLabel}
                </span>
                <select
                  value={projectFilter}
                  onChange={(e) => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                    setProjectFilter((e.currentTarget as HTMLSelectElement).value);
                  }}
                  class="bg-transparent border-0 font-mono text-xs text-on-surface focus:outline-none cursor-pointer pr-1"
                >
                  {projects.map((p) => (
                    <option key={p.slug} value={p.slug} class="bg-surface text-on-surface">
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setHighlightStudy((v) => !v)}
                class={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  highlightStudy
                    ? "bg-tertiary-soft border-tertiary-border text-tertiary font-medium"
                    : "bg-surface-lowest border-hairline text-secondary hover:text-on-surface"
                }`}
              >
                <span class="material-symbols-outlined text-[15px]">school</span>
                <span>{t.graphHighlightStudy}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUsageEdges((v) => !v)}
                class={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  showUsageEdges
                    ? "bg-primary-soft border-primary/40 text-primary font-medium"
                    : "bg-surface-lowest border-hairline text-secondary hover:text-on-surface"
                }`}
              >
                <span class="material-symbols-outlined text-[15px]">link</span>
                <span>{t.graphShowUsageEdges}</span>
              </button>

              <button
                type="button"
                onClick={() => setIncludeNotes((v) => !v)}
                class={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  includeNotes
                    ? "bg-primary-soft border-primary/40 text-primary font-medium"
                    : "bg-surface-lowest border-hairline text-secondary hover:text-on-surface"
                }`}
              >
                <span class="material-symbols-outlined text-[15px]">sticky_note_2</span>
                <span>{t.graphShowNotes}</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <div class="relative">
                <span class="material-symbols-outlined text-[15px] text-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onInput={(e) => setSearchQuery((e.currentTarget as HTMLInputElement).value)}
                  placeholder={t.graphSearchNode}
                  class="bg-surface-lowest border border-hairline rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary w-44"
                />
              </div>

              <button
                type="button"
                onClick={handleExportSvg}
                disabled={graph.nodes.length === 0}
                title={t.graphExportSvgLabel}
                class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface-container text-[11px] font-mono text-secondary hover:text-primary disabled:opacity-40 cursor-pointer"
              >
                <span class="material-symbols-outlined text-[14px]">download</span>
                <span>SVG</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextPositions = computeLayout(graph.nodes, graph.edges, projectFilter);
                  setPositions(nextPositions);
                  const fitted = computeFitViewport(nextPositions);
                  setZoom(fitted.zoom);
                  setPan(fitted.pan);
                }}
                title={t.graphRelayoutLabel}
                class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface-container text-[11px] font-mono text-secondary hover:text-primary cursor-pointer"
              >
                <span class="material-symbols-outlined text-[14px]">auto_fix_high</span>
                <span>{t.graphRelayoutLabel}</span>
              </button>

              <div class="inline-flex items-center rounded-lg border border-hairline bg-surface-container overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.45, Number((z * 0.85).toFixed(2))))}
                  class="px-2 py-1.5 text-xs font-mono text-on-surface hover:bg-surface-high cursor-pointer"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fitted = computeFitViewport(positions);
                    setZoom(fitted.zoom);
                    setPan(fitted.pan);
                  }}
                  class="px-2.5 py-1.5 text-[11px] font-mono text-secondary hover:text-primary border-x border-hairline cursor-pointer"
                >
                  {Math.round(zoom * 100)}% · {t.graphFitView}
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z * 1.15).toFixed(2))))}
                  class="px-2 py-1.5 text-xs font-mono text-on-surface hover:bg-surface-high cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </section>

          {/* Main Split: SVG Canvas + Inspector */}
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div class="lg:col-span-8 bg-surface-lowest border border-hairline rounded-xl overflow-hidden relative min-h-[540px] flex flex-col">
              {loading ? (
                <div class="flex-1 flex items-center justify-center font-mono text-xs text-secondary">
                  ...
                </div>
              ) : graph.nodes.length === 0 ? (
                <div class="flex-1 flex items-center justify-center text-sm text-secondary p-8 text-center">
                  {t.graphEmpty}
                </div>
              ) : (
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                  class="w-full h-[550px] cursor-grab active:cursor-grabbing select-none"
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  onWheel={handleWheel}
                  onPointerDown={(e) => {
                    const tag = (e.target as Element)?.tagName?.toLowerCase();
                    if (e.target === svgRef.current || tag === "rect" && (e.target as Element).getAttribute("data-canvas-bg") === "1") {
                      setSelectedNodeSlug(null);
                      setSelectedEdgeId(null);
                      panningRef.current = {
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: pan.x,
                        origY: pan.y,
                      };
                    }
                  }}
                >
                  <defs>
                    <pattern
                      id="graph-dot-grid"
                      width="24"
                      height="24"
                      patternUnits="userSpaceOnUse"
                    >
                      <circle cx="1.5" cy="1.5" r="1" fill={palette.dotGrid} />
                    </pattern>
                    <marker
                      id="arrow-relation"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.edgeRelation} />
                    </marker>
                    <marker
                      id="arrow-usage"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.edgeUsage} />
                    </marker>
                    <marker
                      id="arrow-note"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.edgeNote} />
                    </marker>
                  </defs>

                  <rect
                    data-canvas-bg="1"
                    x={0}
                    y={0}
                    width={CANVAS_W}
                    height={CANVAS_H}
                    fill="url(#graph-dot-grid)"
                  />

                  <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    {/* Edges */}
                    {visibleEdges.map((edge) => {
                      const ps = positions[edge.source];
                      const pt = positions[edge.target];
                      if (!ps || !pt) {
                        return null;
                      }
                      const dx = pt.x - ps.x;
                      const dy = pt.y - ps.y;
                      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                      const targetNode = nodeMap.get(edge.target);
                      const targetR = targetNode ? nodeColors(targetNode.type).r + 7 : 26;
                      const sourceNode = nodeMap.get(edge.source);
                      const sourceR = sourceNode ? nodeColors(sourceNode.type).r + 3 : 22;

                      const ux = dx / dist;
                      const uy = dy / dist;
                      const sx = ps.x + ux * sourceR;
                      const sy = ps.y + uy * sourceR;
                      const tx = pt.x - ux * targetR;
                      const ty = pt.y - uy * targetR;

                      // Use a canonical normal vector so opposite-direction edges bend to opposite sides cleanly.
                      const offset = edgeCurveOffsets.get(edge.id) ?? 0;
                      const canonical = edge.source < edge.target;
                      const nx = canonical ? -uy : uy;
                      const ny = canonical ? ux : -ux;
                      const mx = (sx + tx) / 2 + nx * offset;
                      const my = (sy + ty) / 2 + ny * offset;

                      const dPath = `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`;
                      const labelX = 0.25 * sx + 0.5 * mx + 0.25 * tx;
                      const labelY = 0.25 * sy + 0.5 * my + 0.25 * ty;
                      const displayLabel = t.graphRelationLabel(edge.label);
                      const pillW = Math.max(38, displayLabel.length * 6.5 + 16);

                      const isSelected = selectedEdgeId === edge.id;
                      const dimmed =
                        connectedToFocus !== null &&
                        !(connectedToFocus.has(edge.source) && connectedToFocus.has(edge.target)) &&
                        !isSelected;

                      const stroke =
                        edge.kind === "relation"
                          ? palette.edgeRelation
                          : edge.kind === "usage"
                            ? palette.edgeUsage
                            : palette.edgeNote;
                      const marker =
                        edge.kind === "relation"
                          ? "url(#arrow-relation)"
                          : edge.kind === "usage"
                            ? "url(#arrow-usage)"
                            : "url(#arrow-note)";

                      return (
                        <g
                          key={edge.id}
                          style={{ opacity: dimmed ? 0.14 : 1, transition: "opacity 150ms" }}
                          class="cursor-pointer"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setSelectedNodeSlug(null);
                            setSelectedEdgeId(edge.id);
                          }}
                        >
                          <path d={dPath} fill="none" stroke="transparent" stroke-width="16" />
                          <path
                            d={dPath}
                            fill="none"
                            stroke={stroke}
                            stroke-width={isSelected ? 2.8 : edge.kind === "note_link" ? 1.3 : 1.8}
                            stroke-dasharray={
                              edge.kind === "usage"
                                ? "5 4"
                                : edge.kind === "note_link"
                                  ? "2 4"
                                  : undefined
                            }
                            marker-end={marker}
                          />
                          <rect
                            x={labelX - pillW / 2}
                            y={labelY - 10}
                            width={pillW}
                            height={20}
                            rx={6}
                            fill={palette.labelBg}
                            stroke={isSelected ? stroke : palette.labelBorder}
                            stroke-width={isSelected ? 1.4 : 0.9}
                          />
                          <text
                            x={labelX}
                            y={labelY + 3.5}
                            text-anchor="middle"
                            font-size="10"
                            font-family="JetBrains Mono, monospace"
                            fill={isSelected ? stroke : palette.textSecondary}
                          >
                            {displayLabel}
                          </text>
                        </g>
                      );
                    })}

                    {/* Nodes */}
                    {graph.nodes.map((node) => {
                      const p = positions[node.slug];
                      if (!p) {
                        return null;
                      }
                      const style = nodeColors(node.type);
                      const isSelected = selectedNodeSlug === node.slug;
                      const isSearchHit = searchMatches.size > 0 && searchMatches.has(node.slug);
                      const dimmed =
                        (connectedToFocus !== null && !connectedToFocus.has(node.slug)) ||
                        (searchMatches.size > 0 && !isSearchHit);

                      return (
                        <g
                          key={node.slug}
                          transform={`translate(${p.x}, ${p.y})`}
                          style={{ opacity: dimmed ? 0.2 : 1, transition: "opacity 150ms" }}
                          class="cursor-pointer"
                          onPointerDown={(ev) => {
                            ev.stopPropagation();
                            draggingNodeRef.current = node.slug;
                            setSelectedEdgeId(null);
                            setSelectedNodeSlug(node.slug);
                          }}
                          onPointerEnter={() => setHoveredNodeSlug(node.slug)}
                          onPointerLeave={() => setHoveredNodeSlug(null)}
                          onDblClick={() => onSelectSlug(node.slug)}
                        >
                          {highlightStudy && node.needs_study && (
                            <circle
                              r={style.r + 6}
                              fill="none"
                              stroke={palette.studyHalo}
                              stroke-width="2"
                              stroke-dasharray="4 3"
                            />
                          )}
                          {isSelected && (
                            <circle
                              r={style.r + 10}
                              fill="none"
                              stroke={style.stroke}
                              stroke-width="1.6"
                              opacity="0.65"
                            />
                          )}
                          {node.type === EPageType.Concept ? (
                            <rect
                              x={-style.r}
                              y={-style.r}
                              width={style.r * 2}
                              height={style.r * 2}
                              rx={7}
                              fill={style.fill}
                              stroke={style.stroke}
                              stroke-width={isSelected ? 2.6 : 1.8}
                            />
                          ) : (
                            <circle
                              r={style.r}
                              fill={style.fill}
                              stroke={style.stroke}
                              stroke-width={isSelected ? 2.6 : 1.8}
                              stroke-dasharray={
                                node.type === EPageType.Note ||
                                node.type === EPageType.RequestedNote
                                  ? "3 2"
                                  : undefined
                              }
                            />
                          )}
                          <text
                            y={3.5}
                            text-anchor="middle"
                            font-size="9"
                            font-weight="600"
                            font-family="JetBrains Mono, monospace"
                            fill={style.stroke}
                          >
                            {node.type === EPageType.Project
                              ? "PRJ"
                              : node.type === EPageType.Technology
                                ? "TEC"
                                : node.type === EPageType.Concept
                                  ? "CPT"
                                  : "NOT"}
                          </text>
                          <text
                            y={style.r + 17}
                            text-anchor="middle"
                            font-size="11.5"
                            font-family="Inter, sans-serif"
                            font-weight={isSelected || isSearchHit ? "600" : "500"}
                            fill={palette.textPrimary}
                          >
                            {truncateLabel(node.title)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </svg>
              )}

              {/* Legend overlay */}
              <div class="px-3.5 py-2 border-t border-hairline bg-surface-low flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-secondary">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="inline-flex items-center gap-1.5">
                    <span
                      class="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: palette.projectStroke }}
                    />
                    {t.projects}
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span
                      class="w-2.5 h-2.5 rounded-full inline-block"
                      style={{ backgroundColor: palette.techStroke }}
                    />
                    {t.technologies}
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span
                      class="w-2.5 h-2.5 rounded-sm inline-block"
                      style={{ backgroundColor: palette.conceptStroke }}
                    />
                    {t.concepts}
                  </span>
                  {includeNotes && (
                    <span class="inline-flex items-center gap-1.5">
                      <span
                        class="w-2.5 h-2.5 rounded-full inline-block border border-dashed"
                        style={{ borderColor: palette.noteStroke }}
                      />
                      {t.graphShowNotes}
                    </span>
                  )}
                  {highlightStudy && (
                    <span class="inline-flex items-center gap-1.5">
                      <span
                        class="w-2.5 h-2.5 rounded-full inline-block border border-dashed"
                        style={{ borderColor: palette.studyHalo }}
                      />
                      {t.graphNeedsStudyBadge}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Inspector */}
            <aside class="lg:col-span-4 bg-surface-low border border-hairline rounded-xl p-5 flex flex-col gap-4">
              {selectedNode ? (
                <>
                  <div class="flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span class="px-2 py-0.5 rounded bg-primary-soft text-primary uppercase">
                        {t.pageTypeName(selectedNode.type)}
                      </span>
                      {selectedNode.needs_study && (
                        <span class="px-2 py-0.5 rounded bg-tertiary-soft text-tertiary border border-tertiary-border text-[10px]">
                          {t.graphNeedsStudyBadge}
                        </span>
                      )}
                    </div>
                    <h2 class="font-serif text-2xl text-on-surface m-0">{selectedNode.title}</h2>
                    <div class="font-mono text-xs text-secondary">slug: {selectedNode.slug}</div>
                    <div class="flex flex-wrap items-center gap-1.5 pt-1">
                      <TrustBadge t={t} label={selectedNode.trust_label} />
                      <LevelBadge t={t} level={selectedNode.understanding_level} />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSlug(selectedNode.slug)}
                    class="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-primary text-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
                  >
                    <span>{t.graphOpenPage}</span>
                    <span class="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </button>

                  <div class="pt-2 border-t border-hairline flex flex-col gap-2">
                    <div class="font-mono text-[10px] uppercase tracking-wider text-secondary">
                      {t.graphConnectionsTitle} ({selectedNodeEdges.length})
                    </div>
                    {selectedNodeEdges.length === 0 ? (
                      <p class="text-xs text-secondary m-0">{t.noRelations}</p>
                    ) : (
                      <div class="flex flex-col gap-2 max-h-[290px] overflow-y-auto pr-0.5">
                        {selectedNodeEdges.map((edge) => {
                          const isOutgoing = edge.source === selectedNode.slug;
                          const otherSlug = isOutgoing ? edge.target : edge.source;
                          const otherNode = nodeMap.get(otherSlug);
                          return (
                            <button
                              key={edge.id}
                              type="button"
                              onClick={() => {
                                setSelectedNodeSlug(null);
                                setSelectedEdgeId(edge.id);
                              }}
                              class="text-left bg-surface-lowest border border-hairline hover:border-primary rounded-lg p-2.5 text-xs cursor-pointer flex flex-col gap-1"
                            >
                              <div class="font-mono text-[10px] uppercase text-primary">
                                {isOutgoing
                                  ? `→ ${t.graphRelationLabel(edge.label)}`
                                  : `← ${t.graphRelationLabel(edge.label)}`}
                              </div>
                              <div class="font-medium text-on-surface">
                                {otherNode?.title ?? otherSlug}
                              </div>
                              {edge.reason && (
                                <div class="text-[11px] text-secondary line-clamp-2">
                                  {edge.reason}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : selectedEdge ? (
                <div class="flex flex-col gap-3">
                  <div class="font-mono text-[11px] uppercase tracking-wider text-primary">
                    {t.graphRelationLabel(selectedEdge.label)}
                  </div>
                  <div class="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEdgeId(null);
                        setSelectedNodeSlug(selectedEdge.source);
                      }}
                      class="px-2 py-1 rounded bg-surface-lowest border border-hairline hover:border-primary text-on-surface cursor-pointer"
                    >
                      {nodeMap.get(selectedEdge.source)?.title ?? selectedEdge.source}
                    </button>
                    <span class="text-primary">→</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEdgeId(null);
                        setSelectedNodeSlug(selectedEdge.target);
                      }}
                      class="px-2 py-1 rounded bg-surface-lowest border border-hairline hover:border-primary text-on-surface cursor-pointer"
                    >
                      {nodeMap.get(selectedEdge.target)?.title ?? selectedEdge.target}
                    </button>
                  </div>
                  {selectedEdge.decision_count && selectedEdge.decision_count > 0 && (
                    <div class="font-mono text-[11px] text-tertiary">
                      {t.graphDecisionCount(selectedEdge.decision_count)}
                    </div>
                  )}
                  <div class="bg-surface-lowest border border-hairline rounded-lg p-3.5 text-xs text-on-surface-variant leading-relaxed">
                    {selectedEdge.reason || t.noRelations}
                  </div>
                </div>
              ) : (
                <div class="flex flex-col gap-3 h-full">
                  <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[20px]">
                      account_tree
                    </span>
                    <h2 class="font-serif text-xl text-on-surface m-0">{t.graphOverviewTitle}</h2>
                  </div>
                  <p class="text-xs text-secondary leading-relaxed m-0">{t.graphSelectHint}</p>

                  {visibleEdges.length > 0 && (
                    <div class="pt-2 border-t border-hairline flex flex-col gap-2">
                      <div class="font-mono text-[10px] uppercase tracking-wider text-secondary">
                        {t.graphConnectionsTitle} ({visibleEdges.length})
                      </div>
                      <div class="flex flex-col gap-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                        {visibleEdges.map((edge) => (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => {
                              setSelectedNodeSlug(null);
                              setSelectedEdgeId(edge.id);
                            }}
                            class="text-left bg-surface-lowest border border-hairline hover:border-primary rounded-lg px-2.5 py-2 text-xs cursor-pointer flex flex-col gap-0.5"
                          >
                            <div class="flex items-center gap-1.5 font-medium text-on-surface">
                              <span class="truncate">
                                {nodeMap.get(edge.source)?.title ?? edge.source}
                              </span>
                              <span class="font-mono text-[10px] text-primary shrink-0">
                                → {t.graphRelationLabel(edge.label)} →
                              </span>
                              <span class="truncate">
                                {nodeMap.get(edge.target)?.title ?? edge.target}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
