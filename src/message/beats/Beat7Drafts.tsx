import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG, type DraftSpec } from "../config";
import { clamp01, easeOutCubic, hash1, lerp, smootherstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 7 — "desperately wanting to send you a message back, even sweeter than
 *           yours, even more lovelies than yours."
 *
 * A message box appears. A cursor types a reply, deletes it, types a sweeter
 * one, deletes it, tries "even more lovelies", deletes it. Draft text lives
 * in `src/message/config.ts`.
 */

interface CompiledDraft {
  text: string;
  /** Cumulative normalised [0..1] typing timestamp per character (human cadence). */
  charTimes: Float32Array;
  typeStart: number;
  typeEnd: number;
  delStart: number;
  delEnd: number;
  end: number;
}

function compileDrafts(drafts: readonly DraftSpec[]): {
  items: CompiledDraft[];
  totalSec: number;
} {
  const { typeCharsPerSec, deleteCharsPerSec } = MESSAGE_CONFIG.beat7;
  const items: CompiledDraft[] = [];
  let cursor = 0;

  for (let d = 0; d < drafts.length; d++) {
    const spec = drafts[d];
    const len = spec.text.length;
    const weights = new Float32Array(len);
    let sum = 0;
    for (let i = 0; i < len; i++) {
      const ch = spec.text[i];
      // Subtle, deterministic human typing cadence (tiny pause after commas/spaces).
      let w = 0.8 + hash1(d * 197 + i * 13) * 0.45;
      if (ch === ",") w += 1.6;
      else if (ch === " ") w += 0.25;
      weights[i] = w;
      sum += w;
    }
    const charTimes = new Float32Array(len);
    let acc = 0;
    for (let i = 0; i < len; i++) {
      acc += weights[i];
      charTimes[i] = sum > 0 ? acc / sum : 1;
    }

    const typeDur = len / Math.max(4, typeCharsPerSec);
    const delDur = len / Math.max(8, deleteCharsPerSec);
    const typeStart = cursor;
    const typeEnd = typeStart + typeDur;
    const delStart = typeEnd + spec.pauseAfterSec;
    const delEnd = delStart + delDur;
    const end = delEnd + spec.pauseEmptySec;

    items.push({ text: spec.text, charTimes, typeStart, typeEnd, delStart, delEnd, end });
    cursor = end;
  }

  return { items, totalSec: Math.max(0.1, cursor) };
}

const Beat7Drafts = forwardRef<BeatHandle, BeatComponentProps>(function Beat7Drafts(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const textSpanRef = useRef<HTMLSpanElement>(null);
  const placeholderRef = useRef<HTMLSpanElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  const lastTextRef = useRef<string | null>(null);
  const metricsRef = useRef({ draftIndex: -1, phase: "idle", chars: 0 });

  const compiled = useMemo(() => compileDrafts(MESSAGE_CONFIG.beat7.drafts), []);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat7;
      const { elapsed, duration, layerOpacity, reduced } = frame;
      const pace = Math.min(1, duration / 18.5);

      const textIn = smootherstep(0.08, 0.08 + Math.max(0.45, 1.3 * pace), elapsed);
      // Fade the headline gently right before Beat 8 while keeping the empty
      // composer box steady at 100% for a seamless single-box handoff.
      const textOut = frame.isExiting ? 0 : smootherstep(0, 0.55, Math.max(0, frame.remaining));
      const textLift = reduced ? 0 : (1 - easeOutCubic(clamp01(elapsed / (1.4 * pace + 0.1)))) * 8;

      const boxIn = smootherstep(0.35 * pace, 1.45 * pace, elapsed);
      const boxY = reduced ? 0 : (1 - easeOutCubic(boxIn)) * 14;

      if (rootRef.current) rootRef.current.style.opacity = layerOpacity.toFixed(4);
      if (lineRef.current) {
        lineRef.current.style.opacity = (textIn * textOut).toFixed(4);
        lineRef.current.style.transform = reduced ? "" : `translate3d(0, ${textLift.toFixed(2)}px, 0)`;
      }
      if (boxRef.current) {
        boxRef.current.style.opacity = boxIn.toFixed(4);
        boxRef.current.style.transform = `translate3d(0, ${boxY.toFixed(2)}px, 0)`;
      }

      // Fit all 3 type-pause-delete cycles cleanly inside the beat (leaving a
      // quiet empty-box pause before Beat 8), without stretching typing if the
      // beat was lengthened by earlier skips.
      const startDelay = Math.min(cfg.startDelaySec, duration * 0.12);
      const available = Math.max(2.2, duration - startDelay - Math.min(1.4, duration * 0.08));
      const playSpan = Math.min(compiled.totalSec, available);
      const speed = compiled.totalSec / playSpan;
      const localT = (elapsed - startDelay) * speed;

      let shown = "";
      let draftIndex = -1;
      let phase = "waiting";
      let isMoving = false;
      let draftOpacity = 1;

      if (localT >= 0 && localT < compiled.totalSec) {
        for (let i = 0; i < compiled.items.length; i++) {
          const d = compiled.items[i];
          if (localT <= d.end || i === compiled.items.length - 1) {
            draftIndex = i;
            if (reduced) {
              // Simplified calm version: gently fade each draft in and out instead of rapid typing.
              if (localT < d.delEnd) {
                shown = d.text;
                const fi = smootherstep(d.typeStart, d.typeStart + (d.typeEnd - d.typeStart) * 0.4, localT);
                const fo = 1 - smootherstep(d.delStart, d.delEnd, localT);
                draftOpacity = fi * fo;
                phase = localT < d.delStart ? "hold" : "deleting";
              } else {
                shown = "";
                phase = "empty";
              }
            } else if (localT < d.typeEnd) {
              const u = clamp01((localT - d.typeStart) / Math.max(0.01, d.typeEnd - d.typeStart));
              let count = 0;
              while (count < d.charTimes.length && d.charTimes[count] <= u) count += 1;
              shown = d.text.slice(0, count);
              phase = "typing";
              isMoving = true;
            } else if (localT < d.delStart) {
              shown = d.text;
              phase = "hesitating";
            } else if (localT < d.delEnd) {
              // Slightly accelerating backspace, like holding down Delete.
              const u = clamp01((localT - d.delStart) / Math.max(0.01, d.delEnd - d.delStart));
              const removed = Math.floor(Math.pow(u, 1.35) * d.text.length);
              shown = d.text.slice(0, Math.max(0, d.text.length - removed));
              phase = "deleting";
              isMoving = true;
            } else {
              shown = "";
              phase = "empty";
            }
            break;
          }
        }
      } else if (localT >= compiled.totalSec) {
        phase = "quiet-empty";
      }

      if (textSpanRef.current) {
        if (shown !== lastTextRef.current) {
          lastTextRef.current = shown;
          textSpanRef.current.textContent = shown;
        }
        textSpanRef.current.style.opacity = draftOpacity.toFixed(3);
      }

      if (placeholderRef.current) {
        // Purely clock-driven placeholder fade before typing begins (no CSS transition lag).
        const showPh =
          shown.length === 0 && elapsed < startDelay
            ? 1 - smootherstep(Math.max(0, startDelay - 0.22), startDelay, elapsed)
            : 0;
        placeholderRef.current.style.opacity = showPh.toFixed(3);
      }

      if (caretRef.current) {
        // Solid while actively typing/deleting; gentle soft blink when pausing.
        const blink =
          isMoving || reduced
            ? 1
            : 0.18 + 0.82 * (0.5 + 0.5 * Math.cos(elapsed * Math.PI * 1.9));
        caretRef.current.style.opacity = blink.toFixed(3);
      }

      if (sendRef.current) {
        // Send arrow warms quietly as the draft fills, then retreats as it's deleted.
        const fill = clamp01(shown.length / 40) * draftOpacity;
        sendRef.current.style.opacity = lerp(0.24, 0.72, fill).toFixed(3);
        sendRef.current.style.borderColor = `rgba(255, 217, 138, ${lerp(0.14, 0.48, fill).toFixed(3)})`;
        sendRef.current.style.backgroundColor = `rgba(168, 52, 79, ${lerp(0.06, 0.28, fill).toFixed(3)})`;
      }

      metricsRef.current = { draftIndex, phase, chars: shown.length };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-7" data-beat-id={beat.id} data-beat-number={beat.number}>
      <div className="msg-composer-ambient" aria-hidden="true" />
      <div className="msg-composer-stage">
        <div className="msg-composer-headline">
          <p ref={lineRef} className="msg-line msg-line--prose">
            {beat.text}
          </p>
        </div>

        <div className="msg-composer-slot">
          <div ref={boxRef} className="msg-composer-box" aria-hidden="true">
            <div className="msg-composer-body">
              <span ref={placeholderRef} className="msg-composer-placeholder">
                {MESSAGE_CONFIG.beat7.placeholder}
              </span>
              <span ref={textSpanRef} className="msg-composer-typed" />
              <span ref={caretRef} className="msg-composer-caret" />
            </div>
            <div ref={sendRef} className="msg-composer-send">
              <svg viewBox="0 0 20 20" width="15" height="15">
                <path
                  d="M10 15.5V4.5M10 4.5L5.5 9M10 4.5L14.5 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default Beat7Drafts;
