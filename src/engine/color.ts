/** Colour helpers: canvas mixing + HSL tools for the Wish sequence's "living" backgrounds and derived text. */

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function mixRgb(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const k = Math.min(1, Math.max(0, t));
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",")})`;
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hueToRgb(p: number, q: number, t: number) {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

export function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.min(1, Math.max(0, s));
  const ll = Math.min(1, Math.max(0, l));
  if (ss === 0) {
    const v = Math.round(ll * 255);
    return rgbToHex(v, v, v);
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const hk = hh / 360;
  return rgbToHex(hueToRgb(p, q, hk + 1 / 3) * 255, hueToRgb(p, q, hk) * 255, hueToRgb(p, q, hk - 1 / 3) * 255);
}

export function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h.toFixed(1)}, ${(s * 100).toFixed(1)}%, ${(l * 100).toFixed(1)}%, ${a})`;
}

/**
 * Derives a text colour from a background: same hue family, shifted lightness
 * for contrast, and translucent. Emphasis words are more opaque.
 */
export function textFromBg(bg: string, emphasis = false, alpha = emphasis ? 0.92 : 0.68): string {
  const [h, s, l] = hexToHsl(bg);
  const light = l > 0.55;
  const tl = light ? Math.max(0.08, l - 0.55) : Math.min(0.96, l + 0.5);
  const ts = Math.max(0.06, Math.min(0.5, s * (light ? 0.6 : 0.45)));
  return hsl(h, ts, tl, alpha);
}

/** A drifting, multi-stop gradient for a "living" background. */
export function livingGradient(base: string, shift: { h: number; s: number; l: number }, drift: { x: number; y: number; angle: number }): string {
  const [h, s, l] = hexToHsl(base);
  const c = (dh: number, ds: number, dl: number) => hsl(h + dh + shift.h, s + ds + shift.s, l + dl + shift.l);
  const angle = 125 + drift.angle;
  const x = 40 + drift.x;
  const y = 35 + drift.y;
  return `radial-gradient(120% 90% at ${x.toFixed(1)}% ${y.toFixed(1)}%, ${c(6, 0.04, 0.07)}, transparent 60%), linear-gradient(${angle.toFixed(1)}deg, ${c(0, 0, 0)}, ${c(-8, 0.02, -0.05)} 55%, ${c(10, -0.01, 0.04)})`;
}

/** A tiny, tileable SVG noise texture used as fine grain. */
export function grainDataUri(opacity = 0.045): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${opacity}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
