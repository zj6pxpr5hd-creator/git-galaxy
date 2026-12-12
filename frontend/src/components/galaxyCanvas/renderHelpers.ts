import type { Settings } from "sigma/settings";
import type { ClusterNode } from "../../types/galaxy";
import { getGalaxyColors } from "./theme";

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function findCoreClusterId(clusters: ClusterNode[]): string | null {
  let coreId: string | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const cluster of clusters) {
    const distance = Math.hypot(cluster.x, cluster.y);
    if (distance < closestDistance) {
      coreId = cluster.id;
      closestDistance = distance;
    }
  }
  return coreId;
}

export const drawDarkNodeLabel: Settings["defaultDrawNodeLabel"] = (
  context,
  data,
  settings
) => {
  if (!data.label) return;
  const size = settings.labelSize;
  const font = settings.labelFont;
  const weight = settings.labelWeight;
  const color = settings.labelColor.attribute
    ? (data[settings.labelColor.attribute] as string | undefined) ||
      settings.labelColor.color ||
    getGalaxyColors().label
    : settings.labelColor.color || getGalaxyColors().label;

  context.font = `${weight} ${size}px ${font}`;
  context.save();
  context.shadowColor = getGalaxyColors().canvasShadow;
  context.shadowBlur = 4;
  context.fillStyle = color;
  context.fillText(data.label, data.x + data.size + 5, data.y + size / 3);
  context.restore();
};

export const drawDarkNodeHover: Settings["defaultDrawNodeHover"] = (
  context,
  data,
  settings
) => {
  const size = settings.labelSize;
  const font = settings.labelFont;
  const weight = settings.labelWeight;
  const colors = getGalaxyColors();
  context.font = `${weight} ${size}px ${font}`;

  const accent = typeof data.color === "string" && data.color.startsWith("#")
    ? data.color
    : colors.cyan;
  const padX = 8;
  const padY = 4;

  context.save();
  if (typeof data.label === "string" && data.label.length > 0) {
    const textWidth = context.measureText(data.label).width;
    const boxX = data.x + data.size + 4;
    const boxHeight = size + padY * 2;
    const boxY = data.y - boxHeight / 2;
    const boxWidth = textWidth + padX * 2;
    const r = 6;

    context.shadowColor = colors.hoverShadow;
    context.shadowBlur = 12;
    context.fillStyle = colors.hoverSurface;
    context.beginPath();
    context.roundRect(boxX, boxY, boxWidth, boxHeight, r);
    context.fill();

    context.shadowBlur = 0;
    context.strokeStyle = hexToRgba(accent, 0.55);
    context.lineWidth = 1;
    context.stroke();

    context.fillStyle = colors.labelStrong;
    context.fillText(data.label, boxX + padX, data.y + size / 3);
  }

  context.strokeStyle = hexToRgba(accent, 0.85);
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(data.x, data.y, data.size + 3, 0, Math.PI * 2);
  context.stroke();
  context.restore();
};
