import { CONFIG } from "../config";

/**
 * Shared state between the GSAP timelines (which tween these values)
 * and the canvas renderer (which draws whatever they currently say).
 */
export interface Droplet {
  x: number;
  y: number;
  r: number;
}

export interface StageStore {
  W: number;
  H: number;
  ground: number; // y of the floor, px
  ball: {
    x: number;
    y: number;
    r: number;
    sx: number; // squash/stretch (horizontal)
    sy: number; // squash/stretch (vertical)
    swell: number; // tension swell (extra scale, tweened)
    shake: number; // tension shake amplitude as a fraction of r
    glow: number; // 0–1
    hz: number; // scale pulse frequency
    visible: boolean;
    alpha: number;
    shadow: number; // ground contact light strength 0–1
    shadowW: number; // ground contact light width factor 0–1
  };
  liquid: {
    on: boolean;
    R: number; // blob radius
    cx: number;
    cy: number;
    wobble: number; // edge deformation amount
    mix: number; // 0 = ball white → 1 = liquid pink
    edge: number; // alpha of the spreading edge line
    drainY: number; // top of the drain field (px)
    waveAmp: number; // surface ripple amplitude (px)
    alpha: number;
    drops: Droplet[]; // satellite droplets that fly ahead of the flood
  };
}

export function createStore(W: number, H: number): StageStore {
  const r = Math.max(CONFIG.ball.minRadius, Math.min(W, H) * CONFIG.ball.radius);
  return {
    W,
    H,
    ground: H * CONFIG.ball.groundAt,
    ball: {
      x: W / 2,
      y: -r,
      r,
      sx: 1,
      sy: 1,
      swell: 0,
      shake: 0,
      glow: 0,
      hz: 10,
      visible: true,
      alpha: 1,
      shadow: 0,
      shadowW: 1,
    },
    liquid: {
      on: false,
      R: 0,
      cx: W / 2,
      cy: H / 2,
      wobble: 0,
      mix: 0,
      edge: 0,
      drainY: 0,
      waveAmp: 0,
      alpha: 1,
      drops: [],
    },
  };
}
