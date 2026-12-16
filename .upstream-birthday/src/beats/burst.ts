import gsap from "gsap";
import { CONFIG } from "../config";
import { sfx } from "../audio/sfx";
import type { IntroCtx } from "../timeline/context";

const TAU = Math.PI * 2;

/**
 * BEAT 3 — THE BURST
 * The ball goes off and the white disc becomes the liquid. A blob floods from
 * the exact ball centre with a back.out overshoot. Satellite droplets fly ahead
 * and merge. The white turns pink. Once covered, the edge lines fade and the
 * wobble decays to a clean flat field.
 */
export function buildBurst(ctx: IntroCtx): gsap.core.Timeline {
  const { store: s } = ctx;
  const b = s.ball;
  const L = s.liquid;
  const cfg = CONFIG.timing.burst;

  const cx = b.x;
  const cy = b.y; // burst from the ball's exact position (resting on the centre floor)
  const cover = Math.max(
    Math.hypot(cx, cy),
    Math.hypot(s.W - cx, cy),
    Math.hypot(cx, s.H - cy),
    Math.hypot(s.W - cx, s.H - cy),
  ) * 1.05;
  const T = 0.06; // the flash lasts this long before the liquid takes over

  // Satellite droplets are created up front so their tweens can target them.
  L.drops = Array.from({ length: 8 }, () => ({ x: cx, y: cy, r: b.r * 0.55 }));

  const tl = gsap.timeline();
  let edgeGone = false;

  // a sharp swell on the ball, then it vanishes
  tl.to(b, { swell: 0.3, glow: 1, duration: T, ease: "power4.out" }, 0);
  tl.call(() => sfx.pop(), undefined, 0);

  tl.call(
    () => {
      b.visible = false;
      b.glow = 0;
      b.swell = 0;
      b.shake = 0;
      b.shadow = 0;
      L.on = true;
      L.cx = cx;
      L.cy = cy;
      L.R = b.r * 1.25;
      L.mix = 0;
      L.edge = 1;
      L.wobble = 0.2;
      L.alpha = 1;
      L.drainY = 0;
      L.waveAmp = 0;
    },
    undefined,
    T,
  );

  // the flood: back.out gives it the overshoot
  tl.to(
    L,
    {
      R: cover,
      duration: cfg.expand,
      ease: `back.out(${cfg.overshoot})`,
      onUpdate: () => {
        // once the screen is covered, the spreading edge lines dissolve
        if (!edgeGone && L.R >= cover) {
          edgeGone = true;
          gsap.to(L, { edge: 0, duration: cfg.edgeFade, ease: "power1.in" });
        }
      },
    },
    T,
  );

  // the ball's white becomes the liquid's pink as it spreads
  tl.to(L, { mix: 1, duration: cfg.colorShift, ease: "power1.inOut" }, T + 0.1);

  // wobble: big at the start, then it settles flat
  tl.to(L, { wobble: 0.04, duration: cfg.expand, ease: "power2.out" }, T);
  tl.to(L, { wobble: 0, duration: cfg.settle, ease: "sine.out" }, T + cfg.expand);

  // satellite droplets: fly out, then get swallowed by the main flood
  L.drops.forEach((d, i) => {
    const a = (i / L.drops.length) * TAU + (Math.random() - 0.5) * 0.4;
    const D = Math.hypot(s.W / 2, s.H / 2) * (0.5 + Math.random() * 0.35);
    tl.to(
      d,
      { x: cx + Math.cos(a) * D, y: cy + Math.sin(a) * D, r: b.r * (0.5 + Math.random() * 0.3), duration: 0.8, ease: "power3.out" },
      T,
    );
    tl.to(d, { r: 0, duration: 0.4, ease: "power2.in" }, T + 0.7);
  });

  return tl;
}
