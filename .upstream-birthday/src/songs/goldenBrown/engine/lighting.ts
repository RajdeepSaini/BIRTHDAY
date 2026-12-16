import { ctx2d, makeCanvas } from "./layers";
import { beamSprite, glowSprite, lin, rad, raysSprite, rgba, sparkleSprite } from "./paint";
import { fbm1, noise1 } from "./rng";
import type { FrameCtx } from "./types";

/**
 * LIGHT: sun disc + glow + slowly turning god rays, lens flare ghosts, soft
 * shafts through leaves, and a pre-rendered vignette. Everything here is drawn
 * with additive blending over pre-rendered gradients — no per-frame filters.
 */

export interface SunLook {
  core: string;
  glow: string;
  rays: string;
}

/** Sun at (x, y) in the current layer transform. `rays` 0–1. */
export function drawSun(g: CanvasRenderingContext2D, fc: FrameCtx, x: number, y: number, r: number, look: SunLook, rays: number, alpha: number) {
  const S = fc.view.S;
  const sx = fc.view.tx + x * S;
  const sy = fc.view.ty + y * S;
  const pulse = 1 + 0.04 * noise1(fc.t * 0.7);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const glow = glowSprite(look.glow, 256);
  const R = r * S * 7.5 * pulse;
  g.globalAlpha = alpha * 0.85;
  g.drawImage(glow, sx - R, sy - R, R * 2, R * 2);
  const core = glowSprite(look.core, 128);
  const C = r * S * 2.1;
  g.globalAlpha = alpha;
  g.drawImage(core, sx - C, sy - C, C * 2, C * 2);
  if (rays > 0.01 && fc.q.secondary) {
    const spr = raysSprite(look.rays, 20, 768, 11);
    const RR = r * S * 15;
    const rot = fc.t * 0.025 * fc.motion;
    g.globalAlpha = alpha * rays * (0.75 + 0.25 * fbm1(fc.t * 0.3));
    g.setTransform(Math.cos(rot), Math.sin(rot), -Math.sin(rot), Math.cos(rot), sx, sy);
    g.drawImage(spr, -RR, -RR, RR * 2, RR * 2);
    const rot2 = -rot * 0.6 + 0.3;
    g.globalAlpha *= 0.6;
    g.setTransform(Math.cos(rot2), Math.sin(rot2), -Math.sin(rot2), Math.cos(rot2), sx, sy);
    g.drawImage(spr, -RR * 0.8, -RR * 0.8, RR * 1.6, RR * 1.6);
  }
  g.globalAlpha = 1;
  g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
}

/** Lens flare ghosts along the line from the sun through the screen centre. Screen space. */
export function drawFlare(g: CanvasRenderingContext2D, fc: FrameCtx, sunX: number, sunY: number, colors: readonly string[], alpha: number) {
  const W = fc.view.W;
  const H = fc.view.H;
  const sx = fc.view.tx + sunX * fc.view.S;
  const sy = fc.view.ty + sunY * fc.view.S;
  const cx = W / 2;
  const cy = H / 2;
  const m = Math.min(W, H);
  const ghosts = [
    [0.35, 0.05, 0.22],
    [0.62, 0.11, 0.14],
    [0.95, 0.03, 0.3],
    [1.25, 0.16, 0.1],
    [1.6, 0.07, 0.16],
  ];
  g.setTransform(1, 0, 0, 1, 0, 0);
  ghosts.forEach(([k, r, a], i) => {
    const gx = sx + (cx - sx) * k * 2;
    const gy = sy + (cy - sy) * k * 2;
    const R = r * m;
    g.globalAlpha = alpha * a;
    g.drawImage(glowSprite(colors[i % colors.length], 128), gx - R, gy - R, R * 2, R * 2);
  });
  const sp = sparkleSprite(colors[0], 96);
  const R = m * 0.22 * (1 + 0.05 * noise1(fc.t));
  g.globalAlpha = alpha * 0.7;
  g.drawImage(sp, sx - R, sy - R, R * 2, R * 2);
  g.globalAlpha = 1;
}

export interface BeamSpec {
  x: number;
  y: number;
  angle: number; // radians (0 = straight down)
  length: number;
  width: number;
  alpha: number;
  phase: number;
}

/** Soft light shafts (layer space). */
export function drawBeams(g: CanvasRenderingContext2D, fc: FrameCtx, beams: readonly BeamSpec[], color: string, alpha: number) {
  const spr = beamSprite(color, 64, 512);
  const S = fc.view.S;
  for (let i = 0; i < beams.length; i++) {
    const b = beams[i];
    const flicker = 0.6 + 0.4 * (0.5 + 0.5 * fbm1(fc.t * 0.35 * fc.motion + b.phase));
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const sx = (b.width * S) / spr.width;
    const sy = (b.length * S) / spr.height;
    g.globalAlpha = alpha * b.alpha * flicker;
    g.setTransform(c * sx, s * sx, -s * sy, c * sy, fc.view.tx + b.x * S, fc.view.ty + b.y * S);
    g.drawImage(spr, -spr.width / 2, 0);
  }
  g.globalAlpha = 1;
  g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
}

/** Horizon glow / mist band (layer space, additive). */
export function drawHaze(g: CanvasRenderingContext2D, fc: FrameCtx, x0: number, x1: number, y: number, h: number, color: string, alpha: number) {
  const drift = fbm1(fc.t * 0.05) * 0.02;
  g.globalAlpha = alpha;
  g.fillStyle = lin(g, 0, y - h, 0, y + h, [
    [0, rgba(color, 0)],
    [0.5, rgba(color, 0.9)],
    [1, rgba(color, 0)],
  ]);
  g.fillRect(x0, y - h + drift, x1 - x0, h * 2);
  g.globalAlpha = 1;
}

/** Ground dapples: soft light spots that slide as the canopy sways (layer space, additive). */
export function drawDapples(g: CanvasRenderingContext2D, fc: FrameCtx, spots: Float32Array, color: string, alpha: number) {
  const spr = glowSprite(color, 64);
  const S = fc.view.S;
  const n = spots.length / 4;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const sway = noise1(fc.t * 0.4 * fc.motion + spots[o + 3]) * 0.012;
    const x = spots[o] + sway;
    const y = spots[o + 1];
    const r = spots[o + 2];
    const tw = 0.55 + 0.45 * (0.5 + 0.5 * noise1(fc.t * 0.9 * fc.motion + spots[o + 3] * 3));
    g.globalAlpha = alpha * tw;
    g.setTransform(S, 0, 0, S * 0.42, fc.view.tx + x * S, fc.view.ty + y * S);
    g.drawImage(spr, -r, -r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
  g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
}

let vig: { c: HTMLCanvasElement; key: string } | null = null;

/** Gentle warm vignette, pre-rendered at a small size and stretched. */
export function vignette(W: number, H: number, color: string, strength: number): HTMLCanvasElement {
  const key = `${Math.round(W / 8)}:${Math.round(H / 8)}:${color}:${strength}`;
  if (vig && vig.key === key) return vig.c;
  const w = Math.max(64, Math.round(W / 4));
  const h = Math.max(64, Math.round(H / 4));
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  const r = Math.hypot(w, h) / 2;
  g.fillStyle = rad(g, w / 2, h * 0.46, r, [
    [0, rgba(color, 0)],
    [0.55, rgba(color, 0)],
    [0.85, rgba(color, strength * 0.55)],
    [1, rgba(color, strength)],
  ]);
  g.fillRect(0, 0, w, h);
  vig = { c, key };
  return c;
}
