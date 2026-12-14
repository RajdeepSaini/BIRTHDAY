import gsap from "gsap";
import { el, type TL, type WishCtx } from "../context";
import { buildTransitionIn } from "./buildTransitionIn";
import { buildCredits } from "./buildCredits";
import { buildRewind } from "./buildRewind";
import { buildInterruptionText } from "./buildInterruptionText";
import { buildCountdown } from "./buildCountdown";

/**
 * Clearly marked hook function executed when the film countdown reaches its hard cut to black.
 * The next section (which will bring color back and mount the playlist/messages experience)
 * plugs in right here.
 */
export function onCountdownComplete(stage: HTMLElement, hook?: HTMLElement) {
  if (hook) {
    hook.setAttribute("data-countdown-complete", "true");
    hook.style.visibility = "visible";
  }
  window.dispatchEvent(
    new CustomEvent("fakeEnding:complete", {
      detail: { stage, hook },
    }),
  );
  window.dispatchEvent(new CustomEvent("wish:complete"));
}

/**
 * FAKE ENDING MASTER SEQUENCE
 *
 * 1. TRANSITION IN: The music resolves and fades out. The heart finale cleanly
 *    fades to pure black. Hold 1s of black and silence.
 * 2. END CREDITS: Pure black background, white centered serif text ("THE END" +
 *    pairs of uppercase role & name). Slow upward scroll with bittersweet synth
 *    piano / strings underneath.
 * 3. GLITCH + REWIND: At ~74% through the scroll, audio glitches with a tape drop
 *    and picture tears with horizontal slices and VHS tint. Credits rewind at 2x
 *    speed with tracking scanlines and a rewinding whoosh, exiting off-screen.
 *    Hard stop on black with total silence.
 * 4. THE TEXT: 1s black & silence hold, then centered white serif text with gentle
 *    fades and faint projector clicks:
 *    - "You really thought?"
 *    - "That was just the opening scene."
 * 5. THE COUNTDOWN: 35mm film-leader countdown (grey frame, black film borders with
 *    sprocket holes, crosshair, concentric circles, 3-2-1 numbers, 360° sweeping
 *    hand with radial shading wipe, flicker & ticks).
 *    After "1" finishes, cuts hard to black, stops, and executes onCountdownComplete.
 */
export function buildFakeEnding(
  ctx: WishCtx,
  hookElement?: HTMLElement,
  customOnComplete?: (stage: HTMLElement, hook: HTMLElement) => void,
): TL {
  const tl = gsap.timeline();

  // Full-screen container on top of prior screens
  const container = el("div", "wish-fake-ending", ctx.stage);
  container.style.zIndex = String(++ctx.z);

  // 1. Transition In
  const tCredits = buildTransitionIn(ctx, tl, 0, container);

  // 2. End Credits
  tl.addLabel("credits", tCredits);
  const creditsHandle = buildCredits(ctx, tl, tCredits, container);

  // 3. Glitch + Rewind
  tl.addLabel("creditsGlitch", creditsHandle.glitchAt);
  const tRewindEnd = buildRewind(ctx, tl, creditsHandle, container);

  // 4. Interruption Text ("You really thought?", "That was just the opening scene.")
  tl.addLabel("interruption", tRewindEnd);
  const tTextEnd = buildInterruptionText(ctx, tl, tRewindEnd, container);

  // 5. Film Countdown (3, 2, 1) -> hard cut to black & hook
  tl.addLabel("countdown", tTextEnd);
  const countdownHandle = buildCountdown(
    ctx,
    tl,
    tTextEnd,
    container,
    (stage, hook) => {
      onCountdownComplete(stage, hook);
      if (customOnComplete) customOnComplete(stage, hook);
    },
    hookElement,
  );

  tl.addLabel("countdownEnd", countdownHandle.end);
  tl.addLabel("handoff", countdownHandle.end);

  return tl;
}
