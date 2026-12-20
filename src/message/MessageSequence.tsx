import "./message.css";
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
  type Ref,
} from "react";
import { grainDataUri } from "../engine/color";
import { isSongDebug } from "../songShell/debug";
import { messageController } from "../songShell/messageController";
import Beat1ThisSong from "./beats/Beat1ThisSong";
import Beat2Divine from "./beats/Beat2Divine";
import Beat3OurSong from "./beats/Beat3OurSong";
import Beat4MonthOne from "./beats/Beat4MonthOne";
import Beat5Rewind from "./beats/Beat5Rewind";
import Beat6Metro from "./beats/Beat6Metro";
import Beat7Drafts from "./beats/Beat7Drafts";
import Beat8Overflow from "./beats/Beat8Overflow";
import Beat9Final from "./beats/Beat9Final";
import { MESSAGE_CONFIG } from "./config";
import { clamp01, smoothstep } from "./easing";
import { getMorphAssets, getMorphStats } from "./fonts";
import {
  createInitialSchedule,
  redistributeFrom,
  resolveBeatIndex,
  resolveLastBeatStart,
} from "./scheduler";
import { isTapeMuted, setTapeMuted } from "./tapeAudio";
import type {
  BeatConfig,
  BeatFrame,
  BeatHandle,
  MessageClock,
  MessageDebugApi,
  MessageDebugState,
  MessageSequenceProps,
  ScheduledBeat,
} from "./types";

/** Read current song time from either the shell's `Clock` or a `currentTime` clock. */
function readClock(clock: MessageClock): number {
  if (typeof clock.now === "function") {
    const v = clock.now();
    return Number.isFinite(v) ? v : 0;
  }
  if ("currentTime" in clock && typeof clock.currentTime === "number") {
    return Number.isFinite(clock.currentTime) ? clock.currentTime : 0;
  }
  return 0;
}

/** Never-black error boundary: if a beat ever throws, show its plain text cleanly. */
interface BoundaryProps {
  beat: BeatConfig;
  onCrash: () => void;
  children: ReactNode;
}
interface BoundaryState {
  failed: boolean;
}

class BeatErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[message] beat "${this.props.beat.id}" threw; showing safe fallback`, error, info);
    this.props.onCrash();
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className="msg-beat msg-fallback"
          data-beat-id={this.props.beat.id}
          data-beat-number={this.props.beat.number}
          data-beat-fallback="true"
        >
          <p className="msg-line msg-line--prose">{this.props.beat.text}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

function renderBeat(
  beat: BeatConfig,
  reduced: boolean,
  muted: boolean,
  ref: Ref<BeatHandle>,
): ReactNode {
  switch (beat.id) {
    case "this-song":
      return <Beat1ThisSong ref={ref} beat={beat} reduced={reduced} />;
    case "divine":
      return <Beat2Divine ref={ref} beat={beat} reduced={reduced} />;
    case "our-song":
      return <Beat3OurSong ref={ref} beat={beat} reduced={reduced} />;
    case "month-one":
      return <Beat4MonthOne ref={ref} beat={beat} reduced={reduced} />;
    case "rewind":
      return <Beat5Rewind ref={ref} beat={beat} reduced={reduced} muted={muted} />;
    case "metro":
      return <Beat6Metro ref={ref} beat={beat} reduced={reduced} />;
    case "drafts":
      return <Beat7Drafts ref={ref} beat={beat} reduced={reduced} />;
    case "overflow":
      return <Beat8Overflow ref={ref} beat={beat} reduced={reduced} />;
    case "final":
      return <Beat9Final ref={ref} beat={beat} reduced={reduced} />;
  }
}

interface ExitingSlot {
  beat: ScheduledBeat;
  startedAt: number;
  duration: number;
  key: string;
}

interface ViewState {
  activeIndex: number;
  activeNonce: number;
  seamlessFromPrev: boolean;
  exiting: ExitingSlot | null;
  reduced: boolean;
}

/**
 * ============================================================================
 *  <MessageSequence startTime endTime clock onComplete />
 *
 *  Self-contained, clock-driven 9-beat intimate message sequence mounted by
 *  the song shell at 62.0s while Golden Brown plays uninterrupted to 206.78s.
 * ============================================================================
 */
export default function MessageSequence({
  startTime,
  endTime,
  clock,
  onComplete,
  muted = false,
}: MessageSequenceProps) {
  // Pre-compute local opentype.js morph arrays once at mount/load time.
  const assetsReady = useMemo(() => Boolean(getMorphAssets()), []);
  const grainBg = useMemo(() => grainDataUri(0.05), []);

  const rootRef = useRef<HTMLElement>(null);
  const groundRef = useRef<HTMLDivElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);
  const activeSlotRef = useRef<HTMLDivElement>(null);
  const activeHandleRef = useRef<BeatHandle | null>(null);
  const exitingHandleRef = useRef<BeatHandle | null>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Mutable window (can be overridden in debug reset for custom-window tests).
  const windowRef = useRef({ startTime, endTime });
  windowRef.current = { startTime, endTime };

  const getOsReduced = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const initialRef = useRef<{
    schedule: ScheduledBeat[];
    index: number;
    t: number;
    reduced: boolean;
  } | null>(null);

  if (!initialRef.current) {
    const t0 = readClock(clock);
    const schedule = createInitialSchedule(startTime, endTime, MESSAGE_CONFIG);
    const index = resolveBeatIndex(schedule, t0);
    initialRef.current = { schedule, index, t: t0, reduced: getOsReduced() };
  }

  const scheduleRef = useRef<ScheduledBeat[]>(initialRef.current.schedule);
  const lastBeatStartRef = useRef<number>(
    resolveLastBeatStart(startTime, endTime, MESSAGE_CONFIG),
  );
  const activeIndexRef = useRef<number>(initialRef.current.index);
  const activeNonceRef = useRef<number>(0);
  const seamlessRef = useRef<boolean>(
    initialRef.current.index === 5 || initialRef.current.index === 7,
  );
  const exitingRef = useRef<ExitingSlot | null>(null);
  const exitSeqRef = useRef<number>(0);

  const rawTimeRef = useRef<number>(initialRef.current.t);
  const effectiveTimeRef = useRef<number>(initialRef.current.t);
  const endedAtPerfRef = useRef<number | null>(null);
  const postEndSecRef = useRef<number>(0);
  const beat9EnteredAtPerfRef = useRef<number | null>(
    initialRef.current.index === MESSAGE_CONFIG.beats.length - 1 ? performance.now() : null,
  );
  const beat9EnteredAtTimeRef = useRef<number | null>(
    initialRef.current.index === MESSAGE_CONFIG.beats.length - 1 ? initialRef.current.t : null,
  );
  const completedRef = useRef<boolean>(false);
  const skipCountRef = useRef<number>(0);
  const watchdogRemountsRef = useRef<number>(0);
  const lastWatchdogPerfRef = useRef<number>(0);
  const crashCountRef = useRef<Record<string, number>>({});
  const sizeRef = useRef<{ width: number; height: number }>({
    width: typeof window !== "undefined" ? window.innerWidth : 1440,
    height: typeof window !== "undefined" ? window.innerHeight : 900,
  });

  // Debug-only overrides (always null in normal playback).
  const frozenTimeRef = useRef<number | null>(null);
  const frozenPostEndRef = useRef<number | null>(null);
  const smileOverrideRef = useRef<number | null>(null);
  const rewindOverrideRef = useRef<number | null>(null);
  const reducedOverrideRef = useRef<boolean | null>(null);
  const osReducedRef = useRef<boolean>(initialRef.current.reduced);
  const debugWindowOverrideRef = useRef<{ startTime: number; endTime: number } | null>(null);
  const fontsReadyRef = useRef<boolean>(assetsReady);

  const [view, setView] = useState<ViewState>(() => ({
    activeIndex: initialRef.current!.index,
    activeNonce: 0,
    seamlessFromPrev: seamlessRef.current,
    exiting: null,
    reduced: initialRef.current!.reduced,
  }));

  const currentWindow = () => debugWindowOverrideRef.current ?? windowRef.current;
  const isReduced = () => reducedOverrideRef.current ?? osReducedRef.current;

  const syncView = useCallback(() => {
    const next: ViewState = {
      activeIndex: activeIndexRef.current,
      activeNonce: activeNonceRef.current,
      seamlessFromPrev: seamlessRef.current,
      exiting: exitingRef.current,
      reduced: isReduced(),
    };
    setView((prev) =>
      prev.activeIndex === next.activeIndex &&
      prev.activeNonce === next.activeNonce &&
      prev.seamlessFromPrev === next.seamlessFromPrev &&
      prev.exiting?.key === next.exiting?.key &&
      prev.reduced === next.reduced
        ? prev
        : next,
    );
  }, []);

  const buildFrame = useCallback(
    (
      beat: ScheduledBeat,
      t: number,
      rawT: number,
      layerOpacity: number,
      isExiting: boolean,
      seamless: boolean,
      songEnded: boolean,
      postEndSec: number,
    ): BeatFrame => {
      const duration = Math.max(0.1, beat.end - beat.start);
      const elapsed = Math.max(0, t - beat.start);
      const remaining = beat.end - t;
      return {
        t,
        rawClockTime: rawT,
        elapsed,
        duration,
        remaining,
        progress: clamp01(elapsed / duration),
        layerOpacity: clamp01(layerOpacity),
        isExiting,
        enteredBySkip: beat.enteredBySkip,
        songEnded,
        postEndSec,
        reduced: isReduced(),
        width: sizeRef.current.width,
        height: sizeRef.current.height,
        smileOverride: isExiting ? null : smileOverrideRef.current,
        rewindOverride: isExiting ? null : rewindOverrideRef.current,
        seamlessFromPrev: seamless,
        isDebugFrozen: frozenTimeRef.current !== null,
      };
    },
    [],
  );

  const applyFrameToHandles = useCallback(() => {
    const { endTime: winEnd } = currentWindow();
    const rawT = rawTimeRef.current;
    const t = effectiveTimeRef.current;
    const songEnded = rawT >= winEnd - 1e-3;
    const postEndSec = postEndSecRef.current;
    const schedule = scheduleRef.current;
    const idx = activeIndexRef.current;
    const activeBeat = schedule[idx];
    if (!activeBeat) return;

    // Measure stage if available (fast read when changed by ResizeObserver).
    const root = rootRef.current;
    if (root && root.clientWidth > 0 && root.clientHeight > 0) {
      sizeRef.current.width = root.clientWidth;
      sizeRef.current.height = root.clientHeight;
    }

    // Subtle warm near-black ground & grain: pure #000 on Beat 1 entry and Beat 9!
    if (groundRef.current) {
      let g = 1;
      if (idx === 0) {
        g = smoothstep(2.0, 6.5, Math.max(0, t - activeBeat.start)) * 0.65;
      } else if (idx === schedule.length - 1) {
        g = 0;
      } else if (idx === schedule.length - 2) {
        g = 1 - smoothstep(activeBeat.end - 3.0, activeBeat.end, t);
      }
      groundRef.current.style.opacity = g.toFixed(3);
    }
    if (grainRef.current) {
      // Beat 9 has NO effects and nothing else on screen.
      grainRef.current.style.opacity = idx === schedule.length - 1 ? "0" : "0.32";
    }

    // Update exiting beat (if mid-crossfade).
    const ex = exitingRef.current;
    if (ex) {
      const exElapsed = t - ex.startedAt;
      if (exElapsed >= ex.duration || exElapsed < -0.05) {
        exitingRef.current = null;
        syncView();
      } else if (exitingHandleRef.current) {
        const wasSkipped = activeBeat.enteredBySkip;
        const startAlpha = wasSkipped || ex.beat.index === 6 ? 1 : 0.12;
        const fade = startAlpha * (1 - smoothstep(0, ex.duration, exElapsed));
        exitingHandleRef.current.update(
          buildFrame(ex.beat, t, rawT, fade, true, false, songEnded, postEndSec),
        );
      }
    }

    // Gentle, clean tail-fade at the very end of beats 1–4, 6, and 8 so outgoing
    // centered serif text clears cleanly before the next line rises (no muddy
    // text-on-text double exposure!), while keeping Beat 5->6 and 7->8 seamless
    // and Beat 9 permanently visible.
    let activeOpacity = 1;
    const isLast = idx === schedule.length - 1;
    const isRewindBeat = idx === 4;
    const isDraftsBeat = idx === 6;
    if (!isLast && !isRewindBeat && !isDraftsBeat) {
      const rem = activeBeat.end - t;
      const tail = Math.min(0.65, Math.max(0.25, (activeBeat.end - activeBeat.start) * 0.1));
      if (rem < tail) {
        // Fade softly down to 0.12 at the boundary, then exiting slot finishes to 0.
        activeOpacity = 0.12 + 0.88 * smoothstep(0, tail, Math.max(0, rem));
      }
    }

    // Update active beat.
    if (activeHandleRef.current) {
      activeHandleRef.current.update(
        buildFrame(
          activeBeat,
          t,
          rawT,
          activeOpacity,
          false,
          seamlessRef.current,
          songEnded,
          postEndSec,
        ),
      );
    }

    if (root) {
      root.dataset.activeBeat = String(activeBeat.config.number);
      root.dataset.activeBeatId = activeBeat.config.id;
      root.dataset.songEnded = String(songEnded);
      root.dataset.completed = String(completedRef.current);
    }
  }, [buildFrame, syncView]);

  const transitionTo = useCallback(
    (nextIdx: number, t: number, bySkip: boolean, isSeek = false) => {
      const schedule = scheduleRef.current;
      const prevIdx = activeIndexRef.current;
      if (nextIdx === prevIdx) return;

      const prevBeat = schedule[prevIdx];
      const nextBeat = schedule[nextIdx];
      const isNaturalNext = !bySkip && !isSeek && nextIdx === prevIdx + 1;
      // Beat 5 -> Beat 6 natural handoff: zero crossfade so the leftward streaks
      // pick up on the exact same pixel and velocity without double-blending!
      const isRewindToMetro = isNaturalNext && prevIdx === 4 && nextIdx === 5;
      const isDraftsToOverflow = isNaturalNext && prevIdx === 6 && nextIdx === 7;

      // Anchor natural exits to `nextBeat.start` (NOT `t`) so jumping forward
      // (hidden tab or debug seek) never strands a stale exiting beat on screen!
      const dur = bySkip
        ? MESSAGE_CONFIG.scheduling.skipCrossfadeSec
        : isDraftsToOverflow
          ? 0.45
          : 0.48;
      const startedAt = bySkip ? t : (nextBeat?.start ?? t);
      const alreadyExpired = !bySkip && t - startedAt >= dur;

      if (isSeek || isRewindToMetro || !prevBeat || alreadyExpired) {
        exitingRef.current = null;
      } else {
        exitSeqRef.current += 1;
        exitingRef.current = {
          beat: { ...prevBeat },
          startedAt,
          duration: dur,
          key: `ex-${prevBeat.config.id}-${exitSeqRef.current}`,
        };
      }

      activeIndexRef.current = nextIdx;
      seamlessRef.current = isRewindToMetro || isDraftsToOverflow;

      if (nextIdx === schedule.length - 1) {
        beat9EnteredAtPerfRef.current = performance.now();
        beat9EnteredAtTimeRef.current = t;
      } else {
        beat9EnteredAtPerfRef.current = null;
        beat9EnteredAtTimeRef.current = null;
      }

      syncView();
    },
    [syncView],
  );

  /** Never-black watchdog: verifies the active beat DOM node is mounted & non-empty. */
  const runWatchdog = useCallback(() => {
    const slot = activeSlotRef.current;
    const schedule = scheduleRef.current;
    const activeBeat = schedule[activeIndexRef.current];
    if (!slot || !activeBeat) return;

    // Only check once React has committed the slot for the current active beat.
    if (slot.dataset.slotBeat !== activeBeat.config.id) return;

    const node = slot.querySelector(`[data-beat-id="${activeBeat.config.id}"]`);
    const missing = !node || !node.isConnected || node.childElementCount === 0;
    if (missing) {
      const nowPerf = performance.now();
      // Prevent runaway synchronous remount storms if something external strips repeatedly.
      if (nowPerf - lastWatchdogPerfRef.current > 50) {
        lastWatchdogPerfRef.current = nowPerf;
        watchdogRemountsRef.current += 1;
        activeNonceRef.current += 1;
        syncView();
      }
    }
  }, [syncView]);

  /** Core clock-driven tick (called from `clock.subscribe` or debug `setTime`). */
  const tick = useCallback(
    (incomingRawT: number, fromDebug = false) => {
      if (!fromDebug && frozenTimeRef.current !== null) {
        // Keep watchdog alive while frozen, without overwriting the pinned debug time.
        runWatchdog();
        return;
      }

      const { endTime: winEnd } = currentWindow();
      const prevRaw = rawTimeRef.current;
      const rawT = Number.isFinite(incomingRawT) ? incomingRawT : prevRaw;
      const jumpedBack = rawT < prevRaw - 0.35;
      rawTimeRef.current = rawT;

      // Compute post-end overtime ONLY after the song clock hits `endTime`
      // (SongClock clamps at 206.78s, so extended hold floors need overtime to finish).
      let postEnd = 0;
      if (fromDebug && frozenPostEndRef.current !== null) {
        postEnd = Math.max(0, frozenPostEndRef.current);
      } else if (rawT >= winEnd - 1e-3) {
        if (fromDebug) {
          postEnd = Math.max(0, rawT - winEnd);
        } else {
          if (endedAtPerfRef.current === null) {
            endedAtPerfRef.current = performance.now();
          }
          postEnd = Math.max(0, (performance.now() - endedAtPerfRef.current) / 1000);
        }
      } else {
        endedAtPerfRef.current = null;
        postEnd = 0;
      }
      postEndSecRef.current = postEnd;

      const effectiveT = rawT >= winEnd - 1e-3 ? Math.max(rawT, winEnd + postEnd) : rawT;
      effectiveTimeRef.current = effectiveT;

      if (jumpedBack && !fromDebug) {
        // External backward seek without remount: restore clean schedule.
        const { startTime: winStart } = currentWindow();
        scheduleRef.current = createInitialSchedule(winStart, winEnd, MESSAGE_CONFIG);
        lastBeatStartRef.current = resolveLastBeatStart(winStart, winEnd, MESSAGE_CONFIG);
        completedRef.current = false;
      }

      const nextIdx = resolveBeatIndex(scheduleRef.current, effectiveT);
      const isSeek = jumpedBack || Math.abs(nextIdx - activeIndexRef.current) > 1;
      if (nextIdx !== activeIndexRef.current) {
        // Note: Beat 9 never auto-advances via resolveBeatIndex, so handle auto-completion right below.
        transitionTo(nextIdx, effectiveT, false, isSeek);
      } else {
        applyFrameToHandles();
        runWatchdog();
      }

      // If the user reached Beat 9 and finished reading while the song is still playing,
      // move on cleanly to the shelf and let the song fade out underneath.
      if (
        !fromDebug &&
        !completedRef.current &&
        activeIndexRef.current >= scheduleRef.current.length - 1 &&
        beat9EnteredAtPerfRef.current !== null
      ) {
        const b9 = MESSAGE_CONFIG.beat9;
        const holdTotal = b9.textDelaySec + b9.textFadeInSec + b9.autoCompleteAfterSec;
        if ((performance.now() - beat9EnteredAtPerfRef.current) / 1000 >= holdTotal) {
          completedRef.current = true;
          if (rootRef.current) rootRef.current.dataset.completed = "true";
          onCompleteRef.current();
        }
      }
    },
    [applyFrameToHandles, runWatchdog, transitionTo],
  );

  /**
   * Immediately advance to the next beat and redistribute remaining time over
   * the remaining beats so the final line still lands near the end of the song.
   * NEVER seeks the audio. On Beat 9, calls `onComplete()` once the song has ended.
   */
  const skipBeat = useCallback(() => {
    const { endTime: winEnd } = currentWindow();
    const schedule = scheduleRef.current;
    const lastIdx = schedule.length - 1;
    const curIdx = activeIndexRef.current;

    const rawT =
      frozenTimeRef.current !== null ? frozenTimeRef.current : readClock(clock);
    const now =
      rawT >= winEnd - 1e-3
        ? Math.max(rawT, winEnd + postEndSecRef.current)
        : rawT;
    rawTimeRef.current = rawT;
    effectiveTimeRef.current = now;

    // Beat 9: tapping (after the brief entry guard) completes the message right away,
    // even if Golden Brown is still playing — the shell fades the song out under the shelf.
    if (curIdx >= lastIdx) {
      if (completedRef.current) return;

      const cfg = MESSAGE_CONFIG.scheduling;
      const enteredTime = beat9EnteredAtTimeRef.current ?? now;
      const enteredPerf = beat9EnteredAtPerfRef.current ?? 0;
      const sinceEnter =
        frozenTimeRef.current !== null
          ? Math.max(now - enteredTime, (performance.now() - enteredPerf) / 1000)
          : (performance.now() - enteredPerf) / 1000;

      if (sinceEnter < cfg.beat9TapGuardSec) return;

      completedRef.current = true;
      if (rootRef.current) rootRef.current.dataset.completed = "true";
      onCompleteRef.current();
      return;
    }

    const nextIdx = curIdx + 1;
    skipCountRef.current += 1;
    scheduleRef.current = redistributeFrom(
      schedule,
      nextIdx,
      now,
      lastBeatStartRef.current,
      winEnd,
      true,
    );
    transitionTo(nextIdx, now, true, false);
  }, [clock, transitionTo]);

  // Apply the current frame immediately whenever React commits a new active/exiting beat
  // so there is never a single un-styled or blank frame on beat transitions or remounts.
  useLayoutEffect(() => {
    applyFrameToHandles();
  }, [view, applyFrameToHandles]);

  // Register `skipBeat` with the shell's `messageController` and subscribe to the clock.
  useEffect(() => {
    messageController.reset();
    const unregisterSkip = messageController.register(() => {
      skipBeat();
    });

    // Warm bundled CSS fonts for canvas text (Beat 8) without touching the network.
    if (typeof document !== "undefined" && document.fonts?.load) {
      void Promise.allSettled([
        document.fonts.load('500 32px "MsgCormorant"'),
        document.fonts.load('italic 500 32px "MsgCormorant"'),
        document.fonts.load('400 12px "MsgMono"'),
      ]).then(() => {
        fontsReadyRef.current = true;
        applyFrameToHandles();
      });
    }

    // Initial synchronous sample.
    tick(readClock(clock));

    let unsubscribe: (() => void) | null = null;
    let fallbackRaf = 0;

    if (typeof clock.subscribe === "function") {
      unsubscribe = clock.subscribe((t) => tick(t));
    } else {
      // Fallback loop strictly for callers passing a `{ currentTime }` clock without subscribe().
      const loop = () => {
        fallbackRaf = requestAnimationFrame(loop);
        tick(readClock(clock));
      };
      fallbackRaf = requestAnimationFrame(loop);
    }

    return () => {
      unregisterSkip();
      unsubscribe?.();
      if (fallbackRaf) cancelAnimationFrame(fallbackRaf);
    };
  }, [applyFrameToHandles, clock, skipBeat, tick]);

  // Resize + prefers-reduced-motion + keyboard (Space = skipBeat, M = toggle tape mute).
  useEffect(() => {
    const updateSize = () => {
      const root = rootRef.current;
      sizeRef.current = {
        width: root?.clientWidth || window.innerWidth,
        height: root?.clientHeight || window.innerHeight,
      };
      applyFrameToHandles();
    };
    updateSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && rootRef.current) {
      ro = new ResizeObserver(updateSize);
      ro.observe(rootRef.current);
    }
    window.addEventListener("resize", updateSize);

    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const onMotionChange = (e: MediaQueryListEvent) => {
      osReducedRef.current = e.matches;
      syncView();
      applyFrameToHandles();
    };
    mq?.addEventListener?.("change", onMotionChange);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (
        target &&
        (target.tagName === "BUTTON" ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          (target instanceof HTMLElement && target.isContentEditable) ||
          target.getAttribute("role") === "button")
      ) {
        return;
      }
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        skipBeat();
      } else if (e.key === "m" || e.key === "M") {
        setTapeMuted(!isTapeMuted());
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateSize);
      mq?.removeEventListener?.("change", onMotionChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [applyFrameToHandles, skipBeat, syncView]);

  // Debug hook — strictly gated behind `?debug=1` (same convention as songShell/debug.ts).
  useEffect(() => {
    if (!isSongDebug()) return;

    const getState = (): MessageDebugState => {
      const { startTime: ws, endTime: we } = currentWindow();
      const schedule = scheduleRef.current;
      const active = schedule[activeIndexRef.current] ?? schedule[0];
      return {
        activeIndex: activeIndexRef.current,
        activeBeatNumber: active.config.number,
        activeBeatId: active.config.id,
        rawClockTime: rawTimeRef.current,
        effectiveTime: effectiveTimeRef.current,
        frozenTime: frozenTimeRef.current,
        startTime: ws,
        endTime: we,
        lastBeatStart: lastBeatStartRef.current,
        songEnded: rawTimeRef.current >= we - 1e-3,
        postEndSec: postEndSecRef.current,
        completed: completedRef.current,
        skipCount: skipCountRef.current,
        watchdogRemounts: watchdogRemountsRef.current,
        reducedMotion: isReduced(),
        tapeMuted: muted || isTapeMuted(),
        fontsReady: fontsReadyRef.current,
        morphStats: getMorphStats(),
        beatMetrics: activeHandleRef.current?.getMetrics?.() ?? {},
        schedule: schedule.map((b) => ({
          number: b.config.number,
          id: b.config.id,
          start: Number(b.start.toFixed(4)),
          end: Number(b.end.toFixed(4)),
          duration: Number((b.end - b.start).toFixed(4)),
          holdFloor: Number(b.holdFloor.toFixed(4)),
          minDuration: Number(b.minDuration.toFixed(4)),
          weight: Number(b.weight.toFixed(4)),
          wordCount: b.wordCount,
        })),
      };
    };

    const api: MessageDebugApi = {
      setTime(sec, opts) {
        if (sec === null) {
          frozenTimeRef.current = null;
          frozenPostEndRef.current = null;
          tick(readClock(clock));
          return;
        }
        frozenTimeRef.current = sec;
        frozenPostEndRef.current = opts?.postEndSec ?? null;
        tick(sec, true);
      },
      stepTime(deltaSec) {
        const base =
          frozenTimeRef.current !== null ? frozenTimeRef.current : rawTimeRef.current;
        const next = base + deltaSec;
        frozenTimeRef.current = next;
        frozenPostEndRef.current = null;
        tick(next, true);
      },
      reset(atSec, opts) {
        if (opts?.startTime !== undefined || opts?.endTime !== undefined) {
          debugWindowOverrideRef.current = {
            startTime: opts.startTime ?? windowRef.current.startTime,
            endTime: opts.endTime ?? windowRef.current.endTime,
          };
        } else {
          debugWindowOverrideRef.current = null;
        }
        const { startTime: ws, endTime: we } = currentWindow();
        const t0 = atSec ?? ws;
        scheduleRef.current = createInitialSchedule(ws, we, MESSAGE_CONFIG);
        lastBeatStartRef.current = resolveLastBeatStart(ws, we, MESSAGE_CONFIG);
        const idx = resolveBeatIndex(scheduleRef.current, t0);
        activeIndexRef.current = idx;
        activeNonceRef.current += 1;
        seamlessRef.current = idx === 5 || idx === 7;
        exitingRef.current = null;
        completedRef.current = false;
        skipCountRef.current = 0;
        endedAtPerfRef.current = null;
        postEndSecRef.current = Math.max(0, t0 - we);
        beat9EnteredAtPerfRef.current =
          idx === scheduleRef.current.length - 1 ? performance.now() : null;
        beat9EnteredAtTimeRef.current =
          idx === scheduleRef.current.length - 1 ? t0 : null;
        smileOverrideRef.current = null;
        rewindOverrideRef.current = null;
        if (opts?.freeze !== false) {
          frozenTimeRef.current = t0;
          frozenPostEndRef.current = null;
        } else {
          frozenTimeRef.current = null;
          frozenPostEndRef.current = null;
        }
        rawTimeRef.current = t0;
        effectiveTimeRef.current = t0;
        syncView();
        applyFrameToHandles();
      },
      skipBeat() {
        skipBeat();
      },
      setSmileProgress(p) {
        smileOverrideRef.current = p;
        applyFrameToHandles();
      },
      setRewindProgress(p) {
        rewindOverrideRef.current = p;
        applyFrameToHandles();
      },
      setReducedMotion(r) {
        reducedOverrideRef.current = r;
        syncView();
        applyFrameToHandles();
      },
      setTapeMuted(m) {
        setTapeMuted(m);
      },
      corruptActiveBeat() {
        const slot = activeSlotRef.current;
        const child = slot?.querySelector("[data-beat-id]");
        child?.remove();
      },
      getState() {
        runWatchdog();
        applyFrameToHandles();
        return getState();
      },
    };

    window.__messageDebug = api;
    return () => {
      if (window.__messageDebug === api) delete window.__messageDebug;
    };
  }, [applyFrameToHandles, clock, muted, runWatchdog, skipBeat, syncView, tick]);

  const activeBeat =
    scheduleRef.current[view.activeIndex] ?? scheduleRef.current[0];
  const exiting = view.exiting;

  const handleCrash = useCallback(
    (id: string) => {
      const count = (crashCountRef.current[id] ?? 0) + 1;
      crashCountRef.current[id] = count;
      if (count === 1) {
        watchdogRemountsRef.current += 1;
        activeNonceRef.current += 1;
        syncView();
      }
    },
    [syncView],
  );

  return (
    <section
      ref={rootRef}
      className="msg-root"
      data-message-sequence=""
      data-start-time={startTime}
      data-end-time={endTime}
      data-active-beat={activeBeat.config.number}
      data-active-beat-id={activeBeat.config.id}
      aria-label="Message"
      aria-live="polite"
      onClick={skipBeat}
    >
      <div ref={groundRef} className="msg-ground" aria-hidden="true" />

      <div className="msg-stage">
        {exiting ? (
          <div
            key={exiting.key}
            className="msg-slot msg-slot--exiting"
            data-slot-beat={exiting.beat.config.id}
            aria-hidden="true"
          >
            <BeatErrorBoundary beat={exiting.beat.config} onCrash={() => {}}>
              {renderBeat(exiting.beat.config, view.reduced, true, exitingHandleRef)}
            </BeatErrorBoundary>
          </div>
        ) : null}

        <div
          key={`act-${activeBeat.config.id}-${view.activeNonce}`}
          ref={activeSlotRef}
          className="msg-slot msg-slot--active"
          data-slot-beat={activeBeat.config.id}
        >
          <BeatErrorBoundary
            beat={activeBeat.config}
            onCrash={() => handleCrash(activeBeat.config.id)}
          >
            {renderBeat(activeBeat.config, view.reduced, muted, activeHandleRef)}
          </BeatErrorBoundary>
        </div>
      </div>

      <div
        ref={grainRef}
        className="msg-grain"
        style={{ backgroundImage: grainBg }}
        aria-hidden="true"
      />
    </section>
  );
}
