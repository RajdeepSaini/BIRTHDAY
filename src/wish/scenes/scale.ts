import gsap from "gsap";
import { CONFIG, WISH } from "../../config";
import { E, el, makeScreen, px, type TL, type WishCtx } from "../context";
import { enterScreen } from "../resets";
import { getScaleShapes, HEART_PATH } from "./scaleArt";

export { HEART_PATH };

const { ink: INK, wine: WINE, liquid: PINK, liquidEdge: ROSE, gold: GOLD } = CONFIG.colors;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

/**
 * Formats a true physical size ratio cleanly (e.g. 58,824 → "about 60,000x bigger",
 * 19.98 → "about 20x bigger", 10 → "about 10x bigger").
 */
export function formatRatio(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "";
  const exp = Math.floor(Math.log10(ratio));
  const pow = 10 ** exp;
  const mant = ratio / pow;
  const oneSig = Math.round(mant) * pow;
  const val =
    Math.abs(oneSig - ratio) / ratio < 0.045
      ? oneSig
      : ratio < 10
        ? Math.round(ratio * 10) / 10
        : Math.round(mant * 10) * (pow / 10);
  const formatted = val >= 100 ? Math.round(val).toLocaleString("en-US") : String(Math.round(val * 10) / 10);
  return `about ${formatted}x bigger`;
}

/**
 * SCENE 7 — True-Ratio Logarithmic Scale Comparison ("my love for you")
 *
 * Per step:
 *  1. The current item sits on white with its name and real size underneath.
 *  2. The camera zooms out smoothly on a continuous logarithmic scale (never a cut):
 *     the current item shrinks to its TRUE physical proportion (M_prev / M_next)
 *     and slides to the left, while the next, larger item arrives on the right.
 *  3. Both sit side by side for ~1s with a ratio caption ("about 60,000x bigger").
 *     Whenever the shrunk item falls below ~8px, it cross-fades into a crisp
 *     dot-and-ring marker with its label still readable underneath.
 *  4. Finale: "MY LOVE FOR YOU" (flat vector heart) arrives via the exact same
 *     zoom-out step, larger than the observable universe beside it, holds, then
 *     hands off to the teaser hook.
 */
export function buildScale(ctx: WishCtx): TL {
  const cfg = WISH.scale;
  const itemsCfg = cfg.items;
  const N = itemsCfg.length;
  const last = N - 1;
  const tl = gsap.timeline();

  let screen = ctx.shared.white; // seamless continuation from scene 6's empty white
  if (!screen) {
    screen = makeScreen(ctx, "white");
    enterScreen(ctx, tl, 0, screen, { kind: "fade" });
  }

  const { W, H } = ctx;
  const portrait = W < H;
  const basePx = portrait ? Math.min(W * 0.43, H * 0.27) : Math.min(280, H * 0.41, W * 0.25);
  const xSolo = W * 0.5;
  const xLeft = portrait ? W * 0.235 : W * 0.31;
  const xRight = portrait ? W * 0.685 : W * 0.65;
  const yCenter = portrait ? H * 0.45 : H * 0.46;
  const leftLabelMaxW = portrait ? W * 0.41 : W * 0.26;
  const rightLabelMaxW = portrait ? W * 0.5 : W * 0.34;
  const markerPx = 16; // fixed-size visual box for the tiny dot-and-ring marker
  const markerThreshold = cfg.markerBelowPx; // ~8px

  const logM = itemsCfg.map((it) => Math.log(it.meters));
  const ratios = itemsCfg.map((it, i) =>
    i === 0 ? "" : it.ratioLabel ?? formatRatio(it.meters / itemsCfg[i - 1].meters),
  );
  const shapes = getScaleShapes(cfg.heartColor);

  const world = el("div", "wish-world", screen.inner);
  gsap.set(world, { autoAlpha: 0 });
  tl.set(world, { autoAlpha: 1 }, 0);

  // Subtle receding logarithmic scale rings (1 ring per 10× order of magnitude during zooms)
  const ringsWrap = el("div", "wish-scale-rings", world);
  const maxRingR = Math.hypot(W, H) * 0.55;
  const ringEls = [0, 1, 2].map(() => {
    const rEl = el("div", "wish-scale-ring", ringsWrap);
    Object.assign(rEl.style, {
      left: px(-maxRingR),
      top: px(-maxRingR),
      width: px(maxRingR * 2),
      height: px(maxRingR * 2),
    });
    return rEl;
  });

  // Subtle horizontal comparison sightline shown during holds between left & right items
  const bridge = el("div", "wish-scale-bridge", world);
  const bridgeX1 = xLeft + 14;
  const bridgeX2 = xRight - basePx * 0.54;
  if (bridgeX2 > bridgeX1 + 16) {
    Object.assign(bridge.style, {
      left: px(bridgeX1),
      top: px(yCenter),
      width: px(bridgeX2 - bridgeX1),
    });
  } else {
    bridge.style.display = "none";
  }

  // Ratio caption ("about 60,000x bigger") above the side-by-side pair
  const ratioY = Math.max(28, yCenter - basePx * 0.5 - (portrait ? 48 : 44));
  const ratioBox = el("div", "wish-scale-ratio", world);
  Object.assign(ratioBox.style, { left: px(W * 0.5), top: px(ratioY) });
  const ratioStepEl = el("span", "wish-scale-step", ratioBox);
  const ratioTextEl = el("span", "wish-scale-ratio-text", ratioBox);

  // Build DOM nodes for each of the 19 items
  const nodes = itemsCfg.map((it, i) => {
    const isHeart = it.id === "heart" || i === last;

    const art = el("div", "wish-item", world);
    Object.assign(art.style, {
      width: px(basePx),
      height: px(basePx),
      left: px(-basePx / 2),
      top: px(-basePx / 2),
      transformOrigin: "50% 50%",
    });
    art.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${shapes[it.id] ?? shapes.universe}</svg>`;

    // Tiny marker (<8px): small dot with a thin ring, never scaled down to sub-pixel
    const marker = el("div", "wish-scale-marker", world);
    Object.assign(marker.style, {
      width: px(markerPx),
      height: px(markerPx),
      left: px(-markerPx / 2),
      top: px(-markerPx / 2),
    });
    marker.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="${WINE}" stroke-width="1.15" opacity="0.55"/><circle cx="8" cy="8" r="2.3" fill="${PINK}"/></svg>`;

    const label = el("div", `wish-scale-label${isHeart ? " is-heart" : ""}`, world);
    label.style.maxWidth = px(rightLabelMaxW);
    const nameEl = el("div", "wish-scale-name", label, it.label);
    if (isHeart) nameEl.style.color = cfg.heartColor;
    const sizeEl = el("div", "wish-scale-size", label);
    // Render ASCII exponents like "10^-15" as crisp native <sup> tags so no font lacks glyphs
    sizeEl.innerHTML = it.sizeLabel.replace(/\^(-?\d+)/g, '<sup class="wish-sup">$1</sup>');

    art.style.opacity = "0";
    marker.style.opacity = "0";
    label.style.opacity = "0";

    return { art, marker, label, nameEl, sizeEl, isHeart, active: false };
  });

  const st = { step: 0, show: 0, holdVis: 0, zoomVel: 0, heartPulse: 1 };
  let activeRatioIdx = -1;

  const render = () => {
    const z = st.step;
    const k = Math.min(Math.max(0, Math.floor(z)), Math.max(0, last - 1));
    const u = z - k;
    // Continuous camera log-scale in ln(meters)
    const camLog = logM[k] + (logM[Math.min(last, k + 1)] - logM[k]) * u;

    // Update subtle receding decade rings during zoom motion
    const ringVis = st.zoomVel * 0.85;
    if (ringVis > 0.01) {
      ringsWrap.style.opacity = ringVis.toFixed(3);
      const dec = camLog / Math.LN10;
      const frac = dec - Math.floor(dec);
      const focalX = xLeft + (xRight - xLeft) * 0.25;
      ringEls.forEach((rEl, idx) => {
        const phase = (frac + idx) / 3; // 0..1 outward-to-inward
        const sc = Math.max(0.03, Math.pow(0.06, phase));
        const op = Math.sin(phase * Math.PI);
        rEl.style.opacity = op.toFixed(3);
        rEl.style.transform = `translate3d(${focalX.toFixed(1)}px,${yCenter.toFixed(1)}px,0) scale(${sc.toFixed(4)})`;
      });
    } else {
      ringsWrap.style.opacity = "0";
    }

    // Update ratio caption & subtle sightline bridge during side-by-side holds (step >= 1)
    const nearestStep = Math.round(z);
    const rVis = nearestStep >= 1 ? st.holdVis : 0;
    if (rVis > 0.005 && nearestStep >= 1 && nearestStep <= last) {
      if (activeRatioIdx !== nearestStep) {
        activeRatioIdx = nearestStep;
        ratioStepEl.textContent = `${String(nearestStep + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`;
        ratioTextEl.textContent = ratios[nearestStep];
        ratioTextEl.style.color = nearestStep === last ? cfg.heartColor : INK;
        void GOLD;
        void ROSE;
      }
      ratioBox.style.opacity = rVis.toFixed(3);
      ratioBox.style.transform = `translate3d(-50%,${((1 - rVis) * 6).toFixed(1)}px,0)`;
      bridge.style.opacity = (rVis * 0.45).toFixed(3);
    } else {
      ratioBox.style.opacity = "0";
      bridge.style.opacity = "0";
    }

    // Update items
    for (let i = 0; i < N; i++) {
      const node = nodes[i];
      const dd = z - i; // <0 incoming · 0 current · (0..1) shrinking left · 1 left reference · >1 exiting

      if (dd <= -0.999 || dd >= 1.55) {
        if (node.active) {
          node.active = false;
          node.art.style.opacity = "0";
          node.marker.style.opacity = "0";
          node.label.style.opacity = "0";
        }
        continue;
      }

      const trueScale = Math.exp(logM[i] - camLog);
      // Avoid rasterizing huge offscreen scales before an incoming item shrinks into frame
      if (dd < 0 && trueScale > 5.2) {
        if (node.active) {
          node.active = false;
          node.art.style.opacity = "0";
          node.marker.style.opacity = "0";
          node.label.style.opacity = "0";
        }
        continue;
      }

      let op = 1;
      if (i === 0 && z < 0.001) {
        op = st.show;
      } else if (dd < 0) {
        const uIn = 1 + dd; // 0 → 1
        op = smooth((5.2 - trueScale) / 2.8) * smooth(uIn / 0.2);
      } else if (dd > 1) {
        op = 1 - smooth((dd - 1) / 0.45);
      }
      if (i === 0) op *= st.show;

      if (op <= 0.003) {
        if (node.active) {
          node.active = false;
          node.art.style.opacity = "0";
          node.marker.style.opacity = "0";
          node.label.style.opacity = "0";
        }
        continue;
      }
      node.active = true;

      const entryScale = i === 0 && dd <= 0 ? 0.72 + 0.28 * st.show : 1;
      const heartMul = node.isHeart ? st.heartPulse : 1;
      const effScale = trueScale * entryScale * heartMul;
      const pxDiam = basePx * effScale;

      // X position: solo center (item 0) or right slot → left slot → gentle exit left.
      // Incoming items offset by their extra radius so they glide in from the right without covering the shrinking item.
      let x = xRight;
      if (dd < 0) {
        const uIn = 1 + dd;
        x = xRight + (1 - smooth(uIn)) * W * 0.2 + Math.max(0, effScale - 1) * basePx * 0.48;
      } else if (dd <= 1) {
        const startX = i === 0 ? xSolo : xRight;
        x = startX + (xLeft - startX) * dd;
      } else {
        x = xLeft - (dd - 1) * W * 0.18;
      }
      const y = yCenter;

      // Cross-fade illustration into the crisp dot+ring marker when below ~8px
      const hi = markerThreshold * 1.25; // 10px
      const lo = markerThreshold * 0.7; // 5.6px
      const markerMix = dd > 0 ? smooth((hi - pxDiam) / (hi - lo)) : 0;
      const artOp = op * (1 - markerMix);
      const markerOp = op * markerMix;

      if (artOp > 0.003) {
        node.art.style.opacity = artOp.toFixed(3);
        node.art.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${effScale.toFixed(5)})`;
      } else {
        node.art.style.opacity = "0";
      }

      if (markerOp > 0.003) {
        node.marker.style.opacity = markerOp.toFixed(3);
        node.marker.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      } else {
        node.marker.style.opacity = "0";
      }

      // Label stays readable underneath both full items and tiny <8px markers
      const clampedDiam = Math.min(basePx * 1.15, Math.max(pxDiam, markerPx + 4));
      const labelY = y + clampedDiam * 0.5 + (portrait ? 12 : 14);
      const leftMix = clamp01(dd);
      const labelScale = 1 - 0.12 * leftMix;
      const maxW = rightLabelMaxW + (leftLabelMaxW - rightLabelMaxW) * leftMix;
      node.label.style.maxWidth = px(maxW);
      const labelIn = dd < 0 ? smooth((1 + dd - 0.35) / 0.5) : 1;
      node.label.style.opacity = (op * labelIn).toFixed(3);
      node.label.style.transform = `translate3d(${x.toFixed(1)}px,${labelY.toFixed(1)}px,0) translateX(-50%) scale(${labelScale.toFixed(3)})`;
    }
  };
  render();

  // Step 0: Proton appears on white with its name and real size underneath
  tl.to(st, { show: 1, duration: 0.45, ease: E.enter, onUpdate: render }, 0);

  let t = cfg.introHold;
  const totalSteps = last; // 18 zoom steps (0→1 ... 17→18)

  for (let s = 0; s < totalSteps; s++) {
    const zDur = cfg.zoomDuration;
    const isFinal = s === totalSteps - 1;
    const hDur = isFinal ? cfg.finalHold : cfg.holdDuration;

    // Soft zoom whoosh + arrival tick per step
    tl.call(() => ctx.bed.zoomStep(s, totalSteps, zDur), undefined, t);

    // Hide previous ratio caption as the zoom begins, reveal new caption as it settles
    if (s > 0) {
      tl.to(st, { holdVis: 0, duration: Math.min(0.22, zDur * 0.22), ease: E.out, onUpdate: render }, t);
    }
    tl.to(st, { zoomVel: 1, duration: zDur * 0.35, ease: E.soft, onUpdate: render }, t);
    tl.to(st, { zoomVel: 0, duration: zDur * 0.4, ease: E.soft, onUpdate: render }, t + zDur * 0.6);

    // Continuous logarithmic zoom-out from item s to item s + 1
    tl.to(st, { step: s + 1, duration: zDur, ease: E.move, onUpdate: render }, t);

    // Ratio caption fades in smoothly as the two items settle side by side
    tl.to(st, { holdVis: 1, duration: 0.26, ease: E.settle, onUpdate: render }, t + zDur - 0.16);

    if (isFinal) {
      // Warm chord + subtle heartbeat pulse when "MY LOVE FOR YOU" lands beside the universe
      tl.call(() => ctx.bed.hit(), undefined, t + zDur * 0.92);
      tl.to(
        st,
        { heartPulse: 1.055, duration: 0.15, ease: E.settle, yoyo: true, repeat: 1, onUpdate: render },
        t + zDur + 0.28,
      );
    }

    t += zDur + hDur;
  }

  tl.to({}, { duration: 0.01 }, t - 0.01);
  tl.addLabel("handoff", t);
  return tl;
}
