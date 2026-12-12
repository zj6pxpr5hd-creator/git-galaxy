import { useCallback, useEffect, useMemo, useState } from "react";
import type { GalaxyGraph } from "../types/galaxy";
import { computeBlastRadius } from "../utils/blastRadius";

export function useGalaxyView(
  graph: GalaxyGraph | null,
  initialNodeId: string | null,
  repositoryId: string
) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isolated, setIsolated] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [churnMode, setChurnMode] = useState(false);
  const [commitIndex, setCommitIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    setIsolated(false);
    setIsPlaying(false);
  }, [repositoryId]);

  useEffect(() => {
    if (!graph) {
      setSelectedNodeId(null);
      setCommitIndex(0);
      return;
    }

    setCommitIndex(Math.max(0, graph.commits.length - 1));
    setSelectedNodeId(initialNodeId);
  }, [graph, initialNodeId]);

  useEffect(() => {
    if (!isPlaying || !graph || graph.commits.length === 0) return;
    const timer = window.setInterval(() => {
      setCommitIndex((current) => {
        if (current >= graph.commits.length - 1) {
          setIsPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [isPlaying, graph]);

  const selectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (!nodeId) setIsolated(false);
  }, []);

  const blast = useMemo(() => {
    if (!graph || !selectedNodeId) {
      return {
        hits: [],
        hopByNode: new Map<string, number>(),
        activeEdgeIds: new Set<string>(),
      };
    }
    return computeBlastRadius(selectedNodeId, graph.edges);
  }, [graph, selectedNodeId]);

  const highlightedFiles = useMemo(() => {
    if (!graph || graph.commits.length === 0 || commitIndex === graph.commits.length - 1) {
      return new Set<string>();
    }
    return new Set(graph.commits[commitIndex]?.filesChanged ?? []);
  }, [graph, commitIndex]);

  const selectedNode = useMemo(
    () => graph?.nodes.find((node) => node.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

  const selectCommit = useCallback((index: number) => {
    setIsPlaying(false);
    setCommitIndex(index);
  }, []);

  const reset = useCallback(() => {
    setSelectedNodeId(null);
    setIsolated(false);
    setSearchQuery("");
    setChurnMode(false);
    setIsPlaying(false);
    if (graph) setCommitIndex(Math.max(0, graph.commits.length - 1));
    setResetSignal((current) => current + 1);
  }, [graph]);

  const toggleIsolated = useCallback(() => setIsolated((current) => !current), []);
  const toggleChurnMode = useCallback(() => setChurnMode((current) => !current), []);
  const togglePlayback = useCallback(() => setIsPlaying((current) => !current), []);

  return {
    selectedNodeId,
    isolated,
    searchQuery,
    churnMode,
    commitIndex,
    isPlaying,
    resetSignal,
    blast,
    highlightedFiles,
    selectedNode,
    selectNode,
    toggleIsolated,
    setSearchQuery,
    toggleChurnMode,
    selectCommit,
    togglePlayback,
    reset,
  };
}
