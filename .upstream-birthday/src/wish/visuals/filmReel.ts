import gsap from "gsap";
import { WISH } from "../../config";
import { E, type Screen, type TL, type WishCtx } from "../context";
import type { Stack } from "../stack";
import { filmStripArt, reelDiscArt, reelShadeArt } from "./art";
import { artSprite, pin } from "./sprite";

/**
 * FILM REEL — for the word "bhideos".
 * A reel drops in at the left edge and rolls across the screen along a line
 * just under the word, turning exactly as far as it travels (no slipping) and
 * gathering speed. A ribbon of film trails from under it, each length swinging
 * a little later than the one before. As the reel passes the word it hops, and
 * the word lands on the beat. Reel and film leave through the right edge.
 */
export function buildFilmReel(ctx: WishCtx, tl: TL, screen: Screen, stack: Stack): void {
  const cfg = WISH.visuals.reel;
  const spot = stack.spot(cfg.word);
  if (!spot) return;

  const b = spot.screen;
  const fs = spot.fs * spot.scale;
  const D = Math.max(fs * cfg.minEm, Math.min(ctx.W, ctx.H) * cfg.size);
  const r = D / 2;
  const strip = filmStripArt();
  const sk = (D * 0.3) / strip.box.h; // the film is 30% of the reel's height
  const segL = strip.box.w * sk;
  const stripH = strip.box.h * sk;

  // the film lies just under the word's baseline; the reel rolls on that line
  const ground = b.y + WISH.type.baseline * fs + D * 0.1 + stripH;
  const cy = ground - r;
  const x0 = -r - 12;
  const x1 = ctx.W + r + cfg.segments * segL + 12; // far enough for the whole ribbon to leave

  // speed builds as it goes; solve for the moment it passes the word so that lands on the beat
  const a = cfg.accel;
  const ease = (u: number) => (1 - a) * u + a * u * u;
  const p = Math.min(1, Math.max(0, (b.x + b.w / 2 - x0) / (x1 - x0)));
  const u = a > 0 ? (a - 1 + Math.sqrt((1 - a) ** 2 + 4 * a * p)) / (2 * a) : p;
  const tPass = spot.time;
  const t0 = tPass - u * cfg.duration;
  const tEnd = t0 + cfg.duration;

  const roller = pin(screen.inner);
  let host: HTMLElement = roller; // film first, so it comes out from behind the reel
  const segs = Array.from({ length: cfg.segments }, (_, i) => {
    const seg = i === 0 ? pin(host, -r * 0.15, r - stripH / 2) : pin(host, -segL + 2 * sk, 0);
    artSprite(seg, strip, sk, -segL, -stripH / 2); // each length hangs to the left of its joint
    host = seg;
    return seg;
  });
  const disc = pin(roller);
  artSprite(disc, reelDiscArt(), D / 100);
  artSprite(roller, reelShadeArt(), D / 100); // lighting stays put while the reel turns

  gsap.set(roller, { autoAlpha: 0, x: x0, y: cy - D * 0.55 });

  tl.set(roller, { autoAlpha: 1 }, t0);
  tl.to(roller, { x: x1, duration: cfg.duration, ease }, t0);
  tl.to(disc, { rotation: ((x1 - x0) / r) * (180 / Math.PI), duration: cfg.duration, ease }, t0);
  tl.to(roller, { y: cy, duration: Math.min(0.5, Math.max(0.2, tPass - t0 - 0.06)), ease: E.bounce }, t0); // drops in, settles

  // the hop as it passes the word
  tl.to(roller, { y: cy - D * cfg.hop, duration: 0.13, ease: E.settle }, tPass - 0.02);
  tl.to(roller, { y: cy, duration: 0.2, ease: E.fall }, tPass + 0.11);

  // the ribbon: each length swings a third of a cycle after the one before, so a wave runs
  // down the film while the ribbon as a whole stays along the ground (it never whips up over the text)
  const swing = 0.2; // half a cycle
  segs.forEach((seg, i) => {
    const mean = i === 0 ? 2 : 0;
    const amp = i === 0 ? 5 : 9;
    gsap.set(seg, { rotation: mean - amp });
    tl.to(
      seg,
      { rotation: mean + amp, duration: swing, ease: E.soft, repeat: Math.ceil((cfg.duration + 0.5) / swing), yoyo: true },
      t0 - 0.4 + ((i % 3) * swing * 2) / 3,
    );
  });

  tl.set(roller, { autoAlpha: 0 }, tEnd);
}
