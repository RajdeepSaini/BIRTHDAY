import { ctx2d, makeCanvas } from "./layers";
import { lin, mix, rad, rgba } from "./paint";
import { fbm1, gust, noise1, Rng } from "./rng";
import type { FrameCtx, Rect } from "./types";

/**
 * WILDFLOWERS (daisy, poppy, tulip-like, small clustered blossoms) and
 * flat-vector butterflies. Flower heads are pre-rendered sprites; stems are
 * drawn live (batched) and heads are placed at the swaying stem tip.
 */

export type FlowerKind = "daisy" | "poppy" | "tulip" | "cluster";

export interface FlowerLook {
  kind: FlowerKind;
  petal: string;
  petal2: string;
  center: string;
  /** Backlit: dark petals with a bright rim. */
  rimlit?: string;
  /** Pre-rendered softness (out-of-focus foreground). */
  soft?: number;
}

const SPRITE_PX = 112;
const heads = new Map<string, HTMLCanvasElement>();

function drawPetals(g: CanvasRenderingContext2D, look: FlowerLook, P: number, fill: (shade: number) => string | CanvasGradient) {
  const c = P / 2;
  if (look.kind === "daisy") {
    g.save();
    g.translate(c, c);
    g.scale(1, 0.74);
    for (let layer = 0; layer < 2; layer++) {
      const n = 15;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + layer * (Math.PI / n);
        g.save();
        g.rotate(a);
        g.fillStyle = fill(layer ? 0.15 : 0);
        g.beginPath();
        g.ellipse(P * 0.2, 0, P * 0.19 * (layer ? 0.9 : 1), P * 0.052, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
    g.restore();
  } else if (look.kind === "poppy") {
    g.save();
    g.translate(c, c);
    g.scale(1, 0.8);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3;
      g.save();
      g.rotate(a);
      g.fillStyle = fill(i % 2 ? 0.12 : 0);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(P * 0.12, -P * 0.2, P * 0.42, -P * 0.22, P * 0.43, 0);
      g.bezierCurveTo(P * 0.42, P * 0.22, P * 0.12, P * 0.2, 0, 0);
      g.fill();
      g.restore();
    }
    g.restore();
  } else if (look.kind === "tulip") {
    const base = c + P * 0.26;
    const tip = c - P * 0.3;
    const petal = (dx: number, rot: number, w: number, shade: number) => {
      g.save();
      g.translate(c + dx, base);
      g.rotate(rot);
      g.fillStyle = fill(shade);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-w, -P * 0.08, -w * 0.9, tip - base + P * 0.12, 0, tip - base);
      g.bezierCurveTo(w * 0.9, tip - base + P * 0.12, w, -P * 0.08, 0, 0);
      g.fill();
      g.restore();
    };
    petal(-P * 0.08, -0.22, P * 0.17, 0.25);
    petal(P * 0.08, 0.22, P * 0.17, 0.25);
    petal(0, 0, P * 0.2, 0);
  } else {
    const r = new Rng(look.petal.length * 31 + look.petal2.length);
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.05 + 0.9 * r.next());
      const d = P * r.range(0.05, 0.3);
      const bx = c + Math.cos(a) * d * 1.2 - P * 0.0;
      const by = c + P * 0.12 - Math.sin(a) * d;
      const br = P * r.range(0.05, 0.075);
      for (let k = 0; k < 5; k++) {
        const pa = (k / 5) * Math.PI * 2;
        g.fillStyle = fill(i % 3 === 0 ? 0.2 : 0);
        g.beginPath();
        g.arc(bx + Math.cos(pa) * br * 0.6, by + Math.sin(pa) * br * 0.6, br * 0.55, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

function drawCenters(g: CanvasRenderingContext2D, look: FlowerLook, P: number) {
  const c = P / 2;
  if (look.kind === "daisy") {
    g.fillStyle = rad(g, c, c, P * 0.1, [
      [0, mix(look.center, "#FFFFFF", 0.35)],
      [0.7, look.center],
      [1, mix(look.center, "#5A3010", 0.45)],
    ], c - P * 0.03, c - P * 0.03);
    g.beginPath();
    g.ellipse(c, c, P * 0.1, P * 0.08, 0, 0, Math.PI * 2);
    g.fill();
  } else if (look.kind === "poppy") {
    g.fillStyle = look.center;
    g.beginPath();
    g.ellipse(c, c, P * 0.075, P * 0.06, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = rgba("#F2D08A", 0.85);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.arc(c + Math.cos(a) * P * 0.1, c + Math.sin(a) * P * 0.08, P * 0.012, 0, Math.PI * 2);
      g.fill();
    }
  } else if (look.kind === "cluster") {
    const r = new Rng(look.petal.length * 31 + look.petal2.length);
    g.fillStyle = look.center;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.05 + 0.9 * r.next());
      const d = P * r.range(0.05, 0.3);
      r.next();
      g.beginPath();
      g.arc(c + Math.cos(a) * d * 1.2, c + P * 0.12 - Math.sin(a) * d, P * 0.016, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** Pre-renders (once) and returns the flower-head sprite for a look. */
export function flowerHead(look: FlowerLook): HTMLCanvasElement {
  const key = `${look.kind}:${look.petal}:${look.petal2}:${look.center}:${look.rimlit ?? ""}:${look.soft ?? 0}`;
  let c = heads.get(key);
  if (c) return c;
  const P = SPRITE_PX;
  c = makeCanvas(P, P);
  const g = ctx2d(c);
  const paint = (gg: CanvasRenderingContext2D) => {
    if (look.rimlit) {
      drawPetals(gg, look, P, () => look.rimlit as string);
      gg.save();
      gg.translate(P / 2, P / 2);
      gg.scale(0.86, 0.86);
      gg.translate(-P / 2, -P / 2);
      drawPetals(gg, look, P, (s) => mix(look.petal2, "#1A120F", 0.55 + s));
      gg.restore();
    } else {
      drawPetals(gg, look, P, (s) => {
        const gr = gg.createRadialGradient(P / 2, P / 2, 0, P / 2, P / 2, P * 0.45);
        gr.addColorStop(0, mix(look.petal2, "#5A1A2A", 0.25 + s));
        gr.addColorStop(0.35, mix(look.petal, "#000000", s * 0.5));
        gr.addColorStop(1, mix(look.petal2, "#FFFFFF", 0.25 - s * 0.5));
        return gr;
      });
    }
    drawCenters(gg, look, P);
  };
  if (look.soft && look.soft > 0) {
    // fake depth-of-field: stack offset, translucent copies (pre-render only)
    const tmp = makeCanvas(P, P);
    paint(ctx2d(tmp));
    const k = look.soft;
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const s = 1 + k * 0.06 * ((i % 3) - 1);
      g.globalAlpha = 0.16;
      g.setTransform(s, 0, 0, s, (P - P * s) / 2 + Math.cos(a) * P * 0.03 * k, (P - P * s) / 2 + Math.sin(a) * P * 0.03 * k);
      g.drawImage(tmp, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 0.25;
    g.drawImage(tmp, 0, 0);
    g.globalAlpha = 1;
  } else {
    paint(g);
  }
  heads.set(key, c);
  return c;
}

export interface FlowerFieldSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Flowers per world unit of width. */
  density: number;
  size: readonly [number, number];
  stem: readonly [number, number];
  looks: readonly FlowerLook[];
  stemColors: readonly string[];
  rng: Rng;
  avoid?: (x: number, y: number) => boolean;
  amp?: number;
  max?: number;
}

const FSTRIDE = 8; // x, y, stem, size, phase, lean, look, keep

export class FlowerField {
  readonly count: number;
  private d: Float32Array;
  private sprites: HTMLCanvasElement[];
  private stemColors: readonly string[];
  private amp: number;
  private maxStem: number;

  constructor(s: FlowerFieldSpec) {
    const want = Math.min(s.max ?? 220, Math.ceil((s.x1 - s.x0) * s.density));
    const rows: number[][] = [];
    let guard = 0;
    while (rows.length < want && guard++ < want * 5) {
      const x = s.rng.range(s.x0, s.x1);
      const dpt = s.rng.next();
      const y = s.y0 + (s.y1 - s.y0) * dpt;
      if (s.avoid && s.avoid(x, y)) continue;
      const k = 0.7 + 0.6 * dpt;
      rows.push([x, y, s.rng.range(s.stem[0], s.stem[1]) * k, s.rng.range(s.size[0], s.size[1]) * k, s.rng.range(0, 100), s.rng.range(-0.1, 0.1), s.rng.int(0, s.looks.length - 1), s.rng.next()]);
    }
    rows.sort((a, b) => a[1] - b[1]);
    this.count = rows.length;
    this.d = new Float32Array(rows.length * FSTRIDE);
    let maxStem = 0;
    rows.forEach((r, i) => {
      for (let k = 0; k < FSTRIDE; k++) this.d[i * FSTRIDE + k] = r[k];
      maxStem = Math.max(maxStem, r[2] + r[3]);
    });
    this.sprites = s.looks.map(flowerHead);
    this.stemColors = s.stemColors;
    this.amp = s.amp ?? 0.16;
    this.maxStem = maxStem;
  }

  draw(g: CanvasRenderingContext2D, fc: FrameCtx, vis: Rect, density = 1) {
    const d = this.d;
    const t = fc.t;
    const dens = density * fc.q.flowers;
    const amp = this.amp * fc.motion;
    const xl = vis.x - this.maxStem;
    const xr = vis.x + vis.w + this.maxStem;
    const S = fc.view.S;
    const tx = fc.view.tx;
    const ty = fc.view.ty;
    // stems + a leaf, batched per colour
    g.lineCap = "round";
    for (let c = 0; c < this.stemColors.length; c++) {
      g.strokeStyle = this.stemColors[c];
      g.fillStyle = this.stemColors[c];
      g.beginPath();
      for (let i = c; i < this.count; i += this.stemColors.length) {
        const o = i * FSTRIDE;
        if (d[o + 7] > dens) continue;
        const x = d[o];
        if (x < xl || x > xr) continue;
        const y = d[o + 1];
        const st = d[o + 2];
        const a = d[o + 5] + amp * (0.6 * fbm1(x * 1.7 + t * 0.6 + d[o + 4]) + 0.4 * gust(x, t) * fc.wind);
        const hx = x + Math.sin(a) * st;
        const hy = y - Math.cos(a) * st;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.sin(a * 0.4) * st * 0.4, y - st * 0.55, hx, hy);
      }
      g.lineWidth = 0.0032;
      g.stroke();
    }
    // heads (rotated with the stem)
    for (let i = 0; i < this.count; i++) {
      const o = i * FSTRIDE;
      if (d[o + 7] > dens) continue;
      const x = d[o];
      if (x < xl || x > xr) continue;
      const y = d[o + 1];
      const st = d[o + 2];
      const size = d[o + 3];
      const a = d[o + 5] + amp * (0.6 * fbm1(x * 1.7 + t * 0.6 + d[o + 4]) + 0.4 * gust(x, t) * fc.wind);
      const hx = x + Math.sin(a) * st;
      const hy = y - Math.cos(a) * st;
      const rot = a * 0.7 + noise1(d[o + 4]) * 0.15;
      const cs = Math.cos(rot) * S;
      const sn = Math.sin(rot) * S;
      g.setTransform(cs, sn, -sn, cs, tx + hx * S, ty + hy * S);
      g.drawImage(this.sprites[d[o + 6]], -size / 2, -size / 2, size, size);
    }
    g.setTransform(S, 0, 0, S, tx, ty);
  }
}

// --------------------------------------------------------------- butterflies
export class Butterflies {
  private n: number;
  private p: Float32Array; // cx, cy, rx, ry, phase, speed, size, color
  private colors: readonly [string, string][];
  private a = new Float32Array(2);
  private b = new Float32Array(2);

  constructor(n: number, area: Rect, rng: Rng, colors: readonly [string, string][]) {
    this.n = n;
    this.colors = colors;
    this.p = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      this.p[o] = rng.range(area.x, area.x + area.w);
      this.p[o + 1] = rng.range(area.y, area.y + area.h);
      this.p[o + 2] = area.w * rng.range(0.2, 0.4);
      this.p[o + 3] = area.h * rng.range(0.25, 0.5);
      this.p[o + 4] = rng.range(0, 100);
      this.p[o + 5] = rng.range(0.16, 0.3);
      this.p[o + 6] = rng.range(0.016, 0.024);
      this.p[o + 7] = rng.int(0, colors.length - 1);
    }
  }

  private pos(i: number, t: number, out: Float32Array) {
    const o = i * 8;
    const p = this.p;
    const ph = p[o + 4];
    const sp = p[o + 5];
    out[0] = p[o] + p[o + 2] * Math.sin(t * sp + ph) + p[o + 2] * 0.35 * noise1(t * 0.35 + ph);
    out[1] = p[o + 1] + p[o + 3] * Math.sin(t * sp * 1.7 + ph * 1.3) * 0.6 + p[o + 3] * 0.3 * noise1(t * 0.5 + ph + 9) - Math.abs(Math.sin(t * 2.1 + ph)) * 0.01;
  }

  draw(g: CanvasRenderingContext2D, fc: FrameCtx, count = this.n) {
    const a = this.a;
    const b = this.b;
    const t = fc.reduced ? fc.t * 0.25 : fc.t;
    const S = fc.view.S;
    for (let i = 0; i < Math.min(count, this.n); i++) {
      const o = i * 8;
      this.pos(i, t, a);
      this.pos(i, t - 0.06, b);
      const dir = a[0] >= b[0] ? 1 : -1;
      const size = this.p[o + 6];
      const flap = 0.2 + 0.8 * Math.abs(Math.sin(t * 10.5 + this.p[o + 4]));
      const [c1, c2] = this.colors[this.p[o + 7]];
      g.setTransform(S * size * dir, 0, 0, S * size, fc.view.tx + a[0] * S, fc.view.ty + a[1] * S);
      // far wings (darker), near wings
      for (const side of [-1, 1]) {
        const k = side < 0 ? 0.75 : 1;
        g.fillStyle = side < 0 ? mix(c1, c2, 0.5) : c1;
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(-0.15 * flap * k, -1.05, -1.0 * flap * k, -1.1, -0.95 * flap * k, -0.35);
        g.bezierCurveTo(-0.9 * flap * k, -0.05, -0.3 * flap * k, 0, 0, 0);
        g.fill();
        g.fillStyle = side < 0 ? mix(c2, "#3A1A20", 0.3) : c2;
        g.beginPath();
        g.moveTo(0, 0.05);
        g.bezierCurveTo(-0.7 * flap * k, 0.1, -0.75 * flap * k, 0.75, -0.25 * flap * k, 0.65);
        g.bezierCurveTo(-0.1 * flap * k, 0.5, 0, 0.3, 0, 0.05);
        g.fill();
      }
      g.strokeStyle = "#3A2620";
      g.lineWidth = 0.12;
      g.beginPath();
      g.moveTo(0.05, -0.45);
      g.lineTo(-0.05, 0.55);
      g.moveTo(0.05, -0.45);
      g.quadraticCurveTo(0.25, -0.8, 0.35, -0.9);
      g.stroke();
    }
    g.setTransform(S, 0, 0, S, fc.view.tx, fc.view.ty);
  }
}

/** Soft vertical gradient helper used by a few compositions for ground tints. */
export function groundTint(g: CanvasRenderingContext2D, r: Rect, top: string, bottom: string, a0: number, a1: number) {
  g.fillStyle = lin(g, 0, r.y, 0, r.y + r.h, [
    [0, rgba(top, a0)],
    [1, rgba(bottom, a1)],
  ]);
  g.fillRect(r.x, r.y, r.w, r.h);
}
