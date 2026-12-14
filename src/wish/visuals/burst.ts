import gsap from "gsap";
import { CONFIG, WISH } from "../../config";
import { E, type TL } from "../context";
import type { Stack } from "../stack";
import { coreArt, ringArt, shardArt } from "./art";
import { artSprite, pin, seeded } from "./sprite";

const C = CONFIG.colors;
const COLORS = [C.gold, C.cream, C.liquidEdge, C.white, C.liquid];

/**
 * BURST — right before the word "banger".
 * A spark gathers and tightens for a tenth of a second (the anticipation),
 * then goes off on the beat: a thick wavefront that sharpens into a thin ring,
 * and shards and sparks thrown outward. The word comes out of its centre.
 * The whole thing sits BEHIND the text block, so it can never cover a word,
 * and it is over in about half a second.
 */
export function buildBurst(tl: TL, stack: Stack): void {
  const cfg = WISH.visuals.burst;
  const spot = stack.spot(cfg.word);
  if (!spot) return;

  const { local: L, fs } = spot;
  const R = Math.min(L.w * cfg.radius, fs * cfg.maxRadius); // final radius of the ring
  const root = pin(stack.el, L.x + L.w / 2, L.y + fs * WISH.type.capMid);
  stack.el.insertBefore(root, stack.el.firstChild); // first child = painted under every word

  const core = pin(root);
  artSprite(core, coreArt(), (fs * 0.95) / 100);
  const wave = pin(root);
  artSprite(wave, ringArt(C.liquidEdge, 9), (2 * R) / 100);
  const ring = pin(root);
  artSprite(ring, ringArt(C.cream, 3), (2 * R) / 100);

  const rand = seeded(7);
  const shards = Array.from({ length: cfg.shards }, (_, i) => {
    const kind = i % 3; // long shard · diamond · dot
    const angle = ((i + rand() * 0.7) / cfg.shards) * Math.PI * 2;
    const art = shardArt(kind, COLORS[i % COLORS.length]);
    const size = kind === 0 ? fs * (0.62 + rand() * 0.4) : kind === 1 ? fs * 0.3 : fs * 0.15;
    const node = pin(root);
    artSprite(node, art, size / art.box.h);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    gsap.set(node, { opacity: 0, x: cos * R * 0.15, y: sin * R * 0.15, rotation: (angle * 180) / Math.PI + 90, scale: 0.6 });
    const reach = R * (0.85 + rand() * 0.5); // debris outruns the ring
    return { node, x: cos * reach, y: sin * reach };
  });

  const tb = spot.time; // the bang, on the beat (the word is cued to it)
  const ta = tb - cfg.anticipate;
  const life = cfg.life;

  gsap.set(root, { autoAlpha: 0 });
  gsap.set(core, { scale: 0, rotation: -60 });
  gsap.set([wave, ring], { scale: 0.2, opacity: 0 });

  // anticipation: a spark gathers and tightens
  tl.set(root, { autoAlpha: 1 }, ta);
  tl.to(core, { scale: 0.5, rotation: 0, duration: cfg.anticipate * 0.6, ease: E.settle }, ta);
  tl.to(core, { scale: 0.3, duration: cfg.anticipate * 0.4, ease: E.soft }, ta + cfg.anticipate * 0.6);

  // the bang
  tl.to(core, { scale: 1.7, rotation: 40, duration: 0.16, ease: E.blast }, tb);
  tl.to(core, { opacity: 0, duration: 0.14, ease: "none" }, tb + 0.05);

  tl.set(wave, { opacity: 0.9 }, tb);
  tl.to(wave, { scale: 0.62, duration: life * 0.6, ease: E.blast }, tb);
  tl.to(wave, { opacity: 0, duration: life * 0.36, ease: E.fall }, tb + life * 0.12);

  tl.set(ring, { opacity: 0.85 }, tb + 0.03);
  tl.to(ring, { scale: 1, duration: life - 0.03, ease: E.blast }, tb + 0.03);
  tl.to(ring, { opacity: 0, duration: life * 0.55, ease: E.fall }, tb + life * 0.45);

  shards.forEach(({ node, x, y }) => {
    tl.set(node, { opacity: 1 }, tb);
    tl.to(node, { x, y, duration: life * 0.85, ease: E.blast }, tb);
    tl.to(node, { scale: 1, duration: 0.08, ease: "none" }, tb);
    tl.to(node, { opacity: 0, scale: 0.3, duration: life * 0.4, ease: E.fall }, tb + life * 0.6);
  });

  tl.set(root, { autoAlpha: 0 }, tb + life + 0.05);
}
