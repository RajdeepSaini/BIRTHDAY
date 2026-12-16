import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp01, easeInOutSine, easeOutCubic, lerp, smootherstep, smoothstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 2 — "It has such a divine vibe to it."
 * A soft glow swells on "divine" and a slow band of light passes through the letters.
 */
const Beat2Divine = forwardRef<BeatHandle, BeatComponentProps>(function Beat2Divine(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const shaftRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const haloRef = useRef<HTMLSpanElement>(null);
  const wordBaseRef = useRef<HTMLSpanElement>(null);
  const wordSheenRef = useRef<HTMLSpanElement>(null);
  const metricsRef = useRef({ glow: 0, sweepPos: 0 });

  const parts = useMemo(() => {
    const target = MESSAGE_CONFIG.beat2.highlightWord;
    const idx = beat.text.indexOf(target);
    if (idx < 0) return { before: beat.text, word: "", after: "" };
    return {
      before: beat.text.slice(0, idx),
      word: beat.text.slice(idx, idx + target.length),
      after: beat.text.slice(idx + target.length),
    };
  }, [beat.text]);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat2;
      const { elapsed, duration, layerOpacity, reduced } = frame;
      const pace = Math.min(1, duration / 8.5);

      const fadeIn = Math.max(0.45, cfg.textFadeInSec * pace);
      const textIn = smootherstep(0.08, 0.08 + fadeIn, elapsed);
      const lift = reduced ? 0 : (1 - easeOutCubic(clamp01(elapsed / (fadeIn * 1.2)))) * 8;

      // Soft sacred glow swells on "divine", then breathes quietly during the hold.
      const glowStart = cfg.glowStartSec * pace;
      const glowDur = Math.max(0.9, cfg.glowSwellSec * pace);
      const swell = smootherstep(glowStart, glowStart + glowDur, elapsed);
      const breath =
        reduced || elapsed < glowStart + glowDur
          ? 0
          : Math.sin((elapsed - glowStart - glowDur) * 0.95) * 0.1;
      const glow = clamp01(swell * (0.9 + breath));

      // Slow diagonal band of warm light passing through the letters of "divine".
      // If the beat is stretched (after skipping beat 1), gently glide again later.
      const sweepStart = cfg.sweepStartSec * pace;
      const sweepDur = Math.max(1.4, cfg.sweepDurationSec * pace);
      const repeat = Math.max(sweepDur + 2.8, cfg.sweepRepeatSec);
      let sweepU = -1;
      if (elapsed >= sweepStart) {
        const local = (elapsed - sweepStart) % repeat;
        if (local <= sweepDur) {
          sweepU = easeInOutSine(local / sweepDur);
        }
      }

      // Background-position from 135% (left of letters) to -35% (past right edge).
      const bgPos = sweepU < 0 ? 140 : lerp(130, -30, sweepU);
      const sweepAlpha =
        reduced
          ? glow * 0.55
          : sweepU < 0
            ? 0
            : smoothstep(0, 0.18, sweepU) * (1 - smoothstep(0.82, 1, sweepU));

      if (rootRef.current) rootRef.current.style.opacity = layerOpacity.toFixed(4);
      if (lineRef.current) {
        lineRef.current.style.opacity = textIn.toFixed(4);
        lineRef.current.style.transform = reduced ? "" : `translate3d(0, ${lift.toFixed(2)}px, 0)`;
      }
      if (shaftRef.current) {
        const shaftAlpha = glow * (0.48 + 0.35 * sweepAlpha);
        const shaftX = reduced ? 0 : sweepU < 0 ? -4 : lerp(-12, 12, sweepU);
        shaftRef.current.style.opacity = shaftAlpha.toFixed(4);
        shaftRef.current.style.transform = `translate3d(${shaftX.toFixed(2)}%, 0, 0) rotate(-18deg)`;
      }
      if (haloRef.current) {
        const hScale = reduced ? 1 : lerp(0.78, 1.16, glow) + sweepAlpha * 0.08;
        haloRef.current.style.opacity = (glow * (0.88 + 0.12 * sweepAlpha)).toFixed(4);
        haloRef.current.style.transform = `translate(-50%, -50%) scale(${hScale.toFixed(4)})`;
      }
      if (wordBaseRef.current) {
        // Warm from cream (#F3E6D1) into rich honey-gold (#F0C46E) so the bright
        // soft-white band of light sweeping through the letters pops clearly.
        const r = Math.round(lerp(243, 238, glow));
        const g = Math.round(lerp(230, 196, glow));
        const b = Math.round(lerp(209, 118, glow));
        wordBaseRef.current.style.color = `rgb(${r}, ${g}, ${b})`;
        const s1 = (20 * glow).toFixed(1);
        const s2 = (52 * glow).toFixed(1);
        wordBaseRef.current.style.textShadow =
          glow > 0.01
            ? `0 0 ${s1}px rgba(255, 217, 138, ${(0.58 * glow).toFixed(3)}), 0 0 ${s2}px rgba(201, 162, 78, ${(0.38 * glow).toFixed(3)})`
            : "none";
      }
      if (wordSheenRef.current) {
        wordSheenRef.current.style.opacity = sweepAlpha.toFixed(4);
        wordSheenRef.current.style.setProperty(
          "--sheen-pos",
          reduced ? "50% 50%" : `${bgPos.toFixed(2)}% 50%`,
        );
      }

      metricsRef.current = {
        glow: Number(glow.toFixed(3)),
        sweepPos: Number((sweepU < 0 ? -1 : sweepU).toFixed(3)),
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-2" data-beat-id={beat.id} data-beat-number={beat.number}>
      {/* Faint, wide cathedral-like band of warm amber light moving softly behind */}
      <div ref={shaftRef} className="msg-divine-shaft" aria-hidden="true" />

      <div className="msg-center">
        <p ref={lineRef} className="msg-line msg-line--medium">
          {parts.before}
          {parts.word ? (
            <span className="msg-divine-wrap">
              <span ref={haloRef} className="msg-divine-halo" aria-hidden="true" />
              <span ref={wordBaseRef} className="msg-divine-word">
                {parts.word}
              </span>
              <span
                ref={wordSheenRef}
                className="msg-divine-sheen"
                data-text={parts.word}
                aria-hidden="true"
              />
            </span>
          ) : null}
          {parts.after}
        </p>
      </div>
    </div>
  );
});

export default Beat2Divine;
