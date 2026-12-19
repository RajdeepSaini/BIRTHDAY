import gsap from "gsap";
import { WISH } from "../../config";
import { E, el, makeScreen, type TL, type WishCtx } from "../context";
import { enterScreen } from "../resets";
import { buildStack } from "../stack";

/**
 * SCENE 1 — "Once again, / HAPPY / BIRTHDAY !!!"
 * Left-aligned editorial block. The !!! arrive one at a time (each bigger,
 * bolder, less transparent), the third pulses the whole cluster, then the
 * cluster shrinks, turns 90° counter-clockwise and docks on the left edge as a
 * dim ghost while scene 2 builds on the right.
 */
export function buildOnceAgain(ctx: WishCtx): TL {
  const cfg = WISH.onceAgain;
  const beat = ctx.beat;
  const tl = gsap.timeline();

  const screen = makeScreen(ctx, cfg.theme);
  const d = enterScreen(ctx, tl, 0, screen, { kind: "fade" });
  const w = ctx.W * cfg.box.w;
  const h = ctx.H * cfg.box.h;
  const box = { x: ctx.pad, y: ctx.pad * 1.2, w, h };
  const stack = buildStack(tl, d * 0.5, screen.inner, cfg.text, box, {
    emphasis: cfg.emphasis,
    lines: cfg.lines,
  });

  // Split the trailing marks off "Birthday!!!" so each can arrive alone.
  const bday = stack.words.find((w) => w.textContent?.startsWith("Birthday"));
  const marks: HTMLSpanElement[] = [];
  if (bday) {
    const parts = /^(.*?)(!+)$/.exec(bday.textContent ?? "");
    if (parts) {
      bday.textContent = parts[1];
      for (const ch of parts[2]) marks.push(el("span", "wish-mark", bday, ch));
    }
  }

  const gap = cfg.markGap * beat;
  const lastMark = Math.max(0, marks.length - 1);
  const half = beat / 2;
  const hit = Math.ceil((stack.timeOf("Birthday") + 0.45 + lastMark * gap) / half - 1e-4) * half;
  const first = hit - lastMark * gap;
  marks.forEach((mk, i) => {
    const c = cfg.marks[Math.min(i, cfg.marks.length - 1)];
    mk.style.color = "var(--wish-fg-em)";
    mk.style.fontWeight = String(600 + i * 150);
    // give each scaled mark breathing room from "BIRTHDAY" and from the previous mark
    mk.style.marginLeft = `${(i === 0 ? cfg.markFirstEm : cfg.markGapEm * (1 + i * 0.2)).toFixed(3)}em`;
    const t = first + i * gap;
    tl.fromTo(mk, { opacity: 0 }, { opacity: c.opacity, duration: 0.1, ease: "none" }, t);
    tl.fromTo(
      mk,
      { scale: c.scale * (1.6 + i * 0.45), yPercent: -6 },
      { scale: c.scale, yPercent: 0, duration: 0.4 + i * 0.06, ease: E.hit },
      t,
    );
  });

  // The third mark hits hardest: a small pulse through the whole cluster.
  tl.to(stack.el, { scale: 1.045, duration: 0.12, ease: E.settle, yoyo: true, repeat: 1 }, hit + 0.05);

  // Dock: in landscape, shrink and rotate 90° onto the left edge as a dim ghost.
  // In tall portrait viewports, dock horizontally along the top edge so scene 2 keeps full screen width.
  const tDock = hit + cfg.holdBeats * beat;
  const dd = cfg.dockBeats * beat;
  const edge = ctx.pad * 0.5;
  const portrait = ctx.H > ctx.W * 1.15;
  let ghostBottom = edge;
  let ghostRight = edge;

  tl.set(stack.el, { transformOrigin: "50% 50%" }, tDock);
  if (portrait) {
    const s = Math.min(cfg.dockScale, (0.86 * ctx.W) / stack.w, (0.22 * ctx.H) / stack.h);
    const ghostW = stack.w * s;
    const ghostH = stack.h * s;
    tl.to(
      stack.el,
      { x: ctx.pad + ghostW / 2 - stack.cx, y: edge + ghostH / 2 - stack.cy, rotation: 0, scale: s, duration: dd, ease: E.move },
      tDock,
    );
    ghostBottom = edge + ghostH;
  } else {
    const s = Math.min(cfg.dockScale, (cfg.dockMaxWidth * ctx.W) / stack.h, (0.88 * ctx.H) / stack.w);
    const ghostW = stack.h * s; // after -90° the cluster's height lies along x
    tl.to(
      stack.el,
      { x: edge + ghostW / 2 - stack.cx, y: ctx.H / 2 - stack.cy, rotation: -90, scale: s, duration: dd, ease: E.move },
      tDock,
    );
    ghostRight = edge + ghostW;
  }
  tl.to(stack.el, { opacity: cfg.ghostOpacity, duration: dd, ease: E.soft }, tDock);

  ctx.shared.dockBox = portrait
    ? {
        x: ctx.pad,
        y: ghostBottom + ctx.pad * 0.7,
        w: ctx.W - ctx.pad * 2,
        h: Math.max(120, ctx.H - (ghostBottom + ctx.pad * 0.7) - ctx.pad * 1.8),
      }
    : {
        x: ghostRight + ctx.pad * 0.8,
        y: ctx.pad * 1.4,
        w: ctx.W - (ghostRight + ctx.pad * 0.8) - ctx.pad,
        h: ctx.H - ctx.pad * 2.8,
      };

  tl.addLabel("handoff", tDock + dd * 0.55);
  return tl;
}
