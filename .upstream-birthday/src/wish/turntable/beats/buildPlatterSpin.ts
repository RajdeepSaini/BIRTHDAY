import { E, type TL } from "../../context";
import { startSteadySpin } from "../steadySpin";
import type { TurntableCtx } from "../types";

/**
 * RITUAL (b) — PLATTER SPINS UP.
 * A constant-torque ramp (the shared "fall" ease, a quadratic) accelerates from
 * rest. Its final angular velocity is chosen to equal the steady 360° / period
 * exactly, so the hand-off to the endless rotation is seamless. A small
 * scale-wobble on the rotor fades as the record settles into speed; motor hum
 * fades in on the audio bus and the fixed sheen fades up.
 */
export function buildPlatterSpin(ctx: TurntableCtx, tl: TL, at: number): void {
  const { cfg, els, geo } = ctx;
  const s = cfg.beats.spin;
  const center = `${geo.center.x} ${geo.center.y}`;

  // Constant acceleration => final speed = 2 * angle / duration. Make that equal
  // 360 / period. The short epsilon leaves time for the steady tween's callback
  // to fire after the ramp has rendered its final frame.
  const epsilon = 0.008;
  const rampDuration = Math.max(0.05, s.upSec - epsilon);
  const steadySpeed = 360 / Math.max(0.1, s.periodSec);
  const rampAngle = (steadySpeed * rampDuration) / 2;

  tl.call(() => ctx.audio.startMotor(), undefined, at);

  tl.to(
    els.rotor,
    { rotation: rampAngle, duration: rampDuration, ease: E.fall, svgOrigin: center },
    at,
  );

  const cycles = Math.max(0, Math.round(s.wobbleCycles));
  if (cycles > 0 && s.wobbleScale > 0) {
    tl.to(
      els.rotor,
      {
        scaleX: 1 + s.wobbleScale,
        scaleY: 1 - s.wobbleScale,
        duration: s.wobbleHalfSec,
        ease: E.soft,
        yoyo: true,
        repeat: cycles * 2 - 1,
        svgOrigin: center,
      },
      at + s.wobbleStartDelaySec,
    );
  }

  tl.to(
    els.sheen,
    { opacity: cfg.sheen.opacity, duration: s.sheenFadeSec, ease: E.soft },
    at + s.sheenDelaySec,
  );

  // Endless rotation starts at full speed in its own tween; the master timeline
  // can still finish its finite work (tracking) afterwards.
  tl.call(() => startSteadySpin(ctx), undefined, at + s.upSec);
}
