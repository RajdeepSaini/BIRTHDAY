import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 06 — ME GUSTAS TU. */
const meGustasTu: SongModule = {
  meta: {
    id: "me-gustas-tu",
    title: "Me Gustas Tu",
    artist: "Manu Chao",
    teaser: "all the little things, and mostly you",
    palette: { bg: "#1b140d", glow: "#b85038", accent: "#E8B130" },
    sleeveArt: "/sleeves/me-gustas-tu.webp",
    editUrl: "/me-gustas-tu-edit.html",
    clip: { src: "/audio/me-gustas-tu.mpeg", start: 22.5, end: 51.0 },
  },
  lyrics: [
    { t: 1.31, text: "I like airplanes, I like you", size: "m" },
    { t: 3.97, text: "I like traveling, I like you", size: "m" },
    { t: 6.59, text: "I like the morning, I like you", size: "m" },
    { t: 9.39, text: "I like the wind, I like you", size: "m" },
    { t: 12.19, text: "I like dreaming, I like you", size: "m" },
    { t: 14.82, text: "I like the sea, I like you", size: "m" },
    { t: 18.03, text: "What am I going to do? I don't know", size: "l" },
    { t: 20.88, text: "What am I going to do? I don't know anymore", size: "l" },
    { t: 23.55, text: "What am I going to do? I'm lost", size: "l" },
    { t: 26.44, text: "What time is it, my heart?", size: "l" },
  ],
  feel: createConstellationFeel({
    seed: "me-gustas-tu",
    hint: "connect the two — i like you",
    doneText: "me gustas tú.",
    a: [0.25, 0.28],
    b: [0.75, 0.68],
  }),
  read: {
    beats: [
      { text: "Add your message for *Me Gustas Tu* whenever you're ready.", hold: 4.5 },
    ],
  },
};

export default meGustasTu;

