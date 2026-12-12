import { useState } from "react";
import { Flame, FolderPlus, Loader2, RotateCcw, Search, Sparkles } from "lucide-react";
import { GlassPanel } from "./ui/Primitives";
import type { RepoMeta } from "../types/galaxy";
import type { DemoOption } from "../types/repository";

interface TopHudProps {
  meta: RepoMeta;
  demos: DemoOption[];
  activeDemoId: string;
  onSelectDemo: (id: string) => void;
  onAnalyzeRepo: (repoPath: string) => Promise<string | null>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  churnMode: boolean;
  onToggleChurnMode: () => void;
  onResetGalaxy: () => void;
}

export function TopHud({
  meta,
  demos,
  activeDemoId,
  onSelectDemo,
  onAnalyzeRepo,
  searchQuery,
  onSearchChange,
  churnMode,
  onToggleChurnMode,
  onResetGalaxy,
}: TopHudProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [repoPath, setRepoPath] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = repoPath.trim();
    if (!trimmed || isAnalyzing) return;

    setIsAnalyzing(true);
    setError(null);
    const err = await onAnalyzeRepo(trimmed);
    setIsAnalyzing(false);

    if (err) {
      setError(err);
    } else {
      setRepoPath("");
      setIsOpen(false);
    }
  };
  return (
    <div className="pointer-events-none fixed top-5 left-5 z-20 flex flex-wrap items-center gap-3">
      {/* Brand + Repo Pill */}
      <GlassPanel className="pointer-events-auto flex items-center gap-4 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-60" />
            <span className="galaxy-dot-glow relative inline-flex h-2.5 w-2.5 rounded-full bg-sky-400" />
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-slate-100">
              Your repository, as a galaxy
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              {meta.mode === "static-demo" ? "STATIC SNAPSHOT" : "LIVE LOCAL"}
            </div>
          </div>
        </div>

        <div className="h-7 w-px bg-slate-700/60" />

        <div className="flex items-center gap-2 font-mono text-xs">
          <select
            value={activeDemoId}
            onChange={(e) => onSelectDemo(e.target.value)}
            className="rounded-lg bg-slate-900/80 px-2 py-1 text-sky-300 border border-slate-700/60 outline-none focus:border-sky-400/60 cursor-pointer"
            aria-label="Select repository snapshot"
          >
            {demos.map((d) => (
              <option key={d.id} value={d.id} className="bg-[#0a1020] text-slate-200">
                {d.label}
              </option>
            ))}
          </select>
          <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[11px] text-slate-300 border border-slate-700/60">
            {meta.branch}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsOpen((v) => !v);
              setError(null);
            }}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
              isOpen
                ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                : "border-slate-700/60 bg-slate-900/70 text-slate-300 hover:border-sky-400/40 hover:text-sky-300"
            }`}
            title="Analyze a local repository"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Generate galaxy</span>
          </button>
        </div>
      </GlassPanel>

      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className="glass-hud pointer-events-auto absolute top-full left-0 mt-2 w-[380px] rounded-xl p-3 space-y-2"
        >
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Analyze Local Repository
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={repoPath}
              onChange={(e) => setRepoPath(e.target.value)}
              placeholder="/Users/you/Code/my-repo"
              autoFocus
              className="flex-1 rounded-lg bg-slate-900/80 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 border border-slate-700/70 outline-none focus:border-sky-400/60"
            />
            <button
              type="submit"
              disabled={isAnalyzing || !repoPath.trim()}
              className="flex items-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 disabled:opacity-40 cursor-pointer"
            >
              {isAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isAnalyzing ? "Scanning" : "Analyze"}
            </button>
          </div>
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 font-mono text-[11px] text-rose-300">
              {error}
            </div>
          )}
        </form>
      )}

      {/* Controls: Reset, Search, Churn Heatmap */}
      <GlassPanel className="pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-2">
        <button
          type="button"
          onClick={onResetGalaxy}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800/80 hover:text-sky-300 cursor-pointer"
          title="Reset camera and selection"
        >
          <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
          Reset Galaxy
        </button>

        <div className="h-5 w-px bg-slate-700/60" />

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search module..."
            className="w-44 rounded-lg bg-slate-900/70 py-1.5 pl-8 pr-3 font-mono text-xs text-slate-200 placeholder-slate-500 outline-none border border-slate-800 focus:border-sky-400/60 transition"
          />
        </div>

        <button
          type="button"
          onClick={onToggleChurnMode}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer border ${
            churnMode
              ? "border-amber-400/50 bg-amber-500/15 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.2)]"
              : "border-transparent text-slate-300 hover:bg-slate-800/80"
          }`}
          title="Highlight 30-day commit churn hotspots"
        >
          <Flame className={`h-3.5 w-3.5 ${churnMode ? "text-amber-400" : "text-slate-400"}`} />
          Churn
        </button>

        <div className="hidden xl:flex items-center gap-1.5 pl-1 font-mono text-[11px] text-slate-400">
          <Sparkles className="h-3 w-3 text-violet-400" />
          <span>{meta.totalFiles} files</span>
        </div>
      </GlassPanel>
    </div>
  );
}
