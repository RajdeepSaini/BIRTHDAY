import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { SongModule } from "./contract";
import { toggleMuted } from "./audio";
import { useMuted } from "./hooks";
import { clipPlayer } from "../audio/clipPlayer";
import { publicMedia } from "../utils/publicMedia";
import { Listen } from "./stages/Listen";
import { Read } from "./stages/Read";
import { CloseIcon, SpeakerIcon } from "./icons";
import { mountGoldenBrown } from "../songs/goldenBrown/scene";

type Stage = "listen" | "read";
const ORDER: Stage[] = ["listen", "read"];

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
  const editFrameRef = useRef<HTMLIFrameElement>(null);
  const gbHostRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onClose, onComplete });
  cbRef.current = { onClose, onComplete };
  const muted = useMuted();
  const initialMutedRef = useRef(muted);

  const stopEditFrame = useCallback(() => {
    try {
      editFrameRef.current?.contentWindow?.postMessage({ type: "stop" }, "*");
    } catch { /* ignore */ }
  }, []);

  const advance = useCallback(() => {
    if (busyRef.current) return;
    const cur = stageRef.current;
    const next = ORDER[ORDER.indexOf(cur) + 1];
    busyRef.current = true;
    setBusy(true);
    if (cur === "listen") {
      clipPlayer.fadeOut(220);
      stopEditFrame();
    }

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

  // Escape closes from anywhere in the song.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cbRef.current.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Leaving the screen by any road stops the clip and any embedded edit.
  useEffect(() => () => {
    clipPlayer.fadeOut(160);
    stopEditFrame();
  }, [stopEditFrame]);

  // Forward mute state changes to the embedded song edit iframe.
  useEffect(() => {
    if (stage !== "listen" || !song.meta.editUrl) return;
    try {
      editFrameRef.current?.contentWindow?.postMessage({ type: "setMuted", muted }, "*");
    } catch { /* ignore */ }
  }, [muted, stage, song.meta.editUrl]);

  // Advance automatically when an embedded song edit finishes.
  useEffect(() => {
    if (stage !== "listen" || !song.meta.editUrl) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === "editEnded") {
        advanceRef.current();
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [stage, song.meta.editUrl]);

  // Mount the built-in Golden Brown scene when playing Golden Brown.
  useEffect(() => {
    if (stage !== "listen" || song.meta.customScene !== "golden-brown") return;
    const host = gbHostRef.current;
    if (!host) return;
    const handle = mountGoldenBrown({
      host,
      zIndex: 1,
      ownsAudio: true,
      showDevTools: false,
      onActComplete: (act) => {
        if (act === 2) advanceRef.current();
      },
    });
    return () => handle.dispose();
  }, [stage, song.meta.customScene]);

  const { palette } = song.meta;
  const isLightListen = stage === "listen" && song.meta.id === "rewrite-the-stars";
  const editSrc = song.meta.editUrl
    ? `${publicMedia(song.meta.editUrl)}?embed=1${initialMutedRef.current ? "&muted=1" : ""}`
    : null;
  return (
    <section className={`song-screen stage-${stage}${isLightListen ? " is-light-listen" : ""}`} aria-label={`${song.meta.title} — ${stage}`}>
      <div className="song-body">
        {stage === "listen" && song.meta.customScene === "golden-brown" ? (
          <div ref={gbHostRef} className="listen-edit-frame" />
        ) : stage === "listen" && editSrc ? (
          <iframe
            ref={editFrameRef}
            src={editSrc}
            allow="autoplay"
            className="listen-edit-frame"
            title={`${song.meta.title} edit`}
          />
        ) : stage === "listen" ? (
          <Listen song={song} reduced={reduced} onEnd={advance} />
        ) : null}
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