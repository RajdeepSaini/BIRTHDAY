import { forwardRef, useImperativeHandle, useRef } from "react";
import { MESSAGE_CONFIG } from "../config";
import { clamp01, easeOutCubic, smootherstep } from "../easing";
import type { BeatComponentProps, BeatFrame, BeatHandle } from "../types";

/**
 * BEAT 9 — "Every single time i think the same thing."
 *
 * NO effects. Plain text with the exact same treatment as Beat 1,
 * nothing else on screen. Never auto-advances; holds through and after
 * the end of the song until the user taps.
 */
const Beat9Final = forwardRef<BeatHandle, BeatComponentProps>(function Beat9Final(
  { beat },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const metricsRef = useRef({ textOpacity: 0, songEnded: false });

  useImperativeHandle(ref, () => ({
    update(frame: BeatFrame) {
      const cfg = MESSAGE_CONFIG.beat9;
      const { elapsed, layerOpacity, reduced, enteredBySkip, songEnded } = frame;

      const delay = enteredBySkip ? 0.15 : cfg.textDelaySec;
      const fadeIn = cfg.textFadeInSec;
      const textIn = smootherstep(delay, delay + fadeIn, elapsed);
      const lift = reduced ? 0 : (1 - easeOutCubic(clamp01((elapsed - delay) / (fadeIn * 1.25)))) * 8;

      if (rootRef.current) {
        rootRef.current.style.opacity = layerOpacity.toFixed(4);
      }
      if (textRef.current) {
        textRef.current.style.opacity = textIn.toFixed(4);
        textRef.current.style.transform = reduced ? "" : `translate3d(0, ${lift.toFixed(2)}px, 0)`;
      }

      metricsRef.current = {
        textOpacity: Number(textIn.toFixed(3)),
        songEnded,
      };
    },
    getMetrics: () => metricsRef.current,
  }));

  return (
    <div ref={rootRef} className="msg-beat msg-beat-9" data-beat-id={beat.id} data-beat-number={beat.number}>
      <div className="msg-center">
        <p ref={textRef} className="msg-line msg-line--quiet">
          {beat.text}
        </p>
      </div>
    </div>
  );
});

export default Beat9Final;
