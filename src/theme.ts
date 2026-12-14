import { CONFIG } from "./config";

/** Mirrors the config colours + fonts into CSS custom properties. */
export function applyTheme() {
  const s = document.documentElement.style;
  const c = CONFIG.colors;
  s.setProperty("--c-ink", c.ink);
  s.setProperty("--c-liquid", c.liquid);
  s.setProperty("--c-wine", c.wine);
  s.setProperty("--c-maroon", c.maroon);
  s.setProperty("--c-cream", c.cream);
  s.setProperty("--c-gold", c.gold);
  s.setProperty("--font-heavy", CONFIG.fonts.heavy.family);
  s.setProperty("--font-mono", CONFIG.fonts.mono.family);
  s.setProperty("--font-final", CONFIG.fonts[CONFIG.finalFont].family);
  document.documentElement.style.backgroundColor = c.ink;
}
