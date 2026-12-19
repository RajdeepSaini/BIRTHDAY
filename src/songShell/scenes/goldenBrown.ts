import gsap from "gsap";
import { GOLDEN_BROWN as GB } from "../../songs/goldenBrown/config";
import { mountGoldenBrown } from "../../songs/goldenBrown/scene";
import { publicMedia } from "../../utils/publicMedia";
import { TIMELINE } from "../timeline";
import type { SceneModule } from "../types";

/**
 * ============================================================================
 *  INTRO / VERSE 1 / VERSE 2 — adapters, because the scenes already exist.
 *
 *  This project doesn't have separate verse modules to plug in, and it
 *  doesn't need placeholders: mountGoldenBrown() is one continuous piece
 *  that covers the needle-drop bloom, the meadow and the whole sea act, and
 *  it renders as a pure function of the audio time. These three modules
 *  give the shell the mount(container, clock) / unmount() shape it works
 *  with, one per phase, and otherwise stay out of the scene's way. Nothing
 *  in src/songs/goldenBrown was edited for this shell.
 *
 *  The clock argument isn't forwarded, for a specific reason: the scene
 *  already reads clipPlayer directly, which is the same player SongClock
 *  wraps. Routing it through the shell would mean editing its clock to
 *  reach the identical number one step later.
 *
 *  Cold starts are the one place the adapter earns its keep. A scene mounted
 *  straight into the sea has to build a WebGL renderer, decode its plates
 *  and compile shaders before it can draw anything, and its root is
 *  transparent until then — left alone, a skip would show the turntable
 *  still spinning underneath. So each adapter puts an intentional cover
 *  behind the scene: Act 2's own rendered still for the shot being entered,
 *  the meadow sky for the land acts, and nothing at all for the opening
 *  seconds, where seeing the turntable through the bloom is the point. The
 *  live scene is opaque the moment it can draw, so the cover retires itself.
 * ============================================================================
 */

const P = GB.palette;

/** Same breakpoint Act 2's stills use (act2/stills.ts). */
const isPortrait = (w: number, h: number) => w / Math.max(1, h) < 0.84;

export function stillSrc(name: "sail" | "eyes" | "smile" | "coast" | "hands", portrait: boolean): string {
  return publicMedia(`/img/golden-brown/still-${name}${portrait ? "-portrait" : ""}.webp`);
}

/**
 * Warm the covers and the outro stills while the intro is playing. They're
 * small, they're already part of Act 2, and a first skip shouldn't have to
 * wait on a network round trip to avoid a bare frame.
 */
export function preloadStillCovers(): void {
  const portrait = isPortrait(window.innerWidth, window.innerHeight);
  for (const name of ["sail", "eyes", "smile", "coast", "hands"] as const) {
    const img = new Image();
    img.decoding = "async";
    img.src = stillSrc(name, portrait);
  }
}

/** The meadow sky, in the scene's own palette. */
const skyCurtain = () =>
  `radial-gradient(90% 62% at 55% 42%, ${P.sunGlow} 0%, rgba(255,224,154,0) 58%), ` +
  `linear-gradient(180deg, ${P.skyZenith} 0%, ${P.skyHigh} 34%, ${P.skyPeach} 58%, ${P.skyHorizon} 72%, ${P.sage} 100%)`;

/** Golden sea under a low sun, for the moment before the still lands. */
const seaCurtain = () =>
  `radial-gradient(70% 52% at 54% 44%, rgba(255,224,154,0.95) 0%, rgba(255,224,154,0) 62%), ` +
  `linear-gradient(180deg, ${P.skyHigh} 0%, ${P.skyPeach} 38%, ${P.skyHorizon} 52%, ${GB.act2.colors.waterGold} 62%, ${GB.act2.colors.waterTeal} 82%, ${GB.act2.colors.waterDeep} 100%)`;

/**
 * Which Act 2 shot a cold start at `t` is entering. The boundaries come
 * from the lyric cues the act is staged on rather than new numbers: sailing
 * until LINE_6, the mast arc and smile through it, then the coast and the
 * hands. Getting the cover within one shot of the live frame is enough —
 * it's on screen for the length of a shader compile, not a scene.
 */
function seaStillAt(t: number): "sail" | "eyes" | "smile" | "coast" | "hands" {
  const line = (id: string) => GB.lyrics.find((l) => l.id === id);
  const l6 = line("LINE_6");
  const l7 = line("LINE_7");
  if (l7 && t >= (l7.phrases?.[0] ?? l7.end)) return "hands";
  if (l7 && t >= l7.start) return "coast";
  if (l6 && t >= l6.end) return "smile";
  if (l6 && t >= l6.start) return "eyes";
  return "sail";
}

function goldenBrownPhaseScene(id: "intro" | "verse1" | "verse2"): SceneModule {
  return {
    id,
    continuityKey: "golden-brown",
    curtain(at) {
      // The opening bloom belongs over the turntable. Covering it would be
      // exactly the kind of tidy-looking change that ruins the best cut in
      // the site.
      if (id === "intro" && at < GB.cues.whiteFadeDuration + 0.6) return "transparent";
      return id === "verse2" ? seaCurtain() : skyCurtain();
    },
    mount(container, _clock, options) {
      const at = options.at;
      let backdrop: HTMLDivElement | null = null;

      if (!(id === "intro" && at < GB.cues.whiteFadeDuration + 0.6)) {
        backdrop = document.createElement("div");
        backdrop.className = "song-shell-backdrop";
        backdrop.setAttribute("aria-hidden", "true");
        backdrop.style.background = this.curtain(at);
        if (id === "verse2") {
          const portrait = isPortrait(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
          backdrop.style.backgroundImage =
            `url("${stillSrc(seaStillAt(Math.max(at, TIMELINE.verse2)), portrait)}"), ${seaCurtain()}`;
        }
        container.appendChild(backdrop);
      }

      // startAt tells the scene where it is cold-starting, which is what
      // makes it build the sea instead of the meadow (or the reverse) and
      // not replay an act boundary it wasn't present for. It does not start
      // any audio: ownsAudio stays off, the shell and the turntable between
      // them own the one clip that has ever played.
      const handle = mountGoldenBrown({ host: container, zIndex: 1, startAt: at, showDevTools: false });

      let unmounted = false;
      return {
        id,
        unmount() {
          if (unmounted) return;
          unmounted = true;
          // The scene's own teardown is the thorough one: it cancels its
          // frame loop, aborts and disposes the WebGL sea (including
          // forceContextLoss), removes its interaction and resize
          // listeners, and kills its paused GSAP master with the lyrics
          // nested inside. What's left is scoped to this container only —
          // gsap.killAll() would also kill the turntable's endless steady
          // spin and groove tracking underneath, and the living backgrounds
          // of the Wish scenes, none of which this shell owns.
          handle.dispose();
          gsap.killTweensOf([container, ...container.querySelectorAll("*")]);
          backdrop?.remove();
          container.replaceChildren();
        },
      };
    },
  };
}

export const introScene = goldenBrownPhaseScene("intro");
export const verse1Scene = goldenBrownPhaseScene("verse1");
export const verse2Scene = goldenBrownPhaseScene("verse2");
