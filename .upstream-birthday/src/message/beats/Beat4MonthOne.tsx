import { forwardRef, useImperativeHandle, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp01, easeOutCubic, lerp, smootherstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 4 — "I still remember when you first mentioned this song on that cute
 *           para of yours on the first month."
 * A chat bubble holds a dense, blurred paragraph (her message) with a small
 * "month 1" timestamp. Paragraph text is a placeholder in config.
 */
const Beat4MonthOne = forwardRef<BeatHandle, BeatComponentProps>(function Beat4MonthOne(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const bubbleWrapRef = useRef<HTMLDivElement>(null);
  const glintRef = useRef<HTMLSpanElement>(null);
  const stampRef = useRef<HTMLSpanElement>(null);
  const metricsRef = useRef({ bubbleOpacity: 0, glint: 0 });

  const cfg = MESSAGE_CONFIG.beat4;

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const { elapsed, duration, layerOpacity, reduced } = frame;
      const pace = Math.min(1, duration / 13.0);

      const textIn = smootherstep(0.08, 0.08 + Math.max(0.45, cfg.textFadeInSec * pace), elapsed);
      const textLift = reduced ? 0 : (1 - easeOutCubic(clamp01(elapsed / (1.5 * pace + 0.1)))) * 8;

      const bDelay = cfg.bubbleDelaySec * pace;
      const bDur = Math.max(0.7, cfg.bubbleFadeInSec * pace);
      const bubbleIn = smootherstep(bDelay, bDelay + bDur, elapsed);
      const bubbleFloat =
        reduced || bubbleIn < 0.99
          ? 0
          : Math.sin((elapsed - (bDelay + bDur)) * 0.65) * 3.5;
      const bubbleY = reduced ? 0 : (1 - easeOutCubic(bubbleIn)) * 18 + bubbleFloat;
      const bubbleScale = reduced ? 1 : lerp(0.965, 1, easeOutCubic(bubbleIn));

      // Gentle warm golden memory glint on the blurred song mention inside her para.
      const glintStart = bDelay + bDur * 0.85;
      const glintBase = smootherstep(glintStart, glintStart + 2.4 * pace, elapsed);
      const glintBreath =
        reduced || glintBase < 0.99
          ? 0
          : Math.sin((elapsed - glintStart - 2.4 * pace) * 1.1) * 0.12;
      const glint = clamp01(glintBase * (0.88 + glintBreath));

      const stampIn = smootherstep(bDelay + bDur * 0.45, bDelay + bDur * 1.15, elapsed);

      if (rootRef.current) rootRef.current.style.opacity = layerOpacity.toFixed(4);
      if (lineRef.current) {
        lineRef.current.style.opacity = textIn.toFixed(4);
        lineRef.current.style.transform = reduced ? "" : `translate3d(0, ${textLift.toFixed(2)}px, 0)`;
      }
      if (bubbleWrapRef.current) {
        bubbleWrapRef.current.style.opacity = bubbleIn.toFixed(4);
        bubbleWrapRef.current.style.transform = `translate3d(0, ${bubbleY.toFixed(2)}px, 0) scale(${bubbleScale.toFixed(4)})`;
      }
      if (glintRef.current) {
        glintRef.current.style.opacity = (0.35 + glint * 0.65).toFixed(4);
        glintRef.current.style.color = glint > 0.05 ? `rgba(255, 222, 148, ${(0.55 + 0.45 * glint).toFixed(3)})` : "";
        glintRef.current.style.textShadow =
          glint > 0.05
            ? `0 0 ${(18 * glint).toFixed(1)}px rgba(255, 212, 128, ${(0.85 * glint).toFixed(3)})`
            : "none";
      }
      if (stampRef.current) {
        stampRef.current.style.opacity = stampIn.toFixed(4);
      }

      metricsRef.current = {
        bubbleOpacity: Number(bubbleIn.toFixed(3)),
        glint: Number(glint.toFixed(3)),
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-4" data-beat-id={beat.id} data-beat-number={beat.number}>
      <div className="msg-month-ambient" aria-hidden="true" />
      <div className="msg-stack msg-stack--month">
        <p ref={lineRef} className="msg-line msg-line--prose msg-line--month">
          {beat.text}
        </p>

        <div ref={bubbleWrapRef} className="msg-bubble-wrap">
          <div className="msg-bubble" aria-label="A blurred message from month 1">
            <p
              className="msg-bubble-text"
              style={{ filter: `blur(${cfg.blurPx}px)` }}
              aria-hidden="true"
            >
              {cfg.paragraphBefore}
              <span ref={glintRef} className="msg-bubble-glint">
                {cfg.highlightPhrase}
              </span>
              {cfg.paragraphAfter}
            </p>
            {/* Seamless bottom-left incoming chat tail matching the bubble's border */}
            <svg className="msg-bubble-tail" viewBox="0 0 16 14" aria-hidden="true">
              <path
                d="M10 0 L16 0 L16 13.5 C10.5 13.5 5.2 13.2 0.8 12.2 C5.6 10.1 8.8 6.0 10 0 Z"
                fill="currentColor"
              />
              <path
                d="M9.6 0 C8.4 5.9 5.3 9.9 0.9 12.1 C5.3 13.1 10.4 13.5 16 13.5"
                fill="none"
                stroke="rgba(217, 118, 142, 0.26)"
                strokeWidth="1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span ref={stampRef} className="msg-bubble-stamp">
            {cfg.timestamp}
          </span>
        </div>
      </div>
    </div>
  );
});

export default Beat4MonthOne;
