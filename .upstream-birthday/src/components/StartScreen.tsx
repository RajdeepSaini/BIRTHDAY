import type { Ref } from "react";
import { CONFIG } from "../config";

interface Props {
  ref?: Ref<HTMLDivElement>;
  onBegin: () => void;
}

/** Near-black start screen. Nothing plays until the tap (which unlocks audio). */
export function StartScreen({ ref, onBegin }: Props) {
  return (
    <div ref={ref} className="start" onClick={onBegin} role="presentation">
      <p className="start-kicker">{CONFIG.copy.kicker}</p>
      <h1 className="start-name">{CONFIG.name}</h1>
      {/* the overlay handles the tap; the button is for keyboard/a11y and bubbles up */}
      <button type="button" className="start-tap">
        {CONFIG.copy.tapToBegin}
      </button>
    </div>
  );
}
