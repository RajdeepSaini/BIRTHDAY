import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import MessageSequence from "../MessageSequence";
import { TIMELINE } from "../timeline";
import type { SceneModule } from "../types";

/**
 * MESSAGE / DONE — the React handoff.
 *
 * The rest of this site's sections are imperative mount/dispose modules, and
 * the shell follows them, but the message will be text and pacing rather
 * than canvases, so it gets to be a component. This adapter is the whole
 * seam: one React root inside the scene's container, unmounted with it.
 *
 * `done` deliberately shares this module and its continuity key. When the
 * recording ends, the message is still the thing on screen and onComplete
 * has already told the shell; swapping in a separate ending scene would
 * invent a final image the message hasn't chosen yet, and would risk a
 * flash at the last moment of the song.
 */
export const messageScene: SceneModule = {
  id: "message",
  continuityKey: "message",
  curtain() {
    // Intentional black: the outro faded to exactly this.
    return "#000";
  },
  mount(container, clock, options) {
    const root = createRoot(container);
    // flushSync so the placeholder is in the DOM before this frame ends.
    // Without it the container is briefly empty, which the watchdog would
    // quite reasonably read as a missing scene and try to fix.
    flushSync(() => {
      root.render(
        <MessageSequence
          startTime={TIMELINE.messageStart}
          endTime={TIMELINE.songEnd}
          clock={clock}
          onComplete={() => options.onComplete?.()}
        />,
      );
    });

    let unmounted = false;
    return {
      id: "message",
      unmount() {
        if (unmounted) return;
        unmounted = true;
        // Unmounting the root runs the sequence's own cleanup (its clock
        // subscription today, whatever it grows later). React clears the
        // container itself; replaceChildren is belt and braces for a
        // container the shell is about to hand to somebody else.
        root.unmount();
        container.replaceChildren();
      },
    };
  },
};
