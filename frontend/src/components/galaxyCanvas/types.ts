import type { RefObject } from "react";
import type { GalaxyGraph } from "../../types/galaxy";

export interface GalaxyCanvasState {
  selectedNodeId: string | null;
  hopByNode: Map<string, number>;
  activeEdgeIds: Set<string>;
  isolated: boolean;
  searchQuery: string;
  churnMode: boolean;
  highlightedFiles: Set<string>;
}

export interface GalaxyCanvasProps extends GalaxyCanvasState {
  data: GalaxyGraph;
  resetSignal: number;
  onSelectNode: (nodeId: string | null) => void;
}

export type StateRef = RefObject<GalaxyCanvasState>;
