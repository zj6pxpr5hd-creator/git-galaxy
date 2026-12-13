import { useEffect, useId, useMemo, useRef, type RefObject } from "react";
import Sigma from "sigma";
import type { ClusterRole, GalaxyGraph, GraphNode } from "../../types/galaxy";

interface GalaxyNodeGlyphsProps {
  data: GalaxyGraph;
  sigmaRef: RefObject<Sigma | null>;
  selectedNodeId: string | null;
}

interface NodeGlyphProps {
  node: GraphNode;
  isSelected: boolean;
  isSatellite: boolean;
  moduleGradientId: string;
  gradientIds: {
    ice: string;
    amber: string;
    teal: string;
    rose: string;
  };
  hubFilterId: string;
  incandescentFilterId: string;
  register: (nodeId: string, element: SVGGElement | null) => void;
}

function NodeGlyph({
  node,
  isSelected,
  isSatellite,
  moduleGradientId,
  gradientIds,
  hubFilterId,
  incandescentFilterId,
  register,
}: NodeGlyphProps) {
  const isHub = node.isHub || node.isEntryPoint;
  const isLocked = isHub && isSelected;

  return (
    <g ref={(element) => register(node.id, element)}>
      {isHub ? (
        isLocked ? (
          <>
            <circle
              r="33.6"
              fill="none"
              stroke="#a5d8ff"
              strokeWidth="0.6"
              strokeOpacity="0.45"
            />
            <circle
              r="38"
              fill="none"
              stroke="#a5d8ff"
              strokeWidth="1"
              strokeDasharray="3 5"
              opacity="0.85"
            />
            <circle
              r="44"
              fill="none"
              stroke="#a5d8ff"
              strokeWidth="0.5"
              opacity="0.32"
            />
            <ellipse
              rx="31.2"
              ry="9"
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="1.6"
              strokeOpacity="0.92"
              transform="rotate(-22)"
            />
            <circle
              r="30.4"
              fill={`url(#${gradientIds.ice})`}
              filter={`url(#${incandescentFilterId})`}
            />
            <circle r="6.5" fill="#ffffff" />
            <path
              d="M -44 0 L -2.2 -2.2 L 0 -44 L 2.2 -2.2 L 44 0 L 2.2 2.2 L 0 44 L -2.2 2.2 Z"
              fill="#ffffff"
              opacity="0.94"
            />
          </>
        ) : (
          <>
            <circle
              r="27.3"
              fill="none"
              stroke="#FCD34D"
              strokeWidth="0.6"
              strokeOpacity="0.24"
            />
            <ellipse
              rx="25.35"
              ry="7.3"
              fill="none"
              stroke="#FCD34D"
              strokeWidth="1.2"
              strokeOpacity="0.72"
              transform="rotate(-18)"
            />
            <circle
              r="18.2"
              fill={`url(#${gradientIds.amber})`}
              filter={`url(#${hubFilterId})`}
            />
            <circle r="4.5" fill="#ffffff" />
            <path
              d="M -26 0 L -1.3 -1.3 L 0 -26 L 1.3 -1.3 L 26 0 L 1.3 1.3 L 0 26 L -1.3 1.3 Z"
              fill="#e0f2fe"
              opacity="0.72"
            />
          </>
        )
      ) : isSatellite ? (
        <g transform="rotate(-24)">
          <circle
            r="14"
            fill={`url(#${gradientIds.rose})`}
            opacity="0.65"
          />
          <rect
            x="-14"
            y="-3"
            width="8"
            height="6"
            rx="1"
            fill="#0b101a"
            stroke="#FDA4AF"
            strokeWidth="1"
          />
          <rect
            x="6"
            y="-3"
            width="8"
            height="6"
            rx="1"
            fill="#0b101a"
            stroke="#FDA4AF"
            strokeWidth="1"
          />
          <rect
            x="-4"
            y="-4"
            width="8"
            height="8"
            rx="1.5"
            fill="#111827"
            stroke="#E0F2FE"
            strokeWidth="1"
          />
          <circle r="2.2" fill="#ffffff" />
        </g>
      ) : (
        <>
          <circle
            r="18"
            fill={`url(#${moduleGradientId})`}
            filter={`url(#${hubFilterId})`}
          />
          <circle r="4.7" fill="#ffffff" />
        </>
      )}
    </g>
  );
}

function getColorAlpha(color: string): number {
  const match = color.match(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/);
  return match ? Number(match[1]) : 1;
}

function getModuleGradientId(
  node: GraphNode,
  clusterRole: ClusterRole | undefined,
  gradientIds: { ice: string; amber: string; teal: string; rose: string }
) {
  if (node.inCycle || node.role === "alert") return gradientIds.rose;
  if (node.role === "data" || clusterRole === "data") return gradientIds.amber;
  if (clusterRole === "ui") return gradientIds.teal;
  return gradientIds.ice;
}

export function GalaxyNodeGlyphs({
  data,
  sigmaRef,
  selectedNodeId,
}: GalaxyNodeGlyphsProps) {
  const rawId = useId();
  const idPrefix = `galaxy-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hubFilterId = `${idPrefix}-glow-hub`;
  const incandescentFilterId = `${idPrefix}-glow-incandescent`;
  const gradientIds = {
    ice: `${idPrefix}-core-ice`,
    amber: `${idPrefix}-core-amber`,
    teal: `${idPrefix}-core-teal`,
    rose: `${idPrefix}-core-rose`,
  };
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const clusterRoles = useMemo(
    () => new Map(data.clusters.map((cluster) => [cluster.id, cluster.role])),
    [data.clusters]
  );
  const workerClusterIds = useMemo(
    () =>
      new Set(
        data.clusters.filter((cluster) => cluster.role === "worker").map((cluster) => cluster.id)
      ),
    [data.clusters]
  );

  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const sigma = sigmaRef.current;
      if (sigma) {
        for (const node of data.nodes) {
          const element = nodeRefs.current.get(node.id);
          const display = sigma.getNodeDisplayData(node.id);
          if (!element || !display || display.hidden) {
            if (element) element.style.display = "none";
            continue;
          }

          const isHub = node.isHub || node.isEntryPoint;
          const isSatellite =
            node.role === "external" || workerClusterIds.has(node.clusterId);
          const isLocked = isHub && selectedNodeId === node.id;
          const referenceRadius = isHub ? (isLocked ? 16 : 13) : isSatellite ? 6 : 9;
          const point = sigma.graphToViewport({ x: node.x, y: node.y });
          const scale = sigma.scaleSize(display.size) / referenceRadius;

          element.style.display = "";
          element.style.opacity = String(getColorAlpha(display.color));
          element.setAttribute("transform", `translate(${point.x} ${point.y}) scale(${scale})`);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [data, selectedNodeId, sigmaRef, workerClusterIds]);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      width="100%"
      height="100%"
      focusable="false"
    >
      <defs>
        <radialGradient id={gradientIds.ice} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="35%" stopColor="#E0F2FE" stopOpacity="0.95" />
          <stop offset="70%" stopColor="#A5D8FF" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gradientIds.amber} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="40%" stopColor="#FCD34D" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gradientIds.teal} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="40%" stopColor="#5EEAD4" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={gradientIds.rose} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="40%" stopColor="#FDA4AF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
        </radialGradient>
        <filter
          id={incandescentFilterId}
          x="-120%"
          y="-120%"
          width="340%"
          height="340%"
        >
          <feGaussianBlur stdDeviation="8" result="blur1" />
          <feGaussianBlur stdDeviation="18" result="blur2" />
          <feMerge>
            <feMergeNode in="blur2" />
            <feMergeNode in="blur1" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={hubFilterId} x="-90%" y="-90%" width="280%" height="280%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {data.nodes.map((node) => (
        <NodeGlyph
          key={node.id}
          node={node}
          isSelected={selectedNodeId === node.id}
          isSatellite={node.role === "external" || workerClusterIds.has(node.clusterId)}
          moduleGradientId={getModuleGradientId(
            node,
            clusterRoles.get(node.clusterId),
            gradientIds
          )}
          gradientIds={gradientIds}
          hubFilterId={hubFilterId}
          incandescentFilterId={incandescentFilterId}
          register={(nodeId, element) => {
            if (element) nodeRefs.current.set(nodeId, element);
            else nodeRefs.current.delete(nodeId);
          }}
        />
      ))}
    </svg>
  );
}
