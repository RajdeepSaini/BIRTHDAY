import gsap from "gsap";
import { WISH } from "../../config";
import { onGrid, type TL, type WishCtx } from "../context";
import { sentenceScreen } from "../stack";
import { buildCamera } from "../visuals/camera";
import { buildFilmReel } from "../visuals/filmReel";
import { buildHandsHeart } from "../visuals/handsHeart";

/**
 * SCENE 3 — three hopes, one screen each, a different reset before each.
 *   a. "…the greatest day of your life."   typography only
 *   b. "…a part of the reason why."        typography only
 *      → as the screen changes, two hands come in and form a heart
 *   c. "…photus and bhideos…"              a camera for "photus", a film reel for "bhideos"
 */
export function buildHopes(ctx: WishCtx): TL {
  const cfg = WISH.hopes;
  const V = WISH.visuals;
  const tl = gsap.timeline();
  const half = (t: number) => onGrid(ctx, t, 2);

  let t = 0;
  t = half(sentenceScreen(ctx, tl, t, cfg.a).end);
  t = onGrid(ctx, sentenceScreen(ctx, tl, t, cfg.b).end); // the change starts on a beat

  // the screen changes, and the hands play over the change
  const hands = buildHandsHeart(ctx, tl, t);

  // the next sentence starts as the hands leave; "photus" waits for the flash, "bhideos" for the reel
  const c = sentenceScreen(ctx, tl, t, cfg.c, {
    wordsAt: half(hands.clear),
    cues: {
      [V.camera.word]: { grid: 1 },
      [V.reel.word]: { lead: V.reel.lead, grid: 1 },
    },
  });
  buildCamera(ctx, tl, c.screen, c.stack);
  buildFilmReel(ctx, tl, c.screen, c.stack);

  tl.addLabel("handoff", c.end);
  return tl;
}
