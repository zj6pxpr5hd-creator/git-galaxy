import { useCallback, useEffect, useMemo, useState } from "react";
import { GalaxyCanvas } from "./components/GalaxyCanvas";
import { InspectorDrawer } from "./components/InspectorDrawer";
import { SignalsHud } from "./components/SignalsHud";
import { TimelineScrubber } from "./components/TimelineScrubber";
import { TopHud, type DemoOption } from "./components/TopHud";
import type { GalaxyGraph } from "./types/galaxy";
import { computeBlastRadius } from "./utils/blastRadius";

const INITIAL_DEMOS: DemoOption[] = [
  { id: "all-auth", label: "all-auth (real)", url: "/demos/all-auth.json" },
  { id: "neural-mesh", label: "acme/neural-mesh (mock)", url: "/demos/neural-mesh.json" },
];

function selectInitialNode(payload: GalaxyGraph): string | null {
  const hub =
    payload.nodes.find((n) => n.isHub && n.isEntryPoint) ??
    payload.nodes.find((n) => n.isHub) ??
    payload.nodes[0];
  return hub ? hub.id : null;
}

export function App() {
  const [snapshots, setSnapshots] = useState<DemoOption[]>(INITIAL_DEMOS);
  const [liveGraphs, setLiveGraphs] = useState<Record<string, GalaxyGraph>>({});
  const [activeDemoId, setActiveDemoId] = useState<string>("all-auth");
  const [graph, setGraph] = useState<GalaxyGraph | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isolated, setIsolated] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [churnMode, setChurnMode] = useState(false);
  const [commitIndex, setCommitIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    setError(null);
    setIsolated(false);
    setIsPlaying(false);

    const cachedLive = liveGraphs[activeDemoId];
    if (cachedLive) {
      setGraph(cachedLive);
      setCommitIndex(Math.max(0, cachedLive.commits.length - 1));
      setSelectedNodeId(selectInitialNode(cachedLive));
      return;
    }

    const demo = snapshots.find((d) => d.id === activeDemoId) ?? snapshots[0];
    if (!demo?.url) return;

    fetch(demo.url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load snapshot (${res.status})`);
        return res.json() as Promise<GalaxyGraph>;
      })
      .then((payload) => {
        setGraph(payload);
        setCommitIndex(Math.max(0, payload.commits.length - 1));
        setSelectedNodeId(selectInitialNode(payload));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load galaxy snapshot");
      });
  }, [activeDemoId, liveGraphs, snapshots]);

  const handleAnalyzeRepo = useCallback(async (repoPath: string): Promise<string | null> => {
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath, maxCommits: 50 }),
      });

      if (!res.ok) {
        let detail = `Backend returned ${res.status}`;
        try {
          const body = (await res.json()) as { detail?: string };
          if (body.detail) detail = body.detail;
        } catch {
          // ignore non-JSON error body
        }
        return detail;
      }

      const payload = (await res.json()) as GalaxyGraph;
      const id = `live:${repoPath}`;
      const label = `${payload.meta.repoName} (live)`;

      setLiveGraphs((prev) => ({ ...prev, [id]: payload }));
      setSnapshots((prev) => {
        const exists = prev.some((s) => s.id === id);
        return exists ? prev : [...prev, { id, label }];
      });
      setActiveDemoId(id);
      return null;
    } catch {
      return "Could not reach backend at /api/analyze. Is uvicorn running on port 8000?";
    }
  }, []);

  // Auto-advance timeline when playing
  useEffect(() => {
    if (!isPlaying || !graph || graph.commits.length === 0) return;
    const timer = window.setInterval(() => {
      setCommitIndex((prev) => {
        if (prev >= graph.commits.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [isPlaying, graph]);

  const handleSelectNode = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
    if (!nodeId) setIsolated(false);
  }, []);

  const handleResetGalaxy = useCallback(() => {
    setSelectedNodeId(null);
    setIsolated(false);
    setSearchQuery("");
    setChurnMode(false);
    setIsPlaying(false);
    if (graph) setCommitIndex(Math.max(0, graph.commits.length - 1));
    setResetSignal((n) => n + 1);
  }, [graph]);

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
    if (!graph || graph.commits.length === 0) return new Set<string>();
    const isHead = commitIndex === graph.commits.length - 1;
    if (isHead) return new Set<string>();
    const commit = graph.commits[commitIndex];
    return new Set(commit?.filesChanged ?? []);
  }, [graph, commitIndex]);

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

  if (error) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#060913] font-mono text-sm text-rose-400">
        {error}
      </div>
    );
  }

  if (!graph) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#060913] font-mono text-sm text-sky-400">
        Initializing Aether Observatory...
      </div>
    );
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#060913]">
      <GalaxyCanvas
        data={graph}
        selectedNodeId={selectedNodeId}
        hopByNode={blast.hopByNode}
        activeEdgeIds={blast.activeEdgeIds}
        isolated={isolated}
        searchQuery={searchQuery}
        churnMode={churnMode}
        highlightedFiles={highlightedFiles}
        resetSignal={resetSignal}
        onSelectNode={handleSelectNode}
      />

      <TopHud
        meta={graph.meta}
        demos={snapshots}
        activeDemoId={activeDemoId}
        onSelectDemo={setActiveDemoId}
        onAnalyzeRepo={handleAnalyzeRepo}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        churnMode={churnMode}
        onToggleChurnMode={() => setChurnMode((v) => !v)}
        onResetGalaxy={handleResetGalaxy}
      />

      <InspectorDrawer
        node={selectedNode}
        summary={selectedNode ? graph.summaries[selectedNode.id] : undefined}
        blastHits={blast.hits}
        isolated={isolated}
        onToggleIsolate={() => setIsolated((v) => !v)}
        onSelectNode={handleSelectNode}
        onClose={() => handleSelectNode(null)}
      />

      <TimelineScrubber
        commits={graph.commits}
        activeIndex={commitIndex}
        isPlaying={isPlaying}
        onSelectIndex={(idx) => {
          setIsPlaying(false);
          setCommitIndex(idx);
        }}
        onTogglePlay={() => setIsPlaying((p) => !p)}
      />

      <SignalsHud
        graph={graph}
        selectedNodeId={selectedNodeId}
        onSelectNode={handleSelectNode}
      />
    </main>
  );
}

export default App;
