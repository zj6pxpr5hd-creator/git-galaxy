import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function GlassPanel({ children, className = "", ...props }: GlassPanelProps) {
  return (
    <div className={`glass-hud ${className}`} {...props}>
      {children}
    </div>
  );
}

type IconButtonVariant = "ghost" | "surface";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  children: ReactNode;
}

const iconButtonVariants: Record<IconButtonVariant, string> = {
  ghost: "text-slate-300 hover:bg-slate-800/80",
  surface:
    "border border-slate-700/60 bg-slate-800/70 text-sky-300 hover:border-sky-400/50 hover:bg-slate-800",
};

export function IconButton({
  variant = "ghost",
  children,
  className = "",
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`rounded-lg p-1.5 transition disabled:opacity-30 cursor-pointer ${iconButtonVariants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

type BadgeTone = "sky" | "rose" | "amber" | "violet" | "neutral";

interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  shape?: "pill" | "tag";
  children: ReactNode;
}

const badgeTones: Record<BadgeTone, string> = {
  sky: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  rose: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  violet: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  neutral: "border-slate-600/50 bg-slate-800/70 text-slate-300",
};

export function StatusBadge({
  tone = "neutral",
  shape = "pill",
  children,
  className = "",
  ...props
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border ${shape === "pill" ? "rounded-full" : "rounded"} ${badgeTones[tone]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
