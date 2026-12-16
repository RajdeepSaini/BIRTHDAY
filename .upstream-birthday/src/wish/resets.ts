import { WISH, type ResetSpec } from "../config";
import { E, px, type Screen, type TL, type WishCtx } from "./context";

const IRIS_BASE = 256; // small circle scaled up, so the GPU layer stays cheap

/**
 * Brings `next` in over the current screen. Four styles, all transform/opacity:
 *   fade  — cross-fade while the old content sinks back
 *   wipe  — a moving edge reveals the new screen (content stays put)
 *   push  — the new screen shoves the old one out
 *   iris  — the new colour grows from a point
 * The old screen is hidden once covered. Returns the transition length (s).
 */
export function enterScreen(
  ctx: WishCtx,
  tl: TL,
  at: number,
  next: Screen,
  spec: ResetSpec,
  origin?: { x: number; y: number },
): number {
  const d = WISH.resetBeats * ctx.beat;
  const prev = ctx.prev;
  const from = spec.from ?? "right";
  const vx = from === "right" ? 100 : from === "left" ? -100 : 0;
  const vy = from === "down" ? 100 : from === "up" ? -100 : 0;

  tl.set(next.el, { autoAlpha: 1 }, at);

  if (spec.kind === "fade") {
    tl.fromTo(next.el, { opacity: 0 }, { opacity: 1, duration: d, ease: E.soft }, at);
    if (prev) tl.to(prev.inner, { scale: 0.94, opacity: 0, duration: d * 0.7, ease: E.out }, at);
  } else if (spec.kind === "wipe") {
    tl.fromTo(next.el, { xPercent: vx, yPercent: vy }, { xPercent: 0, yPercent: 0, duration: d, ease: E.move }, at);
    tl.fromTo(next.inner, { xPercent: -vx, yPercent: -vy }, { xPercent: 0, yPercent: 0, duration: d, ease: E.move }, at);
    if (prev) tl.to(prev.inner, { xPercent: -vx * 0.12, yPercent: -vy * 0.12, duration: d, ease: E.move }, at);
  } else if (spec.kind === "push") {
    tl.fromTo(next.el, { xPercent: vx, yPercent: vy }, { xPercent: 0, yPercent: 0, duration: d, ease: E.move }, at);
    if (prev) tl.to(prev.el, { xPercent: -vx, yPercent: -vy, duration: d, ease: E.move }, at);
  } else {
    const o = origin ?? { x: ctx.W / 2, y: ctx.H / 2 };
    const R = Math.hypot(Math.max(o.x, ctx.W - o.x), Math.max(o.y, ctx.H - o.y)) * 1.06;
    Object.assign(next.fill.style, {
      left: px(o.x - IRIS_BASE / 2),
      top: px(o.y - IRIS_BASE / 2),
      right: "auto",
      bottom: "auto",
      width: px(IRIS_BASE),
      height: px(IRIS_BASE),
      borderRadius: "50%",
    });
    tl.fromTo(next.fill, { scale: 0 }, { scale: (2 * R) / IRIS_BASE, duration: d, ease: E.move }, at);
  }

  if (prev) {
    tl.call(() => prev.life.pause(), undefined, at + d + 0.05);
    tl.set(prev.el, { autoAlpha: 0 }, at + d + 0.05);
  }
  ctx.prev = next;
  return d;
}
