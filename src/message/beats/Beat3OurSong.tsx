import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp01, easeOutCubic, lerp, smootherstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 3 — `Yk i really do feel that we made a great choice for choosing "our" song.`
 * The quotation marks around "our" dissolve and "our" glows warmly:
 * it stops being a quote and becomes true.
 */
const Beat3OurSong = forwardRef<BeatHandle, BeatComponentProps>(function Beat3OurSong(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ambientRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const openQRef = useRef<HTMLSpanElement>(null);
  const closeQRef = useRef<HTMLSpanElement>(null);
  const openSlotRef = useRef<HTMLSpanElement>(null);
  const closeSlotRef = useRef<HTMLSpanElement>(null);
  const ourRef = useRef<HTMLSpanElement>(null);
  const ourHaloRef = useRef<HTMLSpanElement>(null);
  const metricsRef = useRef({ dissolve: 0, warmth: 0 });

  const parts = useMemo(() => {
    const token = `"${MESSAGE_CONFIG.beat3.quotedWord}"`;
    const idx = beat.text.indexOf(token);
    if (idx < 0) {
      return { before: beat.text, word: "", after: "" };
    }
    return {
      before: beat.text.slice(0, idx),
      word: MESSAGE_CONFIG.beat3.quotedWord,
      after: beat.text.slice(idx + token.length),
    };
  }, [beat.text]);

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat3;
      const { elapsed, duration, layerOpacity, reduced } = frame;
      const pace = Math.min(1, duration / 11.5);

      const fadeIn = Math.max(0.45, cfg.textFadeInSec * pace);
      const textIn = smootherstep(0.08, 0.08 + fadeIn, elapsed);
      const lift = reduced ? 0 : (1 - easeOutCubic(clamp01(elapsed / (fadeIn * 1.2)))) * 8;

      const dStart = cfg.dissolveStartSec * pace;
      const dDur = Math.max(1.0, cfg.dissolveDurationSec * pace);
      const dissolve = smootherstep(dStart, dStart + dDur, elapsed);
      // Warmth swells slightly overlapping the dissolving quotes and gently breathes.
      const warmBase = smootherstep(dStart + dDur * 0.15, dStart + dDur * 1.15, elapsed);
      const breath =
        reduced || warmBase < 0.99
          ? 0
          : Math.sin((elapsed - (dStart + dDur * 1.15)) * 1.05) * 0.08;
      const warmth = clamp01(warmBase * (0.92 + breath));

      if (rootRef.current) rootRef.current.style.opacity = layerOpacity.toFixed(4);
      if (ambientRef.current) {
        ambientRef.current.style.opacity = (0.14 + warmth * 0.42).toFixed(4);
      }
      if (lineRef.current) {
        lineRef.current.style.opacity = textIn.toFixed(4);
        lineRef.current.style.transform = reduced ? "" : `translate3d(0, ${lift.toFixed(2)}px, 0)`;
      }

      // Quotation marks soften, lift slightly outward, and dissolve into nothing.
      const qOpacity = Math.max(0, 1 - dissolve * 1.08);
      const qBlur = reduced ? 0 : dissolve * 6.5;
      const qLift = reduced ? 0 : -dissolve * 11;
      const qSpread = reduced ? 0 : dissolve * 7;
      const qScale = reduced ? 1 : lerp(1, 0.72, dissolve);

      if (openQRef.current) {
        openQRef.current.style.opacity = qOpacity.toFixed(4);
        openQRef.current.style.filter = qBlur > 0.05 ? `blur(${qBlur.toFixed(2)}px)` : "none";
        openQRef.current.style.transform = `translate3d(${(-qSpread).toFixed(2)}px, ${qLift.toFixed(2)}px, 0) scale(${qScale.toFixed(3)})`;
      }
      if (closeQRef.current) {
        closeQRef.current.style.opacity = qOpacity.toFixed(4);
        closeQRef.current.style.filter = qBlur > 0.05 ? `blur(${qBlur.toFixed(2)}px)` : "none";
        closeQRef.current.style.transform = `translate3d(${qSpread.toFixed(2)}px, ${qLift.toFixed(2)}px, 0) scale(${qScale.toFixed(3)})`;
      }

      // Gently close the horizontal space left by the vanished quotes so
      // `choosing our song.` settles into completely natural, effortless prose.
      const slotCollapse = smootherstep(dStart + dDur * 0.35, dStart + dDur * 1.25, elapsed);
      const slotWidthEm = lerp(0.36, 0, slotCollapse);
      if (openSlotRef.current) openSlotRef.current.style.width = `${slotWidthEm.toFixed(4)}em`;
      if (closeSlotRef.current) closeSlotRef.current.style.width = `${slotWidthEm.toFixed(4)}em`;

      if (ourRef.current) {
        const r = Math.round(lerp(243, 255, warmth));
        const g = Math.round(lerp(230, 219, warmth));
        const b = Math.round(lerp(209, 132, warmth));
        ourRef.current.style.color = `rgb(${r}, ${g}, ${b})`;
        ourRef.current.style.textShadow =
          warmth > 0.01
            ? `0 0 ${(18 * warmth).toFixed(1)}px rgba(255, 217, 138, ${(0.72 * warmth).toFixed(3)}), 0 0 ${(48 * warmth).toFixed(1)}px rgba(223, 170, 100, ${(0.38 * warmth).toFixed(3)}), 0 0 ${(64 * warmth).toFixed(1)}px rgba(217, 118, 142, ${(0.2 * warmth).toFixed(3)})`
            : "none";
        const ourScale = reduced ? 1 : lerp(1, 1.05, warmth);
        ourRef.current.style.transform = `scale(${ourScale.toFixed(4)})`;
      }
      if (ourHaloRef.current) {
        ourHaloRef.current.style.opacity = warmth.toFixed(4);
        const hs = reduced ? 1 : lerp(0.7, 1.15, warmth);
        ourHaloRef.current.style.transform = `translate(-50%, -50%) scale(${hs.toFixed(4)})`;
      }

      metricsRef.current = {
        dissolve: Number(dissolve.toFixed(3)),
        warmth: Number(warmth.toFixed(3)),
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-3" data-beat-id={beat.id} data-beat-number={beat.number}>
      <div ref={ambientRef} className="msg-our-ambient" aria-hidden="true" />
      <div className="msg-center">
        <p ref={lineRef} className="msg-line msg-line--prose">
          {parts.before}
          {parts.word ? (
            <span className="msg-our-group">
              <span ref={openSlotRef} className="msg-quote-slot" aria-hidden="true">
                <span ref={openQRef} className="msg-quote-mark msg-quote-mark--open">
                  &ldquo;
                </span>
              </span>
              <span className="msg-our-wrap">
                <span ref={ourHaloRef} className="msg-our-halo" aria-hidden="true" />
                <span ref={ourRef} className="msg-our-word">
                  {parts.word}
                </span>
              </span>
              <span ref={closeSlotRef} className="msg-quote-slot" aria-hidden="true">
                <span ref={closeQRef} className="msg-quote-mark msg-quote-mark--close">
                  &rdquo;
                </span>
              </span>
            </span>
          ) : null}
          {parts.after}
        </p>
      </div>
    </div>
  );
});

export default Beat3OurSong;
