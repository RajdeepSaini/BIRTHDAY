import gsap from "gsap";
import { WISH, type ThemeKey } from "../../config";
import { el, makeScreen, type Screen, type TL, type WishCtx } from "../context";
import { addOutro } from "../master";
import { wordTime } from "../stack";
import { HEART_PATH } from "./scale";

/**
 * prefers-reduced-motion version of the Wish sequence: every sentence is a
 * still card that cross-fades to the next. No stacking, rotation, slides,
 * zoom or riser. Same text, same order, same audio bed, same skip labels.
 */
export function buildReducedWish(ctx: WishCtx, hook: HTMLElement, onDone: () => void): TL {
  const master = gsap.timeline({ paused: true });
  const love = WISH.loveYouSo;
  const cards: { text: string; theme: ThemeKey; heart?: boolean }[] = [
    { text: WISH.onceAgain.text, theme: WISH.onceAgain.theme },
    WISH.greatDay,
    WISH.hopes.a,
    WISH.hopes.b,
    WISH.hopes.c,
    { text: WISH.and.text, theme: WISH.and.theme },
    WISH.remember.a,
    WISH.remember.b,
    { text: `${love.words.join(" ")}${love.letter.repeat(8)}`, theme: love.theme },
    { text: WISH.scale.items.filter((i) => i.id !== "heart").map((i) => i.label).join(" · "), theme: "white" },
    { text: WISH.scale.heartLabel, theme: "white", heart: true },
  ];

  let t = 0;
  let prev: Screen | null = null;
  cards.forEach((c, i) => {
    const screen = makeScreen(ctx, c.theme);
    const card = el("div", "wish-card", screen.inner);
    if (c.heart) {
      const h = el("div", "wish-card-heart", card);
      h.innerHTML = `<svg viewBox="0 0 100 100"><path d="${HEART_PATH}" fill="${WISH.scale.heartColor}"/></svg>`;
    }
    el("p", "", card, c.text);

    master.addLabel(`card${i}`, t);
    master.set(screen.el, { autoAlpha: 1 }, t);
    master.fromTo(screen.el, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "none" }, t);
    if (prev) master.set(prev.el, { autoAlpha: 0 }, t + 0.65);
    prev = screen;

    // reading time: the same speech pacing the full version uses, plus a rest
    t += 1.4 + c.text.split(" ").reduce((a, w) => a + wordTime(w), 0);
  });

  // Reduced-motion fallback: simple clean fade straight to the countdown's final black
  const blackScreen = makeScreen(ctx, "ink");
  master.set(blackScreen.el, { autoAlpha: 1, opacity: 0 }, t);
  master.to(blackScreen.el, { opacity: 1, duration: 1.0, ease: "none" }, t);
  t += 1.4;

  addOutro(master, ctx, hook, onDone, t);
  return master;
}
