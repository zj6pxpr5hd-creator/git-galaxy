export interface GalaxyColors {
  obsidian: string;
  cyan: string;
  violet: string;
  amber: string;
  rose: string;
  gold: string;
  star: string;
  label: string;
  labelStrong: string;
  canvasShadow: string;
  hoverShadow: string;
  hoverSurface: string;
}

let cachedColors: GalaxyColors | null = null;

function readToken(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function getGalaxyColors(): GalaxyColors {
  if (!cachedColors) {
    cachedColors = {
    obsidian: readToken("--galaxy-obsidian", "#060913"),
    cyan: readToken("--galaxy-cyan", "#38bdf8"),
    violet: readToken("--galaxy-violet", "#a78bfa"),
    amber: readToken("--galaxy-amber", "#f59e0b"),
    rose: readToken("--galaxy-rose", "#fb7185"),
    gold: readToken("--galaxy-gold", "#fde68a"),
    star: readToken("--galaxy-star", "#94a3b8"),
    label: readToken("--galaxy-label", "#cbd5e1"),
    labelStrong: readToken("--galaxy-label-strong", "#f8fafc"),
    canvasShadow: readToken("--galaxy-canvas-shadow", "rgba(6, 9, 19, 0.95)"),
    hoverShadow: readToken("--galaxy-hover-shadow", "rgba(0, 0, 0, 0.75)"),
    hoverSurface: readToken("--galaxy-hover-surface", "rgba(8, 13, 26, 0.94)"),
    };
  }
  return cachedColors;
}
