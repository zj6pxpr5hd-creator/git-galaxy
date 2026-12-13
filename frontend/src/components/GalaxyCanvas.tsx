import { useRef } from "react";
import { useGalaxyBackdrop } from "./galaxyCanvas/useGalaxyBackdrop";
import { useGalaxyOverlay } from "./galaxyCanvas/useGalaxyOverlay";
import { GalaxyNodeGlyphs } from "./galaxyCanvas/GalaxyNodeGlyphs";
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
  const backdropRef = useRef<HTMLCanvasElement | null>(null);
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
  useGalaxyBackdrop({ canvasRef: backdropRef });
  useGalaxyOverlay({
    canvasRef: overlayRef,
    data,
    sigmaRef,
    stateRef,
  });
  return (
    <div className="relative h-full w-full bg-obsidian">
      <canvas
        ref={backdropRef}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      />
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
      />
      <div ref={containerRef} className="absolute inset-0 z-10 h-full w-full" />
      <GalaxyNodeGlyphs data={data} sigmaRef={sigmaRef} selectedNodeId={selectedNodeId} />
    </div>
  );
}
