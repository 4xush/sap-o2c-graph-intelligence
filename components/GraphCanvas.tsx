"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GraphErrorBoundary } from "./GraphErrorBoundary";
import { NodeInspector } from "./NodeInspector";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[400px] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-blue-500" />
    </div>
  ),
});

export interface GraphNode {
  id: string;
  type?: string;
  label?: string;
  color?: string;
  val?: number;
}

export interface GraphLink {
  source: string;
  target: string;
  type?: string;
}

interface GraphCanvasProps {
  highlightNodeIds: string[];
  onGraphEmpty?: (empty: boolean) => void;
}

interface NodeData extends GraphNode {
  x?: number;
  y?: number;
}

export function GraphCanvas({ highlightNodeIds, onGraphEmpty }: GraphCanvasProps) {
  const fgRef = useRef<{ zoom: (k: number) => void; centerAt: (x: number, y: number) => void } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [emptyMsg, setEmptyMsg] = useState<string | null>(null);
  const [graphData, setGraphData] = useState<{ nodes: NodeData[]; links: GraphLink[] }>({
    nodes: [],
    links: [],
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspector, setInspector] = useState<{
    title: string;
    fields: Record<string, unknown>;
    connections: number;
  } | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [hideGranular, setHideGranular] = useState(false);

  const highlightSet = useMemo(() => new Set(highlightNodeIds), [highlightNodeIds]);

  const loadGraph = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/graph");
      const json = await res.json();
      if (json.empty) {
        setEmptyMsg(json.message || "Please run npm run seed first");
        setGraphData({ nodes: [], links: [] });
        onGraphEmpty?.(true);
        return;
      }
      setEmptyMsg(null);
      onGraphEmpty?.(false);
      const nodes = (json.nodes || []).map((n: GraphNode) => ({ ...n }));
      const links = (json.links || []).map((l: GraphLink) => ({
        source: typeof l.source === "object" ? (l.source as { id: string }).id : l.source,
        target: typeof l.target === "object" ? (l.target as { id: string }).id : l.target,
        type: l.type,
      }));
      setGraphData({ nodes, links });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load graph");
      onGraphEmpty?.(true);
    } finally {
      setLoading(false);
    }
  }, [onGraphEmpty]);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const filteredData = useMemo(() => {
    if (!hideGranular) return graphData;
    const granular = new Set(["Product", "Plant"]);
    const nodes = graphData.nodes.filter((n) => !granular.has(String(n.type)));
    const idSet = new Set(nodes.map((n) => n.id));
    const links = graphData.links.filter((l) => idSet.has(String(l.source)) && idSet.has(String(l.target)));
    return { nodes, links };
  }, [graphData, hideGranular]);

  const handleNodeClick = useCallback(async (node: NodeData) => {
    setSelectedId(node.id);
    try {
      const res = await fetch(`/api/node/${encodeURIComponent(node.id)}`);
      if (!res.ok) {
        setInspector(null);
        return;
      }
      const data = await res.json();
      setInspector({
        title: data.type || node.type || "Node",
        fields: data.fields || {},
        connections: data.connections ?? 0,
      });
    } catch {
      setInspector(null);
    }
  }, []);

  const closeInspector = useCallback(() => {
    setSelectedId(null);
    setInspector(null);
  }, []);

  const zoomReset = useCallback(() => {
    const fg = fgRef.current as unknown as { zoomToFit?: (dur: number, pad: number) => void } | null;
    fg?.zoomToFit?.(400, 40);
  }, []);

  if (loading && graphData.nodes.length === 0) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-blue-500" />
          <p className="text-sm text-gray-500">Loading graph…</p>
        </div>
      </div>
    );
  }

  if (emptyMsg) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-gray-800">No graph data yet</p>
        <p className="text-sm text-gray-500">{emptyMsg}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center gap-3 rounded-xl border border-red-100 bg-red-50/30 p-8">
        <p className="text-sm text-red-800">{error}</p>
        <button
          type="button"
          onClick={loadGraph}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      className={`relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white ${minimized ? "max-h-48" : ""}`}
    >
      <div className="absolute left-3 top-3 z-20 flex gap-2">
        <button
          type="button"
          onClick={() => setMinimized((m) => !m)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          title="Minimize"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
            />
          </svg>
          Minimize
        </button>
        <button
          type="button"
          onClick={() => setHideGranular((g) => !g)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-sm ${
            hideGranular
              ? "border-gray-800 bg-gray-900 text-white"
              : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
          }`}
          title="Toggle product/plant nodes"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
            />
          </svg>
          Hide Granular Overlay
        </button>
        <button
          type="button"
          onClick={zoomReset}
          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 shadow-sm hover:bg-gray-50"
        >
          Reset view
        </button>
      </div>

      <GraphErrorBoundary>
        <div className={minimized ? "h-44" : "h-[min(72vh,640px)] min-h-[320px] flex-1"}>
          <ForceGraph2D
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ref={fgRef as any}
            graphData={filteredData}
            backgroundColor="#ffffff"
            linkColor={() => "rgba(148, 163, 184, 0.55)"}
            linkWidth={(link) => {
              const s = String((link as { source: unknown }).source);
              const t = String((link as { target: unknown }).target);
              if (highlightSet.has(s) && highlightSet.has(t)) return 2.5;
              return 0.8;
            }}
            linkDirectionalParticles={0}
            cooldownTicks={120}
            onNodeHover={(n) => setHoverId(n && n.id != null ? String(n.id) : null)}
            onNodeClick={(n) => void handleNodeClick(n as NodeData)}
            enableNodeDrag
            d3VelocityDecay={0.25}
            nodeCanvasObjectMode={() => "replace"}
            nodeCanvasObject={(node, ctx, globalScale) => {
              const n = node as NodeData;
              const id = String(n.id ?? "");
              const r = Math.sqrt(n.val ?? 2) * 3 + 2;
              const x = n.x ?? 0;
              const y = n.y ?? 0;
              const isHi = highlightSet.has(id);
              const isSel = selectedId === id;
              ctx.beginPath();
              ctx.arc(x, y, r, 0, 2 * Math.PI);
              ctx.fillStyle = isHi ? "#EAB308" : node.color || "#64748b";
              ctx.fill();
              if (isSel) {
                ctx.strokeStyle = "#1D4ED8";
                ctx.lineWidth = 3 / globalScale;
                ctx.stroke();
              } else if (isHi) {
                ctx.strokeStyle = "#CA8A04";
                ctx.lineWidth = 2 / globalScale;
                ctx.stroke();
              }
              const label = hoverId === id ? n.label || id : "";
              if (label) {
                ctx.font = `${10 / globalScale}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "top";
                ctx.fillStyle = "#0f172a";
                ctx.fillText(String(label).slice(0, 24), x, y + r + 2 / globalScale);
              }
            }}
          />
        </div>
      </GraphErrorBoundary>

      {inspector && (
        <NodeInspector
          title={inspector.title}
          fields={inspector.fields}
          connections={inspector.connections}
          onClose={closeInspector}
        />
      )}
    </div>
  );
}
