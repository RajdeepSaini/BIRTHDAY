import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/**
 * RECORD 02 — I REALLY LIKE YOU (placeholder module).
 * Lyrics, Feel and message are placeholders until the real record is cut.
 * No audio file yet: clip.src "" runs the Listen clock silently.
 */
const iReallyLikeYou: SongModule = {
  meta: {
    id: "i-really-like-you",
    title: "I Really Like You",
    artist: "Carly Rae Jepsen",
    teaser: "the one that makes you roll your eyes and smile",
    palette: { bg: "#1d0e12", glow: "#b04a5e", accent: "#ff9fb0" },
    sleeveArt: "/sleeves/i-really-like-you.webp",
    clip: { src: "/audio/i-really-like-you.mpeg", start: 0, end: 22 },
  },
  lyrics: [
    { t: 0.6, text: "this verse is still", size: "m" },
    { t: 3.4, text: "being written", size: "m" },
    { t: 6.2, text: "but you already know", size: "s" },
    { t: 9.4, text: "the really really really part", size: "l" },
    { t: 13.6, text: "it goes on forever", size: "m" },
    { t: 17.2, text: "you get the idea", size: "s" },
  ],
  feel: createConstellationFeel({
    seed: "i-really-like-you",
    hint: "two lights, both ridiculous about you",
    doneText: "really, really, really.",
    a: [0.28, 0.32],
    b: [0.72, 0.64],
  }),
  read: {
    beats: [
      { text: "This one is still being pressed. The real words are coming." },
      { text: "But the gist is embarrassingly simple: I *really* like you." },
    ],
  },
};

export default iReallyLikeYou;