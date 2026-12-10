import { useEffect, useRef } from "react";
import Graph from "graphology";
import Sigma from "sigma";
import type { Settings } from "sigma/settings";
import type { GalaxyGraph } from "../types/galaxy";

interface GalaxyCanvasProps {
  data: GalaxyGraph;
  selectedNodeId: string | null;
  hopByNode: Map<string, number>;
  activeEdgeIds: Set<string>;
  isolated: boolean;
  searchQuery: string;
  churnMode: boolean;
  highlightedFiles: Set<string>;
  resetSignal: number;
  onSelectNode: (nodeId: string | null) => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function findCoreClusterId(clusters: GalaxyGraph["clusters"]): string | null {
  let coreId: string | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const cluster of clusters) {
    const distance = Math.hypot(cluster.x, cluster.y);
    if (distance < closestDistance) {
      coreId = cluster.id;
      closestDistance = distance;
    }
  }
  return coreId;
}

const drawDarkNodeLabel: Settings["defaultDrawNodeLabel"] = (context, data, settings) => {
  if (!data.label) return;
  const size = settings.labelSize;
  const font = settings.labelFont;
  const weight = settings.labelWeight;
  const color = settings.labelColor.attribute
    ? (data[settings.labelColor.attribute] as string | undefined) || settings.labelColor.color || "#CBD5E1"
    : settings.labelColor.color || "#CBD5E1";

  context.font = `${weight} ${size}px ${font}`;
  context.save();
  context.shadowColor = "rgba(6, 9, 19, 0.95)";
  context.shadowBlur = 4;
  context.fillStyle = color;
  context.fillText(data.label, data.x + data.size + 5, data.y + size / 3);
  context.restore();
};

const drawDarkNodeHover: Settings["defaultDrawNodeHover"] = (context, data, settings) => {
  const size = settings.labelSize;
  const font = settings.labelFont;
  const weight = settings.labelWeight;
  context.font = `${weight} ${size}px ${font}`;

  const accent = typeof data.color === "string" && data.color.startsWith("#") ? data.color : "#38BDF8";
  const padX = 8;
  const padY = 4;

  context.save();
  if (typeof data.label === "string" && data.label.length > 0) {
    const textWidth = context.measureText(data.label).width;
    const boxX = data.x + data.size + 4;
    const boxHeight = size + padY * 2;
    const boxY = data.y - boxHeight / 2;
    const boxWidth = textWidth + padX * 2;
    const r = 6;

    // Dark obsidian frosted pill behind the label
    context.shadowColor = "rgba(0, 0, 0, 0.75)";
    context.shadowBlur = 12;
    context.fillStyle = "rgba(8, 13, 26, 0.94)";
    context.beginPath();
    context.roundRect(boxX, boxY, boxWidth, boxHeight, r);
    context.fill();

    // Subtle glowing border matching the node accent
    context.shadowBlur = 0;
    context.strokeStyle = hexToRgba(accent, 0.55);
    context.lineWidth = 1;
    context.stroke();

    // Crisp high-contrast label text
    context.fillStyle = "#F8FAFC";
    context.fillText(data.label, boxX + padX, data.y + size / 3);
  }

  // Subtle glow ring around the hovered/highlighted node itself
  context.strokeStyle = hexToRgba(accent, 0.85);
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(data.x, data.y, data.size + 3, 0, Math.PI * 2);
  context.stroke();
  context.restore();
};

export function GalaxyCanvas({
  data,
  selectedNodeId,
  hopByNode,
  activeEdgeIds,
  isolated,
  searchQuery,
  churnMode,
  highlightedFiles,
  resetSignal,
  onSelectNode,
}: GalaxyCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const sigmaRef = useRef<Sigma | null>(null);
  const graphRef = useRef<Graph | null>(null);

  // Keep latest reactive state in refs for Sigma reducers & canvas animation loop
  const stateRef = useRef({
    selectedNodeId,
    hopByNode,
    activeEdgeIds,
    isolated,
    searchQuery,
    churnMode,
    highlightedFiles,
  });
  stateRef.current = {
    selectedNodeId,
    hopByNode,
    activeEdgeIds,
    isolated,
    searchQuery,
    churnMode,
    highlightedFiles,
  };

  // Mount Graphology + Sigma instance once per dataset
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const coreClusterId = findCoreClusterId(data.clusters);

    const graph = new Graph({ multi: true, type: "directed" });

    for (const node of data.nodes) {
      const baseSize = Math.max(4.5, Math.min(16, 4 + Math.sqrt(node.loc) * 0.28));
      const isCoreHub =
        node.clusterId === coreClusterId && (node.isHub || node.isEntryPoint);
      const size = isCoreHub ? baseSize * 1.3 : baseSize;
      let color = "#38BDF8";
      if (node.inCycle || node.role === "alert") color = "#FB7185";
      else if (node.role === "data") color = "#A78BFA";
      if (isCoreHub && !node.inCycle) color = "#FDE68A";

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
        color: edge.isCircular ? "rgba(251, 113, 133, 0.45)" : "rgba(56, 189, 248, 0.16)",
        type: "arrow",
        raw: edge,
      });
    }

    const sigma = new Sigma(graph, container, {
      renderLabels: true,
      labelFont: "JetBrains Mono, monospace",
      labelSize: 11,
      labelWeight: "500",
      labelColor: { color: "#CBD5E1" },
      labelDensity: 0.75,
      labelGridCellSize: 120,
      labelRenderedSizeThreshold: 6,
      defaultDrawNodeLabel: drawDarkNodeLabel,
      defaultDrawNodeHover: drawDarkNodeHover,
      defaultEdgeType: "arrow",
      enableEdgeEvents: false,
      minCameraRatio: 0.15,
      maxCameraRatio: 3.5,
      nodeReducer: (nodeKey, attrs) => {
        const s = stateRef.current;
        const raw = attrs.raw;
        const query = s.searchQuery.trim().toLowerCase();
        const matchesSearch =
          !query ||
          raw.label.toLowerCase().includes(query) ||
          raw.path.toLowerCase().includes(query);

        let color = attrs.color;
        let size = attrs.size;
        let zIndex = raw.isHub ? 2 : 1;
        let highlighted = false;

        if (s.churnMode) {
          if (raw.churn30d >= 25) {
            color = "#FB7185";
            size *= 1.25;
          } else if (raw.churn30d >= 12) {
            color = "#F59E0B";
          } else {
            color = "rgba(56, 189, 248, 0.35)";
          }
        }

        if (s.highlightedFiles.size > 0 && s.highlightedFiles.has(nodeKey)) {
          color = "#F59E0B";
          size *= 1.2;
          highlighted = true;
        }

        if (s.selectedNodeId) {
          const hop = s.hopByNode.get(nodeKey);
          if (nodeKey === s.selectedNodeId) {
            color = "#38BDF8";
            size *= 1.3;
            zIndex = 10;
            highlighted = true;
          } else if (hop !== undefined) {
            color = hop === 1 ? "#38BDF8" : "#F59E0B";
            zIndex = 8;
            highlighted = true;
          } else {
            return {
              ...attrs,
              color: s.isolated ? "rgba(15, 23, 42, 0)" : "rgba(56, 189, 248, 0.14)",
              label: s.isolated ? "" : "",
              hidden: s.isolated,
              zIndex: 0,
            };
          }
        } else if (!matchesSearch) {
          return {
            ...attrs,
            color: "rgba(56, 189, 248, 0.12)",
            label: "",
            zIndex: 0,
          };
        }

        return {
          ...attrs,
          color,
          size,
          zIndex,
          highlighted,
        };
      },
      edgeReducer: (_edgeKey, attrs) => {
        // Curved edges and directional light streaks are rendered on the 2D overlay canvas
        return {
          ...attrs,
          hidden: true,
        };
      },
    });

    sigma.on("clickNode", ({ node }) => {
      onSelectNode(node);
    });

    sigma.on("clickStage", () => {
      onSelectNode(null);
    });

    sigmaRef.current = sigma;
    graphRef.current = graph;

    return () => {
      sigma.kill();
      sigmaRef.current = null;
      graphRef.current = null;
    };
  }, [data, onSelectNode]);

  // Refresh Sigma when selection/filter/timeline state changes
  useEffect(() => {
    sigmaRef.current?.refresh();
  }, [selectedNodeId, hopByNode, activeEdgeIds, isolated, searchQuery, churnMode, highlightedFiles]);

  // Reset camera when requested
  useEffect(() => {
    if (resetSignal > 0 && sigmaRef.current) {
      sigmaRef.current.getCamera().animatedReset({ duration: 400 });
    }
  }, [resetSignal]);

  // Synchronized 2D backdrop/overlay for dot grid, cluster nebula halos, hub double-rings, and blast-radius pulses
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const nodeById = new Map(data.nodes.map((node) => [node.id, node]));
    const nodeCountByCluster = new Map<string, number>();
    const incidentEdgesByCluster = new Map<string, number>();
    for (const node of data.nodes) {
      nodeCountByCluster.set(node.clusterId, (nodeCountByCluster.get(node.clusterId) ?? 0) + 1);
    }
    for (const edge of data.edges) {
      const sourceCluster = nodeById.get(edge.source)?.clusterId;
      const targetCluster = nodeById.get(edge.target)?.clusterId;
      if (sourceCluster) {
        incidentEdgesByCluster.set(
          sourceCluster,
          (incidentEdgesByCluster.get(sourceCluster) ?? 0) + 1
        );
      }
      if (targetCluster) {
        incidentEdgesByCluster.set(
          targetCluster,
          (incidentEdgesByCluster.get(targetCluster) ?? 0) + 1
        );
      }
    }
    const coreClusterId = findCoreClusterId(data.clusters);

    let rafId = 0;

    const render = (timeMs: number) => {
      const sigma = sigmaRef.current;
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // 1. Subtle deep-space dot grid
      ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
      const gridStep = 28;
      for (let gx = 14; gx < width; gx += gridStep) {
        for (let gy = 14; gy < height; gy += gridStep) {
          ctx.fillRect(gx, gy, 1, 1);
        }
      }

      if (sigma) {
        const s = stateRef.current;
        const dimOpacity = s.selectedNodeId ? 0.35 : 1;

        // 2. Directory cluster nebula halos & dashed boundaries
        for (const cluster of data.clusters) {
          const center = sigma.graphToViewport({ x: cluster.x, y: cluster.y });
          const edgePt = sigma.graphToViewport({ x: cluster.x + cluster.radius, y: cluster.y });
          const pxRadius = Math.max(24, Math.hypot(edgePt.x - center.x, edgePt.y - center.y));
          const nodeCount = nodeCountByCluster.get(cluster.id) ?? 1;
          const density = Math.min(
            1,
            (incidentEdgesByCluster.get(cluster.id) ?? 0) / (nodeCount * 2)
          );
          const isCore = cluster.id === coreClusterId;

          // Soft radial nebula glow
          const grad = ctx.createRadialGradient(
            center.x,
            center.y,
            pxRadius * 0.1,
            center.x,
            center.y,
            pxRadius * 1.15
          );
          const glowStrength = 0.07 + density * 0.11 + (isCore ? 0.08 : 0);
          grad.addColorStop(0, hexToRgba(cluster.color, glowStrength * dimOpacity));
          grad.addColorStop(0.65, hexToRgba(cluster.color, glowStrength * 0.36 * dimOpacity));
          grad.addColorStop(1, "rgba(6, 9, 19, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(center.x, center.y, pxRadius * 1.15, 0, Math.PI * 2);
          ctx.fill();

          if (isCore) {
            const coreRadius = Math.min(110, Math.max(28, pxRadius * 0.38));
            const coreGlow = ctx.createRadialGradient(
              center.x,
              center.y,
              0,
              center.x,
              center.y,
              coreRadius
            );
            coreGlow.addColorStop(0, `rgba(253, 230, 138, ${0.22 * dimOpacity})`);
            coreGlow.addColorStop(1, "rgba(253, 230, 138, 0)");
            ctx.fillStyle = coreGlow;
            ctx.beginPath();
            ctx.arc(center.x, center.y, coreRadius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Dashed circular boundary
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = hexToRgba(cluster.color, (cluster.hasAlert ? 0.34 : 0.14) * dimOpacity);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(center.x, center.y, pxRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Cluster label above circle
          ctx.font = '500 11px "JetBrains Mono", monospace';
          ctx.fillStyle = hexToRgba(cluster.color, 0.72 * dimOpacity);
          ctx.textAlign = "center";
          ctx.fillText(cluster.label, center.x, center.y - pxRadius - 8);
        }

        // 3. Curved dependency edges + animated directional light streaks (no tiny arrowheads)
        const pulsePhase = (timeMs % 1800) / 1800;

        for (const edge of data.edges) {
          const srcNode = nodeById.get(edge.source);
          const tgtNode = nodeById.get(edge.target);
          if (!srcNode || !tgtNode) continue;

          const isActive = s.selectedNodeId !== null && s.activeEdgeIds.has(edge.id);
          if (s.selectedNodeId && s.isolated && !isActive) continue;

          // Blast flows from dependency (target) -> dependent (source)
          const from = sigma.graphToViewport({ x: tgtNode.x, y: tgtNode.y });
          const to = sigma.graphToViewport({ x: srcNode.x, y: srcNode.y });

          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 2) continue;

          // Subtle perpendicular curve offset
          const curveOffset = Math.min(48, dist * 0.16);
          const cx = (from.x + to.x) / 2 - (dy / dist) * curveOffset;
          const cy = (from.y + to.y) / 2 + (dx / dist) * curveOffset;

          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.quadraticCurveTo(cx, cy, to.x, to.y);

          if (isActive) {
            const hop = s.hopByNode.get(edge.source) ?? 1;
            const activeColor = edge.isCircular
              ? "#FB7185"
              : hop <= 1
                ? "#38BDF8"
                : "#F59E0B";

            ctx.strokeStyle = hexToRgba(activeColor, 0.55);
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // Animated glowing comet segment traveling along the Bezier curve (from -> to)
            const segLen = 0.16;
            const tStart = pulsePhase;
            const tEnd = Math.min(1, tStart + segLen);
            const steps = 6;
            ctx.beginPath();
            for (let i = 0; i <= steps; i++) {
              const t = tStart + ((tEnd - tStart) * i) / steps;
              const inv = 1 - t;
              const px = inv * inv * from.x + 2 * inv * t * cx + t * t * to.x;
              const py = inv * inv * from.y + 2 * inv * t * cy + t * t * to.y;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = hexToRgba(activeColor, 0.95);
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            ctx.stroke();
          } else if (edge.isCircular && !s.selectedNodeId) {
            ctx.strokeStyle = "rgba(251, 113, 133, 0.42)";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else {
            ctx.strokeStyle = s.selectedNodeId
              ? "rgba(148, 163, 184, 0.04)"
              : "rgba(148, 163, 184, 0.11)";
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }

        // 4. Double-ring halos around architectural hubs & entry points
        for (const node of data.nodes) {
          if (!node.isHub && !node.isEntryPoint) continue;
          if (s.selectedNodeId && s.isolated && !s.hopByNode.has(node.id)) continue;

          const pt = sigma.graphToViewport({ x: node.x, y: node.y });
          const isSelected = s.selectedNodeId === node.id;
          const isDimmed = s.selectedNodeId !== null && !s.hopByNode.has(node.id);
          const alpha = isDimmed ? 0.15 : isSelected ? 0.95 : 0.55;
          const ringColor = node.inCycle ? "#FB7185" : "#38BDF8";

          ctx.strokeStyle = hexToRgba(ringColor, alpha);
          ctx.lineWidth = isSelected ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, isSelected ? 19 : 14, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(ringColor, alpha * 0.45);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, isSelected ? 25 : 19, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [data]);

  return (
    <div className="relative h-full w-full bg-[#060913]">
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full z-0"
      />
      <div ref={containerRef} className="absolute inset-0 h-full w-full z-10" />
    </div>
  );
}
