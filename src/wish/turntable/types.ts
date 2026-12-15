import type { WISH } from "../../config";
import type { TurntableAudio } from "./audio";

/** The config slice that drives the whole Turntable section. */
export type TurntableConfig = typeof WISH.turntable;

export interface Point {
  x: number;
  y: number;
}

/** Everything computed once from the config + viewport at mount time. */
export interface TurntableGeometry {
  W: number;
  H: number;
  /** On-screen size of the 1000-unit drawing (px). */
  U: number;
  /** Screen px per design unit. */
  uScale: number;
  /** Initial scale of the ring pair before it expands into the record. */
  s0: number;
  R: number;
  labelRadius: number;
  spindleRadius: number;
  center: Point;
  pivot: Point;
  restAngleDeg: number;
  /** Where the countdown's inner circle lands after the match-cut (design units). */
  innerCastRadius: number;
  castStrokeOuter: number;
  castStrokeInner: number;
  grooveRadii: number[];
  grooveOpacities: number[];
  grooveStrokes: number[];
  landingRadius: number;
  trackEndRadius: number;
  /** Additional rotation from rest to the outer groove, and from there to the end of the drift. */
  playRotationDeg: number;
  trackRotationDeg: number;
}

/** Every cue is computed from the config durations by computeSchedule(). */
export interface TurntableSchedule {
  initialBlackHoldSec: number;
  castAt: number;
  colorAt: number;
  settleAt: number;
  spinAt: number;
  steadyAt: number;
  armAt: number;
  needleAt: number;
  crackleAt: number;
  clipAt: number;
  trackingAt: number;
  trackingEndAt: number;
}

/** Handles to the SVG/HTML nodes that the beat builders animate. */
export interface TurntableElements {
  root: HTMLDivElement;
  unit: HTMLDivElement;
  warm: HTMLDivElement;
  sheen: HTMLDivElement;
  baseSvg: SVGSVGElement;
  topSvg: SVGSVGElement;
  cast: SVGGElement;
  castOuter: SVGCircleElement;
  castInner: SVGCircleElement;
  discBody: SVGCircleElement;
  grooveEls: SVGCircleElement[];
  rotor: SVGGElement;
  platterArt: SVGGElement;
  contactShadow: SVGCircleElement;
  recordMotion: SVGGElement;
  plinth: SVGGElement;
  controls: SVGGElement;
  label: SVGGElement;
  spindle: SVGGElement;
  armAll: SVGGElement;
  armShadowWrap: SVGGElement;
  armShadowSwing: SVGGElement;
  armLift: SVGGElement;
  armSwing: SVGGElement;
}

export interface TurntableRuntime {
  /** The separate endless steady-spin tween, created once the platter reaches speed. */
  spin: { kill(): void } | null;
}

/** Everything a beat builder receives. */
export interface TurntableCtx {
  cfg: TurntableConfig;
  els: TurntableElements;
  geo: TurntableGeometry;
  schedule: TurntableSchedule;
  audio: TurntableAudio;
  reduced: boolean;
  runtime: TurntableRuntime;
  /** No-arg wrapper around the mount option, fired once when playback is cued. */
  onPlaybackStarted?: () => void;
}
