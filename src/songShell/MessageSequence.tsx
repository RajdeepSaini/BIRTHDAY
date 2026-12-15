import { useEffect, useRef } from "react";
import { messageController } from "./messageController";
import type { Clock } from "./types";

/**
 * PLACEHOLDER — the message sequence is not built in this work.
 *
 * What exists here is the handoff contract, and it's worth keeping exact:
 * the sequence is handed its window on the song (startTime to endTime), the
 * shared clock, and a completion callback. The song keeps playing
 * underneath the whole time. Skip presses arrive through messageController,
 * never as audio seeks, so the sequence can pace its own beats against a
 * recording that isn't going to move for it.
 *
 * For now that's the word MESSAGE on the black the outro arrived at, fading
 * in as a function of the clock. Seeking to 100 seconds shows it settled;
 * arriving naturally at 62 lets it appear out of the dark, and neither
 * needed a timer to arrange.
 */

/** Seconds of black before the word has fully appeared. */
const APPEAR_SEC = 1.6;

export interface MessageSequenceProps {
  startTime: number;
  endTime: number;
  clock: Clock;
  onComplete: () => void;
}

export default function MessageSequence({ startTime, endTime, clock, onComplete }: MessageSequenceProps) {
  const wordRef = useRef<HTMLParagraphElement>(null);
  const completedRef = useRef(false);
  // Kept in a ref so the clock subscription below is set up exactly once,
  // whatever the parent does with its callbacks.
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    messageController.reset();

    const update = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - startTime) / APPEAR_SEC));
      // Direct style, not state: this runs every frame for over two minutes
      // of song, and React has nothing to add to an opacity value.
      if (wordRef.current) wordRef.current.style.opacity = String(u * u * (3 - 2 * u));
      if (!completedRef.current && t >= endTime) {
        completedRef.current = true;
        onCompleteRef.current();
      }
    };

    update(clock.now());
    return clock.subscribe(update);
  }, [clock, startTime, endTime]);

  return (
    <section
      className="song-message"
      data-message-sequence=""
      data-start-time={startTime}
      data-end-time={endTime}
      aria-label="Message"
    >
      <p ref={wordRef} className="song-message-word">
        Message
      </p>
    </section>
  );
}
