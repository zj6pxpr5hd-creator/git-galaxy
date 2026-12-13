import { useEffect, useRef, type RefObject } from "react";
import Graph from "graphology";
import Sigma from "sigma";
import type { GalaxyGraph } from "../../types/galaxy";
import type { GalaxyCanvasState } from "./types";
import { drawDarkNodeHover, drawDarkNodeLabel, findCoreClusterId, hexToRgba } from "./renderHelpers";
import { createNodeReducer } from "./reducers";
import { getGalaxyColors } from "./theme";

interface UseSigmaGalaxyOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  data: GalaxyGraph;
  stateRef: RefObject<GalaxyCanvasState>;
  resetSignal: number;
  onSelectNode: (nodeId: string | null) => void;
}

export function useSigmaGalaxy({
  containerRef,
  data,
  stateRef,
  resetSignal,
  onSelectNode,
}: UseSigmaGalaxyOptions) {
  const sigmaRef = useRef<Sigma | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const colors = getGalaxyColors();
    const coreClusterId = findCoreClusterId(data.clusters);
    const graph = new Graph({ multi: true, type: "directed" });

    for (const node of data.nodes) {
      const baseSize = Math.max(4.5, Math.min(9.5, 4 + Math.sqrt(node.loc) * 0.28));
      const isCoreHub =
        node.clusterId === coreClusterId && (node.isHub || node.isEntryPoint);
      const size = node.isHub
        ? Math.min(16, Math.max(isCoreHub ? 12 : 9, baseSize * (isCoreHub ? 1.35 : 1.2)))
        : node.isEntryPoint
          ? Math.min(12, Math.max(8, baseSize * 1.1))
          : baseSize;
      let color = colors.cyan;
      if (node.inCycle || node.role === "alert") color = colors.rose;
      else if (node.role === "data") color = colors.violet;
      if (isCoreHub && !node.inCycle) color = colors.gold;

      graph.addNode(node.id, {
        x: node.x,
        y: node.y,
        size,
        label: node.label,
        color,
        raw: node,
      });
    }

    for (const edge of data.edges) {
      if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
      graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
        size: edge.isCircular ? 2 : 1.1,
        color: edge.isCircular
          ? hexToRgba(colors.rose, 0.45)
          : hexToRgba(colors.cyan, 0.16),
        type: "arrow",
        raw: edge,
      });
    }

    const sigma = new Sigma(graph, container, {
      renderLabels: true,
      labelFont: "JetBrains Mono, monospace",
      labelSize: 11,
      labelWeight: "500",
      labelColor: { color: colors.label },
      labelDensity: 0.75,
      labelGridCellSize: 120,
      labelRenderedSizeThreshold: 6,
      defaultDrawNodeLabel: drawDarkNodeLabel,
      defaultDrawNodeHover: drawDarkNodeHover,
      defaultEdgeType: "arrow",
      enableEdgeEvents: false,
      minCameraRatio: 0.15,
      maxCameraRatio: 3.5,
      nodeReducer: createNodeReducer(stateRef, colors),
      edgeReducer: (_edgeKey, attrs) => ({
        ...attrs,
        hidden: true,
      }),
    });

    sigma.on("clickNode", ({ node }) => onSelectNode(node));
    sigma.on("clickStage", () => onSelectNode(null));
    sigmaRef.current = sigma;

    return () => {
      sigma.kill();
      sigmaRef.current = null;
    };
  }, [containerRef, data, onSelectNode, stateRef]);

  useEffect(() => {
    sigmaRef.current?.refresh();
  }, [
    stateRef.current.selectedNodeId,
    stateRef.current.hopByNode,
    stateRef.current.activeEdgeIds,
    stateRef.current.isolated,
    stateRef.current.searchQuery,
    stateRef.current.churnMode,
    stateRef.current.highlightedFiles,
  ]);

  useEffect(() => {
    if (resetSignal > 0) {
      sigmaRef.current?.getCamera().animatedReset({ duration: 400 });
    }
  }, [resetSignal]);

  return sigmaRef;
}
