import type { RefObject } from "react";
import type { Settings } from "sigma/settings";
import type { GalaxyCanvasState } from "./types";
import type { GalaxyColors } from "./theme";
import { hexToRgba } from "./renderHelpers";

export function createNodeReducer(
  stateRef: RefObject<GalaxyCanvasState>,
  colors: GalaxyColors
): Settings["nodeReducer"] {
  return (nodeKey, attrs) => {
    const state = stateRef.current;
    const raw = attrs.raw;
    const query = state.searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      raw.label.toLowerCase().includes(query) ||
      raw.path.toLowerCase().includes(query);

    let color = attrs.color;
    let size = attrs.size;
    let zIndex = raw.isHub ? 2 : 1;
    let highlighted = false;

    if (state.churnMode) {
      if (raw.churn30d >= 25) {
        color = colors.rose;
        size *= 1.25;
      } else if (raw.churn30d >= 12) {
        color = colors.amber;
      } else {
        color = hexToRgba(colors.cyan, 0.35);
      }
    }

    if (state.highlightedFiles.size > 0 && state.highlightedFiles.has(nodeKey)) {
      color = colors.amber;
      size *= 1.2;
      highlighted = true;
    }

    if (state.selectedNodeId) {
      const hop = state.hopByNode.get(nodeKey);
      if (nodeKey === state.selectedNodeId) {
        color = colors.cyan;
        size *= 1.3;
        zIndex = 10;
        highlighted = true;
      } else if (hop !== undefined) {
        color = hop === 1 ? colors.cyan : colors.amber;
        zIndex = 8;
        highlighted = true;
      } else {
        return {
          ...attrs,
          color: hexToRgba(state.isolated ? colors.obsidian : colors.cyan, state.isolated ? 0 : 0.14),
          label: "",
          hidden: state.isolated,
          zIndex: 0,
        };
      }
    } else if (!matchesSearch) {
      return {
        ...attrs,
        color: hexToRgba(colors.cyan, 0.12),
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
  };
}
