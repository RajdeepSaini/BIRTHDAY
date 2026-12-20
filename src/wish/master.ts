import gsap from "gsap";
import type { TL, WishCtx } from "./context";
import { buildOnceAgain } from "./scenes/onceAgain";
import { buildGreatDay } from "./scenes/greatDay";
import { buildHopes } from "./scenes/hopes";
import { buildAnd } from "./scenes/and";
import { buildRemember } from "./scenes/remember";
import { buildLoveYouSo } from "./scenes/loveYouSo";
import { buildScale } from "./scenes/scale";
import { buildFakeEnding, onCountdownComplete } from "./fakeEnding";
import { mountTurntable, unmountTurntable } from "./turntable";
import { prepareGoldenBrown } from "../songs/goldenBrown/scene";
import { mountSongShell, unmountSongShell } from "../songShell/mount";
import { mountPlayer } from "../player/mount";

export { onCountdownComplete };

type SceneBuilder = (ctx: WishCtx, hook: HTMLElement, onDone: () => void) => TL;

/** Scene order. Each builder returns a timeline with a "handoff" label. */
const SCENES: [string, SceneBuilder][] = [
  ["onceAgain", (ctx) => buildOnceAgain(ctx)],
  ["greatDay", (ctx) => buildGreatDay(ctx)],
  ["hopes", (ctx) => buildHopes(ctx)],
  ["and", (ctx) => buildAnd(ctx)],
  ["remember", (ctx) => buildRemember(ctx)],
  ["loveYouSo", (ctx) => buildLoveYouSo(ctx)],
  ["scale", (ctx) => buildScale(ctx)],
  ["fakeEnding", (ctx, hook, onDone) => buildFakeEnding(ctx, hook, onDone)],
];

/**
 * Final resolution when the countdown completes.
 * Leaves the scene on the brief hard-cut black frame and executes the hook.
 */
export function finishSequence(
  master: TL,
  ctx: WishCtx,
  hook: HTMLElement,
  onDone: () => void,
  at: number,
) {
  master.addLabel("outro", at);
  master.call(() => {
    ctx.bed.stop(0.2);
    onCountdownComplete(ctx.stage, hook);

    // ===================== TURNTABLE MOUNT POINT =====================
    // Runs immediately after the existing countdown-complete hook: the screen
    // is already on the hard-cut black frame, so the turntable takes over the
    // same frame. It builds only up to the record playing.
    //
    // NEXT-SECTION HOOK: mount the title card / lyrics / record crate by
    // passing `onPlaybackStarted` here. It fires once when the record is
    // playing and receives the shared ClipPlayer for lyric sync.
    //   onPlaybackStarted: (player) => { ...next section... }
    // Nothing after the record playing is implemented yet.
    mountTurntable({
      stage: ctx.stage,
      zIndex: ctx.z + 20,
      // The record is playing → the song shell takes over. The shell derives
      // everything from the audio position and mounts the Golden Brown scene
      // itself (same host, same stacking order, same moment as before), then
      // the outro and the message in their turn. It does not start any audio:
      // the clip the needle drop just cued is the only one that ever plays.
      onPlaybackStarted: () => {
        mountSongShell({
          host: ctx.stage,
          zIndex: ctx.z + 40,
          // ================= PLAYER SHELL MOUNT POINT =================
          // The Golden Brown message finished (its existing onComplete).
          // Take the record off the deck, retire the song shell, and hand
          // the screen to the seven-record player. Deferred a beat so the
          // message's React root is never unmounted inside its own tap
          // handler, and so the player rises out of the black it earned.
          onComplete: () => {
            window.setTimeout(() => {
              unmountSongShell();
              unmountTurntable(1800);
              mountPlayer();
            }, 80);
          },
          // ============================================================
        });
      },
    });
    // Pre-render every Golden Brown layer in idle slices while the turntable ritual plays.
    void prepareGoldenBrown(ctx.W, ctx.H);
    // =================================================================

    onDone();
  }, undefined, at);
}

export const addOutro = finishSequence;

/**
 * ONE master timeline for the whole Wish sequence.
 * A scene is placed at the previous scene's "handoff" label, which sits before
 * that scene has finished, so the next one is already entering while the last
 * is still leaving. Starts are snapped to the half-beat so cuts sit on the bed;
 * a scene can also pin one moment to a bar line with a "bar" label.
 * Each scene start is also a label, which is what the skip control jumps to.
 */
export function buildWish(ctx: WishCtx, hook: HTMLElement, onDone: () => void): TL {
  const master = gsap.timeline({ paused: true });
  const half = ctx.beat / 2;
  const bar = ctx.beat * 4;
  let t = 0;
  for (const [name, build] of SCENES) {
    ctx.startAt = t; // lets a scene put its own moments on the beat
    const tl = build(ctx, hook, onDone);
    // A scene may mark one moment ("bar" label) that must land on a bar line of the bed.
    const anchor = tl.labels.bar;
    if (anchor !== undefined) {
      const shift = (bar - ((t + anchor) % bar)) % bar;
      if (shift < bar - 1e-3) t += shift;
    }
    master.add(tl, t);
    master.addLabel(name, t);
    // Propagate sub-labels to the master timeline so the skip button can jump between beats
    Object.entries(tl.labels).forEach(([subLabel, pos]) => {
      if (subLabel !== "handoff" && subLabel !== "bar") {
        master.addLabel(subLabel, t + pos);
      }
    });
    t = Math.ceil((t + (tl.labels.handoff ?? tl.duration())) / half - 1e-4) * half;
  }
  finishSequence(master, ctx, hook, onDone, t);
  return master;
}
