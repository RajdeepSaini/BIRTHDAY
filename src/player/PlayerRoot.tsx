import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { SongModule } from "./contract";
import { PLAYER, applyResetParam } from "./config";
import { SONGS, songById, songIndex } from "./songs";
import { applyStoredMute } from "./audio";
import { useReducedMotion } from "./hooks";
import { clipPlayer } from "../audio/clipPlayer";
import { sfx } from "../audio/sfx";
import { grainDataUri } from "../engine/color";
import { publicMedia } from "../utils/publicMedia";
import { Home } from "./Home";
import { PlayTransition } from "./PlayTransition";
import { SongScreen } from "./SongScreen";
import "./player.css";

type View = "home" | "transition" | "song";

function loadPlayed(): Set<string> {
  const seeded = new Set(PLAYER.seedPlayed);
  try {
    const raw = window.localStorage.getItem(PLAYER.storageKey);
    if (raw) {
      const ids = JSON.parse(raw) as unknown;
      if (Array.isArray(ids)) ids.forEach((id) => typeof id === "string" && seeded.add(id));
    }
  } catch {
    /* private mode */
  }
  return seeded;
}

let bootstrapped = false;

/**
 * PLAYER ROOT — the shell that appears when the Golden Brown message ends.
 * Owns the shelf position, the played-set (localStorage), the view state
 * machine and the one clip. Film grain sits over everything.
 */
export function PlayerRoot() {
  const reduced = useReducedMotion();
  const [view, setView] = useState<View>("home");
  const [index, setIndex] = useState(0);
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => {
    if (!bootstrapped) {
      bootstrapped = true;
      applyResetParam();
    }
    return loadPlayed();
  });
  const [current, setCurrent] = useState<SongModule | null>(null);
  const [justPlayedId, setJustPlayedId] = useState<string | null>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const [curtain, setCurtain] = useState<string | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const popTimer = useRef(0);

  // Audio unlock for the dev route (?player=1) and mute parity everywhere.
  useEffect(() => {
    applyStoredMute();
    const unlock = () => {
      sfx.unlock();
      applyStoredMute();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Dev: ?player=1&song=l-o-v-e opens straight into a song.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("song");
    if (!id) return;
    const s = songById(id);
    if (!s) return;
    setIndex(Math.max(0, songIndex(id)));
    setCurrent(s);
    setView("song");
    if (s.meta.clip.src && !s.meta.editUrl && !s.meta.customScene) {
      void clipPlayer.play({
        src: s.meta.clip.src,
        startSec: s.meta.clip.start,
        endSec: s.meta.clip.end,
        fadeInMs: 700,
        fadeOutMs: 900,
        volume: 0.9,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = (next: ReadonlySet<string>) => {
    try {
      window.localStorage.setItem(PLAYER.storageKey, JSON.stringify([...next]));
    } catch {
      /* ignore */
    }
  };

  const onPlay = useCallback((song: SongModule) => {
    if (viewRef.current !== "home") return; // rapid taps: one transition only
    setCurrent(song);
    setView("transition");
  }, []);

  const onNeedleDrop = useCallback(() => {
    const s = current;
    if (!s || !s.meta.clip.src || s.meta.editUrl || s.meta.customScene) return;
    applyStoredMute();
    void clipPlayer.play({
      src: s.meta.clip.src,
      startSec: s.meta.clip.start,
      endSec: s.meta.clip.end,
      fadeInMs: 700,
      fadeOutMs: 900,
      volume: 0.9,
    });
  }, [current]);

  const dropCurtain = (color: string) => {
    setCurtain(color);
  };

  useEffect(() => {
    if (!curtain) return;
    const el = curtainRef.current;
    if (!el) return;
    const tween = gsap.fromTo(
      el,
      { autoAlpha: 1 },
      { autoAlpha: 0, duration: reduced ? 0.25 : 0.65, ease: "power2.out", delay: 0.05, onComplete: () => setCurtain(null) },
    );
    return () => { tween.kill(); };
  }, [curtain, reduced]);

  const backHome = useCallback((song: SongModule | null, completed: boolean) => {
    clipPlayer.fadeOut(completed ? 0 : 160);
    if (song) {
      setIndex(Math.max(0, songIndex(song.meta.id)));
      if (completed) {
        setPlayed((prev) => {
          if (prev.has(song.meta.id)) return prev;
          const next = new Set(prev);
          next.add(song.meta.id);
          persist(next);
          return next;
        });
        setJustPlayedId(song.meta.id);
        window.clearTimeout(popTimer.current);
        popTimer.current = window.setTimeout(() => setJustPlayedId(null), 1400);
      }
      dropCurtain(song.meta.palette.glow);
    }
    setCurrent(null);
    setView("home");
  }, []);

  useEffect(() => () => window.clearTimeout(popTimer.current), []);

  // Warm the sleeve art so swiping never pops.
  useEffect(() => {
    SONGS.forEach((s) => {
      const img = new Image();
      img.src = publicMedia(s.meta.sleeveArt);
    });
  }, []);

  return (
    <div className="player-root">
      {(view === "home" || view === "transition") && (
        <Home
          index={index}
          onIndexChange={setIndex}
          played={played}
          onPlay={onPlay}
          justPlayedId={justPlayedId}
        />
      )}
      {view === "transition" && current && (
        <PlayTransition
          song={current}
          reduced={reduced}
          onNeedleDrop={onNeedleDrop}
          onDone={() => setView("song")}
        />
      )}
      {view === "song" && current && (
        <SongScreen
          song={current}
          reduced={reduced}
          onClose={() => backHome(current, false)}
          onComplete={() => backHome(current, true)}
        />
      )}
      {curtain && <div className="player-curtain" ref={curtainRef} style={{ background: curtain }} aria-hidden="true" />}
      <div
        className="player-grain"
        style={{ backgroundImage: grainDataUri(PLAYER.grainOpacity) }}
        aria-hidden="true"
      />
    </div>
  );
}

export default PlayerRoot;