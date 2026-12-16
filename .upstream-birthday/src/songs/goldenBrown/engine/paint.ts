import { ctx2d, makeCanvas } from "./layers";
import { fbm1, noise1, Rng } from "./rng";

/**
 * PRE-RENDER PAINTERS (run once at load, never per frame).
 * Paper-cut shapes with rich gradients: skies, rolling hills with baked grass
 * texture, layered clouds, leafy canopies, trunks, and soft light sprites.
 */

export type Stops = ReadonlyArray<readonly [number, string]>;

/** Parses "#rgb", "#rrggbb" or "rgb(a)(…)" — so mixed colours can be mixed again. */
function toRgb(c: string): [number, number, number] {
  if (c.charCodeAt(0) === 35) {
    let h = c.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = c.match(/[0-9.]+/g);
  return m && m.length >= 3 ? [Number(m[0]), Number(m[1]), Number(m[2])] : [0, 0, 0];
}

const hex2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");

/** Mix two colours; always returns "#rrggbb". */
export function mix(a: string, b: string, t: number): string {
  const A = toRgb(a);
  const B = toRgb(b);
  const k = Math.min(1, Math.max(0, t));
  return `#${hex2(A[0] + (B[0] - A[0]) * k)}${hex2(A[1] + (B[1] - A[1]) * k)}${hex2(A[2] + (B[2] - A[2]) * k)}`;
}

/** Any colour → "rgba(r,g,b,a)". */
export function rgba(c: string, alpha: number): string {
  const [r, g, b] = toRgb(c);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function lin(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(Math.min(1, Math.max(0, o)), c);
  return gr;
}

export function rad(g: CanvasRenderingContext2D, x: number, y: number, r: number, stops: Stops, fx = x, fy = y, r0 = 0) {
  const gr = g.createRadialGradient(fx, fy, r0, x, y, Math.max(1e-4, r));
  for (const [o, c] of stops) gr.addColorStop(Math.min(1, Math.max(0, o)), c);
  return gr;
}

// ------------------------------------------------------------------ sprites
const sprites = new Map<string, HTMLCanvasElement>();
function cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = sprites.get(key);
  if (!c) {
    c = make();
    sprites.set(key, c);
  }
  return c;
}

/** Soft radial glow (for additive light). */
export function glowSprite(color: string, size = 128): HTMLCanvasElement {
  return cached(`glow:${color}:${size}`, () => {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const h = size / 2;
    g.fillStyle = rad(g, h, h, h, [
      [0, rgba(color, 1)],
      [0.16, rgba(color, 0.72)],
      [0.4, rgba(color, 0.26)],
      [0.7, rgba(color, 0.07)],
      [1, rgba(color, 0)],
    ]);
    g.fillRect(0, 0, size, size);
    return c;
  });
}

/** Out-of-focus disc with a faint brighter rim (bokeh). */
export function bokehSprite(color: string, size = 128): HTMLCanvasElement {
  return cached(`bokeh:${color}:${size}`, () => {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const h = size / 2;
    g.fillStyle = rad(g, h, h, h, [
      [0, rgba(color, 0.32)],
      [0.72, rgba(color, 0.42)],
      [0.86, rgba(color, 0.6)],
      [0.95, rgba(color, 0.18)],
      [1, rgba(color, 0)],
    ]);
    g.fillRect(0, 0, size, size);
    return c;
  });
}

/** A soft shaft of light: bright core fading sideways and toward the far end. */
export function beamSprite(color: string, w = 64, h = 512): HTMLCanvasElement {
  return cached(`beam:${color}:${w}:${h}`, () => {
    const c = makeCanvas(w, h);
    const g = ctx2d(c);
    g.fillStyle = lin(g, 0, 0, w, 0, [
      [0, rgba(color, 0)],
      [0.3, rgba(color, 0.55)],
      [0.5, rgba(color, 1)],
      [0.7, rgba(color, 0.55)],
      [1, rgba(color, 0)],
    ]);
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = lin(g, 0, 0, 0, h, [
      [0, "rgba(0,0,0,0)"],
      [0.12, "rgba(0,0,0,0.9)"],
      [0.55, "rgba(0,0,0,0.55)"],
      [1, "rgba(0,0,0,0)"],
    ]);
    g.fillRect(0, 0, w, h);
    return c;
  });
}

/** Horizontal glint streak (water shimmer, sun reflection). */
export function streakSprite(color: string, w = 160, h = 18): HTMLCanvasElement {
  return cached(`streak:${color}:${w}`, () => {
    const c = makeCanvas(w, h);
    const g = ctx2d(c);
    g.fillStyle = rad(g, w / 2, h / 2, w / 2, [
      [0, rgba(color, 1)],
      [0.35, rgba(color, 0.45)],
      [1, rgba(color, 0)],
    ]);
    g.setTransform(1, 0, 0, h / w, 0, (h - (h * h) / w) / 2);
    g.fillRect(0, 0, w, w);
    return c;
  });
}

/** God rays: soft wedges radiating from the centre. */
export function raysSprite(color: string, count = 18, size = 768, seed = 7): HTMLCanvasElement {
  return cached(`rays:${color}:${count}:${size}:${seed}`, () => {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const h = size / 2;
    const r = new Rng(seed);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r.range(-0.12, 0.12);
      const wdt = r.range(0.025, 0.075);
      const len = h * r.range(0.65, 1);
      g.fillStyle = rad(g, h, h, len, [
        [0, rgba(color, 0.0)],
        [0.08, rgba(color, r.range(0.25, 0.5))],
        [0.6, rgba(color, 0.12)],
        [1, rgba(color, 0)],
      ]);
      g.beginPath();
      g.moveTo(h, h);
      g.arc(h, h, len, a - wdt, a + wdt);
      g.closePath();
      g.fill();
    }
    return c;
  });
}

/** Four-point glint. */
export function sparkleSprite(color: string, size = 48): HTMLCanvasElement {
  return cached(`sparkle:${color}:${size}`, () => {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const h = size / 2;
    g.fillStyle = rad(g, h, h, h * 0.45, [
      [0, rgba(color, 1)],
      [1, rgba(color, 0)],
    ]);
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = "lighter";
    for (const [w, l] of [
      [0.06, 1],
      [0.04, 0.7],
    ] as const) {
      g.fillStyle = lin(g, 0, h, size, h, [
        [0, rgba(color, 0)],
        [0.5, rgba(color, 0.9)],
        [1, rgba(color, 0)],
      ]);
      g.fillRect(h - h * l, h - size * w * 0.5, size * l, size * w);
      g.fillStyle = lin(g, h, 0, h, size, [
        [0, rgba(color, 0)],
        [0.5, rgba(color, 0.9)],
        [1, rgba(color, 0)],
      ]);
      g.fillRect(h - size * w * 0.5, h - h * l, size * w, size * l);
    }
    return c;
  });
}

/** A single petal (teardrop with a soft vein highlight). */
export function petalSprite(color: string, edge: string, size = 40): HTMLCanvasElement {
  return cached(`petal:${color}:${edge}:${size}`, () => {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const h = size / 2;
    g.translate(h, h);
    g.beginPath();
    g.moveTo(0, -h * 0.9);
    g.bezierCurveTo(h * 0.75, -h * 0.55, h * 0.6, h * 0.55, 0, h * 0.85);
    g.bezierCurveTo(-h * 0.6, h * 0.55, -h * 0.75, -h * 0.55, 0, -h * 0.9);
    g.fillStyle = rad(g, -h * 0.2, -h * 0.25, h * 1.1, [
      [0, mix(color, "#FFFFFF", 0.35)],
      [0.55, color],
      [1, edge],
    ]);
    g.fill();
    g.strokeStyle = rgba("#FFFFFF", 0.35);
    g.lineWidth = size * 0.03;
    g.beginPath();
    g.moveTo(0, -h * 0.6);
    g.quadraticCurveTo(h * 0.08, 0, 0, h * 0.6);
    g.stroke();
    return c;
  });
}

// -------------------------------------------------------------------- sky
export interface SkySpec {
  top: number;
  bottom: number;
  x0: number;
  x1: number;
  horizon: number; // y of the brightest band
  stops: Stops; // 0 = top … 1 = horizon
  below: string; // colour under the horizon
  sun?: { x: number; y: number; r: number; core: string; glow: string; strength?: number };
  glare?: { x: number; y: number; r: number; color: string; alpha: number };
  cirrus?: { count: number; color: string; rng: Rng; y0: number; y1: number };
}

export function sky(g: CanvasRenderingContext2D, s: SkySpec) {
  g.fillStyle = lin(
    g,
    0,
    s.top,
    0,
    s.horizon,
    s.stops,
  );
  g.fillRect(s.x0, s.top, s.x1 - s.x0, s.horizon - s.top);
  g.fillStyle = lin(g, 0, s.horizon, 0, s.bottom, [
    [0, s.stops[s.stops.length - 1][1]],
    [0.25, s.below],
    [1, s.below],
  ]);
  g.fillRect(s.x0, s.horizon - 0.001, s.x1 - s.x0, s.bottom - s.horizon + 0.002);
  if (s.cirrus) {
    const r = s.cirrus.rng;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < s.cirrus.count; i++) {
      const y = r.range(s.cirrus.y0, s.cirrus.y1);
      const x = r.range(s.x0, s.x1);
      const w = r.range(0.25, 0.7);
      g.setTransform(g.getTransform().scale(1, 0.12));
      g.fillStyle = rad(g, x, y / 0.12, w, [
        [0, rgba(s.cirrus.color, 0.16)],
        [1, rgba(s.cirrus.color, 0)],
      ]);
      g.fillRect(x - w, y / 0.12 - w, w * 2, w * 2);
      g.setTransform(g.getTransform().scale(1, 1 / 0.12));
    }
    g.restore();
  }
  if (s.glare) {
    const gl = s.glare;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = rad(g, gl.x, gl.y, gl.r, [
      [0, rgba(gl.color, gl.alpha)],
      [0.35, rgba(gl.color, gl.alpha * 0.45)],
      [1, rgba(gl.color, 0)],
    ]);
    g.fillRect(gl.x - gl.r, gl.y - gl.r, gl.r * 2, gl.r * 2);
    g.restore();
  }
  if (s.sun) {
    const su = s.sun;
    const k = su.strength ?? 1;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = rad(g, su.x, su.y, su.r * 9, [
      [0, rgba(su.glow, 0.55 * k)],
      [0.18, rgba(su.glow, 0.3 * k)],
      [0.5, rgba(su.glow, 0.1 * k)],
      [1, rgba(su.glow, 0)],
    ]);
    g.fillRect(su.x - su.r * 9, su.y - su.r * 9, su.r * 18, su.r * 18);
    g.restore();
  }
}

// ------------------------------------------------------------------ hills
export interface HillSpec {
  x0: number;
  x1: number;
  base: number;
  bottom: number;
  waves: ReadonlyArray<readonly [number, number, number]>; // [cycles per unit, amplitude, phase]
  noise?: number;
  /** Gaussian rises: [centre x, width, height]. */
  bumps?: ReadonlyArray<readonly [number, number, number]>;
  top: string;
  low: string;
  rim?: { color: string; width: number; alpha: number };
  haze?: { color: string; alpha: number; depth: number };
  texture?: { density: number; colors: readonly string[]; len: readonly [number, number]; width: number; depth: number; lean?: number };
  trees?: { count: number; size: readonly [number, number]; colors: readonly [string, string, string]; haze: string; hazeAlpha: number };
  rng: Rng;
}

export type Surface = (x: number) => number;

/** A rolling hill band. Returns its surface function so other things can stand on it. */
export function hill(g: CanvasRenderingContext2D, s: HillSpec): Surface {
  const off = s.rng.range(0, 500);
  const surf: Surface = (x) => {
    let y = s.base;
    for (const [f, a, p] of s.waves) y -= a * Math.sin(x * f * Math.PI * 2 + p);
    if (s.noise) y -= s.noise * fbm1(x * 3.1 + off);
    if (s.bumps) for (const [bx, bw, bh] of s.bumps) y -= bh * Math.exp(-(((x - bx) / bw) ** 2));
    return y;
  };
  const n = Math.max(40, Math.ceil((s.x1 - s.x0) * 90));
  const path = new Path2D();
  path.moveTo(s.x0 - 0.01, s.bottom);
  let minY = Infinity;
  let prevX = s.x0 - 0.01;
  let prevY = surf(prevX);
  path.lineTo(prevX, prevY);
  for (let i = 1; i <= n; i++) {
    const x = s.x0 - 0.01 + ((s.x1 - s.x0 + 0.02) * i) / n;
    const y = surf(x);
    path.quadraticCurveTo(prevX, prevY, (prevX + x) / 2, (prevY + y) / 2);
    prevX = x;
    prevY = y;
    if (y < minY) minY = y;
  }
  path.lineTo(prevX, prevY);
  path.lineTo(s.x1 + 0.01, s.bottom);
  path.closePath();

  g.fillStyle = lin(g, 0, minY, 0, s.bottom, [
    [0, s.top],
    [Math.min(0.9, 0.18 / Math.max(0.05, s.bottom - minY)), mix(s.top, s.low, 0.35)],
    [1, s.low],
  ]);
  g.fill(path);

  if (s.trees) {
    const T = s.trees;
    for (let i = 0; i < T.count; i++) {
      const x = s.rng.range(s.x0, s.x1);
      const y = surf(x) + 0.003;
      const r = s.rng.range(T.size[0], T.size[1]);
      g.fillStyle = T.colors[0];
      g.fillRect(x - r * 0.08, y - r * 0.9, r * 0.16, r * 0.9);
      for (let k = 0; k < 3; k++) {
        const bx = x + (k - 1) * r * 0.45 + s.rng.range(-0.1, 0.1) * r;
        const by = y - r * (1.1 + (k === 1 ? 0.35 : 0)) + s.rng.range(-0.1, 0.1) * r;
        const br = r * s.rng.range(0.5, 0.7);
        g.fillStyle = rad(g, bx, by, br, [
          [0, T.colors[2]],
          [0.6, T.colors[1]],
          [1, T.colors[0]],
        ], bx - br * 0.35, by - br * 0.4);
        g.beginPath();
        g.ellipse(bx, by, br, br * 0.9, 0, 0, Math.PI * 2);
        g.fill();
      }
      if (T.hazeAlpha > 0) {
        g.fillStyle = rgba(T.haze, T.hazeAlpha);
        g.beginPath();
        g.ellipse(x, y - r * 1.2, r * 1.1, r * 1.1, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  if (s.texture) {
    const T = s.texture;
    const count = Math.ceil((s.x1 - s.x0) * T.density);
    g.lineCap = "round";
    g.lineWidth = T.width;
    for (let ci = 0; ci < T.colors.length; ci++) {
      g.strokeStyle = T.colors[ci];
      g.beginPath();
      for (let i = ci; i < count; i += T.colors.length) {
        const x = s.rng.range(s.x0, s.x1);
        const sy = surf(x);
        const d = s.rng.pow(1.7);
        const y = sy + d * T.depth;
        const len = (T.len[0] + (T.len[1] - T.len[0]) * s.rng.next()) * (0.45 + 0.9 * d);
        const lean = (T.lean ?? 0.25) * len * (s.rng.next() - 0.35);
        g.moveTo(x, y);
        g.quadraticCurveTo(x + lean * 0.3, y - len * 0.6, x + lean, y - len);
      }
      g.stroke();
    }
  }

  if (s.rim) {
    g.save();
    g.clip(path);
    g.strokeStyle = rgba(s.rim.color, s.rim.alpha);
    g.lineWidth = s.rim.width;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const x = s.x0 + ((s.x1 - s.x0) * i) / n;
      const y = surf(x) + s.rim.width * 0.35;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    g.restore();
  }

  if (s.haze) {
    g.save();
    g.clip(path);
    g.fillStyle = lin(g, 0, minY, 0, minY + s.haze.depth, [
      [0, rgba(s.haze.color, s.haze.alpha)],
      [1, rgba(s.haze.color, 0)],
    ]);
    g.fillRect(s.x0 - 0.02, minY - 0.01, s.x1 - s.x0 + 0.04, s.haze.depth + 0.02);
    g.restore();
  }
  return surf;
}

// ----------------------------------------------------------------- clouds
export interface CloudSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function cloudSprite(rng: Rng, w: number, h: number, ppu: number, light: string, mid: string, shade: string): CloudSprite {
  const c = makeCanvas(w * ppu, h * ppu);
  const g = ctx2d(c);
  g.scale(c.width / w, c.height / h);
  const puffs = rng.int(9, 14);
  for (let i = 0; i < puffs; i++) {
    const u = rng.range(0.1, 0.9);
    const cx = u * w;
    const hump = Math.sin(Math.PI * u);
    const cy = h * (0.68 - 0.32 * hump * rng.range(0.6, 1.1));
    const r = h * rng.range(0.2, 0.34) * (0.55 + 0.6 * hump);
    g.fillStyle = rad(g, cx, cy, r, [
      [0, rgba(light, 0.96)],
      [0.55, rgba(mid, 0.82)],
      [1, rgba(mid, 0)],
    ], cx - r * 0.25, cy - r * 0.35);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  }
  // flat-ish base
  g.fillStyle = rad(g, w / 2, h * 0.74, w * 0.45, [
    [0, rgba(mid, 0.6)],
    [1, rgba(mid, 0)],
  ]);
  g.setTransform(g.getTransform().scale(1, 0.25));
  g.fillRect(0, (h * 0.74) / 0.25 - w * 0.45, w, w * 0.9);
  g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
  // warm underside + bright top (painted only where the cloud already is)
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = lin(g, 0, h * 0.4, 0, h, [
    [0, rgba(shade, 0)],
    [1, rgba(shade, 0.55)],
  ]);
  g.fillRect(0, 0, w, h);
  g.fillStyle = lin(g, 0, 0, 0, h * 0.5, [
    [0, rgba("#FFFFFF", 0.4)],
    [1, rgba("#FFFFFF", 0)],
  ]);
  g.fillRect(0, 0, w, h);
  return { canvas: c, w, h };
}

// ----------------------------------------------------------------- foliage
export function leafyBlob(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, rng: Rng, jag = 0.09, squash = 0.9) {
  const n = 28;
  const ph = rng.range(0, Math.PI * 2);
  const lobes = rng.int(5, 8);
  g.beginPath();
  for (let j = 0; j <= n; j++) {
    const a = (j / n) * Math.PI * 2;
    const rr = r * (1 + 0.08 * Math.sin(a * lobes + ph) + (j % 2 ? jag : -jag * 0.35) + (rng.next() - 0.5) * 0.05);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr * squash;
    if (j) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
}

export interface CanopyPal {
  deep: string;
  dark: string;
  mid: string;
  light: string;
  highlight: string;
  dapple: string;
}

/** Canopy built from overlapping gradient blobs with leafy edges, lit from (lx, ly). */
export function canopy(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rng: Rng,
  pal: CanopyPal,
  lx: number,
  ly: number,
  density = 1,
) {
  const passes = [
    { col: pal.deep, n: 13, off: -0.2, s: [0.3, 0.42], side: -1 },
    { col: pal.dark, n: 15, off: -0.06, s: [0.25, 0.37], side: -1 },
    { col: pal.mid, n: 15, off: 0.12, s: [0.2, 0.32], side: -0.2 },
    { col: pal.light, n: 11, off: 0.3, s: [0.15, 0.25], side: 0.1 },
    { col: pal.highlight, n: 8, off: 0.45, s: [0.09, 0.16], side: 0.35 },
  ] as const;
  const m = Math.min(rx, ry);
  for (const p of passes) {
    const count = Math.ceil(p.n * density);
    for (let k = 0; k < count; k++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = Math.sqrt(rng.next()) * 0.8;
      const nx = Math.cos(a) * rr;
      const ny = Math.sin(a) * rr;
      if (nx * lx + ny * ly < p.side - 0.4) continue;
      const x = cx + nx * rx + lx * p.off * rx * 0.5;
      const y = cy + ny * ry + ly * p.off * ry * 0.5;
      const r = rng.range(p.s[0], p.s[1]) * m * 1.25;
      g.fillStyle = rad(g, x, y, r, [
        [0, mix(p.col, pal.highlight, 0.22)],
        [0.55, p.col],
        [1, mix(p.col, pal.deep, 0.3)],
      ], x + lx * r * 0.45, y + ly * r * 0.45);
      leafyBlob(g, x, y, r, rng, 0.085);
      g.fill();
    }
  }
  // dappled light on the lit side
  const dn = Math.ceil(46 * density);
  for (let i = 0; i < dn; i++) {
    const a = rng.range(0, Math.PI * 2);
    const rr = Math.sqrt(rng.next()) * 0.85;
    const nx = Math.cos(a) * rr;
    const ny = Math.sin(a) * rr;
    if (nx * lx + ny * ly < 0.05) continue;
    const r = rng.range(0.012, 0.035) * m * 2.2;
    g.fillStyle = rgba(pal.dapple, rng.range(0.25, 0.6));
    g.beginPath();
    g.ellipse(cx + nx * rx, cy + ny * ry, r, r * 0.7, rng.range(0, 3), 0, Math.PI * 2);
    g.fill();
  }
}

export interface BarkPal {
  dark: string;
  mid: string;
  light: string;
}

/** Tapered trunk with root flare, bark lines and a few branches. light: −1 lit from left, 1 from right. */
export function trunk(
  g: CanvasRenderingContext2D,
  x: number,
  yBase: number,
  yTop: number,
  wBase: number,
  wTop: number,
  bend: number,
  pal: BarkPal,
  light: number,
  rng: Rng,
  branches = 3,
) {
  const H = yBase - yTop;
  for (let b = 0; b < branches; b++) {
    const side = b % 2 ? 1 : -1;
    const sx = x + bend + side * wTop * 0.2;
    const sy = yTop + H * rng.range(0.02, 0.22);
    const ex = sx + side * H * rng.range(0.2, 0.42);
    const ey = sy - H * rng.range(0.18, 0.4);
    const w = wTop * rng.range(0.28, 0.45);
    g.fillStyle = pal.dark;
    g.beginPath();
    g.moveTo(sx - w, sy + w);
    g.quadraticCurveTo((sx + ex) / 2 - side * w, (sy + ey) / 2 + w * 0.6, ex, ey);
    g.quadraticCurveTo((sx + ex) / 2 + side * w * 0.2, (sy + ey) / 2 + w * 1.4, sx + w, sy + w * 1.6);
    g.closePath();
    g.fill();
  }
  g.beginPath();
  g.moveTo(x - wBase * 0.9, yBase + 0.004);
  g.quadraticCurveTo(x - wBase * 0.52, yBase - wBase * 0.18, x - wBase * 0.45, yBase - wBase * 0.65);
  g.bezierCurveTo(x - wBase * 0.4 + bend * 0.3, yBase - H * 0.45, x - wTop * 0.5 + bend * 0.85, yTop + H * 0.18, x - wTop * 0.5 + bend, yTop);
  g.lineTo(x + wTop * 0.5 + bend, yTop);
  g.bezierCurveTo(x + wTop * 0.5 + bend * 0.85, yTop + H * 0.18, x + wBase * 0.4 + bend * 0.3, yBase - H * 0.45, x + wBase * 0.45, yBase - wBase * 0.65);
  g.quadraticCurveTo(x + wBase * 0.52, yBase - wBase * 0.18, x + wBase * 0.95, yBase + 0.004);
  g.closePath();
  const L = light >= 0;
  g.fillStyle = lin(g, x - wBase, 0, x + wBase, 0, L
    ? [
        [0, pal.dark],
        [0.45, pal.dark],
        [0.72, pal.mid],
        [0.9, pal.light],
        [1, pal.mid],
      ]
    : [
        [0, pal.mid],
        [0.1, pal.light],
        [0.28, pal.mid],
        [0.55, pal.dark],
        [1, pal.dark],
      ]);
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = rgba(pal.dark, 0.55);
  g.lineWidth = wBase * 0.04;
  for (let i = 0; i < 9; i++) {
    const u = rng.range(-0.4, 0.4);
    g.beginPath();
    let px = x + u * wBase;
    g.moveTo(px, yBase);
    for (let k = 1; k <= 8; k++) {
      const yy = yBase - (H * k) / 8;
      px = x + u * (wBase + (wTop - wBase) * (k / 8)) + bend * (k / 8) + noise1(i * 7 + k) * wBase * 0.04;
      g.lineTo(px, yy);
    }
    g.stroke();
  }
  g.restore();
}
