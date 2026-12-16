import type { TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * RITUAL (d) — NEEDLE DROP.
 * At `needleAt` the stylus touches vinyl: soft thump. A breath later the quiet
 * crackle starts; then the shared clipPlayer is cued with the first clip. If
 * the clip file is absent, TurntableAudio logs one clear warning and only the
 * crackle plays — the timeline and visuals are unaffected.
 *
 * NEXT-SECTION HOOK: ctx.onPlaybackStarted is called at the exact cue, whether
 * or not the clip file is present. Mount the title card, lyric sync, record
 * crate, etc. from that hook; nothing beyond the record playing is built here.
 */
export function buildNeedleDrop(ctx: TurntableCtx, tl: TL, at: number): void {
  const s = ctx.schedule;

  tl.call(() => ctx.audio.needleThump(), undefined, s.needleAt);

  tl.call(() => ctx.audio.startCrackle(), undefined, s.crackleAt);

  tl.call(
    () => {
      ctx.audio.startClip();
      // onPlaybackStarted is optional and currently has no consumer; this is
      // the one and only place the next section should be attached.
      ctx.onPlaybackStarted?.();
    },
    undefined,
    s.clipAt,
  );

  void at;
}
