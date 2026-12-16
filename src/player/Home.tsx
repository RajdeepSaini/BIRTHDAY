import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SongModule } from "./contract";
import { SONGS } from "./songs";
import { PLAYER } from "./config";
import { useMuted, useReducedMotion, useViewport } from "./hooks";
import { toggleMuted } from "./audio";
import { Sleeve } from "./Sleeve";
import { Vinyl } from "./Vinyl";
import { ChevronIcon, HeartIcon, SpeakerIcon, VinylIcon } from "./icons";

const N = SONGS.length;
const mod = (n: number) => ((n % N) + N) % N;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface HomeProps {
  index: number;
  onIndexChange: (i: number) => void;
  played: ReadonlySet<string>;
  onPlay: (song: SongModule) => void;
  justPlayedId: string | null;
}

/**
 * THE SHELF — one carousel engine, two arrangements.
 * Desktop: five solid sleeves in a coverflow on a faint shelf line.
 * Mobile: a snap carousel, centre sleeve ~78vw, neighbours dimmed and tilted.
 * Position is a float driven by drag + inertia in one rAF; React state only
 * moves when the nearest record changes (glow crossfade, meta, dots).
 */
export function Home({ index, onIndexChange, played, onPlay, justPlayedId }: HomeProps) {
  const vp = useViewport();
  const reduced = useReducedMotion();
  const muted = useMuted();
  const song = SONGS[index];
  const locked = (s: SongModule) =>
    s.meta.id === PLAYER.finaleId && SONGS.some((o) => o.meta.id !== PLAYER.finaleId && !played.has(o.meta.id));
  const isLocked = locked(song);

  const S = vp.mobile ? Math.min(vp.w * 0.78, vp.h * 0.42) : Math.min(vp.h * 0.5, vp.w * 0.31);

  const shelfRef = useRef<HTMLDivElement>(null);
  const wrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const peekRefs = useRef<(HTMLDivElement | null)[]>([]);
  const indexRef = useRef(index);
  indexRef.current = index;

  const engine = useRef({
    pos: index,
    target: index,
    vel: 0,
    dragging: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastT: 0,
    moved: 0,
    downIdx: -1,
    lastEmitted: index,
  });

  // When the parent changes index (dots / return from a song), retarget.
  // Changes the engine itself emitted must NOT retarget — that would fight
  // the animation and eat rapid arrow presses.
  useEffect(() => {
    const e = engine.current;
    if (index === e.lastEmitted) return;
    if (mod(Math.round(e.target)) !== index) {
      if (vp.mobile) e.target = index;
      else {
        // shortest wrapped path from the current position
        const off = mod(index - mod(Math.round(e.pos)) + N / 2) - N / 2;
        e.target = Math.round(e.pos) + off;
      }
    }
  }, [index, vp.mobile]);

  const step = useCallback(
    (dir: 1 | -1) => {
      const e = engine.current;
      const next = Math.round(e.target) + dir;
      e.target = vp.mobile ? clamp(next, 0, N - 1) : next;
    },
    [vp.mobile],
  );

  // ---------------------------------------------------------------- rAF loop
  useEffect(() => {
    const e = engine.current;
    let raf = 0;
    let prev = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!e.dragging) {
        const k = reduced ? 1 : Math.min(1, dt * 9);
        e.pos += (e.target - e.pos) * k;
        if (Math.abs(e.target - e.pos) < 0.0006) e.pos = e.target;
      }
      const nearest = vp.mobile ? clamp(Math.round(e.pos), 0, N - 1) : mod(Math.round(e.pos));
      if (nearest !== indexRef.current) {
        indexRef.current = nearest;
        e.lastEmitted = nearest;
        onIndexChange(nearest);
      }

      const pitch = vp.mobile ? 1.02 : 0.68;
      const bias = vp.mobile ? -S * 0.09 : 0; // room for the vinyl peek
      for (let i = 0; i < N; i++) {
        const el = wrapRefs.current[i];
        if (!el) continue;
        let o = i - e.pos;
        if (!vp.mobile) o = mod(o + N / 2) - N / 2; // wrap into [-3.5, 3.5)
        const a = Math.abs(o);
        const visible = a < (vp.mobile ? 1.7 : 2.6);
        if (!visible) {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
        let x: number, scale: number, rot: number, bright: number, y: number;
        if (vp.mobile) {
          x = o * S * pitch + bias;
          scale = Math.max(0.7, 1 - a * 0.17);
          rot = clamp(o, -1.25, 1.25) * 6;
          bright = Math.max(0.52, 1 - a * 0.42);
          y = S * (1 - scale) * 0.3;
        } else {
          x = Math.sign(o) * S * (a <= 1 ? a * pitch : pitch + (a - 1) * 0.5);
          scale = Math.max(0.52, 1 - a * 0.155);
          rot = clamp(o, -1.5, 1.5) * 8.5;
          bright = Math.max(0.5, 1 - a * 0.22);
          y = S * (1 - scale) * 0.5; // stand on the shelf line
        }
        el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        el.style.filter = bright < 0.999 ? `brightness(${bright.toFixed(3)})` : "";
        el.style.zIndex = String(60 - Math.round(a * 10));
        const peek = peekRefs.current[i];
        if (peek) peek.style.opacity = clamp(1 - a * 2.4, 0, 1).toFixed(3);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [S, vp.mobile, reduced, onIndexChange]);

  // ------------------------------------------------------------------ drag
  useEffect(() => {
    const shelf = shelfRef.current;
    if (!shelf) return;
    const e = engine.current;
    const pitchPx = () => S * (vp.mobile ? 1.02 : 0.68);

    const down = (ev: PointerEvent) => {
      if ((ev.target as HTMLElement).closest("button")) return;
      const wrap = (ev.target as HTMLElement).closest<HTMLElement>("[data-song-idx]");
      e.dragging = true;
      e.startX = ev.clientX;
      e.lastX = ev.clientX;
      e.lastT = performance.now();
      e.startPos = e.pos;
      e.moved = 0;
      e.vel = 0;
      e.downIdx = wrap ? Number(wrap.dataset.songIdx) : -1;
      shelf.setPointerCapture?.(ev.pointerId);
    };
    const move = (ev: PointerEvent) => {
      if (!e.dragging) return;
      const now = performance.now();
      const dx = ev.clientX - e.startX;
      e.moved = Math.max(e.moved, Math.abs(dx));
      let p = e.startPos - dx / pitchPx();
      if (vp.mobile) {
        if (p < 0) p *= 0.35;
        else if (p > N - 1) p = N - 1 + (p - (N - 1)) * 0.35;
      }
      const dt = Math.max(1, now - e.lastT) / 1000;
      const v = (p - e.pos) / dt;
      e.vel = e.vel * 0.7 + v * 0.3;
      e.pos = p;
      e.lastX = ev.clientX;
      e.lastT = now;
    };
    const up = () => {
      if (!e.dragging) return;
      e.dragging = false;
      if (e.moved < 7) {
        // a tap: bring the tapped sleeve to the centre
        if (e.downIdx >= 0) {
          if (vp.mobile) e.target = e.downIdx;
          else {
            const off = mod(e.downIdx - mod(Math.round(e.pos)) + N / 2) - N / 2;
            e.target = Math.round(e.pos) + off;
          }
        } else e.target = Math.round(e.pos);
        return;
      }
      const projected = e.pos + clamp(e.vel, -6, 6) * 0.14;
      const next = Math.round(projected);
      e.target = vp.mobile ? clamp(next, 0, N - 1) : next;
    };
    shelf.addEventListener("pointerdown", down);
    shelf.addEventListener("pointermove", move);
    shelf.addEventListener("pointerup", up);
    shelf.addEventListener("pointercancel", up);
    return () => {
      shelf.removeEventListener("pointerdown", down);
      shelf.removeEventListener("pointermove", move);
      shelf.removeEventListener("pointerup", up);
      shelf.removeEventListener("pointercancel", up);
    };
  }, [S, vp.mobile]);

  // -------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowRight") { ev.preventDefault(); step(1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); step(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  // ------------------------------------------------------------------ glow
  const [glowLayers, setGlowLayers] = useState<{ key: number; song: SongModule }[]>([
    { key: 0, song: SONGS[index] },
  ]);
  const glowKey = useRef(0);
  useEffect(() => {
    glowKey.current += 1;
    const key = glowKey.current;
    setGlowLayers((prev) => [...prev.slice(-1), { key, song: SONGS[index] }]);
  }, [index]);

  const [shake, setShake] = useState(false);
  const shakeTimer = useRef(0);
  const tryPlay = () => {
    if (isLocked) {
      setShake(false);
      requestAnimationFrame(() => setShake(true));
      window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(false), 450);
      if (navigator.vibrate) navigator.vibrate(8);
      return;
    }
    if (navigator.vibrate) navigator.vibrate(12);
    onPlay(song);
  };
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);

  const goTo = (i: number) => {
    const e = engine.current;
    if (vp.mobile) e.target = i;
    else {
      const off = mod(i - mod(Math.round(e.pos)) + N / 2) - N / 2;
      e.target = Math.round(e.pos) + off;
    }
  };

  const shelfHeight = vp.mobile ? S * 1.24 : S * 1.16;
  const dots = useMemo(
    () =>
      SONGS.map((s, i) => ({
        id: s.meta.id,
        title: s.meta.title,
        played: played.has(s.meta.id),
        current: i === index,
      })),
    [played, index],
  );

  return (
    <section className={`home${vp.mobile ? " is-mobile" : " is-desktop"}`} aria-label="Record shelf">
      <div className="home-glow" aria-hidden="true">
        {glowLayers.map((l, i) => (
          <div
            key={l.key}
            className={`home-glow-layer${i === glowLayers.length - 1 ? " is-latest" : ""}`}
            style={{
              background: `radial-gradient(58% 46% at 50% 34%, ${l.song.meta.palette.glow}b8 0%, ${l.song.meta.palette.glow}52 38%, transparent 74%), linear-gradient(180deg, ${l.song.meta.palette.bg} 0%, #0B0908 78%)`,
            }}
          />
        ))}
        <div className="home-vignette" />
      </div>

      <header className="player-topbar">
        <span className="topbar-brand">
          FOR YOU <HeartIcon />
        </span>
        <button
          type="button"
          className="icon-btn"
          onClick={toggleMuted}
          aria-label={muted ? "Unmute" : "Mute"}
          aria-pressed={muted}
        >
          <SpeakerIcon muted={muted} />
        </button>
      </header>

      <div className="home-shelf-zone" style={{ height: shelfHeight }}>
        <div className="home-shelf" ref={shelfRef}>
          {SONGS.map((s, i) => (
            <div
              key={s.meta.id}
              data-song-idx={i}
              ref={(el) => { wrapRefs.current[i] = el; }}
              className={`shelf-item${vp.mobile ? "" : " has-reflection"}`}
              style={{ width: S, height: S, visibility: "hidden" }}
            >
              <div
                className="shelf-peek"
                ref={(el) => { peekRefs.current[i] = el; }}
                style={{ width: S * 0.94, height: S * 0.94, left: S * 0.03 + S * 0.26, top: S * 0.03 }}
              >
                <Vinyl sunSize={Math.max(18, S * 0.085)} />
              </div>
              <Sleeve song={s} locked={locked(s)} />
            </div>
          ))}
          {!vp.mobile && <div className="shelf-line" style={{ top: `calc(50% + ${S / 2 + 12}px)` }} />}
        </div>

        {!vp.mobile && (
          <>
            <button type="button" className="shelf-arrow is-left" onClick={() => step(-1)} aria-label="Previous record">
              <ChevronIcon dir="left" />
            </button>
            <button type="button" className="shelf-arrow is-right" onClick={() => step(1)} aria-label="Next record">
              <ChevronIcon dir="right" />
            </button>
          </>
        )}
      </div>

      <div className="home-meta" key={song.meta.id}>
        <h1 className="home-title">{song.meta.title}</h1>
        <p className="home-artist">{song.meta.artist}</p>
        <p className={`home-teaser${isLocked ? " is-locked-note" : ""}`}>
          {isLocked ? "save this one for last" : song.meta.teaser}
        </p>

        <div className="home-dots" role="tablist" aria-label="Records">
          {dots.map((d, i) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={d.current}
              aria-label={`${d.title}${d.played ? " — played" : ""}`}
              className={`groove-dot${d.played ? " is-played" : ""}${d.current ? " is-current" : ""}${justPlayedId === d.id ? " is-pop" : ""}`}
              onClick={() => goTo(i)}
            >
              <span className="groove-dot-core" />
            </button>
          ))}
        </div>

        <button type="button" className={`play-btn${shake ? " is-shaking" : ""}`} onClick={tryPlay} aria-disabled={isLocked}>
          <VinylIcon size={19} />
          <span>Play</span>
        </button>
      </div>

      <footer className="home-footer">
        <a href={PLAYER.spotifyUrl} target="_blank" rel="noopener noreferrer">
          Hear the whole playlist on Spotify
        </a>
      </footer>
    </section>
  );
}