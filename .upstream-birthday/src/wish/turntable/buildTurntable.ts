import gsap from "gsap";
import type { TL } from "../context";
import type { TurntableCtx } from "./types";
import { buildBlackHold } from "./beats/buildBlackHold";
import { buildCircleToGrooves } from "./beats/buildCircleToGrooves";
import { buildColorReturn } from "./beats/buildColorReturn";
import { buildRecordSettle } from "./beats/buildRecordSettle";
import { buildPlatterSpin } from "./beats/buildPlatterSpin";
import { buildTonearm } from "./beats/buildTonearm";
import { buildNeedleDrop } from "./beats/buildNeedleDrop";
import { buildGrooveTracking } from "./beats/buildGrooveTracking";
import { startSteadySpin } from "./steadySpin";

const origin = (ctx: TurntableCtx) => `${ctx.geo.center.x} ${ctx.geo.center.y}`;
const pivotOrigin = (ctx: TurntableCtx) => `${ctx.geo.pivot.x} ${ctx.geo.pivot.y}`;

/** Put every node into the state it has on the black frame before beat 1. */
export function applyInitialState(ctx: TurntableCtx): void {
  const { cfg, els, geo } = ctx;
  const center = origin(ctx);
  const pivot = pivotOrigin(ctx);

  gsap.set(els.recordMotion, { scale: geo.s0, y: 0, svgOrigin: center });
  gsap.set(els.rotor, { rotation: 0, scaleX: 1, scaleY: 1, svgOrigin: center });
  gsap.set(els.plinth, { opacity: 0, scale: 1, svgOrigin: center });
  gsap.set(els.armLift, { scale: 1, svgOrigin: pivot });
  gsap.set([els.armSwing, els.armShadowSwing], { rotation: 0, svgOrigin: pivot });
  gsap.set(els.armShadowWrap, { opacity: cfg.beats.arm.shadowRest });
}

/** Reduced motion: no ritual, no fades — the deck is simply already playing. */
export function applyReducedState(ctx: TurntableCtx): void {
  const { cfg, els, geo } = ctx;
  const center = origin(ctx);
  const pivot = pivotOrigin(ctx);

  gsap.set(els.warm, { opacity: 1 });
  gsap.set(els.plinth, { opacity: 1, scale: 1, svgOrigin: center });
  gsap.set(els.platterArt, { opacity: 1 });
  gsap.set(els.contactShadow, { opacity: cfg.beats.settle.shadowTo, scale: 1, svgOrigin: center });
  gsap.set(els.cast, { autoAlpha: 0 });
  gsap.set(els.discBody, { opacity: 1 });
  els.grooveEls.forEach((ring, index) => {
    gsap.set(ring, {
      attr: { r: geo.grooveRadii[index] ?? geo.R },
      opacity: geo.grooveOpacities[index] ?? 0,
    });
  });
  gsap.set(els.label, { opacity: 1 });
  gsap.set(els.spindle, { opacity: 1 });
  gsap.set(els.controls, { opacity: 1 });
  gsap.set(els.armAll, { opacity: 1 });
  gsap.set(els.sheen, { opacity: cfg.sheen.opacity });
  gsap.set(els.recordMotion, { scale: 1, y: 0, svgOrigin: center });
  gsap.set(els.rotor, { rotation: 0, scaleX: 1, scaleY: 1, svgOrigin: center });
  gsap.set(els.armLift, { scale: 1, svgOrigin: pivot });
  gsap.set([els.armSwing, els.armShadowSwing], {
    rotation: geo.playRotationDeg,
    svgOrigin: pivot,
  });
  gsap.set(els.armShadowWrap, { opacity: cfg.beats.arm.shadowRest });
}

/**
 * TURNTABLE MASTER TIMELINE.
 * One GSAP timeline, paused on build, with one builder per beat placed at the
 * cues derived from config. Takes over at the countdown's onCountdownComplete
 * hook and runs only up to the record playing. `buildNeedleDrop` calls the
 * `onPlaybackStarted` next-section hook; no title card, lyrics or crate live here.
 */
export function buildTurntable(ctx: TurntableCtx): TL {
  const tl = gsap.timeline({ paused: true });
  const s = ctx.schedule;

  tl.addLabel("blackHold", 0);
  buildBlackHold(ctx, tl, 0);

  tl.addLabel("circleToGrooves", s.castAt);
  buildCircleToGrooves(ctx, tl, s.castAt);

  tl.addLabel("colorReturns", s.colorAt);
  buildColorReturn(ctx, tl, s.colorAt);

  tl.addLabel("recordSettles", s.settleAt);
  buildRecordSettle(ctx, tl, s.settleAt);

  tl.addLabel("platterSpinsUp", s.spinAt);
  buildPlatterSpin(ctx, tl, s.spinAt);

  tl.addLabel("tonearmSwing", s.armAt);
  buildTonearm(ctx, tl, s.armAt);

  tl.addLabel("needleDrop", s.needleAt);
  buildNeedleDrop(ctx, tl, s.needleAt);

  tl.addLabel("playbackStarted", s.clipAt);
  tl.addLabel("grooveTracking", s.trackingAt);
  buildGrooveTracking(ctx, tl, s.trackingAt);

  return tl;
}

/**
 * Reduced-motion timeline: nothing to animate. The scene was put straight into
 * its playing state by applyReducedState(); this only starts the sound, the
 * endless steady rotation, and the next-section hook.
 */
export function buildReducedTurntable(ctx: TurntableCtx): TL {
  const tl = gsap.timeline({ paused: true });
  tl.call(
    () => {
      ctx.audio.startAllImmediate();
      startSteadySpin(ctx);
      ctx.onPlaybackStarted?.();
    },
    undefined,
    0,
  );
  // A timeline made only of zero-duration callbacks has no duration, so play(0)
  // would never advance the playhead and the call above would never fire. This
  // tiny tail gives it room to run; it carries no animation of its own.
  tl.to({}, { duration: 0.05 }, 0);
  return tl;
}
