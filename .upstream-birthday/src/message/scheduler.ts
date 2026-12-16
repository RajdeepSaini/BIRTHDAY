import { MESSAGE_CONFIG, type MessageConfig } from "./config";
import type { BeatConfig, ScheduledBeat } from "./types";

/**
 * ============================================================================
 *  DYNAMIC CLOCK-DRIVEN BEAT SCHEDULER
 *
 *  Pure functions — zero timers, zero audio seeks.
 *  - Default starts (62, 70, 79, 92, 107, 122, 140, 161, 184) when starting
 *    on the standard 62.0 -> 206.78 window.
 *  - Redistribution on `skipBeat()` (or custom start/end windows):
 *      remaining = lastBeatStart - now
 *    distributed across remaining beats (before the last beat) weighted by
 *      (0.9 + 0.3 * wordCount + sceneWeight)
 *    with a hard reading hold floor of
 *      0.9 + 0.3 * wordCount
 *    (plus Beat 5's rewind tail so the rewind never eats into Beat 5's hold).
 *  - Uses water-filling so beats clamped at their floor do not starve peers.
 *    If `remaining` is smaller than the sum of floors, the schedule extends
 *    past `lastBeatStart` (and even slightly past `endTime`). Never rush text.
 *  - Beat 9 (the last beat) never auto-advances.
 * ============================================================================
 */

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function holdFloorFor(
  beat: BeatConfig,
  config: MessageConfig = MESSAGE_CONFIG,
): number {
  const wc = countWords(beat.text);
  return config.scheduling.floorBaseSec + config.scheduling.floorPerWordSec * wc;
}

export function minDurationFor(
  beat: BeatConfig,
  config: MessageConfig = MESSAGE_CONFIG,
): number {
  const floor = holdFloorFor(beat, config);
  // Beat 5 ends with the rewind (1.6–2.0s); keep the full reading hold before it.
  if (beat.id === "rewind") {
    return floor + config.rewind.durationSec;
  }
  return floor;
}

export function weightFor(
  beat: BeatConfig,
  config: MessageConfig = MESSAGE_CONFIG,
): number {
  return holdFloorFor(beat, config) + Math.max(0, beat.sceneWeight);
}

/** Target start time of the final beat (184.0s for the default song window). */
export function resolveLastBeatStart(
  startTime: number,
  endTime: number,
  config: MessageConfig = MESSAGE_CONFIG,
): number {
  const lastBeat = config.beats[config.beats.length - 1];
  const isDefaultWindow =
    Math.abs(startTime - config.defaultStartTime) < 1e-3 &&
    Math.abs(endTime - config.defaultEndTime) < 1e-3;
  if (isDefaultWindow) return lastBeat.defaultStart;
  return Math.max(startTime, endTime - config.scheduling.lastBeatTailSec);
}

/**
 * Water-filling weighted allocation of `remaining` seconds across `items`,
 * guaranteeing every item receives at least its `minDuration`.
 * If `remaining <= sum(minDuration)`, every item receives its `minDuration`
 * (extending past the target horizon rather than rushing text).
 */
export function allocateDurations(
  remaining: number,
  weights: readonly number[],
  minDurations: readonly number[],
): number[] {
  const n = weights.length;
  if (n === 0) return [];

  const result = new Array<number>(n).fill(0);
  const locked = new Array<boolean>(n).fill(false);

  let sumMin = 0;
  for (let i = 0; i < n; i++) sumMin += minDurations[i];

  if (!Number.isFinite(remaining) || remaining <= sumMin) {
    for (let i = 0; i < n; i++) result[i] = minDurations[i];
    return result;
  }

  let freeRemaining = remaining;
  for (let pass = 0; pass <= n; pass++) {
    let freeWeight = 0;
    let freeCount = 0;
    for (let i = 0; i < n; i++) {
      if (!locked[i]) {
        freeWeight += Math.max(1e-4, weights[i]);
        freeCount += 1;
      }
    }
    if (freeCount === 0) break;

    let anyLocked = false;
    for (let i = 0; i < n; i++) {
      if (locked[i]) continue;
      const share = freeRemaining * (Math.max(1e-4, weights[i]) / freeWeight);
      if (share < minDurations[i] - 1e-9) {
        result[i] = minDurations[i];
        locked[i] = true;
        freeRemaining -= minDurations[i];
        anyLocked = true;
      } else {
        result[i] = share;
      }
    }
    if (!anyLocked) break;
  }

  return result;
}

function makeMeta(
  beat: BeatConfig,
  index: number,
  config: MessageConfig,
): Omit<ScheduledBeat, "start" | "end" | "enteredBySkip"> {
  return {
    index,
    config: beat,
    wordCount: countWords(beat.text),
    holdFloor: holdFloorFor(beat, config),
    minDuration: minDurationFor(beat, config),
    weight: weightFor(beat, config),
  };
}

/**
 * Build the initial schedule for `[startTime, endTime]`.
 * On the default window, honours exact `defaultStart` values while still
 * verifying every beat meets its hold floor (extending if edited too tightly).
 * On a custom window, dynamically distributes `lastBeatStart - startTime`.
 */
export function createInitialSchedule(
  startTime: number,
  endTime: number,
  config: MessageConfig = MESSAGE_CONFIG,
): ScheduledBeat[] {
  const beats = config.beats;
  const lastIdx = beats.length - 1;
  const lastBeatStart = resolveLastBeatStart(startTime, endTime, config);
  const isDefaultWindow =
    Math.abs(startTime - config.defaultStartTime) < 1e-3 &&
    Math.abs(endTime - config.defaultEndTime) < 1e-3;

  const schedule: ScheduledBeat[] = [];

  if (isDefaultWindow) {
    let cursor = startTime;
    for (let i = 0; i < lastIdx; i++) {
      const meta = makeMeta(beats[i], i, config);
      const desiredStart = i === 0 ? startTime : Math.max(cursor, beats[i].defaultStart);
      const desiredNext = beats[i + 1].defaultStart;
      const dur = Math.max(meta.minDuration, desiredNext - desiredStart);
      schedule.push({
        ...meta,
        start: desiredStart,
        end: desiredStart + dur,
        enteredBySkip: false,
      });
      cursor = desiredStart + dur;
    }
    const lastMeta = makeMeta(beats[lastIdx], lastIdx, config);
    const lastStart = Math.max(cursor, beats[lastIdx].defaultStart);
    schedule.push({
      ...lastMeta,
      start: lastStart,
      end: Math.max(endTime, lastStart + lastMeta.holdFloor),
      enteredBySkip: false,
    });
    return schedule;
  }

  // Non-default window: compute dynamically from `startTime` to `lastBeatStart`.
  const metas = beats.map((b, i) => makeMeta(b, i, config));
  const preMetas = metas.slice(0, lastIdx);
  const durs = allocateDurations(
    lastBeatStart - startTime,
    preMetas.map((m) => m.weight),
    preMetas.map((m) => m.minDuration),
  );
  let cursor = startTime;
  for (let i = 0; i < lastIdx; i++) {
    const end = cursor + durs[i];
    schedule.push({ ...metas[i], start: cursor, end, enteredBySkip: false });
    cursor = end;
  }
  const lastMeta = metas[lastIdx];
  schedule.push({
    ...lastMeta,
    start: cursor,
    end: Math.max(endTime, cursor + lastMeta.holdFloor),
    enteredBySkip: false,
  });
  return schedule;
}

/**
 * Immediately start beat `fromIndex` at `now` and redistribute
 * `remaining = lastBeatStart - now` over beats `[fromIndex .. lastIdx - 1]`
 * so the final beat still lands near the end of the song (or extends safely
 * when hold floors cannot be met). Earlier beats are preserved with the
 * skipped beat truncated at `now`.
 */
export function redistributeFrom(
  prev: readonly ScheduledBeat[],
  fromIndex: number,
  now: number,
  lastBeatStart: number,
  endTime: number,
  enteredBySkip = true,
): ScheduledBeat[] {
  const lastIdx = prev.length - 1;
  const target = Math.max(0, Math.min(lastIdx, fromIndex));
  const next: ScheduledBeat[] = prev.map((b) => ({ ...b }));

  // Close the beat being left so the schedule stays strictly contiguous.
  if (target > 0) {
    const prevBeat = next[target - 1];
    prevBeat.end = Math.max(prevBeat.start, now);
  }

  if (target === lastIdx) {
    const last = next[lastIdx];
    last.start = now;
    last.end = Math.max(endTime, now + last.holdFloor);
    last.enteredBySkip = enteredBySkip;
    return next;
  }

  const slice = next.slice(target, lastIdx);
  const remaining = lastBeatStart - now;
  const durs = allocateDurations(
    remaining,
    slice.map((b) => b.weight),
    slice.map((b) => b.minDuration),
  );

  let cursor = now;
  for (let i = 0; i < slice.length; i++) {
    const beat = next[target + i];
    beat.start = cursor;
    beat.end = cursor + durs[i];
    beat.enteredBySkip = i === 0 ? enteredBySkip : false;
    cursor = beat.end;
  }

  const last = next[lastIdx];
  last.start = cursor;
  last.end = Math.max(endTime, cursor + last.holdFloor);
  last.enteredBySkip = false;
  return next;
}

/**
 * Resolve which beat index is active at time `t`.
 * The last beat (beat 9) never auto-advances.
 */
export function resolveBeatIndex(
  schedule: readonly ScheduledBeat[],
  t: number,
): number {
  const lastIdx = schedule.length - 1;
  if (lastIdx <= 0) return 0;
  if (t < schedule[0].end) return 0;
  for (let i = 1; i < lastIdx; i++) {
    if (t < schedule[i].end) return i;
  }
  return lastIdx;
}

/**
 * Rewind window inside Beat 5. Always finishes at the exact start of Beat 6.
 */
export function getRewindWindow(
  beat5: ScheduledBeat,
  config: MessageConfig = MESSAGE_CONFIG,
): { start: number; end: number; duration: number } {
  const beatDur = Math.max(0.1, beat5.end - beat5.start);
  const duration = Math.min(config.rewind.durationSec, Math.max(0.8, beatDur * 0.65));
  return {
    start: beat5.end - duration,
    end: beat5.end,
    duration,
  };
}
