import { useRef } from "react";
import { useGalaxyOverlay } from "./galaxyCanvas/useGalaxyOverlay";
import type { GalaxyCanvasProps, GalaxyCanvasState } from "./galaxyCanvas/types";
import { useSigmaGalaxy } from "./galaxyCanvas/useSigmaGalaxy";

export type { GalaxyCanvasProps } from "./galaxyCanvas/types";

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
  const stateRef = useRef<GalaxyCanvasState>({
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

  const sigmaRef = useSigmaGalaxy({
    containerRef,
    data,
    stateRef,
    resetSignal,
    onSelectNode,
  });
  useGalaxyOverlay({
    canvasRef: overlayRef,
    data,
    sigmaRef,
    stateRef,
  });

  return (
    <div className="relative h-full w-full bg-obsidian">
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      />
      <div ref={containerRef} className="absolute inset-0 z-10 h-full w-full" />
    </div>
  );
}
