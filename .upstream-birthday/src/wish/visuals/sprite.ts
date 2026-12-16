import gsap from "gsap";
import { el, px, type WishCtx } from "../context";
import type { Art } from "./art";

/**
 * Building blocks for the illustrated moments. A `pin` is a zero-size point
 * that GSAP moves, turns and scales (transform and opacity only). Drawings are
 * hung on pins with `artSprite` and never animate themselves.
 */

/** A transform point at (x, y) inside `parent`. Everything hung on it moves with it. */
export function pin(parent: HTMLElement, x = 0, y = 0): HTMLDivElement {
  const node = el("div", "wish-pin", parent);
  node.style.left = px(x);
  node.style.top = px(y);
  node.style.width = "0px";
  node.style.height = "0px";
  node.style.transformOrigin = "0px 0px";
  return node;
}

/** Hangs a drawing on a pin at `k` px per design unit. The drawing's own origin lands on the pin (plus an offset). */
export function artSprite(parent: HTMLElement, art: Art, k: number, ox = 0, oy = 0): HTMLDivElement {
  const node = el("div", "wish-art", parent);
  node.style.left = px(art.box.x * k + ox);
  node.style.top = px(art.box.y * k + oy);
  node.style.width = px(art.box.w * k);
  node.style.height = px(art.box.h * k);
  node.innerHTML = art.svg;
  return node;
}

/** A layer above every screen, for a visual that plays across a screen change. */
export function overlay(ctx: WishCtx): HTMLDivElement {
  const node = el("div", "wish-overlay", ctx.stage);
  gsap.set(node, { autoAlpha: 0 });
  return node;
}

/** Deterministic random numbers, so a burst looks the same on every build. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
