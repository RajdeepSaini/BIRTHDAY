import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import IntroScene from "./components/IntroScene";
import { StartScreen } from "./components/StartScreen";
import WishSequence from "./components/WishSequence";
import { applyTheme } from "./theme";
import { sfx } from "./audio/sfx";

applyTheme();

export default function App() {
  const [started, setStarted] = useState(false);
  const [startGone, setStartGone] = useState(false);
  const startRef = useRef<HTMLDivElement>(null);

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
      <IntroScene started={started} reduced={reduced} />
      <WishSequence reduced={reduced} />
      {!startGone && <StartScreen ref={startRef} onBegin={begin} />}
    </main>
  );
}
