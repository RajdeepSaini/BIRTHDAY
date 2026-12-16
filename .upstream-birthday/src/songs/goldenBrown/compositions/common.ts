import { GOLDEN_BROWN as GB, type Palette } from "../config";
import { extentFor, paintLayer } from "../engine/layers";
import type { DrawFn, Extents, FrameCtx, LayerDrawable, LiveDrawable, Rect } from "../engine/types";
import { cloudSprite, type BarkPal, type CanopyPal } from "../engine/paint";
import type { FlowerLook } from "../engine/flora";
import { mod, Rng } from "../engine/rng";
import { Ambient, type AmbientSpec, type Swirl } from "../engine/particles";
import type { SunLook } from "../engine/lighting";

/** Everything a composition builder needs. */
export interface BuildEnv {
  A: number; // viewport aspect (w / h)
  ppu: number; // layer pixels per world unit at res 1
  budget: number; // max pixels per layer canvas
  reduced: boolean;
  pal: Palette;
}

/** How far up the C1 camera starts for the opening roll-down (world units). */
export const ROLL_FROM = 1.35;

/** Intro compositions: the camera stays centred (push-in + look-around only). */
export const introExtents = (rollFrom = 0): Extents => ({
  x0: 0,
  x1: 0,
  y0: -rollFrom,
  y1: 0,
  zMin: 1,
  look: GB.interaction.lookRange,
});

/** Layer-space rect for parallax f, optionally clamped to a content band. */
export function rectFor(env: BuildEnv, ext: Extents, f: number, top = -Infinity, bottom = Infinity): Rect {
  const r = extentFor(f, ext, env.A);
  const y0 = Math.max(r.y, top);
  const y1 = Math.min(r.y + r.h, bottom);
  return { x: r.x, y: y0, w: r.w, h: Math.max(0.02, y1 - y0) };
}

export function layer(
  env: BuildEnv,
  rect: Rect,
  f: number,
  res: number,
  paint: (g: CanvasRenderingContext2D, r: Rect) => void,
  opts: { alpha?: (fc: FrameCtx) => number; minZoom?: number } = {},
): LayerDrawable {
  return {
    kind: "layer",
    layer: paintLayer(rect, f, env.ppu * res, env.budget, (g) => paint(g, rect)),
    alpha: opts.alpha,
    minZoom: opts.minZoom,
  };
}

export function live(f: number, draw: DrawFn, opts: Partial<Omit<LiveDrawable, "kind" | "f" | "draw">> = {}): LiveDrawable {
  return { kind: "live", f, draw, ...opts };
}

export const canopyPal = (p: Palette): CanopyPal => ({
  deep: p.emeraldDeep,
  dark: p.emerald,
  mid: p.forest,
  light: p.leaf,
  highlight: p.sageLight,
  dapple: p.sunlit,
});

export const barkPal = (): BarkPal => ({ dark: "#271F17", mid: "#4A3A29", light: "#8E7150" });

export const sunLook = (p: Palette): SunLook => ({ core: p.sunCore, glow: p.sunGlow, rays: p.light });

export const meadowLooks = (p: Palette): FlowerLook[] => [
  { kind: "daisy", petal: p.petalCream, petal2: p.petalBlush, center: p.petalGold },
  { kind: "poppy", petal: p.petalRose, petal2: p.petalPink, center: p.petalWine },
  { kind: "tulip", petal: p.petalPink, petal2: p.petalCream, center: p.petalPink },
  { kind: "cluster", petal: p.petalBlush, petal2: p.petalCream, center: p.petalGold },
  { kind: "daisy", petal: p.petalGold, petal2: p.petalCream, center: "#B4772A" },
  { kind: "tulip", petal: p.petalGold, petal2: p.petalCream, center: p.petalGold },
  { kind: "poppy", petal: p.petalWine, petal2: p.petalRose, center: "#2A0C14" },
  { kind: "daisy", petal: p.petalCream, petal2: p.petalCream, center: p.petalGold },
];

/** Grass tones ordered BACK → FRONT: far rows lighter and hazier, near rows richer (atmospheric perspective). */
export const grassTones = (p: Palette) => ({
  sunny: [p.lime, p.sage, p.leaf, p.forest] as const,
  deep: [p.leaf, p.forest, p.emerald, p.emeraldDeep] as const,
  soft: [p.sunlit, p.lime, p.sageLight, p.sage] as const,
});

/** Drifting cloud sprites (pre-rendered once). */
export function clouds(env: BuildEnv, seed: number, f: number, area: Rect, n: number, size: readonly [number, number], speed: number): LiveDrawable {
  const rng = new Rng(seed);
  const ppu = Math.min(env.ppu * 0.4, 460);
  const p = env.pal;
  const list = Array.from({ length: n }, () => {
    const w = rng.range(size[0], size[1]);
    const h = w * rng.range(0.32, 0.46);
    return {
      s: cloudSprite(rng, w, h, ppu, p.sunCore, p.skyHigh, p.skyPeach),
      x: rng.range(area.x, area.x + area.w),
      y: rng.range(area.y, area.y + area.h),
      v: speed * rng.range(0.6, 1.4),
      a: rng.range(0.7, 1),
    };
  });
  return live(f, (g, fc, _vis, alpha) => {
    for (const c of list) {
      const span = area.w + c.s.w;
      const x = area.x - c.s.w + mod(c.x - area.x + c.s.w + fc.t * c.v * fc.motion, span);
      g.globalAlpha = alpha * c.a;
      g.drawImage(c.s.canvas, x, c.y, c.s.w, c.s.h);
    }
    g.globalAlpha = alpha;
  });
}

/** Petals / motes drawable. */
export function ambient(f: number, spec: AmbientSpec, opts: { additive?: boolean; frac?: number; swirl?: (fc: FrameCtx) => Swirl | undefined; boost?: (fc: FrameCtx) => number } = {}): LiveDrawable {
  const a = new Ambient(spec);
  return live(
    f,
    (g, fc, _vis, alpha) => a.draw(g, fc, opts.frac ?? 1, opts.swirl?.(fc), alpha * (opts.boost ? opts.boost(fc) : 1)),
    { blend: opts.additive ? "lighter" : undefined },
  );
}

/** Standard petal + mote pair for an intro composition. */
export function airborne(env: BuildEnv, seed: number, hw: number, y0: number, y1: number, petalShare = 0.6, moteShare = 0.7): LiveDrawable[] {
  const p = env.pal;
  return [
    ambient(0.9, {
      kind: "mote",
      count: Math.round(GB.particles.motes * moteShare),
      area: { x: -hw - 0.15, y: y0, w: hw * 2 + 0.3, h: y1 - y0 },
      seed: seed + 1,
      colors: [p.light, p.sunCore, p.lightWarm],
      size: [0.006, 0.016],
      drift: [0.008, -0.006],
      life: [5, 11],
      sway: 0.05,
      alpha: 0.85,
    }, { additive: true }),
    ambient(1.12, {
      kind: "petal",
      count: Math.round(GB.particles.petals * petalShare),
      area: { x: -hw - 0.25, y: y0 - 0.1, w: hw * 2 + 0.5, h: y1 - y0 + 0.3 },
      seed: seed + 2,
      colors: [p.petalPink, p.petalCream, p.petalBlush, p.petalGold],
      size: [0.012, 0.022],
      drift: [0.035, 0.016],
      life: [7, 13],
      sway: 0.06,
    }),
  ];
}
