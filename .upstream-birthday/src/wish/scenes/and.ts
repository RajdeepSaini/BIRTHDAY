import gsap from "gsap";
import { CONFIG, WISH } from "../../config";
import { E, el, makeScreen, px, type TL, type WishCtx } from "../context";
import { enterScreen } from "../resets";
import { measure } from "../stack";

const HEAVY = CONFIG.fonts.heavy.family;
const CAP = 0.73; // cap height of the heavy font, in em

/**
 * SCENE 4 — "ANDDDDDDDDDDDDDD"
 * The screen turns red from the centre. "AND" lands huge in black, already
 * trailing its chain of D's off the right edge, then the whole chain leaves
 * right-to-left like a train. The next scene is pushed in behind it.
 */
export function buildAnd(ctx: WishCtx): TL {
  const cfg = WISH.and;
  const beat = ctx.beat;
  const tl = gsap.timeline();

  const screen = makeScreen(ctx, cfg.theme);
  const d = enterScreen(ctx, tl, 0, screen, cfg.reset);

  const lead = cfg.text.slice(0, cfg.lead);
  const [wLead, wAll] = measure(screen.inner, [
    { text: lead, family: HEAVY },
    { text: cfg.text, family: HEAVY },
  ]);

  // "AND" spans the width; the type is stretched tall to cover the height.
  const font = Math.min(((ctx.W * cfg.fillW) / wLead) * 100, (ctx.H * cfg.fillH) / CAP);
  const stretch = Math.min(cfg.maxStretch, Math.max(1, (ctx.H * cfg.fillH) / (font * CAP)));
  const leadW = (wLead * font) / 100;
  const left = (ctx.W - leadW) / 2;

  const train = el("div", "wish-train", screen.inner, cfg.text);
  Object.assign(train.style, {
    left: px(left),
    top: px(ctx.H / 2 - font / 2),
    fontSize: px(font),
    lineHeight: px(font),
    fontFamily: HEAVY,
    color: "var(--wish-fg-em)",
    transformOrigin: `${px(leadW / 2)} 50%`,
  });

  const tIn = d; // on the beat, as the red finishes covering the screen
  tl.fromTo(train, { opacity: 0 }, { opacity: 1, duration: 0.08, ease: "none" }, tIn);
  tl.fromTo(
    train,
    { scaleX: 1.22, scaleY: stretch * 1.22 },
    { scaleX: 1, scaleY: stretch, duration: 0.5, ease: E.hit },
    tIn,
  );

  const tSlide = tIn + cfg.holdBeats * beat;
  const slide = cfg.slideBeats * beat;
  tl.to(train, { x: -(left + (wAll * font) / 100 + ctx.W * 0.1), duration: slide, ease: E.train }, tSlide);

  tl.addLabel("handoff", tSlide + slide * 0.62); // the next screen arrives while the tail is still leaving
  return tl;
}
