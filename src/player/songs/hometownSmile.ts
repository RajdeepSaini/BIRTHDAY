import type { SongModule } from "../contract";
import { createConstellationFeel } from "../feel/constellation";

/** RECORD 06 — HOMETOWN SMILE (placeholder module). */
const hometownSmile: SongModule = {
  meta: {
    id: "hometown-smile",
    title: "Hometown Smile",
    artist: "Bahari",
    teaser: "windows down, hometown light",
    palette: { bg: "#1c1206", glow: "#9a6524", accent: "#f2c57c" },
    sleeveArt: "/sleeves/hometown-smile.webp",
    clip: { src: "/audio/hometown-smile.mpeg", start: 0, end: 22 },
  },
  lyrics: [
    { t: 0.6, text: "dust on the dashboard", size: "m" },
    { t: 3.6, text: "gold in the fields", size: "m" },
    { t: 6.8, text: "this verse is a stand-in", size: "s" },
    { t: 10.0, text: "for the way home feels", size: "l" },
    { t: 14.2, text: "the real one is coming", size: "m" },
    { t: 17.8, text: "keep the window down", size: "s" },
  ],
  feel: createConstellationFeel({
    seed: "hometown-smile",
    hint: "two porch lights, one road between",
    doneText: "that's the way home.",
    a: [0.22, 0.34],
    b: [0.78, 0.62],
  }),
  read: {
    beats: [
      { text: "The verse is out getting sunshine. It'll be back golden." },
      { text: "Some songs sound like a place. This one sounds like *your smile*." },
    ],
  },
};

export default hometownSmile;