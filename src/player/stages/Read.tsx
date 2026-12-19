import { useEffect, useRef, useState } from "react";
import type { SongModule } from "../contract";
import { PLAYER } from "../config";
import { audioNow } from "../audio";
import { ReadBeatView } from "./ReadScenes";

interface Props {
  song: SongModule;
  reduced: boolean;
  onDone: () => void;
}

/**
 * READ — the post-song message, beat by beat, self-paced.
 * Beats auto-advance after `beat.hold` (or 0.9s + 0.3s/word); tap / Space / Enter
 * advances sooner. The hold is measured on the audio clock, never setTimeout.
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
    const clean = b.text.replace(/[*^~]/g, "");
    return b.hold ?? PLAYER.readHoldBase + PLAYER.readHoldPerWord * clean.split(/\s+/).filter(Boolean).length;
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
    idxRef.current = 0;
    setIdx(0);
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

  const beat = beats[idx] ?? beats[0];

  return (
    <div
      className="read"
      ref={rootRef}
      onPointerDown={(e) => {
        downAt.current = [e.clientX, e.clientY];
      }}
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
        style={{
          background:
            `radial-gradient(62% 38% at 50% 18%, ${song.meta.palette.accent}12 0%, transparent 65%), ` +
            `radial-gradient(75% 46% at 50% 110%, ${song.meta.palette.glow}66 0%, transparent 72%)`,
        }}
      />

      <ReadBeatView key={`${song.meta.id}-${idx}`} beat={beat} song={song} reduced={reduced} />

      <div className="read-footer" aria-hidden="true">
        {beats.length > 1 && (
          <div className="read-pips">
            {beats.map((_, i) => (
              <span
                key={i}
                className={`read-pip${i === idx ? " is-active" : i < idx ? " is-done" : ""}`}
                style={i === idx ? { background: song.meta.palette.accent } : undefined}
              />
            ))}
          </div>
        )}
        <p className="read-hint">TAP TO CONTINUE</p>
      </div>
    </div>
  );
}
