import type { ClusterNode, GalaxyGraph } from "../../types/galaxy";
import {
  getGalaxyClusterStats,
  hexToRgba,
  type GalaxyClusterStats,
} from "./renderHelpers";
import { getGalaxyColors } from "./theme";

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const STARFIELD_SEED = 0x6a09e667;
const NEBULA_SIZE = 192;

function hashString(value: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function hashNumber(value: number, seed: number): number {
  return hashString(String(Math.round(value * 1000)), seed);
}

function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function latticeValue(x: number, y: number, seed: number): number {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);
  const top = latticeValue(x0, y0, seed) * (1 - tx) + latticeValue(x0 + 1, y0, seed) * tx;
  const bottom =
    latticeValue(x0, y0 + 1, seed) * (1 - tx) + latticeValue(x0 + 1, y0 + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
}

function fractalNoise(x: number, y: number, seed: number): number {
  let total = 0;
  let weight = 0;
  let amplitude = 0.58;

  for (let octave = 0; octave < 4; octave++) {
    const frequency = 1 << (octave + 1);
    total += valueNoise(x * frequency, y * frequency, seed + octave * 7919) * amplitude;
    weight += amplitude;
    amplitude *= 0.5;
  }

  return total / weight;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "");
  const value = Number.parseInt(clean, 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function mixColor(from: Rgb, to: Rgb, amount: number): Rgb {
  return {
    r: from.r + (to.r - from.r) * amount,
    g: from.g + (to.g - from.g) * amount,
    b: from.b + (to.b - from.b) * amount,
  };
}

function createClusterNebula(cluster: ClusterNode, nodeCount: number, density: number) {
  const texture = document.createElement("canvas");
  texture.width = NEBULA_SIZE;
  texture.height = NEBULA_SIZE;
  const ctx = texture.getContext("2d");
  if (!ctx) return null;

  let seed = hashString(cluster.id, 0x811c9dc5);
  seed = hashNumber(cluster.x, seed);
  seed = hashNumber(cluster.y, seed);
  seed = hashNumber(nodeCount, seed);
  seed = hashNumber(density, seed);

  const color = hexToRgb(cluster.color);
  const base = hexToRgb(getGalaxyColors().obsidian);
  const colors = getGalaxyColors();
  const violet = hexToRgb(colors.violet);
  const cyan = hexToRgb(colors.cyan);
  const image = ctx.createImageData(NEBULA_SIZE, NEBULA_SIZE);
  const maxOpacity = 0.15 + Math.min(0.08, density * 0.055 + Math.log1p(nodeCount) * 0.006);
  const lanePhase = ((seed >>> 8) / 0x1000000) * Math.PI * 2;
  const orientation = (((seed >>> 16) / 0x10000) * Math.PI) % Math.PI;
  const sinAngle = Math.sin(orientation);
  const cosAngle = Math.cos(orientation);

  for (let py = 0; py < NEBULA_SIZE; py++) {
    const rawV = (py / (NEBULA_SIZE - 1)) * 2 - 1;
    for (let px = 0; px < NEBULA_SIZE; px++) {
      const rawU = (px / (NEBULA_SIZE - 1)) * 2 - 1;
      const u = rawU * cosAngle - rawV * sinAngle;
      const v = rawU * sinAngle + rawV * cosAngle;
      const broadNoise = fractalNoise(u * 0.75 + 1.2, v * 0.75 - 0.8, seed);
      const detailNoise = fractalNoise(u * 1.8 - 2.4, v * 1.8 + 1.1, seed ^ 0x9e3779b9);
      const warpX = u + (broadNoise - 0.5) * 0.42;
      const warpY = v + (detailNoise - 0.5) * 0.2;
      const warpedRadius = Math.hypot(warpX * 0.78, warpY * 1.14);
      const edgeFade = 1 - smoothstep((warpedRadius - 0.12) / 0.92);
      const field = broadNoise * 0.64 + detailNoise * 0.36;
      const cloudDetail = smoothstep((field - 0.32) / 0.46);
      const laneY = 0.16 * Math.sin(warpX * 3.5 + lanePhase) - 0.08;
      const laneDistance = Math.abs(warpY - laneY);
      const dustLane = (1 - smoothstep((laneDistance - 0.012) / 0.055)) * edgeFade;
      const knotA = Math.exp(-(((warpX + 0.24) ** 2) / 0.18 + ((warpY - 0.12) ** 2) / 0.1));
      const knotB = Math.exp(-(((warpX - 0.38) ** 2) / 0.12 + ((warpY + 0.18) ** 2) / 0.16));
      const cloud = edgeFade * (0.2 + cloudDetail * 0.8) * (0.72 + Math.max(knotA, knotB) * 0.28);
      const dustAmount = Math.min(0.72, dustLane * 0.62);
      const accent = mixColor(violet, cyan, smoothstep((warpX + 0.7) / 1.4));
      const tinted = mixColor(color, accent, cloudDetail * 0.34);
      const tint = mixColor(tinted, base, dustAmount);
      const alpha = Math.round(255 * Math.max(cloud * maxOpacity, dustAmount * 0.075));
      const index = (py * NEBULA_SIZE + px) * 4;

      image.data[index] = tint.r;
      image.data[index + 1] = tint.g;
      image.data[index + 2] = tint.b;
      image.data[index + 3] = alpha;
    }
  }

  ctx.putImageData(image, 0, 0);
  return texture;
}

export function createClusterNebulaTextures(
  data: GalaxyGraph,
  stats: GalaxyClusterStats = getGalaxyClusterStats(data)
) {
  const { nodeCountByCluster, incidentEdgesByCluster } = stats;
  const maxNodeCount = Math.max(1, ...nodeCountByCluster.values());
  const textures = new Map<string, HTMLCanvasElement>();

  for (const cluster of data.clusters) {
    const nodeCount = nodeCountByCluster.get(cluster.id) ?? 0;
    const incidentEdges = incidentEdgesByCluster.get(cluster.id) ?? 0;
    const density = Math.min(1, incidentEdges / Math.max(1, nodeCount * 2));
    const texture = createClusterNebula(cluster, nodeCount, density);
    if (texture) textures.set(cluster.id, texture);
  }

  return { ...stats, textures, maxNodeCount };
}

function drawStarfield(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const colors = getGalaxyColors();
  const random = makeRandom(STARFIELD_SEED);
  const area = width * height;
  const starCount = Math.min(2200, Math.max(260, Math.round(area / 780)));
  const starColors = [colors.labelStrong, colors.star, colors.violet];

  for (let index = 0; index < starCount; index++) {
    const x = random() * width;
    const y = random() * height;
    const bandCenter = height * (0.68 - (x / Math.max(1, width) - 0.5) * 0.34);
    const bandDistance = Math.abs(y - bandCenter) / Math.max(1, height * 0.19);
    const bandDensity = Math.exp(-bandDistance * bandDistance * 2.2);
    const layer = random();
    const radius = layer > 0.985 ? 1.25 + random() * 0.7 : layer > 0.72 ? 0.65 : 0.35;
    const alpha =
      (layer > 0.985 ? 0.48 : layer > 0.72 ? 0.24 : 0.1 + random() * 0.1) +
      bandDensity * (layer > 0.72 ? 0.1 : 0.06);
    const color = starColors[Math.floor(random() * starColors.length)];

    ctx.fillStyle = hexToRgba(color, alpha);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (radius > 1.2) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 4.5);
      glow.addColorStop(0, hexToRgba(color, alpha * 0.28));
      glow.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function renderGalaxyBackdrop(canvas: HTMLCanvasElement) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width <= 0 || height <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.floor(width * dpr);
  const pixelHeight = Math.floor(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = getGalaxyColors().obsidian;
  ctx.fillRect(0, 0, width, height);
  drawStarfield(ctx, width, height);
  ctx.restore();
}
