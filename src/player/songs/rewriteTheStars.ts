import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 05 — REWRITE THE STARS (placeholder module). */
const rewriteTheStars: SongModule = {
  meta: {
    id: "rewrite-the-stars",
    title: "Rewrite the Stars",
    artist: "James Arthur & Anne-Marie",
    teaser: "the one we'd sing badly, together",
    palette: { bg: "#0b1024", glow: "#3a4b8c", accent: "#cdd8ff" },
    sleeveArt: "/sleeves/rewrite-the-stars.webp",
    editUrl: "/rewrite-the-stars-edit.html",
    clip: { src: "/audio/rewrite-the-stars.mpeg", start: 0.0, end: 68.88 },
  },
  lyrics: [
    { t: 0.46, text: "You know I want you", size: "m" },
    { t: 4.42, text: "It's not a secret I try to hide", size: "s" },
    { t: 8.36, text: "I know you want me", size: "m" },
    { t: 11.83, text: "So don't keep saying our hands are tied", size: "l" },
    { t: 15.92, text: "You claim it's not in the cards", size: "s" },
    { t: 17.94, text: "And fate is pulling you miles away", size: "s" },
    { t: 20.9, text: "And out of reach from me", size: "s" },
    { t: 23.6, text: "But you're here in my heart", size: "m" },
    { t: 25.51, text: "So who can stop me if I decide that you're my destiny?", size: "m" },
    { t: 33.92, text: "What if we rewrite the stars?", size: "l" },
    { t: 37.63, text: "Say you were made to be mine", size: "m" },
    { t: 41.59, text: "Nothing could keep us apart", size: "m" },
    { t: 45.58, text: "You'd be the one I was meant to find", size: "l" },
    { t: 49.17, text: "It's up to you, and it's up to me", size: "m" },
    { t: 53.05, text: "No one can say what we get to be", size: "s" },
    { t: 56.7, text: "So why don't we rewrite the stars?", size: "l" },
    { t: 60.83, text: "Maybe the world could be ours, tonight", size: "m" },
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
      {
        scene: "rts-big",
        text: "This song was a big one. I LOVEEEEEEE this song and when i hear it i always think about us being long distance.",
        hold: 7.4,
      },
      {
        scene: "rts-duet",
        text: "In this song, the girl fights saying maybe we aren't meant to be, everything keeps us apart, but the guy says so what, we love each other, we can overcome anything. Just like LDR.",
        hold: 10.2,
      },
      {
        scene: "rts-universe",
        text: "The distance is so much it's like the universe is trying to keep us apart but despite that, ill always be by your side, always there for you, waiting till the distance is finally over.",
        hold: 10.8,
      },
      {
        scene: "rts-analogy",
        text: "I hope you got the analogy i tried to use in this song. If you didn't, rewatch it again with this new found knowledge.",
        hold: 7.8,
      },
      {
        scene: "rts-end",
        text: "And if you still dont get it, ~you can ask me to explain.~",
        hold: 5.8,
      },
    ],
  },
};

export default rewriteTheStars;