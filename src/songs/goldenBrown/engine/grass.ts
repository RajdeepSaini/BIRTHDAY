import { fbm1, gust, Rng } from "./rng";
import type { FrameCtx, Rect } from "./types";

/**
 * GRASS — hundreds of tapered blades per field, swaying with layered noise and
 * travelling gusts (never a uniform sine). Blades are stored in a flat
 * Float32Array and drawn in one path per colour bucket (back → front), so a
 * field costs a handful of fill() calls. Zero allocation per frame.
 */

export interface GrassSpec {
  x0: number;
  x1: number;
  y0: number; // back row (base y)
  y1: number; // front row
  /** Blades per world unit of width. */
  density: number;
  h: readonly [number, number];
  w: readonly [number, number];
  /** Colours from back rows to front rows. */
  colors: readonly string[];
  lean?: number;
  amp?: number;
  rng: Rng;
  avoid?: (x: number, y: number) => boolean;
  /** Rim light pass (backlit grass): drawn first, shifted toward the light. */
  rim?: { color: string; dx: number; widen: number };
  /** Nearer rows grow taller. */
  depthScale?: number;
  maxBlades?: number;
}

const STRIDE = 7; // x, y, h, w, phase, lean, keep

export class GrassField {
  readonly count: number;
  private data: Float32Array;
  private bucketStart: Int32Array;
  private colors: readonly string[];
  private amp: number;
  private rim?: GrassSpec["rim"];
  private maxH: number;

  constructor(s: GrassSpec) {
    const want = Math.min(s.maxBlades ?? 2400, Math.ceil((s.x1 - s.x0) * s.density));
    const raw: number[][] = [];
    let guard = 0;
    while (raw.length < want && guard++ < want * 4) {
      const x = s.rng.range(s.x0, s.x1);
      const d = s.rng.next();
      const y = s.y0 + (s.y1 - s.y0) * d;
      if (s.avoid && s.avoid(x, y)) continue;
      const depthK = 1 + (s.depthScale ?? 0.6) * (d - 0.5);
      const h = s.rng.range(s.h[0], s.h[1]) * depthK;
      const w = s.rng.range(s.w[0], s.w[1]) * depthK;
      const band = Math.min(s.colors.length - 1, Math.max(0, Math.floor((d + s.rng.range(-0.18, 0.18)) * s.colors.length)));
      raw.push([band, x, y, h, w, s.rng.range(0, 100), (s.lean ?? 0) + s.rng.range(-0.12, 0.12), s.rng.next()]);
    }
    raw.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    this.count = raw.length;
    this.data = new Float32Array(this.count * STRIDE);
    this.bucketStart = new Int32Array(s.colors.length + 1);
    let maxH = 0;
    raw.forEach((r, i) => {
      const o = i * STRIDE;
      this.data[o] = r[1];
      this.data[o + 1] = r[2];
      this.data[o + 2] = r[3];
      this.data[o + 3] = r[4];
      this.data[o + 4] = r[5];
      this.data[o + 5] = r[6];
      this.data[o + 6] = r[7];
      maxH = Math.max(maxH, r[3]);
    });
    for (let b = 0, i = 0; b <= s.colors.length; b++) {
      while (i < raw.length && raw[i][0] < b) i++;
      this.bucketStart[b] = i;
    }
    this.colors = s.colors;
    this.amp = s.amp ?? 0.28;
    this.rim = s.rim;
    this.maxH = maxH;
  }

  private trace(g: CanvasRenderingContext2D, fc: FrameCtx, vis: Rect, from: number, to: number, density: number, dx: number, widen: number) {
    const d = this.data;
    const t = fc.t;
    const amp = this.amp * fc.motion;
    const bias = 0.07 * fc.wind * fc.motion;
    const xl = vis.x - this.maxH;
    const xr = vis.x + vis.w + this.maxH;
    const yt = vis.y;
    const yb = vis.y + vis.h + this.maxH;
    for (let i = from; i < to; i++) {
      const o = i * STRIDE;
      if (d[o + 6] > density) continue;
      const x = d[o];
      const y = d[o + 1];
      if (x < xl || x > xr || y < yt || y > yb) continue;
      const h = d[o + 2];
      const w = d[o + 3] * widen;
      const a = d[o + 5] + bias + amp * (0.55 * fbm1(x * 1.4 + t * 0.55 + d[o + 4]) + 0.45 * gust(x, t) * fc.wind);
      const sa = Math.sin(a);
      const tx = x + sa * h + dx;
      const ty = y - Math.cos(a) * h;
      const cx = x + Math.sin(a * 0.45) * h * 0.55 + dx * 0.5;
      const cy = y - h * 0.58;
      g.moveTo(x - w, y);
      g.quadraticCurveTo(cx - w * 0.35, cy, tx, ty);
      g.quadraticCurveTo(cx + w * 0.35, cy, x + w, y);
    }
  }

  draw(g: CanvasRenderingContext2D, fc: FrameCtx, vis: Rect, density = 1) {
    const dens = density * fc.q.grass;
    for (let b = 0; b < this.colors.length; b++) {
      const from = this.bucketStart[b];
      const to = this.bucketStart[b + 1];
      if (to <= from) continue;
      if (this.rim) {
        g.fillStyle = this.rim.color;
        g.beginPath();
        this.trace(g, fc, vis, from, to, dens, this.rim.dx, this.rim.widen);
        g.fill();
      }
      g.fillStyle = this.colors[b];
      g.beginPath();
      this.trace(g, fc, vis, from, to, dens, 0, 1);
      g.fill();
    }
  }
}
