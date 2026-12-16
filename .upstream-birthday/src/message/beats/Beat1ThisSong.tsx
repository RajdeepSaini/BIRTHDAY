import { forwardRef, useImperativeHandle, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp01, easeOutCubic, lerp, smootherstep, smoothstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 1 — "This song."
 * Black with the faint afterglow of the golden sea fading out.
 * The words fade in slowly with a held pause.
 */
const Beat1ThisSong = forwardRef<BeatHandle, BeatComponentProps>(function Beat1ThisSong(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const seaRef = useRef<HTMLDivElement>(null);
  const horizonRef = useRef<HTMLDivElement>(null);
  const ripplesRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const metricsRef = useRef({ afterglow: 0, textOpacity: 0 });

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat1;
      const { elapsed, duration, layerOpacity, reduced } = frame;
      // Scale gracefully only when compressed below default 8s.
      const pace = Math.min(1, duration / 7.5);
      const fadeSpan = Math.max(1.2, cfg.afterglowFadeSec * pace);

      // Soft retinal afterglow of the golden sea: present right from 62.0s as a
      // quiet warm amber memory, gently breathing down to pure black.
      const decay = 1 - smootherstep(0.0, fadeSpan, elapsed);
      const softEase = lerp(0.88, 1.0, smoothstep(0, 0.45 * pace, elapsed));
      const afterglow = clamp01(decay * softEase);

      const delay = (frame.enteredBySkip ? 0.15 : cfg.textDelaySec) * pace;
      const fadeIn = Math.max(0.55, cfg.textFadeInSec * pace);
      const textIn = smootherstep(delay, delay + fadeIn, elapsed);
      const lift = reduced ? 0 : (1 - easeOutCubic(clamp01((elapsed - delay) / (fadeIn * 1.25)))) * 8;

      if (rootRef.current) {
        rootRef.current.style.opacity = layerOpacity.toFixed(4);
      }
      if (seaRef.current) {
        seaRef.current.style.opacity = afterglow.toFixed(4);
        if (!reduced) {
          const driftY = lerp(0, 14, clamp01(elapsed / fadeSpan));
          seaRef.current.style.transform = `translate3d(0, ${driftY.toFixed(2)}px, 0)`;
        } else {
          seaRef.current.style.transform = "";
        }
      }
      if (horizonRef.current) {
        const hAlpha = clamp01(afterglow * afterglow);
        horizonRef.current.style.opacity = hAlpha.toFixed(4);
      }
      if (ripplesRef.current) {
        const rAlpha = clamp01(Math.pow(afterglow, 1.35));
        ripplesRef.current.style.opacity = rAlpha.toFixed(4);
        if (!reduced) {
          const scaleX = 1 + Math.sin(elapsed * 0.55) * 0.04;
          const shiftX = Math.sin(elapsed * 0.32) * 10;
          ripplesRef.current.style.transform = `translate3d(${shiftX.toFixed(2)}px, 0, 0) scaleX(${scaleX.toFixed(4)})`;
        } else {
          ripplesRef.current.style.transform = "";
        }
      }
      if (textRef.current) {
        textRef.current.style.opacity = textIn.toFixed(4);
        textRef.current.style.transform = reduced ? "" : `translate3d(0, ${lift.toFixed(2)}px, 0)`;
      }

      metricsRef.current = {
        afterglow: Number(afterglow.toFixed(3)),
        textOpacity: Number(textIn.toFixed(3)),
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-1" data-beat-id={beat.id} data-beat-number={beat.number}>
      {/* Faint afterglow of Act 2's golden sea fading gently into darkness */}
      <div ref={seaRef} className="msg-sea-afterglow" aria-hidden="true">
        <div className="msg-sea-sky" />
        <div ref={horizonRef} className="msg-sea-horizon" />
        <div ref={ripplesRef} className="msg-sea-ripples">
          <span className="msg-sea-ripple msg-sea-ripple--1" />
          <span className="msg-sea-ripple msg-sea-ripple--2" />
          <span className="msg-sea-ripple msg-sea-ripple--3" />
          <span className="msg-sea-ripple msg-sea-ripple--4" />
        </div>
      </div>

      <div className="msg-center">
        <p ref={textRef} className="msg-line msg-line--quiet">
          {beat.text}
        </p>
      </div>
    </div>
  );
});

export default Beat1ThisSong;
