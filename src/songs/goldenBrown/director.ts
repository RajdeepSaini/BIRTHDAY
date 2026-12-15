import { ROLL_FROM } from "./compositions/common";
import type { WorldInfo } from "./compositions/world";
import type { ResolvedCues } from "./config";
import { easeOutSine, lerp, smoothstep } from "./engine/rng";
import type { Cam, SceneState, Shot } from "./engine/types";

/**
 * THE DIRECTOR — a pure function of (time, timeline state) → what to show.
 * No timers, no internal state: scrubbing to any time gives the same frame.
 *
 *   intro   until LINE_1: a new composition on every lead-in beat (bloom cut),
 *           holding with a slow push-in; C1 opens with the roll-down.
 *   girl    LINE_1: the girl on the plain.
 *   knight  LINE_2 first half: the knight under his tree, slow push.
 *   slide   LINE_2 second half: one continuous move right to the girl.
 *   arrive  until LINE_3: she is majestic, halo and rays.
 *   pull    LINE_3–4: pull back and rise; both, small, in the vast world.
 */

export type Section = "pre" | "intro" | "girl" | "knight" | "slide" | "arrive" | "pull" | "end";

export interface Frame {
  section: Section;
  shot: Shot | null;
  cam: Cam;
  since: number;
  /** Second render, blended over the first (reduced-motion crossfades). */
  next: Shot | null;
  nextCam: Cam;
  mix: number;
  bloom: number;
  white: number;
  compIndex: number;
  /** 1 while the world shot is framed on the girl or wider (used for text and halo logic). */
  lookEnabled: boolean;
}

export function createFrame(): Frame {
  return {
    section: "pre",
    shot: null,
    cam: { x: 0, y: 0, zoom: 1, push: 0 },
    since: 0,
    next: null,
    nextCam: { x: 0, y: 0, zoom: 1, push: 0 },
    mix: 0,
    bloom: 0,
    white: 0,
    compIndex: 0,
    lookEnabled: true,
  };
}

function setCam(out: Cam, a: Cam) {
  out.x = a.x;
  out.y = a.y;
  out.zoom = a.zoom;
  out.push = a.push;
}

/** Zoom interpolates geometrically (feels like a real dolly/zoom). */
function lerpCam(out: Cam, a: Cam, b: Cam, u: number) {
  out.x = lerp(a.x, b.x, u);
  out.y = lerp(a.y, b.y, u);
  out.zoom = Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom), u));
  out.push = lerp(a.push, b.push, u);
}

/** The cut transition: one consistent, quick bloom of light, peaking on the cut. */
export function bloomAt(t: number, c: ResolvedCues): number {
  const rise = c.bloom * 0.35;
  const fall = c.bloom * 0.65;
  let b = 0;
  for (let i = 0; i < c.cuts.length; i++) {
    const dt = t - c.cuts[i];
    if (dt < -rise || dt > fall) continue;
    const v = dt < 0 ? 1 + dt / rise : 1 - dt / fall;
    const e = v * v * (3 - 2 * v);
    if (e > b) b = e;
  }
  return b * c.bloomPeak;
}

export function direct(
  out: Frame,
  t: number,
  st: SceneState,
  c: ResolvedCues,
  comps: readonly Shot[],
  world: Shot,
  info: WorldInfo,
  reduced: boolean,
): Frame {
  out.next = null;
  out.mix = 0;
  out.white = Math.max(st.white, st.endWhite);
  out.bloom = reduced ? 0 : bloomAt(t, c);
  out.lookEnabled = true;
  const cam = out.cam;

  if (t < c.cutL1) {
    const beats = c.beats;
    let k = 0;
    while (k < beats.length && beats[k] <= t) k++;
    out.section = t < c.whiteFull ? "pre" : "intro";
    out.compIndex = k % comps.length;
    out.shot = comps[out.compIndex];
    const since = k ? beats[k - 1] : c.rollStart;
    const until = k < beats.length ? beats[k] : c.cutL1;
    out.since = since;
    cam.x = 0;
    cam.zoom = 1;
    if (k === 0) {
      cam.y = reduced ? 0 : -ROLL_FROM * (1 - st.roll);
      cam.push = reduced || t < c.rollEnd ? 0 : c.holdPushIn * easeOutSine((t - c.rollEnd) / Math.max(0.5, until - c.rollEnd));
      out.lookEnabled = t > c.rollEnd;
    } else {
      cam.y = 0;
      cam.push = reduced ? 0 : c.holdPushIn * easeOutSine((t - since) / Math.max(0.5, until - since));
      if (reduced) {
        const u = smoothstep(since, since + 0.7, t);
        if (u < 1) {
          out.next = out.shot;
          setCam(out.nextCam, cam);
          out.shot = comps[(k - 1) % comps.length];
          out.mix = u;
        }
      }
    }
    return out;
  }

  out.shot = world;
  const W = info.cams;
  if (t < c.cutL2) {
    out.section = "girl";
    out.since = c.cutL1;
    setCam(cam, W.girlWide);
    cam.push = reduced ? 0 : 0.035 * st.girlPush;
  } else if (t < c.mid) {
    out.section = "knight";
    out.since = c.cutL2;
    lerpCam(cam, W.knightA, W.knightB, reduced ? 0 : st.knightPush);
  } else if (t < c.slideEnd) {
    out.section = "slide";
    out.since = c.cutL2;
    out.lookEnabled = false;
    if (!reduced) {
      lerpCam(cam, W.knightB, W.arrive, st.slide);
    } else {
      setCam(cam, W.knightA);
      out.next = world;
      setCam(out.nextCam, W.arrive);
      out.mix = smoothstep(c.mid, c.mid + 0.9, t);
    }
  } else if (t < c.pullStart) {
    out.section = "arrive";
    out.since = c.slideEnd;
    setCam(cam, W.arrive);
    if (!reduced) cam.push = 0.012 * Math.sin((t - c.slideEnd) * 0.5);
  } else {
    out.section = t >= c.endStart ? "end" : "pull";
    out.since = c.pullStart;
    if (!reduced) {
      lerpCam(cam, W.arrive, W.wide, st.pull);
    } else {
      setCam(cam, W.arrive);
      const u = smoothstep(c.pullStart, c.pullStart + 1.4, t);
      if (u > 0) {
        out.next = world;
        setCam(out.nextCam, W.wide);
        out.mix = u;
      }
    }
  }
  return out;
}
