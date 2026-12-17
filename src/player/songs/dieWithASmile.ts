import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/**
 * RECORD 07 — DIE WITH A SMILE. The finale.
 * Locked on the shelf until the other six are played (see PLAYER.finaleId).
 * Placeholder module like the rest — the seal matters more than the words.
 */
const dieWithASmile: SongModule = {
  meta: {
    id: "die-with-a-smile",
    title: "Die With a Smile",
    artist: "Lady Gaga & Bruno Mars",
    teaser: "save this one for last",
    palette: { bg: "#141014", glow: "#6b3a4a", accent: "#e0aab2" },
    sleeveArt: "/sleeves/die-with-a-smile.webp",
    clip: { src: "/audio/die-with-a-smile.mpeg", start: 0, end: 24 },
  },
  lyrics: [
    { t: 0.8, text: "you waited", size: "m" },
    { t: 3.8, text: "through all six", size: "m" },
    { t: 7.0, text: "so this last verse", size: "s" },
    { t: 10.4, text: "is being saved for you", size: "l" },
    { t: 15.0, text: "if the world was ending", size: "m" },
    { t: 19.0, text: "you know the rest", size: "s" },
  ],
  feel: createConstellationFeel({
    seed: "die-with-a-smile",
    hint: "one last line — make it the longest",
    doneText: "smiling. obviously.",
    a: [0.2, 0.28],
    b: [0.8, 0.7],
  }),
  read: {
    beats: [
      { text: "You played them all. Every single one. I knew you would." },
      { text: "The real finale is still being made — some things you don't rush." },
      { text: "If I only get one last song, it's this one. With you. *Smiling*." },
    ],
  },
};

export default dieWithASmile;