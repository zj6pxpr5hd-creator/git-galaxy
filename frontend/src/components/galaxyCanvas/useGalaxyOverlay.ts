import { useEffect, type RefObject } from "react";
import Sigma from "sigma";
import type { GalaxyGraph } from "../../types/galaxy";
import type { GalaxyCanvasState } from "./types";
import { findCoreClusterId, hexToRgba } from "./renderHelpers";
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

      ctx.fillStyle = hexToRgba(colors.star, 0.14);
      for (let gx = 14; gx < width; gx += 28) {
        for (let gy = 14; gy < height; gy += 28) {
          ctx.fillRect(gx, gy, 1, 1);
        }
      }

      if (sigma) {
        const state = stateRef.current;
        const dimOpacity = state.selectedNodeId ? 0.35 : 1;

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
          const glowStrength = 0.07 + density * 0.11 + (isCore ? 0.08 : 0);

          const nebula = ctx.createRadialGradient(
            center.x,
            center.y,
            pxRadius * 0.1,
            center.x,
            center.y,
            pxRadius * 1.15
          );
          nebula.addColorStop(0, hexToRgba(cluster.color, glowStrength * dimOpacity));
          nebula.addColorStop(0.65, hexToRgba(cluster.color, glowStrength * 0.36 * dimOpacity));
          nebula.addColorStop(1, hexToRgba(colors.obsidian, 0));
          ctx.fillStyle = nebula;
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
            coreGlow.addColorStop(0, hexToRgba(colors.gold, 0.22 * dimOpacity));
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
          const sourceNode = nodeById.get(edge.source);
          const targetNode = nodeById.get(edge.target);
          if (!sourceNode || !targetNode) continue;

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

        for (const node of data.nodes) {
          if (!node.isHub && !node.isEntryPoint) continue;
          if (state.selectedNodeId && state.isolated && !state.hopByNode.has(node.id)) continue;

          const point = sigma.graphToViewport({ x: node.x, y: node.y });
          const isSelected = state.selectedNodeId === node.id;
          const isDimmed = state.selectedNodeId !== null && !state.hopByNode.has(node.id);
          const alpha = isDimmed ? 0.15 : isSelected ? 0.95 : 0.55;
          const ringColor = node.inCycle ? colors.rose : colors.cyan;

          ctx.strokeStyle = hexToRgba(ringColor, alpha);
          ctx.lineWidth = isSelected ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.arc(point.x, point.y, isSelected ? 19 : 14, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(ringColor, alpha * 0.45);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(point.x, point.y, isSelected ? 25 : 19, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef, data, sigmaRef, stateRef]);
}
