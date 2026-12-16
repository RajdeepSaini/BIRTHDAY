import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { FeelHandle, SongModule } from "./contract";
import { audioNow, toggleMuted } from "./audio";
import { useMuted } from "./hooks";
import { clipPlayer } from "../audio/clipPlayer";
import { Listen } from "./stages/Listen";
import { Read } from "./stages/Read";
import { CloseIcon, SpeakerIcon } from "./icons";

type Stage = "listen" | "feel" | "read";
const ORDER: Stage[] = ["listen", "feel", "read"];

interface Props {
  song: SongModule;
  reduced: boolean;
  onClose: () => void;
  onComplete: () => void;
}

/**
 * SONG SCREEN — Listen → Feel → Read, in order, with a soft wipe in the
 * song's own colour between stages. The shell owns the chrome; each stage
 * owns its clock reads. Close stops all audio and returns to the shelf.
 */
export function SongScreen({ song, reduced, onClose, onComplete }: Props) {
  const [stage, setStage] = useState<Stage>("listen");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const stageRef = useRef<Stage>("listen");
  const wipeRef = useRef<HTMLDivElement>(null);
  const feelHostRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onClose, onComplete });
  cbRef.current = { onClose, onComplete };
  const muted = useMuted();

  const advance = useCallback(() => {
    if (busyRef.current) return;
    const cur = stageRef.current;
    const next = ORDER[ORDER.indexOf(cur) + 1];
    busyRef.current = true;
    setBusy(true);
    if (cur === "listen") clipPlayer.fadeOut(220);

    const swap = () => {
      if (!next) {
        cbRef.current.onComplete();
        return;
      }
      stageRef.current = next;
      setStage(next);
    };

    const wipe = wipeRef.current;
    if (!wipe || reduced) {
      gsap.timeline({ onComplete: () => { busyRef.current = false; setBusy(false); } })
        .to(wipe, { autoAlpha: 1, duration: 0.12 })
        .call(swap)
        .to(wipe, { autoAlpha: 0, duration: 0.16, delay: 0.05 });
      return;
    }
    gsap.timeline({ onComplete: () => { busyRef.current = false; setBusy(false); } })
      .set(wipe, { autoAlpha: 1, scaleX: 0, transformOrigin: "left center" })
      .to(wipe, { scaleX: 1, duration: 0.25, ease: "power2.in" })
      .call(swap)
      .set(wipe, { transformOrigin: "right center" })
      .to(wipe, { scaleX: 0, duration: 0.25, ease: "power2.out", delay: 0.04 });
  }, [reduced]);

  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  // Feel is an imperative module: mount it into its host, hand it the ctx.
  useEffect(() => {
    if (stage !== "feel") return;
    const host = feelHostRef.current;
    if (!host) return;
    const started = audioNow();
    let handle: FeelHandle | null = null;
    let done = false;
    try {
      handle = song.feel.mount(host, {
        audioClock: () => audioNow() - started,
        palette: song.meta.palette,
        complete: () => {
          if (!done) { done = true; advanceRef.current(); }
        },
        skip: () => {
          if (!done) { done = true; advanceRef.current(); }
        },
        reducedMotion: reduced,
      });
    } catch (err) {
      console.error(`[player] feel scene failed for ${song.meta.id}`, err);
      // A broken scene must never trap her — tap continues.
      const tap = () => advanceRef.current();
      host.addEventListener("pointerup", tap);
      host.textContent = "tap to continue";
      host.classList.add("feel-fallback");
      return () => {
        host.removeEventListener("pointerup", tap);
        host.classList.remove("feel-fallback");
        host.replaceChildren();
      };
    }
    host.focus({ preventScroll: true });
    return () => handle?.unmount();
  }, [stage, song, reduced]);

  // Escape closes from anywhere in the song.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cbRef.current.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Leaving the screen by any road stops the clip.
  useEffect(() => () => clipPlayer.fadeOut(160), []);

  const { palette } = song.meta;
  return (
    <section className={`song-screen stage-${stage}`} aria-label={`${song.meta.title} — ${stage}`}>
      <div className="song-body">
        {stage === "listen" && <Listen song={song} reduced={reduced} onEnd={advance} />}
        {stage === "feel" && (
          <div
            className="feel"
            style={{
              background: `radial-gradient(80% 60% at 50% 30%, ${palette.glow}30 0%, transparent 70%), linear-gradient(180deg, ${palette.bg} 0%, #0B0908 96%)`,
            }}
          >
            <div className="feel-host" ref={feelHostRef} />
          </div>
        )}
        {stage === "read" && <Read song={song} reduced={reduced} onDone={advance} />}
      </div>

      <header className="player-topbar song-topbar">
        <button type="button" className="icon-btn" onClick={() => cbRef.current.onClose()} aria-label="Close and return to the shelf">
          <CloseIcon />
        </button>
        <nav className="stage-steps" aria-label="Song stages">
          {ORDER.map((s) => (
            <span key={s} className={`stage-step${s === stage ? " is-active" : ""}`} aria-current={s === stage ? "step" : undefined}>
              {s}
            </span>
          ))}
        </nav>
        <button type="button" className="icon-btn" onClick={toggleMuted} aria-label={muted ? "Unmute" : "Mute"} aria-pressed={muted}>
          <SpeakerIcon muted={muted} />
        </button>
      </header>

      <button type="button" className="song-skip" onClick={advance} disabled={busy}>
        skip <span aria-hidden="true">→</span>
      </button>

      <div
        className="song-wipe"
        ref={wipeRef}
        style={{ background: `linear-gradient(100deg, ${palette.bg} 0%, ${palette.glow} 55%, ${palette.accent} 120%)` }}
        aria-hidden="true"
      />
    </section>
  );
}