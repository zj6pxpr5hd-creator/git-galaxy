import { useCallback, useEffect, useState } from "react";
import type { DemoOption } from "../types/repository";
import type { GalaxyGraph } from "../types/galaxy";

const INITIAL_DEMOS: DemoOption[] = [
  { id: "all-auth", label: "all-auth (real)", url: "/demos/all-auth.json" },
  { id: "neural-mesh", label: "acme/neural-mesh (mock)", url: "/demos/neural-mesh.json" },
];

function selectInitialNode(payload: GalaxyGraph): string | null {
  const hub =
    payload.nodes.find((node) => node.isHub && node.isEntryPoint) ??
    payload.nodes.find((node) => node.isHub) ??
    payload.nodes[0];
  return hub?.id ?? null;
}

export function useRepositoryGraph() {
  const [snapshots, setSnapshots] = useState<DemoOption[]>(INITIAL_DEMOS);
  const [liveGraphs, setLiveGraphs] = useState<Record<string, GalaxyGraph>>({});
  const [activeDemoId, setActiveDemoId] = useState("all-auth");
  const [graph, setGraph] = useState<GalaxyGraph | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    const cachedLive = liveGraphs[activeDemoId];
    if (cachedLive) {
      setGraph(cachedLive);
      return () => {
        cancelled = true;
      };
    }

    const demo = snapshots.find((snapshot) => snapshot.id === activeDemoId) ?? snapshots[0];
    if (!demo?.url) return;

    fetch(demo.url)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load snapshot (${response.status})`);
        return response.json() as Promise<GalaxyGraph>;
      })
      .then((payload) => {
        if (!cancelled) setGraph(payload);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Failed to load galaxy snapshot");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeDemoId, liveGraphs, snapshots]);

  const analyzeRepository = useCallback(async (repoPath: string): Promise<string | null> => {
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath, maxCommits: 50 }),
      });

      if (!response.ok) {
        let detail = `Backend returned ${response.status}`;
        try {
          const body = (await response.json()) as { detail?: string };
          if (body.detail) detail = body.detail;
        } catch {
          // Keep the HTTP status when the server does not return JSON.
        }
        return detail;
      }

      const payload = (await response.json()) as GalaxyGraph;
      const id = `live:${repoPath}`;
      const label = `${payload.meta.repoName} (live)`;

      setLiveGraphs((current) => ({ ...current, [id]: payload }));
      setSnapshots((current) =>
        current.some((snapshot) => snapshot.id === id)
          ? current
          : [...current, { id, label }]
      );
      setActiveDemoId(id);
      return null;
    } catch {
      return "Could not reach backend at /api/analyze. Is uvicorn running on port 8000?";
    }
  }, []);

  return {
    snapshots,
    activeDemoId,
    graph,
    error,
    selectRepository: setActiveDemoId,
    analyzeRepository,
    initialNodeId: graph ? selectInitialNode(graph) : null,
  };
}
