import gsap from "gsap";
import { WISH } from "../../config";
import { onGrid, type TL, type WishCtx } from "../context";
import { sentenceScreen } from "../stack";
import { buildBurst } from "../visuals/burst";

/**
 * SCENE 5 — back to the stack engine, two screens.
 *   a. "…another banger year."   a burst goes off behind "banger" and the word comes out of it
 *   b. "…a little more Happier this year."   typography only
 */
export function buildRemember(ctx: WishCtx): TL {
  const cfg = WISH.remember;
  const burst = WISH.visuals.burst;
  const tl = gsap.timeline();

  // "banger" waits for the spark to gather, then lands with the bang on the beat
  const a = sentenceScreen(ctx, tl, 0, cfg.a, {
    cues: { [burst.word]: { lead: burst.anticipate + 0.04, grid: 1, from: { scale: 0.25, yPercent: 0 } } },
  });
  buildBurst(tl, a.stack);

  const t = sentenceScreen(ctx, tl, onGrid(ctx, a.end, 2), cfg.b).end;

  tl.addLabel("handoff", t);
  return tl;
}
