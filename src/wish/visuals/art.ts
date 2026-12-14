import { CONFIG, WISH } from "../../config";
import { mixRgb } from "../../engine/color";

/**
 * VECTOR ART for the Wish visuals. Pure functions that return SVG markup:
 * flat shapes, palette colours only, a little tonal shading. No DOM access,
 * so the drawings can be previewed or tested outside the browser.
 */

const C = CONFIG.colors;
const n = (v: number) => String(Math.round(v * 10) / 10);

export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Art {
  svg: string;
  box: ArtBox;
}

function wrap(box: ArtBox, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(box.x)} ${n(box.y)} ${n(box.w)} ${n(box.h)}" width="100%" height="100%" overflow="visible">${body}</svg>`;
}

const square = (r: number): ArtBox => ({ x: -r, y: -r, w: r * 2, h: r * 2 });

/* ------------------------------------------------------------------ HANDS
   Drawn for the LEFT hand with the heart's centre at (0,0); the right hand is
   its mirror image. Seen from the thumb side: the index finger arcs over the
   lobe and hooks down into the cleft, the other three fingers sit behind it,
   and the thumb runs down to the point. */

const ARM = { x: -0.951, y: 0.309 }; // direction the forearm leaves in
const NRM = { x: 0.309, y: 0.951 }; // across the arm, toward the thumb side
const WRIST = { x: -274, y: 3.5 };

const FINGERS = {
  pinky: "M-171,-36 C-174,-114 -128,-154.5 -76,-154.5 C-62,-154.5 -50,-150 -42,-140",
  ring: "M-159,-22 C-162,-104 -120,-142.5 -66,-142.5 C-40,-142.5 -22,-130 -20,-110",
  middle: "M-145,-12 C-148,-92 -112,-128.5 -64,-128.5 C-34,-128.5 -17,-113 -17,-92",
  index: "M-128.5,-22 C-131,-80 -102,-112.5 -63,-112.5 C-32,-112.5 -16,-96 -16,-68",
};
// tapered and rooted deep in the palm; its inner edge continues the index finger's line, so the
// heart's side is one smooth curve down to the rounded tip, which touches the centre line
const THUMB = "M-113,-36 C-113,4 -70,30 -6.2,81.8 A18 18 0 0 1 -30.8,108.2 Q-94,64 -150,10 L-150,-30 Z";
const PALM =
  "M-114,-30 C-129,-44 -160,-60 -186,-66 C-222,-62 -258,-48 -286,-34 L-262,41 C-232,54 -172,52 -118,26 C-112,14 -111,-6 -114,-30 Z";

export const HAND = {
  span: 572, // wrist to wrist, both hands together (design units)
  height: 290, // top of the fingers to under the thumbs
  /** Forearm length needed for the sleeve to reach `reach` units out from the heart's centre. */
  armFor: (reach: number) => Math.max(120, (reach + WRIST.x) / -ARM.x + 60),
};

export function handArt(side: "left" | "right", arm: number): Art & { wrist: { x: number; y: number } } {
  const V = WISH.visuals.hands;
  const tone = (k: number) => mixRgb(V.skin, V.shade, k);
  const at = (along: number, across = 0) =>
    `${n(WRIST.x + ARM.x * along + NRM.x * across)},${n(WRIST.y + ARM.y * along + NRM.y * across)}`;
  const far = arm + 60;
  const id = `wish-hand-${side}`;

  const body = `
<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-205" y1="-50" x2="-172" y2="58">
  <stop offset="0.3" stop-color="${tone(0.34)}" stop-opacity="0"/><stop offset="1" stop-color="${tone(0.34)}" stop-opacity="0.8"/>
</linearGradient></defs>
<g fill="none" stroke-linejoin="round">
  <path d="M-258,-1.5 L${at(far)}" stroke="${V.skin}" stroke-width="80"/>
  <path d="M${at(-4, 25)} L${at(far, 25)}" stroke="${tone(0.34)}" stroke-width="30" opacity="0.6"/>
  <path d="M${at(66)} L${at(far)}" stroke="${V.sleeve}" stroke-width="102"/>
  <path d="M${at(66, 31)} L${at(far, 31)}" stroke="${V.cuff}" stroke-width="40" opacity="0.45"/>
  <path d="M${at(66)} L${at(91)}" stroke="${V.cuff}" stroke-width="110"/>
  <g stroke-linecap="round">
    <path d="${FINGERS.pinky}" stroke="${tone(0.38)}" stroke-width="25"/>
    <path d="${FINGERS.ring}" stroke="${tone(0.27)}" stroke-width="28"/>
    <path d="${FINGERS.middle}" stroke="${tone(0.15)}" stroke-width="30"/>
    <path d="${FINGERS.index}" stroke="${V.skin}" stroke-width="31"/>
  </g>
</g>
<path d="${THUMB}" fill="${tone(0.4)}" transform="translate(-3.5 4.5)"/>
<path d="${PALM}" fill="${V.skin}"/>
<path d="${THUMB}" fill="${V.skin}"/>
<path d="${PALM}" fill="url(#${id})"/>
<g fill="none" stroke-linecap="round">
  <path d="M-72,-125 Q-68,-112.5 -72,-100" stroke="${tone(0.4)}" stroke-width="2.4" opacity="0.7"/>
  <path d="M-29.5,-90 Q-17,-85 -3.5,-90.5" stroke="${tone(0.4)}" stroke-width="2.4" opacity="0.7"/>
</g>
<ellipse cx="-23.5" cy="90.3" rx="8" ry="11" transform="rotate(-47 -23.5 90.3)" fill="#fff" opacity="0.3"/>`;

  const x0 = WRIST.x + ARM.x * far - 70;
  const y1 = Math.max(150, WRIST.y + ARM.y * far + 90);
  const box = { x: x0, y: -176, w: 8 - x0, h: y1 + 176 };
  if (side === "left") return { svg: wrap(box, body), box, wrist: WRIST };
  const mirrored = { x: -8, y: box.y, w: box.w, h: box.h };
  return {
    svg: wrap(mirrored, `<g transform="scale(-1 1)">${body}</g>`),
    box: mirrored,
    wrist: { x: -WRIST.x, y: WRIST.y },
  };
}

/* ----------------------------------------------------------------- CAMERA */

/** Design-unit landmarks of the camera (origin = centre of the box). */
export const CAMERA = {
  box: { x: -64, y: -50, w: 128, h: 100 } as ArtBox,
  lens: { x: 0, y: 8 },
  flash: { x: -39, y: -20.5 },
};

export function cameraArt(): Art {
  const svg = wrap(
    CAMERA.box,
    `
<defs><clipPath id="wish-cam-body"><rect x="-56" y="-30" width="112" height="68" rx="11"/></clipPath></defs>
<path d="M-23,-27 L-16,-43 H16 L23,-27 Z" fill="${C.cream}"/>
<rect x="-9" y="-39.5" width="18" height="7" rx="2" fill="${C.wine}"/>
<rect x="29" y="-38.5" width="18" height="11" rx="4" fill="${C.gold}"/>
<rect x="-47" y="-35.5" width="14" height="8" rx="3" fill="${C.maroon}"/>
<g clip-path="url(#wish-cam-body)">
  <rect x="-56" y="-30" width="112" height="68" fill="${C.liquid}"/>
  <rect x="-56" y="-30" width="112" height="19" fill="${C.cream}"/>
  <rect x="-56" y="-11" width="112" height="3" fill="${C.maroon}" opacity="0.4"/>
  <rect x="34" y="-11" width="22" height="49" fill="${C.maroon}" opacity="0.5"/>
  <rect x="-56" y="28" width="112" height="10" fill="${C.wine}" opacity="0.4"/>
  <rect x="-56" y="-30" width="112" height="3.2" fill="#fff" opacity="0.6"/>
</g>
<rect x="-48" y="-25.5" width="18" height="10" rx="2.5" fill="#fff"/>
<rect x="-48" y="-25.5" width="18" height="10" rx="2.5" fill="none" stroke="${C.gold}" stroke-width="1.6"/>
<circle cx="42" cy="-20.5" r="3.2" fill="${C.liquid}"/>
<circle cx="0" cy="8" r="27" fill="${C.cream}"/>
<circle cx="0" cy="8" r="22.5" fill="${C.wine}"/>
<circle cx="0" cy="8" r="17" fill="${C.maroon}"/>
<circle cx="0" cy="8" r="12" fill="${C.ink}"/>`,
  );
  return { box: CAMERA.box, svg };
}

/** The part of the lens that stops down on the click (sits over the glass). */
export function irisArt(): Art {
  const box = square(14);
  return {
    box,
    svg: wrap(
      box,
      `<circle r="8.5" fill="none" stroke="${C.liquidEdge}" stroke-width="2.2" opacity="0.85"/>
<circle cx="-4.2" cy="-4.4" r="2.8" fill="#fff" opacity="0.9"/>
<path d="M-10.2,-2.6 A10.5 10.5 0 0 1 -2.6,-10.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`,
    ),
  };
}

/** Four-point glint that fires from the flash window. */
export function glintArt(): Art {
  const box = square(24);
  return { box, svg: wrap(box, `<path d="M0,-24 Q0,0 24,0 Q0,0 0,24 Q0,0 -24,0 Q0,0 0,-24 Z" fill="#fff"/>`) };
}

/* -------------------------------------------------------------- FILM REEL */

/** The spinning flange (origin = hub, radius 48). */
export function reelDiscArt(): Art {
  const box = square(50);
  const polar = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: n(Math.cos(a) * r), y: n(Math.sin(a) * r) };
  };
  let holes = "";
  for (let i = 0; i < 5; i++) {
    const h = polar(27, i * 72 - 90);
    const d = polar(24.5, i * 72 - 90);
    const r = polar(39.5, i * 72 - 54);
    holes += `<circle cx="${h.x}" cy="${h.y}" r="11.5" fill="${C.maroon}"/><circle cx="${d.x}" cy="${d.y}" r="8.6" fill="${C.wine}" opacity="0.55"/><circle cx="${r.x}" cy="${r.y}" r="2.1" fill="${C.gold}"/>`;
  }
  const notch = [0, 120, 240]
    .map((a) => `<rect x="-1.7" y="-10.6" width="3.4" height="4.4" fill="${C.wine}" transform="rotate(${a})"/>`)
    .join("");
  return {
    box,
    svg: wrap(
      box,
      `<circle r="48" fill="${C.cream}"/><circle r="44" fill="none" stroke="${mixRgb(C.cream, C.liquidEdge, 0.4)}" stroke-width="1.6"/>${holes}<circle r="10.6" fill="${C.gold}"/><circle r="4" fill="${C.wine}"/>${notch}`,
    ),
  };
}

/** Lighting that stays put while the flange spins underneath it. */
export function reelShadeArt(): Art {
  const box = square(50);
  return {
    box,
    svg: wrap(
      box,
      `<defs><linearGradient id="wish-reel-shade" x1="0.15" y1="0.1" x2="0.85" y2="0.92"><stop offset="0.42" stop-color="${C.wine}" stop-opacity="0"/><stop offset="1" stop-color="${C.wine}" stop-opacity="0.42"/></linearGradient></defs>
<circle r="48" fill="url(#wish-reel-shade)"/>
<path d="M-43.5,-20.3 A48 48 0 0 1 -20.3,-43.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity="0.6"/>`,
    ),
  };
}

/** One length of film: four frames with sprocket holes along both edges. */
export function filmStripArt(): Art {
  const box = { x: 0, y: 0, w: 120, h: 30 };
  let body = `<rect width="120" height="30" rx="1.5" fill="${C.maroon}"/>`;
  for (let x = 5; x < 120; x += 30) {
    body += `<rect x="${x}" y="7.5" width="20" height="15" rx="1.5" fill="${C.liquid}"/><path d="M${x + 1},8.5 h10 l-10,10 Z" fill="${C.liquidEdge}" opacity="0.4"/>`;
  }
  for (let x = 2.75; x < 118; x += 10) {
    body += `<rect x="${n(x)}" y="1.9" width="4.5" height="3.2" rx="1" fill="${C.cream}"/><rect x="${n(x)}" y="24.9" width="4.5" height="3.2" rx="1" fill="${C.cream}"/>`;
  }
  return { box, svg: wrap(box, body) };
}

/* ------------------------------------------------------------------ BURST */

/** Shockwave ring; `stroke` is its thickness as a percentage of the diameter. */
export function ringArt(color: string, stroke: number): Art {
  const box = square(50);
  return { box, svg: wrap(box, `<circle r="${n(50 - stroke / 2)}" fill="none" stroke="${color}" stroke-width="${n(stroke)}"/>`) };
}

/** The spark the burst gathers into before it goes off. */
export function coreArt(): Art {
  const box = square(50);
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const r = i % 2 ? 23 : 50;
    return `${n(Math.cos(a) * r)},${n(Math.sin(a) * r)}`;
  }).join(" ");
  return { box, svg: wrap(box, `<polygon points="${pts}" fill="${C.gold}"/><circle r="19" fill="${C.cream}"/>`) };
}

/** Debris: 0 = long shard, 1 = diamond spark, 2 = dot. Drawn pointing up. */
export function shardArt(kind: number, color: string): Art {
  if (kind === 0) {
    const box = { x: -6, y: -22, w: 12, h: 44 };
    return { box, svg: wrap(box, `<path d="M0,-22 L5,5 L0,22 L-5,5 Z" fill="${color}"/>`) };
  }
  if (kind === 1) {
    const box = square(8);
    return { box, svg: wrap(box, `<path d="M0,-8 L5.5,0 L0,8 L-5.5,0 Z" fill="${color}"/>`) };
  }
  const box = square(5);
  return { box, svg: wrap(box, `<circle r="5" fill="${color}"/>`) };
}
