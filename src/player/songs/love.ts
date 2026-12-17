import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 04 — L-O-V-E (placeholder module). */
const love: SongModule = {
  meta: {
    id: "l-o-v-e",
    title: "L-O-V-E",
    artist: "Nat King Cole",
    teaser: "four letters, spelled out slowly",
    palette: { bg: "#1a080a", glow: "#8e2a38", accent: "#f2b39b" },
    sleeveArt: "/sleeves/love.webp",
    clip: { src: "/audio/love.mpeg", start: 0, end: 22 },
  },
  lyrics: [
    { t: 0.6, text: "L is for a line", size: "m" },
    { t: 3.4, text: "not written yet", size: "m" },
    { t: 6.4, text: "O is for the space", size: "s" },
    { t: 9.6, text: "we keep for it", size: "l" },
    { t: 13.8, text: "V and E come later", size: "m" },
    { t: 17.4, text: "you know the word", size: "s" },
  ],
  feel: createConstellationFeel({
    seed: "l-o-v-e",
    hint: "connect the two — you already know the word",
    doneText: "that's the whole song, really.",
    a: [0.26, 0.26],
    b: [0.74, 0.72],
  }),
  read: {
    beats: [
      { text: "The horns and the real verse are still on order." },
      { text: "Until then: L is for the way you look at me. The rest you can *spell*." },
    ],
  },
};

export default love;