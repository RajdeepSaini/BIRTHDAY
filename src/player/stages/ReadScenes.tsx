import { Fragment, useLayoutEffect, useRef, type CSSProperties } from "react";
import gsap from "gsap";
import type { ReadBeat, SongModule } from "../contract";
import { publicMedia } from "../../utils/publicMedia";

interface Props {
  beat: ReadBeat;
  song: SongModule;
  reduced: boolean;
}

type TokenKind = "plain" | "gold" | "heavy" | "whisper";
interface TextToken {
  text: string;
  kind: TokenKind;
}

/**
 * Splits markup tokens:
 *  - `*...*` accented glow
 *  - `^...^` heavy display punch
 *  - `~...~` muted quiet aside
 */
function parseRichText(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  const re = /(\*[^*]+\*|\^[^^]+\^|~[^~]+~)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) tokens.push({ text: text.slice(last, m.index), kind: "plain" });
    const raw = m[0];
    const ch = raw[0];
    const inner = raw.slice(1, -1);
    const kind: TokenKind = ch === "*" ? "gold" : ch === "^" ? "heavy" : "whisper";
    tokens.push({ text: inner, kind });
    last = re.lastIndex;
  }
  if (last < text.length) tokens.push({ text: text.slice(last), kind: "plain" });
  return tokens;
}

function renderRichWords(text: string, reduced: boolean, startOffset = 0, extraClass = "") {
  const runs = parseRichText(text);
  let idx = 0;
  return runs.map((run, ri) => (
    <Fragment key={ri}>
      {run.text.split(/(\s+)/).map((part, wi) => {
        if (!part.trim()) return part;
        const n = idx++;
        const delay = reduced ? 0 : Math.min(1.6, startOffset + n * 0.055);
        const cls =
          `read-word` +
          (run.kind === "gold" ? " is-gold" : "") +
          (run.kind === "heavy" ? " is-heavy" : "") +
          (run.kind === "whisper" ? " is-whisper" : "") +
          (extraClass ? ` ${extraClass}` : "") +
          (reduced ? " no-anim" : "");
        return (
          <span key={`${ri}-${wi}`} className={cls} style={{ animationDelay: `${delay}s` }}>
            {part}
          </span>
        );
      })}
    </Fragment>
  ));
}

function sceneVars(song: SongModule): CSSProperties {
  return {
    "--song-glow": song.meta.palette.glow,
    "--song-accent": song.meta.palette.accent,
    "--song-bg": song.meta.palette.bg,
  } as CSSProperties;
}

export function ReadBeatView({ beat, song, reduced }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scene = beat.scene;

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || !scene) return;
    const ctx = gsap.context(() => {
      if (scene === "irly-intro") {
        const rings = el.querySelectorAll(".rk-ripple-ring");
        if (reduced) {
          gsap.set(rings, { opacity: 0.35, scale: 1 });
          return;
        }
        gsap.fromTo(
          rings,
          { scale: 0.45, opacity: 0 },
          { scale: 1.25, opacity: 0.38, duration: 1.6, stagger: 0.35, ease: "power2.out" },
        );
        gsap.to(rings, { scale: 1.45, opacity: 0.14, duration: 3.2, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 1.4 });
      } else if (scene === "irly-really") {
        const items = el.querySelectorAll(".rk-really-word");
        const likeWord = el.querySelector(".rk-like-word");
        const tailWord = el.querySelector(".rk-you-stretch");
        const sub = el.querySelector(".rk-subline");
        if (reduced) {
          gsap.set([items, likeWord, tailWord, sub], { opacity: 1, scale: 1, y: 0, scaleX: 1 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(
          items,
          { opacity: 0, y: 20, scale: 0.7 },
          { opacity: 1, y: 0, scale: 1, duration: 0.32, stagger: 0.12, ease: "back.out(2.2)" },
          0.25,
        );
        if (likeWord) {
          tl.fromTo(likeWord, { opacity: 0, y: 22, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(2.4)" }, "+=0.05");
        }
        if (tailWord) {
          tl.fromTo(
            tailWord,
            { opacity: 0, scaleX: 0.65, y: 12 },
            { opacity: 1, scaleX: 1.08, y: 0, duration: 0.48, ease: "elastic.out(1, 0.55)" },
            "-=0.1",
          ).to(tailWord, { scaleX: 1, duration: 0.35, ease: "sine.out" });
        }
        if (sub) {
          tl.fromTo(sub, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, "+=0.25");
        }
      } else if (scene === "irly-spotify") {
        const bars = el.querySelectorAll(".rk-eq-bar");
        const beacon = el.querySelector(".rk-spotify-beacon");
        const playhead = el.querySelector(".rk-playhead-fill");
        const secondHalf = el.querySelector(".rk-spotify-second");
        if (reduced) {
          gsap.set([bars, beacon, playhead, secondHalf], { opacity: 1, scaleY: 0.6, scale: 1, scaleX: 0.7 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(playhead, { scaleX: 0 }, { scaleX: 1, duration: 4.5, ease: "none" }, 0.2);
        bars.forEach((b, i) => {
          tl.to(
            b,
            {
              scaleY: 0.25 + ((i * 37) % 75) / 100,
              duration: 0.22 + (i % 3) * 0.08,
              repeat: 7,
              yoyo: true,
              ease: "sine.inOut",
            },
            0.15 + i * 0.03,
          );
        });
        tl.fromTo(secondHalf, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 2.1);
        tl.to(bars, { scaleY: 0.14, opacity: 0.35, duration: 0.65, ease: "power2.out" }, 2.4);
        tl.fromTo(beacon, { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: "back.out(2)" }, 2.55);
      } else if (scene === "mbou-changed") {
        const orbs = el.querySelectorAll(".rk-facet-ring");
        const pills = el.querySelectorAll(".rk-facet-tag");
        if (reduced) {
          gsap.set([orbs, pills], { opacity: 1, x: 0, y: 0, scale: 1 });
          return;
        }
        gsap.fromTo(
          orbs,
          { scale: 0.6, opacity: 0 },
          { scale: 1, opacity: 0.55, duration: 1.0, stagger: 0.22, ease: "power3.out" },
        );
        gsap.fromTo(
          pills,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.45, stagger: 0.48, delay: 0.9, ease: "power2.out" },
        );
      } else if (scene === "mbou-impact") {
        const waves = el.querySelectorAll(".rk-impact-wave");
        if (reduced) {
          gsap.set(waves, { opacity: 0.35, scale: 1 });
          return;
        }
        gsap.fromTo(
          waves,
          { scale: 0.18, opacity: 0.85 },
          { scale: 1.85, opacity: 0, duration: 2.3, stagger: 0.45, delay: 0.55, repeat: -1, repeatDelay: 0.8, ease: "power2.out" },
        );
      } else if (scene === "mbou-shadow") {
        const moon = el.querySelector(".rk-eclipse-cover");
        const aside = el.querySelector(".rk-shadow-tail");
        if (reduced) {
          gsap.set([moon, aside], { opacity: 1, x: 0 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(moon, { xPercent: -75, opacity: 0.15 }, { xPercent: -12, opacity: 0.92, duration: 1.8, ease: "power2.inOut" }, 1.2);
        tl.fromTo(aside, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.75, ease: "power2.out" }, 1.9);
      } else if (scene === "mbou-complicated") {
        const a = el.querySelector(".rk-knot-a") as SVGPathElement | null;
        const b = el.querySelector(".rk-knot-b") as SVGPathElement | null;
        const second = el.querySelector(".rk-comp-second");
        if (reduced) {
          gsap.set([a, b, second], { opacity: 1, strokeDashoffset: 0 });
          return;
        }
        const tl = gsap.timeline();
        [a, b].forEach((p) => {
          if (!p) return;
          const len = p.getTotalLength?.() ?? 280;
          gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
          tl.to(p, { strokeDashoffset: 0, duration: 1.8, ease: "power2.inOut" }, 0.3);
        });
        tl.fromTo(second, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }, 1.4);
      } else if (scene === "mbou-allofyou") {
        const focus = el.querySelector(".rk-spotlight-ring");
        const shout = el.querySelector(".rk-all-shout");
        const rest = el.querySelector(".rk-all-rest");
        if (reduced) {
          gsap.set([focus, shout, rest], { opacity: 1, scale: 1 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(focus, { scale: 1.7, opacity: 0.25 }, { scale: 1, opacity: 0.85, duration: 1.5, ease: "expo.out" }, 1.2);
        tl.fromTo(shout, { scale: 0.84, opacity: 0 }, { scale: 1.04, opacity: 1, duration: 0.55, ease: "back.out(2.2)" }, 1.6)
          .to(shout, { scale: 1, duration: 0.35, ease: "sine.out" });
        tl.fromTo(rest, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }, 2.3);
      } else if (scene === "mbou-jealous") {
        const wink = el.querySelector(".rk-jealous-aside");
        const aura = el.querySelector(".rk-breathe-ring");
        if (reduced) {
          gsap.set([wink, aura], { opacity: 1, scale: 1, y: 0 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(aura, { scale: 0.85, opacity: 0.2 }, { scale: 1.22, opacity: 0.55, duration: 1.4, ease: "sine.out" }, 0.2);
        tl.fromTo(
          wink,
          { opacity: 0, y: 16, rotate: -1.5, scale: 0.92 },
          { opacity: 1, y: 0, rotate: 0, scale: 1, duration: 0.55, ease: "back.out(2)" },
          1.75,
        );
      } else if (scene === "mbou-outro") {
        const tail = el.querySelector(".rk-outro-tail");
        if (!reduced && tail) {
          gsap.fromTo(tail, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.65, delay: 0.85, ease: "power2.out" });
        }
      } else if (scene === "love-hehe") {
        const chars = el.querySelectorAll(".rk-hehe-char");
        const line = el.querySelector(".rk-hehe-rest");
        const smile = el.querySelector(".rk-wink-crest");
        if (reduced) {
          gsap.set([chars, line, smile], { opacity: 1, y: 0, scale: 1 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(
          chars,
          { opacity: 0, y: 20, scale: 0.65 },
          { opacity: 1, y: 0, scale: 1, duration: 0.28, stagger: 0.04, ease: "back.out(2.6)" },
          0.15,
        );
        tl.fromTo(smile, { opacity: 0, scale: 0.6, rotate: -12 }, { opacity: 1, scale: 1, rotate: 0, duration: 0.45, ease: "back.out(2.2)" }, 0.5);
        tl.fromTo(line, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, 0.95);
      } else if (scene === "love-mogging") {
        const polaroid = el.querySelector(".rk-polaroid");
        const stamp = el.querySelector(".rk-complain-stamp");
        const badge = el.querySelector(".rk-wink-badge");
        if (reduced) {
          gsap.set([polaroid, stamp, badge], { opacity: 1, y: 0, scale: 1, rotate: -4 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(
          polaroid,
          { opacity: 0, y: 24, rotate: -12, scale: 0.84 },
          { opacity: 1, y: 0, rotate: -4.5, scale: 1, duration: 0.72, ease: "back.out(1.7)" },
          0.25,
        );
        tl.fromTo(
          stamp,
          { opacity: 0, scale: 1.24, y: -6 },
          { opacity: 1, scale: 1, y: 0, duration: 0.42, ease: "back.out(2.4)" },
          1.2,
        )
          .to(stamp, { x: -3, duration: 0.045, repeat: 5, yoyo: true, ease: "none" }, 1.28)
          .set(stamp, { x: 0 });
        tl.fromTo(badge, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2)" }, 1.65);
      } else if (scene === "love-all") {
        const cards = el.querySelectorAll(".rk-mini-card");
        if (reduced) {
          gsap.set(cards, { opacity: 0.92, y: 0, scale: 1 });
          return;
        }
        gsap.fromTo(
          cards,
          { opacity: 0, y: 18, scale: 0.88 },
          { opacity: 0.94, y: 0, scale: 1, duration: 0.65, stagger: 0.12, delay: 0.2, ease: "back.out(1.6)" },
        );
      } else if (scene === "love-best") {
        const ring = el.querySelector(".rk-love-seal");
        if (reduced) {
          gsap.set(ring, { opacity: 0.7 });
          return;
        }
        gsap.fromTo(ring, { opacity: 0, scale: 0.85 }, { opacity: 0.72, scale: 1, duration: 0.9, ease: "power2.out" });
        gsap.to(ring, { rotation: 360, duration: 28, repeat: -1, ease: "none" });
      } else if (scene === "love-models") {
        const stem = el.querySelector(".rk-rose-stem") as SVGPathElement | null;
        const head = el.querySelector(".rk-rose-head");
        const petal = el.querySelector(".rk-rose-petal");
        if (reduced) {
          gsap.set([stem, head, petal], { opacity: 0.9, strokeDashoffset: 0 });
          return;
        }
        const tl = gsap.timeline();
        if (stem) {
          const len = stem.getTotalLength?.() ?? 160;
          gsap.set(stem, { strokeDasharray: len, strokeDashoffset: len });
          tl.to(stem, { strokeDashoffset: 0, duration: 1.0, ease: "power2.out" }, 0.2);
        }
        tl.fromTo(head, { opacity: 0, rotate: -14 }, { opacity: 1, rotate: 0, duration: 0.8, ease: "power2.out" }, 0.85);
        tl.fromTo(
          petal,
          { opacity: 0, y: 0, x: 0, rotate: 0 },
          { opacity: 0.9, y: 26, x: 10, rotate: 28, duration: 2.2, ease: "sine.inOut" },
          1.3,
        ).to(petal, { opacity: 0.25, duration: 1.0, ease: "power1.in" }, "-=0.5");
      } else if (scene === "rts-big") {
        const stars = el.querySelectorAll(".rk-bg-star");
        const big = el.querySelector(".rk-love-span");
        const rest = el.querySelector(".rk-rts-rest");
        if (reduced) {
          gsap.set([stars, big, rest], { opacity: 1, scaleX: 1 });
          return;
        }
        gsap.fromTo(stars, { opacity: 0, scale: 0.3 }, { opacity: 0.85, scale: 1, duration: 0.8, stagger: 0.08, ease: "power2.out" });
        gsap.fromTo(big, { scaleX: 0.78, opacity: 0 }, { scaleX: 1, opacity: 1, duration: 0.65, delay: 0.55, ease: "back.out(1.7)" });
        gsap.fromTo(rest, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, delay: 1.05, ease: "power2.out" });
      } else if (scene === "rts-duet") {
        const girl = el.querySelector(".rk-duet-girl");
        const guy = el.querySelector(".rk-duet-guy");
        const bridge = el.querySelector(".rk-duet-bridge") as SVGPathElement | null;
        const tag = el.querySelector(".rk-duet-tag");
        if (reduced) {
          gsap.set([girl, guy, bridge, tag], { opacity: 1, x: 0, strokeDashoffset: 0 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(girl, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.8, ease: "power2.out" }, 0.2);
        tl.fromTo(guy, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.85, ease: "power2.out" }, 1.9);
        if (bridge) {
          const len = bridge.getTotalLength?.() ?? 240;
          gsap.set(bridge, { strokeDasharray: len, strokeDashoffset: len });
          tl.to(bridge, { strokeDashoffset: 0, duration: 1.1, ease: "power2.inOut" }, 2.6);
        }
        tl.fromTo(tag, { opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1, duration: 0.55, ease: "back.out(1.8)" }, 3.4);
      } else if (scene === "rts-universe") {
        const sA = el.querySelector(".rk-star-a");
        const sB = el.querySelector(".rk-star-b");
        const arc = el.querySelector(".rk-universe-arc");
        const thread = el.querySelector(".rk-star-thread");
        const second = el.querySelector(".rk-uni-second");
        if (reduced) {
          gsap.set([sA, sB, arc, thread, second], { opacity: 1, x: 0 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(arc, { scale: 0.85, opacity: 0 }, { scale: 1.06, opacity: 0.45, duration: 1.4, ease: "sine.out" }, 0.2);
        tl.fromTo(sA, { x: -10, opacity: 0.5 }, { x: -78, opacity: 1, duration: 1.8, ease: "power2.out" }, 0.3);
        tl.fromTo(sB, { x: 10, opacity: 0.5 }, { x: 78, opacity: 1, duration: 1.8, ease: "power2.out" }, 0.3);
        tl.fromTo(thread, { opacity: 0 }, { opacity: 0.85, duration: 0.8, ease: "sine.inOut" }, 2.1);
        tl.fromTo(second, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.75, ease: "power2.out" }, 2.3);
        tl.to([sA, sB], { x: 0, duration: 1.9, ease: "expo.inOut" }, 3.3);
        tl.to(arc, { opacity: 0.8, scale: 1, duration: 0.9, ease: "sine.out" }, 4.6);
      } else if (scene === "rts-analogy") {
        const thread = el.querySelector(".rk-analogy-thread") as SVGPathElement | null;
        const second = el.querySelector(".rk-analogy-second");
        if (reduced) {
          gsap.set([thread, second], { opacity: 1, strokeDashoffset: 0 });
          return;
        }
        const tl = gsap.timeline();
        if (thread) {
          const len = thread.getTotalLength?.() ?? 240;
          gsap.set(thread, { strokeDasharray: len, strokeDashoffset: len });
          tl.to(thread, { strokeDashoffset: 0, duration: 1.6, ease: "power2.inOut" }, 0.35);
        }
        tl.fromTo(second, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" }, 1.6);
      }
    }, rootRef);
    return () => ctx.revert();
  }, [scene, reduced]);

  // --------------------------------------------------- Bespoke Visual Beat Layouts
  if (scene === "irly-intro") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-stage-bg" aria-hidden="true">
          <div className="rk-ripple-ring" />
          <div className="rk-ripple-ring rk-ripple-ring--2" />
        </div>
        <p className="read-text read-text--center">{renderRichWords(beat.text, reduced)}</p>
      </div>
    );
  }

  if (scene === "irly-really") {
    const repeats = ["REALLY", "REALLY", "REALLY", "REALLY", "REALLY", "REALLY"];
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <p className="read-text read-text--kinetic">
          {renderRichWords("I", reduced, 0)}{" "}
          <span className="rk-really-chain">
            {repeats.map((r, i) => (
              <span
                key={i}
                className="rk-really-word read-word is-heavy no-anim"
                style={{ fontSize: `${0.92 + i * 0.055}em` }}
              >
                {r}
              </span>
            ))}
          </span>{" "}
          <span className="rk-like-word read-word is-heavy no-anim">LIKE</span>{" "}
          <span className="rk-you-stretch read-word is-gold no-anim">youuuuuuu.</span>
        </p>
        <p className="read-subline rk-subline">{renderRichWords("I really do.", reduced, 1.35)}</p>
      </div>
    );
  }

  if (scene === "irly-spotify") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-eq-wrap">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="rk-eq-bar" />
            ))}
            <span className="rk-spotify-beacon" />
          </div>
          <div className="rk-playhead">
            <span className="rk-playhead-dot" />
            <span className="rk-playhead-track">
              <span className="rk-playhead-fill" />
            </span>
            <span className="rk-playhead-label">NOW PLAYING</span>
          </div>
        </div>
        <p className="read-text">{renderRichWords("And yk everytime it comes on Spotify when im listening to music,", reduced)}</p>
        <p className="read-subline rk-spotify-second">
          {renderRichWords("my first thought is literally *you*.", reduced, 1.8)}
        </p>
      </div>
    );
  }

  if (scene === "mbou-changed") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-orbit-cluster">
            <span className="rk-facet-ring rk-facet-ring--1" />
            <span className="rk-facet-ring rk-facet-ring--2" />
            <span className="rk-facet-ring rk-facet-ring--3" />
          </div>
          <div className="rk-facet-tags">
            <span className="rk-facet-tag">personality</span>
            <span className="rk-facet-tag">mentally</span>
            <span className="rk-facet-tag">physically</span>
          </div>
        </div>
        <p className="read-text">{renderRichWords(beat.text, reduced)}</p>
      </div>
    );
  }

  if (scene === "mbou-impact") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-stage-bg" aria-hidden="true">
          <span className="rk-impact-wave" />
          <span className="rk-impact-wave" />
          <span className="rk-impact-wave" />
        </div>
        <p className="read-text">{renderRichWords(beat.text, reduced)}</p>
      </div>
    );
  }

  if (scene === "mbou-shadow") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-eclipse">
            <div className="rk-eclipse-sun" />
            <div className="rk-eclipse-cover" />
          </div>
        </div>
        <p className="read-text">
          {renderRichWords("You made me realise the sides of myself that i didn't even know existed.", reduced)}
        </p>
        <p className="read-subline rk-shadow-tail">{renderRichWords("~even the bad ones.~", reduced, 1.5)}</p>
      </div>
    );
  }

  if (scene === "mbou-complicated") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <svg className="rk-knot-svg" viewBox="0 0 260 72" fill="none">
            <path
              className="rk-knot-a"
              d="M 10 26 C 65 26, 85 56, 130 36 C 175 16, 195 48, 250 28"
              stroke="var(--song-accent)"
              strokeOpacity="0.65"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              className="rk-knot-b"
              d="M 10 46 C 65 46, 85 16, 130 36 C 175 56, 195 24, 250 44"
              stroke="#F3ECE2"
              strokeOpacity="0.38"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <p className="read-text">{renderRichWords("Like i used to think loving someone was so easy", reduced)}</p>
        <p className="read-subline rk-comp-second">
          {renderRichWords("until i fell in love with you and i realised how *complicated* relationships can be.", reduced, 1.1)}
        </p>
      </div>
    );
  }

  if (scene === "mbou-allofyou") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-spotlight-ring" aria-hidden="true" />
        <p className="read-text">{renderRichWords("I realised my own flaws. Of how jealous i could be when it comes to you.", reduced)}</p>
        <p className="read-text rk-all-block">
          {renderRichWords("I literally want all of you,", reduced, 0.9)}{" "}
          <span className="rk-all-shout read-word is-heavy is-gold no-anim">ALL OF YOU,</span>
        </p>
        <p className="read-subline rk-all-rest">
          {renderRichWords("everything related to you to just myself. for me and me alone. *us tgt forever.*", reduced, 1.8)}
        </p>
      </div>
    );
  }

  if (scene === "mbou-jealous") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-stage-bg" aria-hidden="true">
          <div className="rk-breathe-ring" />
        </div>
        <p className="read-text">
          {renderRichWords("but i realised being so possessive and jealous is also a bad thing.", reduced)}
        </p>
        <p className="rk-jealous-aside" style={{ opacity: reduced ? 1 : 0 }}>
          <span>(But i still do get jealous btw)</span>
        </p>
      </div>
    );
  }

  if (scene === "mbou-outro") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <p className="read-text read-text--center">{renderRichWords("*Anywaysssss.*", reduced)}</p>
        <p className="read-subline rk-outro-tail read-text--center">
          {renderRichWords("thats it for this message.", reduced, 0.55)}
        </p>
      </div>
    );
  }

  if (scene === "love-hehe") {
    const letters = "HEHEHEHEHE.".split("");
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box rk-visual-box--row" aria-hidden="true">
          <svg className="rk-wink-crest" viewBox="0 0 64 40" fill="none">
            <path d="M12 18 Q18 11 24 18" stroke="var(--song-accent)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M40 16 L51 16" stroke="var(--song-accent)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M22 27 Q32 35 43 26" stroke="#F3ECE2" strokeOpacity="0.85" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <p className="read-text read-text--center">
          <span className="rk-hehe-wrap">
            {letters.map((ch, i) => (
              <span key={i} className="rk-hehe-char read-word is-heavy is-gold no-anim">
                {ch}
              </span>
            ))}
          </span>
        </p>
        <p className="read-subline rk-hehe-rest read-text--center">
          {renderRichWords("First off, if you didn't like any picture", reduced, 0.7)}
        </p>
      </div>
    );
  }

  if (scene === "love-mogging") {
    return (
      <div className="read-beat read-scene rk-mogging-layout" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-polaroid" aria-hidden="true">
          <img src={publicMedia("/img/love/V.jpg")} alt="" />
          <span className="rk-polaroid-cap">V · exhibit a</span>
        </div>
        <div className="rk-mogging-copy">
          <p className="read-text">{renderRichWords("(especially the *mogging* one)", reduced)}</p>
          <p className="read-text rk-complain-line">
            <span className="rk-complain-stamp read-word is-heavy no-anim">DONT COMPLAIN TO ME</span>
            <svg className="rk-wink-badge" viewBox="0 0 40 28" fill="none" aria-hidden="true">
              <path d="M6 12 L14 8 L6 4" stroke="var(--song-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M34 12 L26 8 L34 4" stroke="var(--song-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M12 18 Q20 26 28 18" stroke="#F3ECE2" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </p>
        </div>
      </div>
    );
  }

  if (scene === "love-all") {
    const pics = [
      { src: publicMedia("/img/love/L.jpg"), pos: "50% 42%" },
      { src: publicMedia("/img/love/O.jpg"), pos: "50% 47%" },
      { src: publicMedia("/img/love/V.jpg"), pos: "50% 50%" },
      { src: publicMedia("/img/love/E.jpg"), pos: "50% 28%" },
    ];
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-gallery" aria-hidden="true">
          {pics.map((p, i) => (
            <div key={i} className="rk-mini-card" style={{ "--rot": `${(i - 1.5) * 5.5}deg` } as CSSProperties}>
              <img src={p.src} alt="" style={{ objectPosition: p.pos }} />
            </div>
          ))}
        </div>
        <p className="read-text read-text--center">{renderRichWords(beat.text, reduced, 0.3)}</p>
      </div>
    );
  }

  if (scene === "love-best") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <svg className="rk-love-seal" viewBox="0 0 120 120" fill="none">
            <circle cx="60" cy="60" r="46" stroke="var(--song-accent)" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 6" />
            <circle cx="60" cy="60" r="36" stroke="#F3ECE2" strokeOpacity="0.22" strokeWidth="0.9" />
          </svg>
        </div>
        <p className="read-text">{renderRichWords(beat.text, reduced)}</p>
      </div>
    );
  }

  if (scene === "love-models") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <svg className="rk-rose-svg" viewBox="0 0 80 90" fill="none">
            <path
              className="rk-rose-stem"
              d="M40 82 C40 64 41 48 44 36 C46 28 50 25 54 27"
              stroke="var(--song-accent)"
              strokeOpacity="0.7"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path d="M41 56 Q31 52 28 59 Q36 62 41 57" stroke="var(--song-accent)" strokeOpacity="0.45" strokeWidth="1.3" fill="none" />
            <g className="rk-rose-head">
              <path
                d="M54 27 C58 23 62 29 58 34 C54 38 48 34 50 28 Z"
                stroke="#f2b39b"
                strokeWidth="1.5"
                fill="rgba(242,179,155,0.16)"
              />
              <path d="M53 26 C55 31 58 30 57 34" stroke="#f2b39b" strokeWidth="1.2" strokeLinecap="round" />
            </g>
            <path
              className="rk-rose-petal"
              d="M50 38 C46 39 45 43 49 45 C52 43 52 40 50 38 Z"
              fill="#f2b39b"
              fillOpacity="0.85"
            />
          </svg>
        </div>
        <p className="read-text read-text--center">{renderRichWords(beat.text, reduced, 0.2)}</p>
      </div>
    );
  }

  if (scene === "rts-big") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-star-cluster">
            <span className="rk-bg-star" style={{ left: "14%", top: "24%" }} />
            <span className="rk-bg-star" style={{ left: "82%", top: "18%" }} />
            <span className="rk-bg-star" style={{ left: "70%", top: "74%" }} />
            <span className="rk-bg-star" style={{ left: "26%", top: "68%" }} />
            <span className="rk-bg-star" style={{ left: "50%", top: "12%" }} />
          </div>
        </div>
        <p className="read-text">
          {renderRichWords("This song was a big one. I", reduced)}{" "}
          <span className="rk-love-span read-word is-heavy is-gold no-anim">LOVEEEEEEE</span>{" "}
          <span className="rk-rts-rest">{renderRichWords("this song and when i hear it i always think about us being *long distance*.", reduced, 0.8)}</span>
        </p>
      </div>
    );
  }

  if (scene === "rts-duet") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-duet-grid">
          <p className="rk-duet-girl">
            {renderRichWords("In this song, the girl fights saying maybe we aren't meant to be, everything keeps us apart,", reduced)}
          </p>
          <svg className="rk-duet-line" viewBox="0 0 240 28" fill="none" aria-hidden="true">
            <path
              className="rk-duet-bridge"
              d="M12 6 C72 22, 168 6, 228 22"
              stroke="var(--song-accent)"
              strokeOpacity="0.65"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          </svg>
          <p className="rk-duet-guy">
            {renderRichWords("but the guy says so what, we love each other, we can ^overcome anything^.", reduced, 1.5)}
          </p>
        </div>
        <p className="read-subline rk-duet-tag read-text--center">{renderRichWords("*Just like LDR.*", reduced, 2.7)}</p>
      </div>
    );
  }

  if (scene === "rts-universe") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-universe-orb">
            <span className="rk-universe-arc" />
            <span className="rk-star-thread" />
            <span className="rk-star-node rk-star-a" />
            <span className="rk-star-node rk-star-b" />
          </div>
        </div>
        <p className="read-text">
          {renderRichWords("The distance is so much it's like the *universe* is trying to keep us apart", reduced)}
        </p>
        <p className="read-subline rk-uni-second">
          {renderRichWords(
            "but despite that, ill always be by your side, always there for you, waiting till the distance is finally ^over^.",
            reduced,
            1.7,
          )}
        </p>
      </div>
    );
  }

  if (scene === "rts-analogy") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <svg className="rk-analogy-svg" viewBox="0 0 220 56" fill="none">
            <path
              className="rk-analogy-thread"
              d="M 14 40 C 56 38, 72 18, 108 28 C 144 38, 166 16, 206 14"
              stroke="#d95c6e"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="14" cy="40" r="3" fill="var(--song-accent)" />
            <circle cx="206" cy="14" r="3" fill="var(--song-accent)" />
          </svg>
        </div>
        <p className="read-text">{renderRichWords("I hope you got the analogy i tried to use in this song.", reduced)}</p>
        <p className="read-subline rk-analogy-second">
          {renderRichWords("If you didn't, *rewatch it again* with this new found knowledge.", reduced, 1.1)}
        </p>
      </div>
    );
  }

  if (scene === "rts-end") {
    return (
      <div className="read-beat read-scene" ref={rootRef} style={sceneVars(song)}>
        <div className="rk-visual-box" aria-hidden="true">
          <div className="rk-twin-stars">
            <span className="rk-star-node rk-twin-a" />
            <span className="rk-star-node rk-twin-b" />
          </div>
        </div>
        <p className="read-text read-text--center">{renderRichWords(beat.text, reduced)}</p>
      </div>
    );
  }

  // Fallback for standard plain ReadBeats (e.g. Golden Brown on the shelf)
  return (
    <div className="read-beat">
      <p className="read-text">{renderRichWords(beat.text, reduced)}</p>
    </div>
  );
}
