import { Fragment, useEffect, useRef, useState } from "react";
import type { SongModule } from "../contract";
import { PLAYER } from "../config";
import { audioNow } from "../audio";

interface Props {
  song: SongModule;
  reduced: boolean;
  onDone: () => void;
}

/** Split "a *gold* word" into plain / gilded runs. */
function gild(text: string) {
  const parts = text.split(/\*([^*]+)\*/g);
  return parts.map((p, i) => (i % 2 === 1 ? { text: p, gold: true } : { text: p, gold: false }));
}

/**
 * READ — the message, self-paced. Beats auto-advance after 0.9s + 0.3s per
 * word (or the beat's own hold); tap / Space / Enter moves sooner. The hold
 * is measured on the audio clock, never on a setTimeout.
 */
export function Read({ song, reduced, onDone }: Props) {
  const beats = song.read.beats;
  const [idx, setIdx] = useState(0);
  const idxRef = useRef(0);
  const beatStart = useRef(audioNow());
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const rootRef = useRef<HTMLDivElement>(null);
  const downAt = useRef<[number, number] | null>(null);

  const holdFor = (i: number) => {
    const b = beats[i];
    if (!b) return 0;
    return b.hold ?? PLAYER.readHoldBase + PLAYER.readHoldPerWord * b.text.split(/\s+/).filter(Boolean).length;
  };

  const advance = () => {
    if (idxRef.current >= beats.length - 1) {
      doneRef.current();
      return;
    }
    idxRef.current += 1;
    beatStart.current = audioNow();
    setIdx(idxRef.current);
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    beatStart.current = audioNow();
    let raf = 0;
    let finished = false;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (finished) return;
      if (audioNow() - beatStart.current >= holdFor(idxRef.current)) {
        if (idxRef.current >= beats.length - 1) {
          finished = true;
          doneRef.current();
        } else advanceRef.current();
      }
    };
    raf = requestAnimationFrame(frame);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        if ((e.target as HTMLElement)?.closest("button")) return;
        e.preventDefault();
        advanceRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song]);

  const beat = beats[idx];
  const runs = gild(beat.text);
  let wordIndex = 0;

  return (
    <div
      className="read"
      ref={rootRef}
      onPointerDown={(e) => { downAt.current = [e.clientX, e.clientY]; }}
      onPointerUp={(e) => {
        const d = downAt.current;
        downAt.current = null;
        if ((e.target as HTMLElement).closest("button")) return;
        if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 9) advance();
      }}
    >
      <div className="read-bg" style={{ background: "#0B0908" }} />
      <div
        className="read-floor"
        style={{ background: `radial-gradient(70% 42% at 50% 112%, ${song.meta.palette.glow}59 0%, transparent 70%)` }}
      />
      <div className="read-beat" key={idx}>
        <p className="read-text">
          {runs.map((run, ri) => (
            <Fragment key={ri}>
              {run.text.split(/(\s+)/).map((w, wi) => {
                if (!w.trim()) return w;
                const delay = reduced ? 0 : Math.min(0.9, wordIndex++ * 0.05);
                return (
                  <span
                    key={wi}
                    className={`read-word${run.gold ? " is-gold" : ""}${reduced ? " no-anim" : ""}`}
                    style={{ animationDelay: `${delay}s` }}
                  >
                    {w}
                  </span>
                );
              })}
            </Fragment>
          ))}
        </p>
      </div>
      <p className="read-hint" aria-hidden="true">TAP TO CONTINUE</p>
    </div>
  );
}