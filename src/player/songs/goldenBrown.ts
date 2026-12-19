import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/**
 * RECORD 01 — GOLDEN BROWN.
 * The real clip (public/audio/golden-brown.mp3), the real cue timings from
 * the Golden Brown scene (LINE_1…LINE_8 minus clip.start), and the message
 * from the reference. Feel is the constellation placeholder for now.
 */
const goldenBrown: SongModule = {
  meta: {
    id: "golden-brown",
    title: "Golden Brown",
    artist: "The Stranglers",
    teaser: "the one we picked together",
    palette: { bg: "#1a1008", glow: "#8c572b", accent: "#EED56B" },
    sleeveArt: "/img/golden-brown-label.jpg",
    customScene: "golden-brown",
    clip: { src: "/audio/golden-brown.mp3", start: 20.5, end: 55.0 },
  },
  lyrics: [
    { t: 0.5, text: "Golden brown", size: "m" },
    { t: 4.25, text: "texture like sun", size: "m" },
    { t: 8.0, text: "Lays me down", size: "s" },
    { t: 12.1, text: "with my mind she runs", size: "l" },
    { t: 19.3, text: "Throughout the night", size: "m" },
    { t: 23.36, text: "no need to fight", size: "s" },
    { t: 27.22, text: "Never a frown", size: "m" },
    { t: 31.01, text: "with golden brown", size: "l" },
  ],
  feel: createConstellationFeel({
    seed: "golden-brown",
    hint: "draw a line from one light to the other",
    doneText: "there. that's us.",
    a: [0.22, 0.26],
    b: [0.78, 0.7],
  }),
  read: {
    beats: [
      { text: "Every single time I hear this, I go back to *that moment*." },
      { text: "The light was doing that golden thing it does. And so were you." },
      { text: "So this one is yours. It always was. *Always*." },
    ],
  },
};

export default goldenBrown;