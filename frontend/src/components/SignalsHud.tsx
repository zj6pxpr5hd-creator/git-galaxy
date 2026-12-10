import { AlertCircle, Flame, Orbit } from "lucide-react";
import type { GalaxyGraph, GraphNode } from "../types/galaxy";

interface SignalsHudProps {
  graph: GalaxyGraph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

export function SignalsHud({ graph, selectedNodeId, onSelectNode }: SignalsHudProps) {
  const cycleNodes = graph.nodes.filter((n) => n.inCycle).slice(0, 2);
  const topHubs = graph.nodes
    .filter((n) => n.isHub && !n.inCycle)
    .sort((a, b) => b.loc - a.loc)
    .slice(0, 2);
  const topChurn = [...graph.nodes]
    .filter((n) => n.churn30d > 0)
    .sort((a, b) => b.churn30d - a.churn30d)[0];

  const items: Array<{
    node: GraphNode;
    tag: string;
    tone: "rose" | "sky" | "amber";
    icon: "cycle" | "hub" | "churn";
  }> = [];

  for (const n of cycleNodes) {
    items.push({ node: n, tag: "Cycle", tone: "rose", icon: "cycle" });
  }
  for (const n of topHubs) {
    if (!items.some((i) => i.node.id === n.id)) {
      items.push({ node: n, tag: "Hub", tone: "sky", icon: "hub" });
    }
  }
  if (topChurn && !items.some((i) => i.node.id === topChurn.id)) {
    items.push({
      node: topChurn,
      tag: `${topChurn.churn30d}x churn`,
      tone: "amber",
      icon: "churn",
    });
  }

  if (items.length === 0) return null;

  return (
    <div className="glass-hud fixed bottom-5 left-5 z-20 hidden md:flex flex-col gap-1.5 rounded-2xl p-3 w-[230px]">
      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
        Key Signals
      </div>
      {items.map(({ node, tag, tone, icon }) => {
        const active = selectedNodeId === node.id;
        const toneClasses =
          tone === "rose"
            ? "text-rose-300 border-rose-500/30 bg-rose-500/10"
            : tone === "amber"
              ? "text-amber-300 border-amber-500/30 bg-amber-500/10"
              : "text-sky-300 border-sky-500/30 bg-sky-500/10";

        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelectNode(node.id)}
            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition cursor-pointer ${
              active
                ? "border-sky-400/60 bg-sky-500/15 text-white"
                : "border-slate-800/80 bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-800/70"
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              {icon === "cycle" && <AlertCircle className="h-3 w-3 shrink-0 text-rose-400" />}
              {icon === "hub" && <Orbit className="h-3 w-3 shrink-0 text-sky-400" />}
              {icon === "churn" && <Flame className="h-3 w-3 shrink-0 text-amber-400" />}
              <span className="truncate">{node.label}</span>
            </span>
            <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] ${toneClasses}`}>
              {tag}
            </span>
          </button>
        );
      })}
    </div>
  );
}
