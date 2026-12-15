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

applyTheme();

const isTapperRoute = () => typeof window !== "undefined" && window.location.hash === "#tapper";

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

  // dev: ?t=12.5 jumps straight into the Golden Brown scene (see songs/goldenBrown/devtools.ts)
  const devT = useMemo(() => devStartTime(), []);

  const reduced = useMemo(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const begin = () => {
    if (started) return;
    sfx.unlock(); // the user gesture unlocks WebAudio. Nothing plays before this.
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

  return (
    <main>
      {devT === null ? (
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
