import type { BlastRadiusHit, GraphEdge } from "../types/galaxy";

/**
 * Computes downstream dependents (files that import/depend on `rootId`, directly or transitively)
 * via BFS over reverse edges (target -> source).
 *
 * Also returns the set of edge IDs participating in the blast radius.
 */
export function computeBlastRadius(
  rootId: string,
  edges: GraphEdge[],
  maxHops = 4
): {
  hits: BlastRadiusHit[];
  hopByNode: Map<string, number>;
  activeEdgeIds: Set<string>;
} {
  // Reverse adjacency: if A imports B (source=A, target=B),
  // then changing B impacts A (B -> A).
  const reverseAdj = new Map<string, Array<{ neighbor: string; edgeId: string }>>();

  for (const edge of edges) {
    if (edge.kind === "co-change") continue;
    const list = reverseAdj.get(edge.target) ?? [];
    list.push({ neighbor: edge.source, edgeId: edge.id });
    reverseAdj.set(edge.target, list);
  }

  const hopByNode = new Map<string, number>();
  const activeEdgeIds = new Set<string>();
  const hits: BlastRadiusHit[] = [];

  hopByNode.set(rootId, 0);
  const queue: Array<{ id: string; hop: number }> = [{ id: rootId, hop: 0 }];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.hop >= maxHops) continue;

    const dependents = reverseAdj.get(current.id) ?? [];
    for (const { neighbor, edgeId } of dependents) {
      activeEdgeIds.add(edgeId);
      if (!hopByNode.has(neighbor)) {
        const nextHop = current.hop + 1;
        hopByNode.set(neighbor, nextHop);
        hits.push({ nodeId: neighbor, hop: nextHop, direction: "downstream" });
        queue.push({ id: neighbor, hop: nextHop });
      }
    }
  }

  hits.sort((a, b) => a.hop - b.hop || a.nodeId.localeCompare(b.nodeId));
  return { hits, hopByNode, activeEdgeIds };
}
