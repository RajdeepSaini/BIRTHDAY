import { ROLL_FROM } from "./compositions/common";
import type { WorldInfo } from "./compositions/world";
import { GOLDEN_BROWN as GB, type ResolvedCues, type VoyageCamera, type VoyageShot } from "./config";
import { clamp, easeOutSine, lerp, smoothstep } from "./engine/rng";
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

const A = GB.act2;

export interface VoyageFrame {
  shot: VoyageShot;
  camera: VoyageCamera;
  t: number;
  wash: number;
  align: number;
  boat: number;
  wind: number;
  swell: number;
  gust: number;
  pulse: number;
  honey: number;
  bloom: number;
  soft: number;
  land: number;
  eyes: number;
  smile: number;
  pair: number;
  reach: number;
  look: number;
}

export function createVoyageFrame(): VoyageFrame {
  return { shot:"match", camera: { ...A.cameras.match }, t:0, wash:0, align:1, boat:0, wind:0,
    swell:1, gust:0, pulse:0, honey:0, bloom:0, soft:0, land:0, eyes:0, smile:0, pair:0, reach:0, look:0 };
}

const phase = (t: number, from: number, until: number) => clamp((t-from)/Math.max(.001,until-from),0,1);

function voyageCamera(out: VoyageCamera, a: VoyageCamera, b: VoyageCamera, u: number) {
  out.angle=lerp(a.angle,b.angle,u); out.radius=lerp(a.radius,b.radius,u);
  out.height=lerp(a.height,b.height,u); out.x=lerp(a.x,b.x,u); out.y=lerp(a.y,b.y,u); out.z=lerp(a.z,b.z,u);
  out.fov=lerp(a.fov,b.fov,u); out.sx=lerp(a.sx,b.sx,u); out.sy=lerp(a.sy,b.sy,u); out.portrait=lerp(a.portrait,b.portrait,u);
}

/** Act Two is a second reel on the same clock. Only framing stops at the hold. */
export function directVoyage(f: VoyageFrame, t: number, c: ResolvedCues): VoyageFrame {
  const d=c.act2, k=A.cameras, T=A.timing;
  f.t=t-d.matchStart;
  f.wash=phase(t,d.matchStart,d.matchEnd);
  f.align=1-smoothstep(0,T.washAlign,f.wash);
  f.boat=smoothstep(T.boatReveal[0],T.boatReveal[1],f.wash);
  f.soft=f.land=f.eyes=f.smile=f.pair=f.pulse=f.reach=0;
  f.look=1;
  f.gust=smoothstep(d.windStart,d.windStart+T.windRise,t);
  f.wind=lerp(A.wind.base,A.wind.strong,f.gust)+A.wind.gust*Math.sin(f.t*A.wind.gustRates[0])*Math.sin(f.t*A.wind.gustRates[1]);
  f.swell=lerp(A.swell.base,A.swell.strong,f.gust);
  f.honey=A.effects.honey+f.gust*A.effects.extraHoney;
  const cut=t-d.eyesStart;
  f.bloom=(1-smoothstep(0,cut<0?T.bloomIn:T.bloomOut,Math.abs(cut)))*A.effects.cutBloom;
  if(t<d.eyesStart){
    f.shot=t<d.matchEnd?"match":"sailing";
    if(f.shot==="match") voyageCamera(f.camera,k.match,k.sail,smoothstep(T.washCamera,1,f.wash));
    else voyageCamera(f.camera,k.sail,k.sailEnd,easeOutSine(phase(t,d.matchEnd,d.eyesStart)));
    f.look=smoothstep(T.washLook,1,f.wash);
    return f;
  }
  if(t<d.turnStart){
    f.shot="eyes"; f.eyes=1; f.soft=A.staging.closeSoftness;
    voyageCamera(f.camera,k.eyes,k.eyesEnd,smoothstep(d.eyesStart,d.turnStart,t));
    f.look=1-smoothstep(d.turnStart-T.bloomOut,d.turnStart,t);
    return f;
  }
  if(t<d.turnEnd){
    const u=phase(t,d.turnStart,d.turnEnd);
    // The camera arcs exactly pi about the mast. Only its radius and framing are eased independently.
    const arc=smoothstep(0,1,u), at=T.orbitWipeAt;
    if(u<at) voyageCamera(f.camera,k.eyesEnd,k.mast,smoothstep(0,at,u));
    else voyageCamera(f.camera,k.mast,k.smile,smoothstep(at,1,u));
    f.camera.angle=lerp(k.eyesEnd.angle,k.smile.angle,arc);
    f.shot=u<T.orbitPeek?"mast":"smile";
    f.eyes=1-smoothstep(T.eyesOut[0],T.eyesOut[1],u);
    f.smile=smoothstep(T.smileIn[0],T.smileIn[1],u);
    f.soft=A.staging.closeSoftness*(1-.48*Math.sin(u*Math.PI));
    f.look=0;
    return f;
  }
  if(t<d.coastStart){
    f.shot="smile"; f.smile=1; f.soft=A.staging.closeSoftness;
    voyageCamera(f.camera,k.smile,k.smile,0);
    f.look=smoothstep(d.turnEnd,d.coastStart,t);
    return f;
  }
  if(t<d.handsStart){
    const u=phase(t,d.coastStart,d.handsStart);
    const v=smoothstep(0,T.establishArrival,u);
    f.shot="coast";
    if(u<T.establishArrival) voyageCamera(f.camera,k.smile,k.coast,v);
    else voyageCamera(f.camera,k.coast,k.hands,smoothstep(T.establishArrival,1,u));
    f.smile=1-smoothstep(T.smileOut[0],T.smileOut[1],u); f.soft=f.smile*A.staging.closeSoftness;
    f.pair=smoothstep(T.coupleIn[0],T.coupleIn[1],u); f.land=smoothstep(0,T.coastLead,u);
    return f;
  }
  f.pair=f.land=1;
  f.reach=smoothstep(d.handsStart,d.handsStart+T.reachDuration,t);
  if(t<d.windStart){
    f.shot="hands";
    voyageCamera(f.camera,k.hands,k.handsEnd,smoothstep(d.handsStart,d.windStart,t));
  }else{
    f.shot=t>=c.complete?"hold":"wind";
    voyageCamera(f.camera,k.handsEnd,k.hold,smoothstep(d.windStart,c.complete,t));
    for(const beat of d.beats){
      if(beat<d.windStart-T.beatWidth || beat>c.complete) continue;
      f.pulse=Math.max(f.pulse,1-smoothstep(0,T.beatWidth,Math.abs(t-beat)));
    }
  }
  return f;
}
