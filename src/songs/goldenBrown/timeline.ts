import gsap from "gsap";
import { E, type TL } from "../../wish/context";
import type { ResolvedCues } from "./config";
import type { SceneState } from "./engine/types";

/**
 * THE MASTER TIMELINE (paused). It is never played: every frame the scene
 * calls master.time(audioTime), so it can never drift from the music.
 * It tweens the scripted values (white, roll, slide, pull, honey, head turn…)
 * with the site's shared easing set; lyrics are nested into it as well.
 */

export function createState(): SceneState {
  return {
    white: 0,
    roll: 0,
    girlPush: 0,
    knightPush: 0,
    slide: 0,
    pull: 0,
    honey: 0,
    headTurn: 0,
    halo: 0.2,
    rays: 0.3,
    swirl: 0,
    look: 1,
    endWhite: 0,
    mist: 0.35,
  };
}

export function buildMaster(c: ResolvedCues, st: SceneState): TL {
  const tl = gsap.timeline({ paused: true });
  const d = (v: number, min = 0.05) => Math.max(min, v);
  tl.set(st, createState(), 0);

  // A) opening: overexposure blooms over the turntable, then thins as the roll begins
  tl.to(st, { white: 1, duration: d(c.whiteFull - c.whiteStart), ease: E.soft }, c.whiteStart);
  tl.to(st, { white: 0, duration: d(c.whiteRevealEnd - c.rollStart, 0.2), ease: E.soft }, Math.max(c.whiteFull, c.rollStart));
  tl.to(st, { roll: 1, duration: d(c.rollEnd - c.rollStart, 0.3), ease: E.soft }, c.rollStart);

  // C) the girl, D) the knight, E) the slide (look-around disabled during the move)
  tl.to(st, { girlPush: 1, duration: d(c.cutL2 - c.cutL1, 0.3), ease: "none" }, c.cutL1);
  tl.to(st, { knightPush: 1, duration: d(c.mid - c.knightStart, 0.2), ease: E.soft }, c.knightStart);
  tl.to(st, { look: 0, duration: 0.3, ease: E.soft }, Math.max(c.knightStart, c.mid - 0.3));
  tl.to(st, { slide: 1, duration: d(c.slideEnd - c.mid, 0.2), ease: E.soft }, c.mid);
  tl.to(st, { look: 1, duration: 1.2, ease: E.soft }, c.slideEnd + 0.15);
  tl.to(st, { halo: 1, rays: 1, mist: 1, duration: d(c.slideEnd - c.arrivalGlowStart + 0.6, 0.4), ease: E.settle }, c.arrivalGlowStart);
  tl.to(st, { swirl: 0.55, duration: 1.4, ease: E.soft }, c.slideEnd - 0.4);

  // F) golden-brown honey light, the head turn, the pull-back
  tl.to(st, { honey: 1, duration: d(c.honeyDuration, 0.3), ease: E.soft }, c.honeyStart);
  tl.to(st, { headTurn: 1, duration: d(c.headTurnDuration, 0.3), ease: E.soft }, c.headTurnStart);
  tl.to(st, { swirl: 1, duration: 2.2, ease: E.soft }, c.l3.start);
  tl.to(st, { pull: 1, duration: d(c.pullEnd - c.pullStart, 0.5), ease: E.soft }, c.pullStart);

  // the ending: bloom to white while the clip fades out
  tl.to(st, { endWhite: 1, duration: d(c.endBloom, 0.2), ease: "power2.in" }, c.endStart);
  tl.to({}, { duration: 0.01 }, c.complete + 0.5);
  return tl;
}
