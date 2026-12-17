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
    clip: { src: "/audio/i-really-like-you.mpeg", start: 35.8, end: 72.5 },
  },
  lyrics: [
    { t: 0.2, text: "But I need to tell you something", size: "s" },
    { t: 4.15, text: "I really, really, really, really, really, really", size: "l" },
    { t: 7.15, text: "like you", size: "l" },
    { t: 8.25, text: "And I want you. Do you want me? Do you want me too?", size: "m" },
    { t: 12.1, text: "I really, really, really, really, really, really like you", size: "l" },
    { t: 16.3, text: "And I want you. Do you want me? Do you want me too?", size: "m" },
    { t: 20.1, text: "Oh, did I say too much?", size: "s" },
    { t: 22.5, text: "I'm so in my head", size: "m" },
    { t: 25.0, text: "When we're out of touch", size: "s" },
    { t: 27.7, text: "I really, really, really, really, really, really like you", size: "l" },
    { t: 31.9, text: "And I want you. Do you want me? Do you want me too?", size: "m" },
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