import { CONFIG, WISH } from "../../config";
import { el, type TL, type WishCtx } from "../context";

export interface CreditsHandle {
  wrap: HTMLDivElement;
  glitchAt: number;
  scrollSpeed: number; // px per second
  travelToGlitch: number; // px scrolled up at the glitch trigger
}

/**
 * BEAT 2 — END CREDITS
 * Pure black background. White serif text, centered, matching reference image 1:
 * "THE END" at the top, then pairs of a small role title in caps and a name below it.
 * The credits scroll slowly upward like a real film. No color, no decoration;
 * the restraint sells it as a genuine ending.
 * Soft bittersweet piano / strings play underneath.
 */
export function buildCredits(
  ctx: WishCtx,
  tl: TL,
  at: number,
  container: HTMLElement,
): CreditsHandle {
  const cfg = WISH.fakeEnding.credits;
  const names = WISH.fakeEnding.names;
  const { H } = ctx;

  const wrap = el("div", "wish-credits-wrap", container);
  wrap.style.fontFamily = cfg.fontFamily;
  wrap.style.visibility = "hidden";
  wrap.style.opacity = "0";

  // Title: "THE END"
  el("div", "wish-credits-title", wrap, cfg.title);

  // Credit pairs
  const list = el("div", "wish-credits-list", wrap);
  cfg.items.forEach((item) => {
    const pair = el("div", "wish-credits-pair", list);
    el("div", "wish-credits-role", pair, item.role);

    // Resolve name placeholders if present ([HER NAME] / [YOUR NAME])
    let resolvedName = item.name;
    if (resolvedName.includes("[HER NAME]")) {
      const hName = names.herName !== "[HER NAME]" ? names.herName : CONFIG.name;
      resolvedName = resolvedName.replace(/\[HER NAME\]/g, hName);
    }
    if (resolvedName.includes("[YOUR NAME]")) {
      resolvedName = resolvedName.replace(/\[YOUR NAME\]/g, names.yourName);
    }
    el("div", "wish-credits-name", pair, resolvedName);
  });

  // Music starts as credits begin to scroll
  tl.call(() => ctx.bed.playCreditsMusic(1.5), undefined, at);

  // Position: starts below the bottom of the screen
  const startY = H + 40;
  // A typical credits crawl travels up until past the top, but will be interrupted around 74%
  const totalTravel = H * 1.5 + 400;
  const speed = totalTravel / cfg.scrollDuration; // px/s
  const glitchDelay = cfg.scrollDuration * cfg.glitchAtRatio;
  const travelToGlitch = speed * glitchDelay;
  const glitchY = startY - travelToGlitch;
  const glitchAt = at + glitchDelay;

  // Set initial position & visibility
  tl.set(wrap, { autoAlpha: 1, y: startY }, at);

  // Majestic, steady upward scroll until the glitch moment
  tl.to(
    wrap,
    {
      y: glitchY,
      duration: glitchDelay,
      ease: "none",
    },
    at,
  );

  return {
    wrap,
    glitchAt,
    scrollSpeed: speed,
    travelToGlitch,
  };
}
