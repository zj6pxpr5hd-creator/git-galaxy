import { AlertTriangle, Crosshair, X } from "lucide-react";
import type { BlastRadiusHit, GraphNode, NodeSummary } from "../types/galaxy";

interface InspectorDrawerProps {
  node: GraphNode | null;
  summary: NodeSummary | undefined;
  blastHits: BlastRadiusHit[];
  isolated: boolean;
  onToggleIsolate: () => void;
  onSelectNode: (nodeId: string) => void;
  onClose: () => void;
}

export function InspectorDrawer({
  node,
  summary,
  blastHits,
  isolated,
  onToggleIsolate,
  onSelectNode,
  onClose,
}: InspectorDrawerProps) {
  if (!node) return null;

  const badgeLabel = node.inCycle
    ? "CIRCULAR DEPENDENCY"
    : node.isHub
      ? "ARCHITECTURAL HUB"
      : node.role === "data"
        ? "DATA / CONFIG LAYER"
        : "MODULE";

  const badgeStyle = node.inCycle
    ? "border-rose-400/40 bg-rose-500/15 text-rose-300"
    : node.isHub
      ? "border-sky-400/40 bg-sky-500/15 text-sky-300"
      : node.role === "data"
        ? "border-violet-400/40 bg-violet-500/15 text-violet-300"
        : "border-slate-600/50 bg-slate-800/70 text-slate-300";

  return (
    <aside className="glass-hud fixed top-5 right-5 z-20 flex max-h-[calc(100vh-2.5rem)] w-[360px] flex-col rounded-2xl p-5 text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${badgeStyle}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {badgeLabel}
          </span>
          <span className="font-mono text-[11px] text-slate-400 truncate max-w-[100px]">
            {node.clusterId}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800/80 hover:text-slate-100 cursor-pointer"
          aria-label="Close inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* File Path */}
      <h2 className="mt-3 font-mono text-sm font-semibold text-white break-all">
        {node.path}
      </h2>

      {/* AI Summary */}
      <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
        {summary ? (
          <>
            <p>{summary.summary}</p>
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{summary.riskNote}</span>
            </div>
          </>
        ) : (
          <p className="text-slate-400 italic">
            No cached summary yet. Connect the local Python backend to generate an on-demand Gemini Flash summary.
          </p>
        )}
      </div>

      {/* Metrics */}
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-700/50 bg-slate-900/60 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Lines</div>
          <div className="mt-1 font-mono text-base font-semibold text-slate-100">
            {node.loc.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-700/50 bg-slate-900/60 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Complexity</div>
          <div className="mt-1 font-mono text-base font-semibold text-sky-400">
            {node.complexity.toFixed(1)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-amber-300/80">30d Churn</div>
          <div className="mt-1 font-mono text-base font-semibold text-amber-400">
            {node.churn30d}
          </div>
        </div>
      </div>

      {/* Blast Radius Dependents */}
      <div className="mt-5 flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Blast Radius Dependents
        </span>
        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300 border border-sky-400/30">
          {blastHits.length}
        </span>
      </div>

      <div className="mt-2.5 flex-1 space-y-1.5 overflow-y-auto pr-1 min-h-[120px]">
        {blastHits.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-3 font-mono text-xs text-slate-500">
            No downstream dependents detected.
          </div>
        ) : (
          blastHits.map((hit) => (
            <button
              key={hit.nodeId}
              type="button"
              onClick={() => onSelectNode(hit.nodeId)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-800/90 bg-slate-900/65 px-3 py-2 text-left font-mono text-xs text-slate-200 transition hover:border-sky-400/40 hover:bg-slate-800/80 cursor-pointer"
            >
              <span className="truncate pr-2">{hit.nodeId}</span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  hit.hop === 1
                    ? "bg-sky-500/15 text-sky-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                H+{hit.hop}
              </span>
            </button>
          ))
        )}
      </div>

      {/* Isolate Blast Radius CTA */}
      <button
        type="button"
        onClick={onToggleIsolate}
        className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
          isolated
            ? "bg-amber-400 text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.45)] hover:bg-amber-300"
            : "bg-sky-400 text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.4)] hover:bg-sky-300"
        }`}
      >
        <Crosshair className="h-4 w-4" />
        {isolated ? "Show Full Galaxy" : "Isolate Blast Radius"}
      </button>
    </aside>
  );
}
