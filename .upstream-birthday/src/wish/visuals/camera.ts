import gsap from "gsap";
import { WISH } from "../../config";
import { E, el, type Screen, type TL, type WishCtx } from "../context";
import type { Stack } from "../stack";
import { CAMERA, cameraArt, glintArt, irisArt } from "./art";
import { artSprite, pin } from "./sprite";

/**
 * CAMERA — for the word "photus".
 * Tossed up from below the screen on a true gravity arc, turning as it rises
 * and coming level at the apex beside the word. On the beat: the body presses
 * down, the lens stops down, the flash fires (a brief white wash) and the word
 * appears under it. The camera recoils, hangs for a moment, then drops back
 * out through the bottom, still turning.
 */
export function buildCamera(ctx: WishCtx, tl: TL, screen: Screen, stack: Stack): void {
  const cfg = WISH.visuals.camera;
  const spot = stack.spot(cfg.word);
  if (!spot) return;

  const { W, H, beat } = ctx;
  const k = Math.max(cfg.minSize, Math.min(W, H) * cfg.size) / CAMERA.box.w; // px per design unit
  const w = CAMERA.box.w * k;
  const h = CAMERA.box.h * k;

  // apex: beside the word when there is room, otherwise just above its end
  const b = spot.screen;
  let ax = b.x + b.w + w * 0.6;
  let ay = b.y + b.h * 0.5;
  if (ax + w * 0.55 > W) {
    ax = Math.min(W - w * 0.6, Math.max(w * 0.6, b.x + b.w - w * 0.2));
    ay = b.y - h * 0.5;
  }
  ay = Math.max(h * 0.7, ay);

  const tFlash = spot.time; // on the beat (the word is cued to it)
  const rise = cfg.riseBeats * beat;
  const t0 = tFlash - rise;
  const tFall = tFlash + cfg.hang;
  const tEnd = tFall + cfg.fall;

  // thrown from the roomier side, drifting toward the nearer edge
  const dir = ax > W / 2 ? 1 : -1;
  const span = W * cfg.drift;
  const clampX = (x: number) => Math.min(W - w * 0.55, Math.max(w * 0.55, x));
  const x0 = ax - dir * span * 0.6;
  const x1 = clampX(ax + dir * span * 0.4);
  const y0 = H + h * 0.8;

  const cam = pin(screen.inner); // position on the arc + tumble
  const body = pin(cam); // squash and stretch on the click
  artSprite(body, cameraArt(), k);
  const iris = pin(body, CAMERA.lens.x * k, CAMERA.lens.y * k);
  artSprite(iris, irisArt(), k);
  const glint = pin(body, CAMERA.flash.x * k, CAMERA.flash.y * k);
  artSprite(glint, glintArt(), k * 1.5);
  const flash = el("div", "wish-flash", screen.inner);

  gsap.set(cam, { autoAlpha: 0, x: x0, y: y0, rotation: -dir * cfg.spin });
  gsap.set(glint, { scale: 0, opacity: 0 });
  gsap.set(flash, { opacity: 0 });

  // the toss: constant sideways drift + gravity, turning less and less as it climbs
  tl.set(cam, { autoAlpha: 1 }, t0);
  tl.to(cam, { x: ax, duration: rise, ease: "none" }, t0);
  tl.to(cam, { y: ay, duration: rise, ease: E.rise }, t0);
  tl.to(cam, { rotation: -dir * 6, duration: rise, ease: E.settle }, t0);

  // the click: press, flash, recoil
  tl.to(body, { scaleX: 1.07, scaleY: 0.9, duration: 0.08, ease: E.soft }, tFlash - 0.08);
  tl.to(body, { scaleX: 1, scaleY: 1, duration: 0.3, ease: E.hit }, tFlash);
  tl.to(iris, { scale: 0.3, duration: 0.05, ease: E.soft }, tFlash - 0.04);
  tl.to(iris, { scale: 1, duration: 0.24, ease: E.hit }, tFlash + 0.03);
  tl.to(cam, { rotation: dir * 4, duration: cfg.hang, ease: E.settle }, tFlash);
  tl.set(glint, { opacity: 1 }, tFlash);
  tl.to(glint, { scale: 1, rotation: 45, duration: 0.1, ease: E.settle }, tFlash);
  tl.to(glint, { scale: 0, rotation: 90, opacity: 0, duration: 0.22, ease: E.out }, tFlash + 0.1);
  tl.to(flash, { opacity: cfg.flash, duration: 0.04, ease: "none" }, tFlash);
  tl.to(flash, { opacity: 0, duration: cfg.flashOut, ease: E.settle }, tFlash + 0.04);
  if (cfg.clickSound) tl.call(() => ctx.bed.click(), undefined, tFlash);

  // a moment of hang time, then gravity takes it back out through the bottom
  tl.to(cam, { x: x1, duration: tEnd - tFlash, ease: "none" }, tFlash);
  tl.to(cam, { y: H + h, duration: cfg.fall, ease: E.fall }, tFall);
  tl.to(cam, { rotation: dir * cfg.spin * 0.8, duration: cfg.fall, ease: E.train }, tFall);
  tl.set(cam, { autoAlpha: 0 }, tEnd);
}
