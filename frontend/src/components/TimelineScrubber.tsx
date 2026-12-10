import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { CommitEntry } from "../types/galaxy";

interface TimelineScrubberProps {
  commits: CommitEntry[];
  activeIndex: number;
  isPlaying: boolean;
  onSelectIndex: (index: number) => void;
  onTogglePlay: () => void;
}

export function TimelineScrubber({
  commits,
  activeIndex,
  isPlaying,
  onSelectIndex,
  onTogglePlay,
}: TimelineScrubberProps) {
  if (commits.length === 0) return null;

  const commit = commits[activeIndex] ?? commits[commits.length - 1];
  const isHead = activeIndex === commits.length - 1;

  return (
    <div className="glass-hud fixed bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-2xl px-4 py-3 w-[min(460px,calc(100vw-2.5rem))]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectIndex(Math.max(0, activeIndex - 1))}
            disabled={activeIndex <= 0}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800/80 disabled:opacity-30 cursor-pointer"
            aria-label="Previous commit"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="rounded-lg border border-slate-700/60 bg-slate-800/70 p-1.5 text-sky-300 transition hover:border-sky-400/50 hover:bg-slate-800 cursor-pointer"
            aria-label={isPlaying ? "Pause commit playback" : "Play commit history"}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => onSelectIndex(Math.min(commits.length - 1, activeIndex + 1))}
            disabled={activeIndex >= commits.length - 1}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800/80 disabled:opacity-30 cursor-pointer"
            aria-label="Next commit"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="text-sky-300">{commit.shortSha}</span>
          <span className="text-slate-500">|</span>
          <span className={isHead ? "text-emerald-400 font-semibold" : "text-slate-300"}>
            {isHead ? "HEAD" : `#${activeIndex + 1}`}
          </span>
          {commit.relativeTime && (
            <>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400">{commit.relativeTime}</span>
            </>
          )}
        </div>
      </div>

      {/* Slider */}
      <div className="mt-2.5 flex items-center gap-2.5 font-mono text-[11px]">
        <span className="text-slate-500">{commits[0].shortSha}</span>
        <input
          type="range"
          min={0}
          max={commits.length - 1}
          value={activeIndex}
          onChange={(e) => onSelectIndex(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
        />
        <span className={isHead ? "text-sky-400 font-semibold" : "text-slate-400"}>HEAD</span>
      </div>

      {/* Commit message preview */}
      <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
        <span className="truncate">{commit.message}</span>
        <span className="shrink-0 text-slate-500">{commit.filesChanged.length} files</span>
      </div>
    </div>
  );
}
