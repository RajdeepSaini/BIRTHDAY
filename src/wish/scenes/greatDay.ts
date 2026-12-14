import gsap from "gsap";
import { WISH } from "../../config";
import { E, type TL, type WishCtx } from "../context";
import { buildStack } from "../stack";

/**
 * SCENE 2 — "I hope you have a GREAT day…"
 * Stacks in the space to the right of scene 1's docked ghost, on the same
 * screen. The ghost fades at the reset.
 */
export function buildGreatDay(ctx: WishCtx): TL {
  const spec = WISH.greatDay;
  const tl = gsap.timeline();
  const screen = ctx.prev;
  if (!screen) return tl;

  const ghost = screen.inner.querySelector(".wish-cluster"); // scene 1's docked cluster
  const p = ctx.pad;
  const box = ctx.shared.dockBox ?? { x: p, y: p * 1.4, w: ctx.W - 2 * p, h: ctx.H - p * 2.8 };
  const stack = buildStack(tl, 0, screen.inner, spec.text, box, { emphasis: spec.emphasis });

  const end = stack.end + spec.hold * ctx.beat;
  if (ghost) tl.to(ghost, { opacity: 0, duration: WISH.resetBeats * ctx.beat * 0.6, ease: E.soft }, end);
  tl.addLabel("handoff", end);
  return tl;
}
