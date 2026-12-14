import { WISH } from "../../config";
import { E, el, type TL, type WishCtx } from "../context";

/**
 * BEAT 4 — THE INTERRUPTION TEXT
 * Hold full black and silence for 1 second.
 * Then, small white centered text, one at a time with a gentle fade in and out:
 *  - "You really thought?"
 *  - "That was just the opening scene."
 * Both in config. Same serif font as the credits.
 * Each text fade comes with one very quiet sound (a faint projector click).
 */
export function buildInterruptionText(
  ctx: WishCtx,
  tl: TL,
  at: number,
  container: HTMLElement,
): number {
  const cfg = WISH.fakeEnding.interruption;
  const creditsCfg = WISH.fakeEnding.credits;

  const wrap = el("div", "wish-interruption-wrap", container);
  wrap.style.fontFamily = creditsCfg.fontFamily;
  wrap.style.visibility = "hidden";

  let t = at + cfg.holdBlackBefore;
  tl.set(wrap, { autoAlpha: 1 }, at);

  cfg.lines.forEach((item) => {
    const p = el("p", "wish-interruption-line", wrap, item.text);
    tl.set(p, { autoAlpha: 0 }, 0);

    // Projector click sound as text begins to fade in
    tl.call(() => ctx.bed.projectorClick(), undefined, t);

    // Fade in
    tl.to(p, { autoAlpha: 1, duration: item.fadeIn, ease: E.soft }, t);

    // Hold
    const tHoldEnd = t + item.fadeIn + item.hold;

    // Fade out
    tl.to(p, { autoAlpha: 0, duration: item.fadeOut, ease: E.soft }, tHoldEnd);

    t = tHoldEnd + item.fadeOut + cfg.gap;
  });

  tl.set(wrap, { autoAlpha: 0 }, t);
  return t;
}
