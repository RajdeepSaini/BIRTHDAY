import { grainDataUri } from "../../engine/color";
import { GOLDEN_BROWN as GB } from "../../songs/goldenBrown/config";
import { TIMELINE } from "../timeline";
import type { SceneModule } from "../types";
import { stillSrc } from "./goldenBrown";

/**
 * ============================================================================
 *  OUTRO (55.0–62.0) — the camera lets them go.
 *
 *  Act 2 ends on a hold: the couple with their hands joined, the framing
 *  stopped, the wind still moving. The outro picks that framing up where it
 *  stopped and pulls up and back until the boat is small on a golden sea,
 *  then fades to black, arriving at full black exactly on messageStart so
 *  the message can begin from darkness the song earned rather than a cut.
 *
 *  It's built from Act 2's own rendered stills (still-hands into
 *  still-coast, portrait set included), with the act's honey grade, vignette
 *  and grain over them. A second WebGL scene for seven seconds of pull-back
 *  would have meant a second context to lose, a second ship to keep in sync
 *  with the first, and a cold skip into 55.0 waiting on shader compiles —
 *  all to show the audience the boat they'd just been looking at. If a real
 *  3D outro replaces this later, it replaces this one file.
 *
 *  Every value below is a pure function of the audio time. There is no CSS
 *  animation, no GSAP timeline and no timer: seeking to 58.5 gives the same
 *  frame that playing through 58.5 gives, which is the property the whole
 *  shell exists to keep.
 * ============================================================================
 */

/** Outro beats, derived from the timeline so moving a boundary moves these. */
const T = {
  start: TIMELINE.outroStart,
  /** Live hold fully handed over to the hands still. */
  settled: TIMELINE.outroStart + 1.15,
  /** Pull-up begins as the coast shot starts arriving underneath. */
  pullFrom: TIMELINE.outroStart + 1.4,
  pullTo: TIMELINE.messageStart - 1.1,
  /** Coast shot fully present; the boat is all that's left. */
  wide: TIMELINE.outroStart + 3.9,
  blackFrom: TIMELINE.messageStart - 1.9,
  blackBy: TIMELINE.messageStart,
} as const;

/** The shell keeps the live sea mounted underneath until this time. */
export const OUTRO_CROSSFADE_UNTIL = T.settled + 0.2;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const phase = (t: number, from: number, until: number) => clamp01((t - from) / Math.max(0.001, until - from));
const smooth = (u: number) => u * u * (3 - 2 * u);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

export const outroScene: SceneModule = {
  id: "outro",
  continuityKey: "outro",
  retainPreviousUntil: OUTRO_CROSSFADE_UNTIL,
  curtain() {
    const P = GB.palette;
    return (
      `radial-gradient(70% 52% at 54% 44%, rgba(255,224,154,0.95) 0%, rgba(255,224,154,0) 62%), ` +
      `linear-gradient(180deg, ${P.skyHigh} 0%, ${P.skyPeach} 38%, ${P.skyHorizon} 52%, ${GB.act2.colors.waterGold} 62%, ${GB.act2.colors.waterTeal} 82%, ${GB.act2.colors.waterDeep} 100%)`
    );
  },
  mount(container, clock, options) {
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Only a natural arrival has a live hold underneath to crossfade from.
    // A skip lands here cold and should simply be present.
    const crossfades = options.entry === "natural";

    const root = document.createElement("div");
    root.className = "song-outro";
    root.dataset.songOutro = "";
    root.setAttribute("aria-hidden", "true");

    const layer = (cls: string) => {
      const el = document.createElement("div");
      el.className = cls;
      root.appendChild(el);
      return el;
    };
    const image = (cls: string) => {
      const img = document.createElement("img");
      img.className = cls;
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      // A missing still leaves the golden-sea backdrop, never a broken icon
      // sitting over the end of the song.
      img.addEventListener("error", () => {
        img.style.display = "none";
      });
      root.appendChild(img);
      return img;
    };

    const backdrop = layer("song-outro-backdrop");
    backdrop.style.background = this.curtain(options.at);
    const hands = image("song-outro-frame");
    hands.dataset.frame = "hands";
    const coast = image("song-outro-frame");
    coast.dataset.frame = "coast";
    layer("song-outro-honey");
    layer("song-outro-vignette");
    layer("song-outro-grain").style.backgroundImage = grainDataUri(0.07);
    const black = layer("song-outro-black");
    container.appendChild(root);

    let portrait: boolean | null = null;
    const applySources = () => {
      const next = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight) < 0.84;
      if (next === portrait) return;
      portrait = next;
      hands.src = stillSrc("hands", next);
      coast.src = stillSrc("coast", next);
    };
    applySources();

    let lastKey = "";
    const update = (t: number) => {
      // Entry: the live hold gives way to the same framing, stilled.
      const entry = crossfades ? smooth(phase(t, T.start, T.settled)) : 1;
      // The move itself, eased at both ends so it neither starts nor stops
      // like a machine. Hands leaves as the coast arrives; both are moving
      // in the same direction, which is what sells it as one camera.
      const pull = smooth(phase(t, T.pullFrom, T.pullTo));
      const wide = smooth(phase(t, T.pullFrom + 0.3, T.wide));
      const dark = smooth(phase(t, T.blackFrom, T.blackBy));

      const key = `${entry.toFixed(3)}|${pull.toFixed(3)}|${wide.toFixed(3)}|${dark.toFixed(3)}`;
      if (key === lastKey) return;
      lastKey = key;

      backdrop.style.opacity = String(entry);
      // Hands stays opaque underneath while the coast arrives over it.
      // Fading both at once would let the backdrop through the middle of
      // the move and wash out the one shot that's meant to feel like space.
      hands.style.opacity = String(entry);
      coast.style.opacity = String(entry * wide);
      black.style.opacity = String(dark);

      if (reduced) {
        // Crossfades only — the same beats, none of the camera travel.
        hands.style.transform = "";
        coast.style.transform = "";
        return;
      }
      // Up and back: the hands framing recedes from the joined hands, and
      // the coast shot arrives closer than it ends, rising as it widens.
      hands.style.transformOrigin = "50% 56%";
      hands.style.transform = `translate3d(0, ${lerp(0, 1.6, pull).toFixed(3)}%, 0) scale(${lerp(1.05, 0.99, pull).toFixed(4)})`;
      coast.style.transformOrigin = "50% 58%";
      coast.style.transform = `translate3d(0, ${lerp(2.6, 0, pull).toFixed(3)}%, 0) scale(${lerp(1.18, 1.01, pull).toFixed(4)})`;
    };

    update(options.at);
    const unsubscribe = clock.subscribe(update);
    window.addEventListener("resize", applySources);

    let unmounted = false;
    return {
      id: "outro",
      unmount() {
        if (unmounted) return;
        unmounted = true;
        unsubscribe();
        window.removeEventListener("resize", applySources);
        // Dropping the sources lets the decoded stills go with the scene
        // rather than lingering in the image cache behind the message.
        hands.removeAttribute("src");
        coast.removeAttribute("src");
        root.remove();
        container.replaceChildren();
      },
    };
  },
};
