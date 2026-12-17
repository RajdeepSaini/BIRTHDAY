import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 03 — ME BECAUSE OF YOU (placeholder module). */
const meBecauseOfYou: SongModule = {
  meta: {
    id: "me-because-of-you",
    title: "Me Because of You",
    artist: "Bruno Major",
    teaser: "the quiet one, for the late trains home",
    palette: { bg: "#0a1322", glow: "#33587f", accent: "#a9cbe8" },
    sleeveArt: "/sleeves/me-because-of-you.webp",
    clip: { src: "/audio/me-because-of-you.mpeg", start: 0, end: 22 },
  },
  lyrics: [
    { t: 0.6, text: "a placeholder verse,", size: "m" },
    { t: 3.6, text: "soft as the sea", size: "m" },
    { t: 6.8, text: "standing in for", size: "s" },
    { t: 10.0, text: "who I am next to you", size: "l" },
    { t: 14.2, text: "the real lines are on their way", size: "s" },
    { t: 17.8, text: "be patient with them", size: "m" },
  ],
  feel: createConstellationFeel({
    seed: "me-because-of-you",
    hint: "one light is me. the other is why.",
    doneText: "me, because of you.",
    a: [0.2, 0.3],
    b: [0.8, 0.66],
  }),
  read: {
    beats: [
      { text: "Still finding the right words for this record. Fitting, honestly." },
      { text: "Everything softer in me got that way *because of you*." },
    ],
  },
};

export default meBecauseOfYou;