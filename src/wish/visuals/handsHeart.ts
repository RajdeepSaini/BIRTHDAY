import gsap from "gsap";
import { WISH } from "../../config";
import { E, type TL, type WishCtx } from "../context";
import { HAND, handArt } from "./art";
import { artSprite, overlay, pin } from "./sprite";

/**
 * HANDS HEART — plays over a screen change.
 * Two hands glide in from beyond the left and right edges, fingers closing as
 * they travel, and touch exactly on a beat: index fingers hook into the cleft,
 * thumbs meet at the point. One pulse through both hands on the next beat,
 * a small squeeze, then both withdraw the way they came.
 *
 * Returns when the fingertips meet, when the screen is clear enough for the
 * next sentence to start, and when the hands are gone.
 */
export function buildHandsHeart(ctx: WishCtx, tl: TL, at: number): { meet: number; clear: number; end: number } {
  const cfg = WISH.visuals.hands;
  const { W, H, beat } = ctx;
  const s = Math.min((W * cfg.span) / HAND.span, (H * cfg.maxHeight) / HAND.height); // px per design unit
  const arm = HAND.armFor(W / 2 / s); // sleeves always run off the screen edge
  const off = W / 2 + 30 * s; // travel that takes the fingertips past the edge
  const press = cfg.press * s;
  const layer = overlay(ctx);

  const hands = (["left", "right"] as const).map((side) => {
    const dir = side === "left" ? -1 : 1;
    const art = handArt(side, arm);
    const mover = pin(layer, W / 2, H * cfg.at); // slides in and out; pulses about the heart's centre
    const swing = pin(mover, art.wrist.x * s, art.wrist.y * s); // opens and closes about the wrist
    artSprite(swing, art, s, -art.wrist.x * s, -art.wrist.y * s);
    gsap.set(mover, { x: dir * off });
    gsap.set(swing, { rotation: dir * cfg.tilt });
    return { mover, swing, dir };
  });

  const tMeet = at + cfg.enterBeats * beat;
  const enter = tMeet - at;
  const tPulse = tMeet + cfg.pulseBeat * beat;
  const tExit = tMeet + cfg.holdBeats * beat;
  const exit = cfg.exitBeats * beat;

  tl.set(layer, { autoAlpha: 1 }, at);
  hands.forEach(({ mover, swing, dir }) => {
    // in: a long decelerating glide, fingers closing, a soft press as the tips touch on the beat
    tl.to(mover, { x: -dir * press, duration: enter, ease: E.settle }, at);
    tl.to(swing, { rotation: 0, duration: enter * 1.05, ease: E.enter }, at + enter * 0.1);
    tl.to(mover, { x: 0, duration: 0.3, ease: E.soft }, tMeet);

    // hold: one pulse through both hands, about the heart's centre
    tl.to(mover, { scale: 0.985, duration: 0.1, ease: E.soft }, tPulse - 0.1);
    tl.to(mover, { scale: cfg.pulse, duration: 0.14, ease: E.settle }, tPulse);
    tl.to(mover, { scale: 1, duration: 0.36, ease: E.soft }, tPulse + 0.14);

    // out: a small squeeze inward, then the hands open and withdraw
    tl.to(mover, { x: -dir * press, duration: 0.16, ease: E.soft }, tExit - 0.16);
    tl.to(mover, { x: dir * off, duration: exit, ease: E.out }, tExit);
    tl.to(swing, { rotation: dir * cfg.tilt * 0.8, duration: exit, ease: E.out }, tExit);
  });
  tl.set(layer, { autoAlpha: 0 }, tExit + exit + 0.02);

  return { meet: tMeet, clear: tExit + exit * cfg.wordsAt, end: tExit + exit };
}
