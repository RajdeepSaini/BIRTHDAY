import type { Cam, Drawable, Extents, FrameCtx, Rect, Shot } from "./types";

/**
 * LAYERS + PARALLAX CAMERA
 *
 * Every depth layer is painted ONCE into an offscreen canvas in world units
 * (1 unit = viewport height). Each frame a layer is only translated/scaled:
 *
 *   screen = centre + (P − cam · f) · S,   S = unit · zoom · (1 + push · f)
 *
 * f < 1 is far (moves less), f > 1 is foreground (moves and grows more).
 */

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext("2d");
  if (!g) throw new Error("[golden-brown] 2D canvas is unavailable");
  return g;
}

export interface Layer {
  canvas: HTMLCanvasElement;
  rect: Rect;
  f: number;
}

/** Paints a layer in world units. The resolution is capped by a pixel budget (soft layers upscale well). */
export function paintLayer(
  rect: Rect,
  f: number,
  ppuWanted: number,
  budget: number,
  paint: (g: CanvasRenderingContext2D, ppu: number) => void,
): Layer {
  let ppu = Math.max(8, ppuWanted);
  const area = rect.w * rect.h * ppu * ppu;
  if (area > budget) ppu *= Math.sqrt(budget / area);
  ppu = Math.min(ppu, 4096 / Math.max(rect.w, 1e-6), 4096 / Math.max(rect.h, 1e-6));
  const c = makeCanvas(rect.w * ppu, rect.h * ppu);
  const g = ctx2d(c);
  const sx = c.width / rect.w;
  const sy = c.height / rect.h;
  g.setTransform(sx, 0, 0, sy, -rect.x * sx, -rect.y * sy);
  paint(g, sx);
  return { canvas: c, rect, f };
}

/** The layer-space rectangle a layer of parallax `f` can ever show, for a camera range. */
export function extentFor(f: number, e: Extents, A: number, pad = 0.05): Rect {
  const ff = Math.max(f, 0.0001);
  const halfX = A / 2 / e.zMin + pad;
  const halfY = 0.5 / e.zMin + pad;
  const lookX = e.look * A * ff + 0.01;
  const lookY = e.look * 0.7 * ff + 0.01;
  const x0 = Math.min(e.x0, e.x1) * f - halfX - lookX;
  const x1 = Math.max(e.x0, e.x1) * f + halfX + lookX;
  const y0 = Math.min(e.y0, e.y1) * f - halfY - lookY;
  const y1 = Math.max(e.y0, e.y1) * f + halfY + lookY;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export class View {
  cssW = 1;
  cssH = 1;
  dpr = 1;
  W = 1;
  H = 1;
  unit = 1;
  A = 1;
  /** Transform of the last apply(): screen = (x·S + tx, y·S + ty). */
  S = 1;
  tx = 0;
  ty = 0;

  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.dpr = dpr;
    this.W = Math.max(1, Math.round(this.cssW * dpr));
    this.H = Math.max(1, Math.round(this.cssH * dpr));
    this.unit = this.H;
    this.A = this.cssW / this.cssH;
  }

  scaleFor(f: number, cam: Cam): number {
    return this.unit * cam.zoom * (1 + cam.push * f);
  }

  apply(g: CanvasRenderingContext2D, f: number, cam: Cam): number {
    const S = this.scaleFor(f, cam);
    this.S = S;
    this.tx = this.W / 2 - cam.x * f * S;
    this.ty = this.H / 2 - cam.y * f * S;
    g.setTransform(S, 0, 0, S, this.tx, this.ty);
    return S;
  }

  /** Visible layer-space rect (written into `out`, no allocation). */
  visible(f: number, cam: Cam, out: Rect): Rect {
    const S = this.scaleFor(f, cam);
    out.w = this.W / S;
    out.h = this.H / S;
    out.x = cam.x * f - out.w / 2;
    out.y = cam.y * f - out.h / 2;
    return out;
  }

  drawLayer(g: CanvasRenderingContext2D, L: Layer, cam: Cam) {
    const S = this.scaleFor(L.f, cam);
    const dx = this.W / 2 + (L.rect.x - cam.x * L.f) * S;
    const dy = this.H / 2 + (L.rect.y - cam.y * L.f) * S;
    const dw = L.rect.w * S;
    const dh = L.rect.h * S;
    if (dx > this.W || dy > this.H || dx + dw < 0 || dy + dh < 0) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(L.canvas, dx, dy, dw, dh);
  }
}

const VIS: Rect = { x: 0, y: 0, w: 1, h: 1 };

/** Dev-only: drawable indices to skip (set from ?skip=… when dev tools are on). */
let SKIP: ReadonlySet<number> | null = null;
export function setDebugSkip(s: ReadonlySet<number> | null) {
  SKIP = s && s.size ? s : null;
}

/** Draws every drawable of a shot, back to front. */
export function drawShot(g: CanvasRenderingContext2D, view: View, shot: Shot, fc: FrameCtx) {
  const list: Drawable[] = shot.drawables;
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    if (SKIP && SKIP.has(i)) continue;
    if (d.minZoom !== undefined && fc.cam.zoom < d.minZoom) continue;
    if (d.kind === "live" && d.secondary && !fc.q.secondary) continue;
    const a = d.alpha ? d.alpha(fc) : 1;
    if (a <= 0.003) continue;
    g.globalAlpha = Math.min(1, a);
    g.globalCompositeOperation = d.blend ?? "source-over";
    if (d.kind === "layer") {
      view.drawLayer(g, d.layer, fc.cam);
    } else {
      view.apply(g, d.f, fc.cam);
      d.draw(g, fc, view.visible(d.f, fc.cam, VIS), Math.min(1, a));
    }
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.setTransform(1, 0, 0, 1, 0, 0);
}
