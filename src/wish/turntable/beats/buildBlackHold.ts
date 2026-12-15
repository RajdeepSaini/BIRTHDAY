import type { TL } from "../../context";
import type { TurntableCtx } from "../types";

/**
 * BEAT 0 — BLACK / SILENCE.
 * The countdown's own final black hold already covers part of this beat; this
 * only holds for the remainder. The root is painted black on mount, nothing is
 * faded in, and no turntable sound starts here.
 */
export function buildBlackHold(ctx: TurntableCtx, tl: TL, at: number): void {
  const hold = ctx.schedule.castAt - at;
  if (hold > 0.001) tl.to({}, { duration: hold }, at);
}
