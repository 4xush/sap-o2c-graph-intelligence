"use client";

/**
 * Direct react-force-graph-2d import. Loaded via next/dynamic from GraphCanvas (ssr: false).
 *
 * Do NOT rely on ref={} through next/dynamic — Next's Loadable overwrites ref with { retry } only.
 * Pass graphApiRef as a normal prop; it is forwarded to ForceGraph2D.ref and receives zoomToFit, etc.
 */
import ForceGraph2D from "react-force-graph-2d";
import type { ForceGraphMethods, ForceGraphProps, LinkObject, NodeObject } from "react-force-graph-2d";
import type { MutableRefObject } from "react";

export type GraphForcePlotProps = ForceGraphProps<NodeObject, LinkObject<NodeObject>> & {
  graphApiRef: MutableRefObject<ForceGraphMethods<NodeObject> | undefined>;
};

export default function GraphForcePlot({ graphApiRef, ...props }: GraphForcePlotProps) {
  return <ForceGraph2D ref={graphApiRef} {...props} />;
}
