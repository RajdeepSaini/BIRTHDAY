import gsap from "gsap";
import { CONFIG, WISH } from "../../config";
import { E, el, makeScreen, px, type TL, type WishCtx } from "../context";
import { enterScreen } from "../resets";
import { measure } from "../stack";
import { pin } from "../visuals/sprite";

const HEAVY = CONFIG.fonts.heavy.family;
const GAP = 0.22; // word gap in em

const MINI_HEART =
  "M0,9 C-7.5,3.2 -11,-1.8 -11,-6.2 C-11,-9.8 -8.2,-12 -5.4,-12 C-2.8,-12 -0.9,-10.6 0,-8 C0.9,-10.6 2.8,-12 5.4,-12 C8.2,-12 11,-9.8 11,-6.2 C11,-1.8 7.5,3.2 0,9 Z";
const SPARK_STAR = "M0,-12 Q0,0 12,0 Q0,0 0,12 Q0,0 -12,0 Q0,0 0,-12 Z";

function svgNode(host: HTMLElement, size: number, view: string, body: string): HTMLDivElement {
  const wrap = el("div", "wish-art", host);
  Object.assign(wrap.style, {
    left: px(-size / 2),
    top: px(-size / 2),
    width: px(size),
    height: px(size),
  });
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="100%" height="100%" overflow="visible">${body}</svg>`;
  return wrap;
}

/**
 * SCENE 6 — "I LOVE YOU SO" + an accelerating stream of O's
 * White grows from the centre. One word per beat; "LOVE" lands in rich rose-pink
 * with flat-vector ripple rings, tiny floating vector hearts and gold sparks.
 * Then O's are added behind "SO" while the line slides left; they keep coming
 * for `oBeats`, always faster, until they smear into streaks and vanish.
 * Ends on a beat of silence over empty white, which scene 7 starts from.
 */
export function buildLoveYouSo(ctx: WishCtx): TL {
  const cfg = WISH.loveYouSo;
  const beat = ctx.beat;
  const tl = gsap.timeline();

  const screen = makeScreen(ctx, cfg.theme);
  const d = enterScreen(ctx, tl, 0, screen, cfg.reset);
  ctx.shared.white = screen;

  // one line, sized to the screen width
  const n = cfg.words.length;
  const ws = measure(screen.inner, [...cfg.words, cfg.letter].map((text) => ({ text, family: HEAVY })));
  const nat = ws.slice(0, n).reduce((a, w) => a + w, 0) + GAP * 100 * (n - 1);
  const font = Math.min(ctx.H * 0.24, ((ctx.W * 0.88) / nat) * 100);
  const lineW = (nat * font) / 100;
  const oW = (ws[n] * font) / 100;
  const type = { top: px(ctx.H / 2 - font / 2), fontSize: px(font), lineHeight: px(font), fontFamily: HEAVY };

  const line = el("div", "wish-line", screen.inner);
  Object.assign(line.style, type);

  // Effects layer inside `line` (sits behind the words and slides left with "LOVE")
  const fxBack = el("div", "", line);
  let x = 0;
  let loveCenter = { x: 0, w: 0, idx: -1 };
  const wordEls = cfg.words.map((text, i) => {
    const w = el("span", "wish-word", line, text);
    const wPx = (ws[i] * font) / 100;
    w.style.left = px(x);
    w.style.fontSize = px(font);
    w.style.lineHeight = px(font);
    w.style.color = text === "LOVE" ? cfg.loveColor : "var(--wish-fg-em)";
    if (text === "LOVE") loveCenter = { x: x + wPx / 2, w: wPx, idx: i };
    x += wPx + GAP * font;
    return w;
  });

  // words land on the beat; the first one is pinned to a bar line, so the riser spans two full bars
  tl.addLabel("bar", d);
  wordEls.forEach((w, i) => {
    const t = d + i * cfg.wordBeats * beat;
    tl.fromTo(w, { opacity: 0 }, { opacity: 1, duration: 0.08, ease: "none" }, t);
    tl.fromTo(w, { scale: 1.5 }, { scale: 1, duration: 0.42, ease: E.hit }, t);
  });

  // Flat-vector bloom around "LOVE" when it lands
  if (loveCenter.idx >= 0) {
    const tLove = d + loveCenter.idx * cfg.wordBeats * beat;
    const lw = loveCenter.w;
    const root = pin(fxBack, loveCenter.x, font * 0.44);

    // 1. Soft rose radial glow behind "LOVE"
    const halo = pin(root);
    svgNode(
      halo,
      lw * 1.9,
      "-50 -50 100 100",
      `<defs><radialGradient id="wish-love-halo"><stop offset="0%" stop-color="${cfg.loveSoft}" stop-opacity="0.34"/><stop offset="65%" stop-color="${cfg.loveSoft}" stop-opacity="0.1"/><stop offset="100%" stop-color="${cfg.loveSoft}" stop-opacity="0"/></radialGradient></defs><ellipse rx="50" ry="36" fill="url(#wish-love-halo)"/>`,
    );
    gsap.set(halo, { scale: 0.2, opacity: 0 });
    tl.to(halo, { scale: 1, opacity: 1, duration: 0.5, ease: E.settle }, tLove);
    tl.to(halo, { scale: 1.12, duration: beat, ease: E.soft, yoyo: true, repeat: 3 }, tLove + 0.5);

    // 2. Crisp expanding rose & gold ripple rings
    const ring1 = pin(root);
    svgNode(
      ring1,
      lw * 1.55,
      "-60 -42 120 84",
      `<ellipse rx="54" ry="36" fill="none" stroke="${cfg.loveColor}" stroke-width="2.4"/>`,
    );
    const ring2 = pin(root);
    svgNode(
      ring2,
      lw * 1.35,
      "-60 -42 120 84",
      `<ellipse rx="52" ry="34" fill="none" stroke="${cfg.loveAccent}" stroke-width="1.8"/>`,
    );
    gsap.set([ring1, ring2], { scale: 0.35, opacity: 0 });
    tl.set(ring1, { opacity: 0.75 }, tLove);
    tl.to(ring1, { scale: 1.35, duration: 0.58, ease: E.blast }, tLove);
    tl.to(ring1, { opacity: 0, duration: 0.38, ease: E.fall }, tLove + 0.18);
    tl.set(ring2, { opacity: 0.7 }, tLove + 0.06);
    tl.to(ring2, { scale: 1.22, duration: 0.55, ease: E.blast }, tLove + 0.06);
    tl.to(ring2, { opacity: 0, duration: 0.36, ease: E.fall }, tLove + 0.22);

    // 3. Floating miniature flat-vector hearts + 4-point gold/rose sparks around "LOVE"
    const accents: { dx: number; dy: number; kind: "heart" | "spark"; scale: number; rot: number; color: string }[] = [
      { dx: -0.56, dy: -0.66, kind: "heart", scale: 1.0, rot: -18, color: cfg.loveColor },
      { dx: 0.54, dy: -0.7, kind: "heart", scale: 0.86, rot: 16, color: cfg.loveSoft },
      { dx: -0.42, dy: 0.68, kind: "heart", scale: 0.74, rot: -12, color: cfg.loveSoft },
      { dx: 0.48, dy: 0.64, kind: "heart", scale: 0.92, rot: 14, color: cfg.loveColor },
      { dx: -0.1, dy: -0.82, kind: "spark", scale: 0.95, rot: 0, color: cfg.loveAccent },
      { dx: 0.66, dy: -0.12, kind: "spark", scale: 0.85, rot: 22, color: cfg.loveAccent },
      { dx: -0.66, dy: 0.06, kind: "spark", scale: 0.8, rot: -15, color: cfg.loveColor },
      { dx: 0.12, dy: 0.8, kind: "spark", scale: 0.78, rot: 12, color: cfg.loveAccent },
    ];
    const baseUnit = Math.max(14, font * 0.24);
    accents.forEach((a, idx) => {
      const p = pin(root);
      const sz = baseUnit * a.scale;
      svgNode(
        p,
        sz,
        "-12 -12 24 24",
        `<path d="${a.kind === "heart" ? MINI_HEART : SPARK_STAR}" fill="${a.color}"/>`,
      );
      const tx = a.dx * lw;
      const ty = a.dy * font;
      const t0 = tLove + 0.02 + idx * 0.022;
      gsap.set(p, { x: tx * 0.25, y: ty * 0.25, scale: 0, rotation: a.rot - 22, opacity: 0 });
      tl.to(p, { opacity: 1, duration: 0.08, ease: "none" }, t0);
      tl.to(p, { x: tx, y: ty, scale: 1, rotation: a.rot, duration: 0.48, ease: E.hit }, t0);
      // subtle living drift / twinkle while the rest of the line plays
      if (a.kind === "heart") {
        tl.to(
          p,
          { y: ty - font * 0.07, rotation: a.rot + (a.rot > 0 ? 7 : -7), duration: 0.9, ease: E.soft, yoyo: true, repeat: 3 },
          t0 + 0.48,
        );
      } else {
        tl.to(p, { scale: 0.55, rotation: a.rot + 45, duration: 0.55, ease: E.soft, yoyo: true, repeat: 4 }, t0 + 0.48);
      }
    });

    // 4. Warm secondary heartbeat pulse on "LOVE" itself one beat later
    const loveEl = wordEls[loveCenter.idx];
    tl.to(loveEl, { scale: 1.08, duration: 0.12, ease: E.settle, yoyo: true, repeat: 1 }, tLove + beat);
  }

  // the O stream
  const startTail = (ctx.W + lineW) / 2; // right end of the centred line
  const endTail = Math.min(startTail, ctx.W * cfg.tailAt);
  const M = Math.ceil(startTail / oW) + 3;
  const pool = el("div", "wish-pool", screen.inner);
  const os = Array.from({ length: M }, () => {
    const o = el("span", "wish-o", pool, cfg.letter);
    Object.assign(o.style, type);
    o.style.color = "var(--wish-fg-em)";
    return o;
  });

  const tO = d + n * cfg.wordBeats * beat;
  const dur = cfg.oBeats * beat;
  const st = { u: 0, tail: startTail };

  const render = () => {
    const u = st.u;
    const p = cfg.count * (cfg.linear * u + (1 - cfg.linear) * u * u * u); // O's emitted so far
    const speed = (cfg.count * (cfg.linear + 3 * (1 - cfg.linear) * u * u)) / dur; // O's per second
    const k = Math.min(1, speed / 60); // 0 = crisp, 1 = fully smeared
    const sx = 1 + k * k * cfg.blurStretch;
    const alpha = 1 / (1 + k * 2.2);

    line.style.transform = `translate3d(${(st.tail - lineW - p * oW).toFixed(1)}px,0,0)`;

    const newest = Math.floor(p) - 1;
    for (let j = 0; j < M; j++) {
      const o = os[j];
      const idx = newest - ((((newest - j) % M) + M) % M); // latest O that lives in this slot
      if (idx < 0) {
        if (o.style.opacity !== "0") o.style.opacity = "0";
        continue;
      }
      const pop = k < 0.25 ? Math.max(0, 1 - (p - idx - 1) * 2.5) : 0; // entry overshoot while slow
      const sc = 1 + 0.35 * pop;
      o.style.opacity = ((1 - 0.6 * pop) * alpha).toFixed(3);
      o.style.transform = `translate3d(${(st.tail - (p - idx) * oW).toFixed(1)}px,0,0) scale(${(sx * sc).toFixed(3)},${sc.toFixed(3)})`;
    }
    const fade = Math.max(0, 1 - Math.max(0, u - 0.84) / 0.16);
    pool.style.opacity = (fade * fade).toFixed(3); // vanish completely by the end
  };
  render();

  tl.to(st, { u: 1, duration: dur, ease: "none", onUpdate: render }, tO);
  tl.to(st, { tail: endTail, duration: Math.min(dur, beat * 2), ease: E.soft }, tO);
  tl.call(() => ctx.bed.riser(dur), undefined, tO);

  // riser cuts dead: a full beat of silence on empty white
  const tEnd = tO + dur;
  tl.set([pool, line], { autoAlpha: 0 }, tEnd);
  tl.call(() => ctx.bed.silence(cfg.silenceBeats * beat), undefined, tEnd);

  const handoff = tEnd + cfg.silenceBeats * beat;
  tl.to({}, { duration: 0.01 }, handoff - 0.01); // keeps the silence cue from being the timeline's last event, so skipping past never fires it
  tl.addLabel("handoff", handoff);
  return tl;
}
