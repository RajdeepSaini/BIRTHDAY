import { useEffect, useRef } from "react";
import { resolveCues } from "../songs/goldenBrown/config";
import { prepareGoldenBrown } from "../songs/goldenBrown/scene";
import { mountSongShell } from "./mount";

/**
 * ?debug=1&t=… — the shell on its own, at a chosen song time.
 *
 * This exists so the timeline and the skip system can be tested without
 * playing through the opening, the countdown and the turntable first, and so
 * automated tests have something honest to drive: the same shell, the same
 * scenes, the same clip, with window.__debug attached. It differs from the
 * existing ?dev&t=… standalone in what it mounts — that one opens the Golden
 * Brown scene directly with its scrubber, for timing the acts by eye, and it
 * hasn't been touched.
 *
 * The tap to begin still comes first, because the audio graph needs the
 * gesture either way.
 */
export default function SongShellDebug({ started, startAt }: { started: boolean; startAt: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (startAt < resolveCues().act2.matchEnd) void prepareGoldenBrown();
  }, [startAt]);

  useEffect(() => {
    const host = ref.current;
    if (!started || !host) return;
    const handle = mountSongShell({ host, ownsAudio: true, startAt });
    return () => handle.dispose();
  }, [started, startAt]);

  return <div ref={ref} style={{ position: "fixed", inset: 0, background: "#0B0708", zIndex: 5 }} />;
}
