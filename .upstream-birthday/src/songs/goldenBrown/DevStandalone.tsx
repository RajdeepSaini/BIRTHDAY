import { useEffect, useRef } from "react";
import { resolveCues } from "./config";
import { mountGoldenBrown, prepareGoldenBrown } from "./scene";

/**
 * Dev-only standalone mount used by ?t=… : skips the intro/wish/turntable and
 * opens the song scene directly (the scene starts the clip itself, after the
 * existing tap-to-begin has unlocked audio).
 */
export default function GoldenBrownDev({ started, startAt }: { started: boolean; startAt: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if(startAt<resolveCues().act2.matchEnd)void prepareGoldenBrown();
  }, [startAt]);

  useEffect(() => {
    const host = ref.current;
    if (!started || !host) return;
    const handle = mountGoldenBrown({
      host,
      ownsAudio: true,
      startAt,
      onSceneComplete: () => console.info("[golden-brown] onSceneComplete fired"),
    });
    return () => handle.dispose();
  }, [started, startAt]);

  return <div ref={ref} style={{ position: "fixed", inset: 0, background: "#0B0708", zIndex: 5 }} />;
}
