import { CONFIG, WISH } from "../../config";

const C = CONFIG.colors;
const INK = C.ink;
const WINE = C.wine;
const MAROON = C.maroon;
const PINK = C.liquid;
const ROSE = C.liquidEdge;
const CREAM = C.cream;
const GOLD = C.gold;

const f = (v: number) => v.toFixed(1);

/** Flat vector heart path (also re-exported by scale.ts for reduced-motion cards). */
export const HEART_PATH =
  "M50 90C20 68 6 49 6 31 6 17 17 8 28 8 38 8 46 13 50 23 54 13 62 8 72 8 83 8 94 17 94 31 94 49 80 68 50 90Z";

function buildDna(): string {
  const y0 = 9;
  const h = 82;
  const steps = 36;
  const ptsA: string[] = [];
  const ptsB: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = y0 + u * h;
    const th = u * Math.PI * 2.4 + 0.35;
    const dx = 20 * Math.sin(th);
    ptsA.push(`${i === 0 ? "M" : "L"}${f(50 + dx)},${f(y)}`);
    ptsB.push(`${i === 0 ? "M" : "L"}${f(50 - dx)},${f(y)}`);
  }
  let rungs = "";
  const rungCount = 10;
  for (let i = 0; i < rungCount; i++) {
    const u = (i + 0.5) / rungCount;
    const y = y0 + u * h;
    const th = u * Math.PI * 2.4 + 0.35;
    const dx = 20 * Math.sin(th);
    if (Math.abs(dx) < 4.5) continue;
    const x1 = 50 + dx * 0.84;
    const x2 = 50 - dx * 0.84;
    const c1 = i % 2 === 0 ? GOLD : ROSE;
    const c2 = i % 2 === 0 ? ROSE : GOLD;
    rungs += `<line x1="${f(x1)}" y1="${f(y)}" x2="50" y2="${f(y)}" stroke="${c1}" stroke-width="3.2" stroke-linecap="round"/>`;
    rungs += `<line x1="50" y1="${f(y)}" x2="${f(x2)}" y2="${f(y)}" stroke="${c2}" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  // Over-crossings where strand B passes in front of strand A (cos(th) < 0)
  let overB = "";
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) / steps;
    const th = u * Math.PI * 2.4 + 0.35;
    if (Math.cos(th) < -0.25) {
      const y1 = y0 + (i / steps) * h;
      const y2 = y0 + ((i + 1) / steps) * h;
      const x1 = 50 - 20 * Math.sin((i / steps) * Math.PI * 2.4 + 0.35);
      const x2 = 50 - 20 * Math.sin(((i + 1) / steps) * Math.PI * 2.4 + 0.35);
      overB += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${MAROON}" stroke-width="5.6" stroke-linecap="round"/>`;
    }
  }
  return `${rungs}<path d="${ptsB.join(" ")}" fill="none" stroke="${MAROON}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${ptsA.join(" ")}" fill="none" stroke="${PINK}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>${overB}`;
}

function buildSun(): string {
  let rays = "";
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const aL = a - 0.11;
    const aR = a + 0.11;
    const rTip = i % 2 === 0 ? 43.5 : 39.5;
    const rBase = 33.5;
    const col = i % 2 === 0 ? GOLD : PINK;
    rays += `<polygon points="${f(50 + Math.cos(a) * rTip)},${f(50 + Math.sin(a) * rTip)} ${f(50 + Math.cos(aL) * rBase)},${f(50 + Math.sin(aL) * rBase)} ${f(50 + Math.cos(aR) * rBase)},${f(50 + Math.sin(aR) * rBase)}" fill="${col}"/>`;
  }
  return `<circle cx="50" cy="50" r="42" fill="${GOLD}" opacity="0.16"/>${rays}<circle cx="50" cy="50" r="32.5" fill="${GOLD}"/><circle cx="46" cy="46" r="21" fill="${CREAM}" opacity="0.55"/>`;
}

function buildSpiralGalaxy(): string {
  let arms = "";
  const armOffsets = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  armOffsets.forEach((off, idx) => {
    const pts: string[] = [];
    for (let s = 0; s <= 26; s++) {
      const th = (s / 26) * 2.75;
      const r = 5.5 * Math.exp(0.72 * th);
      if (r > 43) break;
      const x = 50 + Math.cos(th + off) * r;
      const y = 50 + Math.sin(th + off) * r;
      pts.push(`${s === 0 ? "M" : "L"}${f(x)},${f(y)}`);
    }
    const col = idx % 2 === 0 ? CREAM : ROSE;
    const w = idx % 2 === 0 ? 4.4 : 3.4;
    arms += `<path d="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="0.92"/>`;
  });
  const knots = [
    [-22, -8, 2.3, GOLD],
    [20, 9, 2.3, GOLD],
    [-10, 18, 1.9, CREAM],
    [12, -17, 1.9, CREAM],
    [-31, 6, 1.7, GOLD],
    [30, -5, 1.7, GOLD],
    [4, 26, 1.6, ROSE],
    [-5, -25, 1.6, ROSE],
  ]
    .map(([dx, dy, r, col]) => `<circle cx="${50 + Number(dx)}" cy="${50 + Number(dy)}" r="${r}" fill="${col}"/>`)
    .join("");
  return `<g transform="translate(50 50) rotate(-22) scale(1 0.64) translate(-50 -50)"><circle cx="50" cy="50" r="43" fill="${WINE}"/><circle cx="50" cy="50" r="31" fill="${MAROON}" opacity="0.6"/>${arms}${knots}<ellipse cx="50" cy="50" rx="14.5" ry="6.8" transform="rotate(20 50 50)" fill="${CREAM}"/><circle cx="50" cy="50" r="7.5" fill="${GOLD}"/><circle cx="50" cy="50" r="3.6" fill="#fff"/></g>`;
}

function buildGalaxyCluster(): string {
  // Deterministic layout of miniature galaxies bound in a deep-space cluster field
  const members: [number, number, number, number, number, string][] = [
    [46, 48, 8.2, 5.0, -18, GOLD],
    [57, 54, 7.0, 4.4, 28, GOLD],
    [33, 37, 6.2, 2.5, -35, ROSE],
    [68, 37, 5.8, 2.4, 42, CREAM],
    [30, 62, 5.6, 2.3, 15, CREAM],
    [68, 64, 6.0, 2.3, -26, ROSE],
    [50, 27, 5.0, 2.1, 8, GOLD],
    [46, 71, 5.2, 2.0, -40, ROSE],
    [21, 48, 4.4, 1.9, 52, PINK],
    [79, 50, 4.6, 1.9, -48, GOLD],
    [38, 22, 3.8, 2.1, 20, CREAM],
    [63, 23, 3.6, 1.7, -15, ROSE],
    [25, 32, 3.5, 1.6, -30, GOLD],
    [75, 31, 3.6, 1.8, 33, PINK],
    [25, 70, 3.8, 1.8, -12, GOLD],
    [74, 71, 3.5, 1.6, 25, CREAM],
    [53, 80, 3.4, 1.6, 6, ROSE],
    [52, 17, 3.2, 1.5, -22, CREAM],
  ];
  const body = members
    .map(
      ([x, y, rx, ry, rot, col], i) =>
        `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="${rx}" ry="${ry}" fill="${col}" opacity="0.94"/>${i < 6 ? `<circle r="${(ry * 0.55).toFixed(1)}" fill="#fff"/>` : ""}</g>`,
    )
    .join("");
  const arcs = `<g fill="none" stroke="${ROSE}" stroke-width="1.2" stroke-linecap="round" opacity="0.55"><path d="M29,31 A26,26 0 0,1 46,24"/><path d="M72,66 A26,26 0 0,1 55,75"/></g>`;
  return `<circle cx="50" cy="50" r="42" fill="${WINE}"/><circle cx="50" cy="50" r="27" fill="${MAROON}" opacity="0.7"/><circle cx="51" cy="50" r="16" fill="${PINK}" opacity="0.38"/>${arcs}${body}`;
}

function buildUniverse(): string {
  const nodes: [number, number, number][] = [
    [50, 50, 3.2],
    [34, 35, 2.6],
    [66, 34, 2.5],
    [32, 63, 2.5],
    [67, 62, 2.7],
    [50, 24, 2.1],
    [51, 76, 2.2],
    [21, 48, 2.0],
    [79, 48, 2.1],
    [39, 50, 1.9],
    [60, 47, 2.0],
    [25, 29, 1.7],
    [74, 28, 1.7],
    [26, 72, 1.7],
    [73, 73, 1.8],
    [48, 36, 1.8],
    [53, 64, 1.8],
  ];
  const edges: [number, number][] = [
    [0, 9], [0, 10], [0, 15], [0, 16],
    [1, 5], [1, 7], [1, 9], [1, 11], [1, 15],
    [2, 5], [2, 8], [2, 10], [2, 12], [2, 15],
    [3, 6], [3, 7], [3, 9], [3, 13], [3, 16],
    [4, 6], [4, 8], [4, 10], [4, 14], [4, 16],
    [5, 11], [5, 12], [6, 13], [6, 14], [7, 11], [7, 13], [8, 12], [8, 14],
  ];
  const lines = edges
    .map(([a, b], i) => {
      const [x1, y1] = nodes[a];
      const [x2, y2] = nodes[b];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i % 2 ? ROSE : PINK}" stroke-width="1.35" opacity="0.72"/>`;
    })
    .join("");
  const dots = nodes
    .map(
      ([x, y, r], i) =>
        `<circle cx="${x}" cy="${y}" r="${(r * 1.7).toFixed(1)}" fill="${GOLD}" opacity="0.24"/><circle cx="${x}" cy="${y}" r="${r}" fill="${i % 3 === 0 ? CREAM : GOLD}"/>`,
    )
    .join("");
  return `<defs><clipPath id="sc-univ-clip"><circle cx="50" cy="50" r="41"/></clipPath></defs><circle cx="50" cy="50" r="42" fill="${INK}"/><g clip-path="url(#sc-univ-clip)">${lines}${dots}</g><circle cx="50" cy="50" r="41.5" fill="none" stroke="${GOLD}" stroke-width="1.6" opacity="0.85"/>`;
}

/**
 * All 19 flat-vector illustrations in a 100×100 viewBox, normalized so each
 * spans ~84 units along its main dimension for true geometric proportions.
 */
export function getScaleShapes(heartColor = WISH.scale.heartColor): Record<string, string> {
  return {
    proton: `
      <defs><clipPath id="sc-prot-clip"><circle cx="50" cy="50" r="42"/></clipPath></defs>
      <circle cx="50" cy="50" r="42" fill="${MAROON}"/>
      <g clip-path="url(#sc-prot-clip)">
        <circle cx="45" cy="44" r="41" fill="${PINK}"/>
        <circle cx="38" cy="36" r="21" fill="${ROSE}" opacity="0.28"/>
      </g>
      <g fill="none" stroke="${CREAM}" stroke-width="2.4" stroke-linecap="round" opacity="0.8">
        <path d="M37,40 Q50,31 63,40"/>
        <path d="M37,40 Q40,54 50,64"/>
        <path d="M63,40 Q60,54 50,64"/>
      </g>
      <circle cx="37" cy="40" r="7.2" fill="${GOLD}"/>
      <circle cx="63" cy="40" r="7.2" fill="${GOLD}"/>
      <circle cx="50" cy="64" r="7.2" fill="${CREAM}"/>
      <g stroke="#fff" stroke-width="3.2" stroke-linecap="round">
        <line x1="50" y1="20" x2="50" y2="28"/><line x1="46" y1="24" x2="54" y2="24"/>
      </g>`,

    atom: `
      <g fill="none" stroke="${WINE}" stroke-width="2.2">
        <ellipse cx="50" cy="50" rx="43" ry="15"/>
        <ellipse cx="50" cy="50" rx="43" ry="15" transform="rotate(60 50 50)"/>
        <ellipse cx="50" cy="50" rx="43" ry="15" transform="rotate(120 50 50)"/>
      </g>
      <circle cx="47" cy="48" r="5.2" fill="${PINK}"/>
      <circle cx="53.5" cy="48.5" r="5" fill="${GOLD}"/>
      <circle cx="50" cy="53.5" r="5" fill="${MAROON}"/>
      <circle cx="93" cy="50" r="4.2" fill="${PINK}"/>
      <circle cx="28.5" cy="12.8" r="4.2" fill="${GOLD}"/>
      <circle cx="28.5" cy="87.2" r="4.2" fill="${PINK}"/>`,

    dna: buildDna(),

    cell: `
      <path d="M50,9 C73,8 91,23 91,48 C91,73 75,91 49,91 C24,91 9,74 9,50 C9,25 27,10 50,9 Z" fill="${CREAM}"/>
      <path d="M50,9 C73,8 91,23 91,48 C91,73 75,91 49,91 C24,91 9,74 9,50 C9,25 27,10 50,9 Z" fill="${ROSE}" opacity="0.32"/>
      <path d="M50,9 C73,8 91,23 91,48 C91,73 75,91 49,91 C24,91 9,74 9,50 C9,25 27,10 50,9 Z" fill="none" stroke="${MAROON}" stroke-width="3"/>
      <g transform="translate(71 34) rotate(32)">
        <rect x="-9" y="-5" width="18" height="10" rx="5" fill="${GOLD}"/>
        <path d="M-6,0 L-3,-3 L0,3 L3,-3 L6,0" fill="none" stroke="${WINE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g transform="translate(31 70) rotate(-24)">
        <rect x="-8.5" y="-4.6" width="17" height="9.2" rx="4.6" fill="${GOLD}"/>
        <path d="M-5.5,0 L-2.5,-2.6 L0,2.6 L2.5,-2.6 L5.5,0" fill="none" stroke="${WINE}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <path d="M25,38 Q30,26 44,26 M22,44 Q28,30 43,30" fill="none" stroke="${MAROON}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      <circle cx="69" cy="66" r="3.6" fill="${PINK}" opacity="0.75"/>
      <circle cx="24" cy="54" r="2.6" fill="${WINE}" opacity="0.6"/>
      <circle cx="46" cy="48" r="15.5" fill="${PINK}"/>
      <circle cx="43" cy="46" r="6.2" fill="${WINE}"/>
      <circle cx="52" cy="41" r="2.6" fill="${CREAM}" opacity="0.75"/>`,

    ant: `
      <g fill="none" stroke="${ROSE}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M46,53 L38,65 L31,77"/>
        <path d="M53,53 L53,66 L49,78"/>
        <path d="M60,52 L67,65 L73,77"/>
      </g>
      <path d="M8,52 C8,41 19,37 30,42 C35,44 38,48 39,51 C38,55 34,60 28,62 C18,65 8,61 8,52 Z" fill="${WINE}"/>
      <path d="M18,41 Q21,51 18,62 M26,41 Q29,51 26,61" fill="none" stroke="${ROSE}" stroke-width="1.6" opacity="0.45"/>
      <ellipse cx="42.5" cy="51.5" rx="3.8" ry="3.2" fill="${MAROON}"/>
      <ellipse cx="54.5" cy="49.5" rx="10" ry="6.5" transform="rotate(-8 54.5 49.5)" fill="${PINK}"/>
      <ellipse cx="72" cy="45.5" rx="8.5" ry="7" transform="rotate(14 72 45.5)" fill="${WINE}"/>
      <path d="M79,47 L85,49 L80,51 Z" fill="${MAROON}"/>
      <circle cx="74.5" cy="43.5" r="2.1" fill="${CREAM}"/>
      <path d="M76,40 L83,30 L92,27 M74,39 L79,29 L87,24" fill="none" stroke="${WINE}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M47,53 L36,66 L26,79"/>
        <path d="M55,53 L56,67 L54,80"/>
        <path d="M61,52 L70,66 L79,79"/>
      </g>`,

    brain: `
      <path d="M50,62 Q52,74 57,83 L49,83 Q44,74 43,62 Z" fill="${ROSE}"/>
      <ellipse cx="71" cy="67" rx="13.5" ry="9" fill="${MAROON}"/>
      <path d="M61,65 Q71,63 81,65 M61,69 Q71,67 81,69 M63,72.5 Q71,71 79,72.5" fill="none" stroke="${CREAM}" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
      <path d="M33,64 C16,63 8,52 9,39 C10,25 23,17 42,17 C59,16 77,21 86,34 C93,44 90,57 79,61 C69,63 63,58 57,63 C49,68 40,67 33,64 Z" fill="${ROSE}"/>
      <path d="M33,64 C40,67 49,68 57,63 C63,58 69,63 79,61 C86,58 90,52 89,45 C82,54 68,54 57,56 C45,58 30,60 15,52 C19,59 25,63 33,64 Z" fill="${PINK}" opacity="0.45"/>
      <g fill="none" stroke="${MAROON}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M34,48 C46,45 56,47 67,54"/>
        <path d="M23,37 C29,31 38,32 42,39"/>
        <path d="M42,23 C46,30 44,37 38,42"/>
        <path d="M56,21 C54,29 58,35 64,38"/>
        <path d="M71,27 C69,34 73,40 80,42"/>
        <path d="M17,47 C24,45 29,49 31,55"/>
        <path d="M46,55 C51,52 56,55 55,60"/>
        <path d="M66,45 C72,44 77,48 77,54"/>
      </g>`,

    person: `
      <circle cx="50" cy="15.5" r="7.5" fill="${WINE}"/>
      <path d="M36,27 C36,24.5 42,24 50,24 C58,24 64,24.5 64,27 L67,53 C67,55 63,55.5 62,53 L59.5,34 L58,54 L42,54 L40.5,34 L38,53 C37,55.5 33,55 33,53 Z" fill="${PINK}"/>
      <path d="M42,53 H58 L60,90 C60,92 54,92 53.5,90 L50,63 L46.5,90 C46,92 40,92 40,90 Z" fill="${WINE}"/>`,

    house: `
      <rect x="67" y="15" width="9" height="20" rx="1" fill="${MAROON}"/>
      <rect x="17" y="41" width="66" height="49" fill="${CREAM}"/>
      <rect x="17" y="41" width="66" height="5" fill="${ROSE}" opacity="0.45"/>
      <polygon points="50,12 88,43 12,43" fill="${WINE}"/>
      <polyline points="9,44 50,11 91,44" fill="none" stroke="${MAROON}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="50" cy="30" r="5.2" fill="${GOLD}" stroke="${CREAM}" stroke-width="1.5"/>
      <g fill="${GOLD}" stroke="${WINE}" stroke-width="1.6">
        <rect x="24" y="49" width="13" height="12" rx="1"/>
        <rect x="63" y="49" width="13" height="12" rx="1"/>
        <rect x="24" y="67" width="13" height="12" rx="1"/>
        <rect x="63" y="67" width="13" height="12" rx="1"/>
      </g>
      <rect x="43.5" y="65" width="13" height="25" rx="1.5" fill="${PINK}"/>
      <circle cx="53.5" cy="78" r="1.4" fill="${GOLD}"/>
      <rect x="13" y="88.5" width="74" height="3.5" rx="1.5" fill="${MAROON}"/>`,

    empire: `
      <line x1="50" y1="8" x2="50" y2="21" stroke="${WINE}" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="47" y="20" width="6" height="7" fill="${MAROON}"/>
      <rect x="44" y="27" width="12" height="7" fill="${WINE}"/>
      <rect x="40" y="34" width="20" height="10" fill="${MAROON}"/>
      <rect x="36" y="44" width="28" height="27" fill="${WINE}"/>
      <rect x="32" y="71" width="36" height="11" fill="${MAROON}"/>
      <rect x="28" y="82" width="44" height="10" fill="${WINE}"/>
      <path d="M50,20 H53 V27 H56 V34 H60 V44 H64 V71 H68 V82 H72 V92 H50 Z" fill="${INK}" opacity="0.34"/>
      <g stroke="${CREAM}" stroke-width="1.5" opacity="0.78">
        <line x1="41" y1="47" x2="41" y2="69"/><line x1="46" y1="36" x2="46" y2="80"/>
        <line x1="50" y1="36" x2="50" y2="80"/><line x1="54" y1="36" x2="54" y2="80"/>
        <line x1="59" y1="47" x2="59" y2="69"/>
      </g>
      <rect x="43" y="26.5" width="14" height="2" fill="${GOLD}"/>`,

    everest: `
      <g fill="none" stroke="${ROSE}" stroke-width="2.4" stroke-linecap="round" opacity="0.55">
        <path d="M57,16 Q69,14 80,17"/><path d="M63,22 Q73,21 83,23"/>
      </g>
      <polygon points="6,90 25,46 35,51 52,10 74,42 80,38 94,90" fill="${MAROON}"/>
      <polygon points="52,10 58,48 53,68 61,90 94,90 80,38 74,42" fill="${WINE}"/>
      <polygon points="25,46 35,51 39,90 6,90" fill="${PINK}" opacity="0.45"/>
      <polygon points="52,10 39,40 45,38 49,47 54,39 58,46 65,36 74,42" fill="${CREAM}"/>
      <polygon points="52,10 54,39 58,46 65,36 74,42" fill="${ROSE}" opacity="0.35"/>
      <polygon points="25,46 19,59 25,56 30,61 35,51" fill="${CREAM}" opacity="0.9"/>`,

    earth: `
      <defs><clipPath id="sc-earth-clip"><circle cx="50" cy="50" r="42"/></clipPath></defs>
      <circle cx="50" cy="50" r="42" fill="${WINE}"/>
      <g clip-path="url(#sc-earth-clip)">
        <circle cx="44" cy="44" r="36" fill="${MAROON}" opacity="0.5"/>
        <path d="M14,26 C24,20 36,24 39,33 C41,41 33,46 31,52 C35,56 41,62 38,73 C35,81 28,84 25,77 C23,68 25,58 20,51 C13,43 10,33 14,26 Z" fill="${GOLD}"/>
        <path d="M54,23 C64,19 79,23 84,34 C86,43 76,47 73,53 C77,59 74,73 65,76 C57,77 54,66 56,56 C51,49 48,41 53,35 C56,31 51,26 54,23 Z" fill="${CREAM}"/>
        <ellipse cx="50" cy="10" rx="22" ry="5" fill="#fff" opacity="0.85"/>
        <path d="M24,38 Q42,34 58,40 M36,62 Q54,58 72,63" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.42"/>
        <path d="M64,6 A44,44 0 0,1 64,94 A36,44 0 0,0 92,50 A42,42 0 0,0 64,6 Z" fill="${INK}" opacity="0.28"/>
      </g>`,

    jupiter: `
      <defs><clipPath id="sc-jup-clip"><circle cx="50" cy="50" r="42"/></clipPath></defs>
      <g clip-path="url(#sc-jup-clip)">
        <rect x="8" y="8" width="84" height="84" fill="${CREAM}"/>
        <rect x="8" y="8" width="84" height="11" fill="${MAROON}" opacity="0.75"/>
        <rect x="8" y="23" width="84" height="8" fill="${GOLD}"/>
        <rect x="8" y="35" width="84" height="10" fill="${PINK}"/>
        <rect x="8" y="49" width="84" height="6" fill="${ROSE}"/>
        <rect x="8" y="58" width="84" height="11" fill="${MAROON}"/>
        <rect x="8" y="73" width="84" height="7" fill="${GOLD}"/>
        <rect x="8" y="83" width="84" height="9" fill="${WINE}" opacity="0.75"/>
        <ellipse cx="61" cy="61.5" rx="11.5" ry="7.2" fill="${CREAM}"/>
        <ellipse cx="61" cy="61.5" rx="9.2" ry="5.4" fill="${PINK}"/>
        <ellipse cx="61" cy="61.5" rx="4.5" ry="2.4" fill="${MAROON}"/>
        <path d="M66,6 A44,44 0 0,1 66,94 L94,94 V6 Z" fill="${INK}" opacity="0.22"/>
      </g>`,

    sun: buildSun(),

    star: `
      <circle cx="50" cy="50" r="43.5" fill="${PINK}" opacity="0.22"/>
      <circle cx="50" cy="50" r="39" fill="${MAROON}"/>
      <circle cx="47" cy="47" r="34" fill="${PINK}"/>
      <ellipse cx="36" cy="36" rx="13" ry="10" transform="rotate(-24 36 36)" fill="${ROSE}" opacity="0.78"/>
      <ellipse cx="61" cy="39" rx="10" ry="8" transform="rotate(18 61 39)" fill="${GOLD}" opacity="0.65"/>
      <ellipse cx="44" cy="61" rx="12" ry="8.5" transform="rotate(12 44 61)" fill="${GOLD}" opacity="0.6"/>
      <ellipse cx="64" cy="60" rx="8" ry="6.5" fill="${ROSE}" opacity="0.65"/>
      <circle cx="38" cy="35" r="5" fill="${CREAM}" opacity="0.65"/>`,

    blackhole: `
      <g transform="rotate(-14 50 50)">
        <circle cx="50" cy="50" r="26" fill="${ROSE}" opacity="0.24"/>
        <circle cx="50" cy="50" r="22.5" fill="none" stroke="${GOLD}" stroke-width="4.5"/>
        <ellipse cx="50" cy="50" rx="44" ry="10.5" fill="${MAROON}"/>
        <ellipse cx="50" cy="50" rx="35" ry="7.5" fill="${PINK}"/>
        <circle cx="50" cy="50" r="18" fill="${INK}"/>
        <circle cx="50" cy="50" r="18.6" fill="none" stroke="${CREAM}" stroke-width="1.6"/>
        <path d="M6,50 A44,10.5 0 0,0 94,50 A36,7.2 0 0,1 14,50 Z" fill="${GOLD}"/>
        <path d="M13,50.5 A37,8.2 0 0,0 87,50.5" fill="none" stroke="${CREAM}" stroke-width="2.2" stroke-linecap="round"/>
      </g>`,

    galaxy: buildSpiralGalaxy(),

    cluster: buildGalaxyCluster(),

    universe: buildUniverse(),

    heart: `
      <defs><clipPath id="sc-heart-clip"><path d="${HEART_PATH}"/></clipPath></defs>
      <path d="${HEART_PATH}" fill="${heartColor}"/>
      <g clip-path="url(#sc-heart-clip)">
        <path d="M44,94 C76,72 98,50 98,24 L102,96 Z" fill="${MAROON}" opacity="0.28"/>
      </g>
      <path d="M16,29 C16,19.5 22,14.5 29.5,14.5" fill="none" stroke="${CREAM}" stroke-width="3.6" stroke-linecap="round" opacity="0.58"/>`,
  };
}
