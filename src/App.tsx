import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import IntroScene from "./components/IntroScene";
import { StartScreen } from "./components/StartScreen";
import WishSequence from "./components/WishSequence";
import { applyTheme } from "./theme";
import { sfx } from "./audio/sfx";
import Tapper from "./songs/goldenBrown/tapper/Tapper";
import GoldenBrownDev from "./songs/goldenBrown/DevStandalone";
import { devStartTime } from "./songs/goldenBrown/devtools";
import SongShellDebug from "./songShell/DebugStandalone";
import { debugStartTime } from "./songShell/debug";
import PlayerRoot from "./player/PlayerRoot";
import { applyStoredMute } from "./player/audio";

applyTheme();

const isTapperRoute = () => typeof window !== "undefined" && window.location.hash === "#tapper";
/** Dev route: ?player=1 opens the record shelf directly (skips the gift). */
const isPlayerRoute = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("player") === "1";

/** Routes: #tapper opens the dev tapper (not linked anywhere); everything else is the site. */
export default function App() {
  const [tapper, setTapper] = useState(isTapperRoute);
  useEffect(() => {
    const onHash = () => setTapper(isTapperRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return tapper ? <Tapper /> : <MainApp />;
}

function MainApp() {
  const [started, setStarted] = useState(false);
  const [startGone, setStartGone] = useState(false);
  const startRef = useRef<HTMLDivElement>(null);

  // debug: ?debug=1&t=62 opens the existing song shell directly at that song time
  const debugT = useMemo(() => debugStartTime(), []);
  // dev: ?t=12.5 jumps straight into the Golden Brown scene (see songs/goldenBrown/devtools.ts)
  const devT = useMemo(() => devStartTime(), []);

  const reduced = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const begin = () => {
    if (started) return;
    sfx.unlock(); // the user gesture unlocks WebAudio. Nothing plays before this.
    applyStoredMute(); // the player's mute switch owns the shared master gain
    setStarted(true);
    const el = startRef.current;
    if (el) {
      gsap.to(el, {
        opacity: 0,
        duration: 0.9,
        ease: "power2.out",
        onComplete: () => setStartGone(true),
      });
    } else {
      setStartGone(true);
    }
  };

  if (isPlayerRoute()) return <PlayerRoot />;

  return (
    <main>
      {debugT !== null ? (
        <SongShellDebug started={started} startAt={debugT} />
      ) : devT === null ? (
        <>
          <IntroScene started={started} reduced={reduced} />
          <WishSequence reduced={reduced} />
        </>
      ) : (
        <GoldenBrownDev started={started} startAt={devT} />
      )}
      {!startGone && <StartScreen ref={startRef} onBegin={begin} />}
    </main>
  );
}
