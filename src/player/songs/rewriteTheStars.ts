import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 05 — REWRITE THE STARS (placeholder module). */
const rewriteTheStars: SongModule = {
  meta: {
    id: "rewrite-the-stars",
    title: "Rewrite the Stars",
    artist: "Zac Efron & Zendaya",
    teaser: "the one we'd sing badly, together",
    palette: { bg: "#0b1024", glow: "#3a4b8c", accent: "#cdd8ff" },
    sleeveArt: "/sleeves/rewrite-the-stars.webp",
    clip: { src: "/audio/rewrite-the-stars.mpeg", start: 0, end: 22 },
  },
  lyrics: [
    { t: 0.6, text: "the chart is blank", size: "m" },
    { t: 3.4, text: "for one more night", size: "m" },
    { t: 6.6, text: "the duet arrives soon", size: "s" },
    { t: 9.8, text: "we'll rewrite the stars anyway", size: "l" },
    { t: 14.0, text: "no one gets to keep", size: "m" },
    { t: 17.6, text: "our sky but us", size: "s" },
  ],
  feel: createConstellationFeel({
    seed: "rewrite-the-stars",
    hint: "the stars left a gap — close it",
    doneText: "rewritten.",
    a: [0.24, 0.24],
    b: [0.76, 0.68],
  }),
  read: {
    beats: [
      { text: "This placeholder is holding the duet's seat warm." },
      { text: "When it's real, we sing both parts. Badly. *Together*." },
    ],
  },
};

export default rewriteTheStars;