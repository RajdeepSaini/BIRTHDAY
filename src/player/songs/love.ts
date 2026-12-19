import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 04 — L-O-V-E. */
const love: SongModule = {
  meta: {
    id: "l-o-v-e",
    title: "L-O-V-E",
    artist: "Michael Bublé",
    teaser: "four letters, spelled out slowly",
    palette: { bg: "#1a080a", glow: "#8e2a38", accent: "#f2b39b" },
    sleeveArt: "/sleeves/love.webp",
    editUrl: "/love-edit.html",
    clip: { src: "/audio/love.mpeg", start: 0, end: 167.0 },
  },
  lyrics: [
    { t: 14.05, text: "L is for the way you look at me", size: "l" },
    { t: 20.02, text: "O is for the only one I see", size: "l" },
    { t: 26.71, text: "V is very, very extraordinary", size: "m" },
    { t: 34.02, text: "E is even more than anyone that you adore", size: "m" },
    { t: 40.29, text: "And love is all that I can give to you", size: "m" },
    { t: 46.57, text: "Love is more than just a game for two", size: "m" },
    { t: 53.15, text: "Two in love can make it", size: "m" },
    { t: 57.94, text: "Take my heart, but please don't break it", size: "s" },
    { t: 60.91, text: "Love was made for me and you", size: "l" },
    { t: 95.35, text: "L is for the way you look at me", size: "l" },
    { t: 101.3, text: "O is for the only one I see", size: "l" },
    { t: 107.18, text: "V is very, very extraordinary", size: "m" },
    { t: 114.46, text: "E is even more than anyone that you adore", size: "m" },
    { t: 122.08, text: "And love is all that I can give to you", size: "m" },
    { t: 127.84, text: "Love, love, love is more than just a game for two", size: "m" },
    { t: 134.78, text: "Two in love can make it", size: "m" },
    { t: 139.02, text: "Take my heart, but please don't break it", size: "s" },
    { t: 141.85, text: "'Cause love was made for me and you", size: "l" },
    { t: 148.66, text: "I said love was made for me and you", size: "m" },
    { t: 155.41, text: "You know that love was made for me and you", size: "l" },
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
      {
        scene: "love-hehe",
        text: "HEHEHEHEHE. First off, if you didn't like any picture",
        hold: 5.2,
      },
      {
        scene: "love-mogging",
        text: "(especially the mogging one) DONT COMPLAIN TO ME",
        hold: 6.8,
      },
      {
        scene: "love-all",
        text: "I love them all and ill *always* love them all.",
        hold: 5.8,
      },
      {
        scene: "love-best",
        text: "I obv didn't have much time for this one as you could prolly tell as seeing it. *BUT I tried my best* and I hope you liked it.",
        hold: 8.2,
      },
      {
        scene: "love-models",
        text: "Ek to models ache nahi milte arena mein",
        hold: 5.5,
      },
    ],
  },
};

export default love;