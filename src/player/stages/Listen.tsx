import { useEffect, useRef } from "react";
import type { SongModule } from "../contract";
import { clipPlayer } from "../../audio/clipPlayer";
import { audioNow } from "../audio";
import { VinylIcon } from "../icons";

interface Props {
  song: SongModule;
  reduced: boolean;
  onEnd: () => void;
}

/**
 * LISTEN — kinetic lyrics stacked left, the current line biggest and
 * brightest, everything else dimmed but readable. Every position comes from
 * the clip's audible time; when the clip is a silent placeholder (or fails
 * to load) the AudioContext clock carries the same timings instead.
 */
export function Listen({ song, reduced, onEnd }: Props) {
  const stackRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const fillRef = useRef<HTMLDivElement>(null);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  useEffect(() => {
    const { clip, } = song.meta;
    const dur = Math.max(1, clip.end - clip.start);
    const mountedAt = audioNow();
    let silent = !clip.src;
    let lastT = 0;
    let active = -1;
    let ended = false;
    let raf = 0;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const elapsed = audioNow() - mountedAt;
      let t: number;
      if (silent) t = elapsed;
      else {
        const st = clipPlayer.getStatus();
        if (st === "playing") {
          t = clipPlayer.getAudibleTime() - clip.start;
          lastT = t;
        } else if (st === "loading" && elapsed < 4) {
          t = lastT; // hold the first line while the decode lands
        } else if (st === "ended") {
          t = dur;
        } else {
          silent = true; // failed or superseded — the words still flow
          t = elapsed;
        }
      }
      t = Math.min(dur, Math.max(0, t));

      const lines = song.lyrics;
      let idx = 0; // the first line leads from the very first frame
      for (let i = 0; i < lines.length; i++) if (lines[i].t <= t) idx = i;

      if (idx !== active) {
        active = idx;
        lineRefs.current.forEach((el, i) => {
          if (!el) return;
          el.classList.toggle("is-active", i === idx);
          el.classList.toggle("is-past", i < idx);
          el.classList.toggle("is-far", i < idx - 2);
          el.classList.toggle("is-next", i > idx);
        });
      }

      const stack = stackRef.current;
      if (stack) {
        const host = stack.parentElement!;
        const focal = host.clientHeight * 0.44;
        const line = idx >= 0 ? lineRefs.current[idx] : null;
        const y = line ? focal - line.offsetTop - line.offsetHeight / 2 : focal;
        stack.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${(t / dur).toFixed(4)})`;

      if (t >= dur - 0.05 && !ended) {
        ended = true;
        endRef.current();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [song]);

  const { palette } = song.meta;
  return (
    <div className="listen">
      <div
        className="listen-bg"
        style={{
          background: `radial-gradient(90% 70% at 18% 12%, ${palette.glow}66 0%, ${palette.glow}22 44%, transparent 72%), linear-gradient(180deg, ${palette.bg} 0%, #0B0908 92%)`,
        }}
      />
      <div className="listen-window">
        <div className="listen-stack" ref={stackRef}>
          {song.lyrics.map((l, i) => (
            <p
              key={i}
              ref={(el) => { lineRefs.current[i] = el; }}
              className={`listen-line size-${l.size ?? "m"} is-next`}
            >
              {l.text}
            </p>
          ))}
        </div>
      </div>
      <div className="listen-bottom">
        <div className="listen-progress">
          <div className="listen-progress-fill" ref={fillRef} />
        </div>
        <VinylIcon size={20} spinning={!reduced} />
      </div>
    </div>
  );
}