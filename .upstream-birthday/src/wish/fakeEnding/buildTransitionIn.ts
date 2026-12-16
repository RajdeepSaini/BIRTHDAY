import { WISH } from "../../config";
import { E, type TL, type WishCtx } from "../context";

/**
 * BEAT 1 — TRANSITION IN
 * The music resolves and fades out. The scale comparison heart cleanly fades
 * to pure black. Hold about 1 second of black and near-silence.
 */
export function buildTransitionIn(ctx: WishCtx, tl: TL, at: number, container: HTMLElement): number {
  const cfg = WISH.fakeEnding.transition;
  const fade = cfg.fadeDuration;
  const hold = cfg.holdBlackDuration;

  // 1. Resolve and fade out the primary wish audio bed
  tl.call(() => ctx.bed.fadeWishBed(fade), undefined, at);

  // 2. Clean fade to pure black
  tl.set(container, { autoAlpha: 1, opacity: 0 }, at);
  tl.to(container, { opacity: 1, duration: fade, ease: E.soft }, at);

  // 3. Hold on pure black and silence
  const end = at + fade + hold;
  tl.to({}, { duration: 0.01 }, end - 0.01);

  return end;
}
