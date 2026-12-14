import { useEffect, type RefObject } from "react";
import Sigma from "sigma";
import type { GalaxyGraph } from "../../types/galaxy";
import type { GalaxyCanvasState } from "./types";
import { createClusterNebulaTextures } from "./backdropRenderer";
import { findCoreClusterId, getGalaxyClusterStats, hexToRgba } from "./renderHelpers";
import { getGalaxyColors } from "./theme";

interface UseGalaxyOverlayOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  data: GalaxyGraph;
  sigmaRef: RefObject<Sigma | null>;
  stateRef: RefObject<GalaxyCanvasState>;
}

export function useGalaxyOverlay({
  canvasRef,
  data,
  sigmaRef,
  stateRef,
}: UseGalaxyOverlayOptions) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const colors = getGalaxyColors();
    const stats = getGalaxyClusterStats(data);
    const { nodeCountByCluster } = stats;
    const { textures: nebulaTextures, maxNodeCount } = createClusterNebulaTextures(data, stats);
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

      if (sigma) {
        const graph = sigma.getGraph();
        const state = stateRef.current;
        const dimOpacity = state.selectedNodeId ? 0.35 : 1;

        for (const cluster of data.clusters) {
          const center = sigma.graphToViewport({ x: cluster.x, y: cluster.y });
          const edgePt = sigma.graphToViewport({ x: cluster.x + cluster.radius, y: cluster.y });
          const clusterRadius = Math.hypot(edgePt.x - center.x, edgePt.y - center.y);
          const pxRadius = Math.max(24, clusterRadius);
          const nodeCount = nodeCountByCluster.get(cluster.id) ?? 1;
          const relativeSize = Math.log1p(nodeCount) / Math.log1p(maxNodeCount);
          const isCore = cluster.id === coreClusterId;
          const nebulaTexture = nebulaTextures.get(cluster.id);
          if (nebulaTexture) {
            const nebulaRadius = Math.max(34, clusterRadius * (1.45 + relativeSize * 0.45));
            ctx.save();
            ctx.globalAlpha = dimOpacity;
            ctx.globalCompositeOperation = "screen";
            ctx.drawImage(
              nebulaTexture,
              center.x - nebulaRadius * 1.5,
              center.y - nebulaRadius * 1.05,
              nebulaRadius * 3,
              nebulaRadius * 2.1
            );
            ctx.restore();
          }

          if (isCore) {
            const coreRadius = Math.min(64, Math.max(16, pxRadius * 0.24));
            const coreGlow = ctx.createRadialGradient(
              center.x,
              center.y,
              0,
              center.x,
              center.y,
              coreRadius
            );
            coreGlow.addColorStop(0, hexToRgba(colors.gold, 0.07 * dimOpacity));
            coreGlow.addColorStop(1, hexToRgba(colors.gold, 0));
            ctx.fillStyle = coreGlow;
            ctx.beginPath();
            ctx.arc(center.x, center.y, coreRadius, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = hexToRgba(
            cluster.color,
            (cluster.hasAlert ? 0.34 : 0.14) * dimOpacity
          );
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(center.x, center.y, pxRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.font = '500 11px "JetBrains Mono", monospace';
          ctx.fillStyle = hexToRgba(cluster.color, 0.72 * dimOpacity);
          ctx.textAlign = "center";
          ctx.fillText(cluster.label, center.x, center.y - pxRadius - 8);
        }

        const pulsePhase = (timeMs % 1800) / 1800;
        for (const edge of data.edges) {
          if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue;
          const sourceNode = graph.getNodeAttributes(edge.source);
          const targetNode = graph.getNodeAttributes(edge.target);

          const isActive = state.selectedNodeId !== null && state.activeEdgeIds.has(edge.id);
          if (state.selectedNodeId && state.isolated && !isActive) continue;

          const from = sigma.graphToViewport({ x: targetNode.x, y: targetNode.y });
          const to = sigma.graphToViewport({ x: sourceNode.x, y: sourceNode.y });
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 2) continue;

          const curveOffset = Math.min(48, distance * 0.16);
          const controlX = (from.x + to.x) / 2 - (dy / distance) * curveOffset;
          const controlY = (from.y + to.y) / 2 + (dx / distance) * curveOffset;
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);

          if (isActive) {
            const hop = state.hopByNode.get(edge.source) ?? 1;
            const activeColor = edge.isCircular
              ? colors.rose
              : hop <= 1
                ? colors.cyan
                : colors.amber;
            ctx.strokeStyle = hexToRgba(activeColor, 0.55);
            ctx.lineWidth = 1.8;
            ctx.stroke();

            const segmentLength = 0.16;
            const start = pulsePhase;
            const end = Math.min(1, start + segmentLength);
            ctx.beginPath();
            for (let i = 0; i <= 6; i++) {
              const t = start + ((end - start) * i) / 6;
              const inverse = 1 - t;
              const x =
                inverse * inverse * from.x +
                2 * inverse * t * controlX +
                t * t * to.x;
              const y =
                inverse * inverse * from.y +
                2 * inverse * t * controlY +
                t * t * to.y;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = hexToRgba(activeColor, 0.95);
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            ctx.stroke();
          } else if (edge.isCircular && !state.selectedNodeId) {
            ctx.strokeStyle = hexToRgba(colors.rose, 0.42);
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else {
            ctx.strokeStyle = hexToRgba(colors.star, state.selectedNodeId ? 0.04 : 0.11);
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef, data, sigmaRef, stateRef]);
}
