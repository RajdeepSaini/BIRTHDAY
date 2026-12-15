import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./tapper.css";
import { publicMedia } from "../../../utils/publicMedia";
import { GOLDEN_BROWN as GB, tapperRows, type LyricLine, type LyricTiming } from "../config";

/**
 * TAPPER (dev route: open the site with #tapper — it is not linked anywhere).
 *
 * BEATS mode:  press Space (or the TAP pad) on every lead-in beat while the
 *              clip plays. Z undoes the last tap.
 * LYRICS mode: press Space at the start of each line (and, with "words" on,
 *              on every word). P splits a phrase; E marks the line end. Z undoes.
 * Each beat pass is independent. JSON contains cues only; text stays in lyrics.txt.
 * Times are seconds relative to the trimmed clip start (GB.clip.startSec).
 */

type Mode = "beats" | "lyrics";
type BeatPass = "intro" | "verseTwo";

interface LineMarks {
  start: number | null;
  end: number | null;
  endAuto: boolean;
  words: (number | null)[];
  phrases: number[];
}

interface LyricState {
  marks: LineMarks[];
  line: number;
  word: number;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fmt = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(3));

const freshLyrics = (lines: LyricLine[]): LyricState => ({
  marks: lines.map((l) => ({ start: null, end: null, endAuto: false, words: l.text.split(" ").filter(Boolean).map(() => null), phrases: [] })),
  line: 0,
  word: 0,
});

export default function Tapper() {
  const audio = useRef<HTMLAudioElement>(null);
  const lines = tapperRows;
  const [mode, setMode] = useState<Mode>("beats");
  const [pass, setPass] = useState<BeatPass>("intro");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  // Tap data lives in refs (not in state updaters) so undo is exact even under StrictMode.
  const beatsRef = useRef<Record<BeatPass,number[]>>({intro:[],verseTwo:[]});
  const beatHist = useRef<Record<BeatPass,number[]>>({intro:[],verseTwo:[]});
  const lyrRef = useRef<LyricState>(freshLyrics(lines));
  const lyrHist = useRef<LyricState[]>([]);
  const [ver, setVer] = useState(0);
  const rerender = () => setVer((v) => v + 1);
  const beats = beatsRef.current[pass];
  const lyr = lyrRef.current;
  const [wordMode, setWordMode] = useState(false);
  const [flash, setFlash] = useState(false);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  const clipTime = useCallback(() => r3(Math.max(0,(audio.current?.currentTime ?? 0)-GB.clip.startSec)), []);

  // live time
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (audio.current) setTime(audio.current.currentTime - GB.clip.startSec);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate]);

  const togglePlay = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      if (a.currentTime < GB.clip.startSec) a.currentTime = GB.clip.startSec;
      a.play()
        .then(() => setPlaying(true))
        .catch(() => setError(`Could not play ${GB.clip.src}. Is the file in public${GB.clip.src}?`));
    } else {
      a.pause();
      setPlaying(false);
    }
  }, []);

  const seekBy = useCallback((d: number) => {
    const a = audio.current;
    if (a) a.currentTime = Math.max(GB.clip.startSec, Math.min(a.duration || Infinity, a.currentTime + d));
  }, []);

  const seekTo = (t: number) => {
    const a=audio.current;
    if(a&&a.readyState>=1)a.currentTime=Math.min(a.duration,GB.clip.startSec+Math.max(0,t));
  };

  const chooseLine = (index: number, jump=false) => {
    const previous=lyrRef.current;
    lyrHist.current.push(previous);
    lyrRef.current={...previous,line:index,word:0};
    if(jump)seekTo((previous.marks[index].start??lines[index].start)-.85);
    rerender();
  };

  const pulse = () => {
    setFlash(true);
    window.setTimeout(() => setFlash(false), 90);
  };

  const tap = useCallback(() => {
    const t = clipTime();
    pulse();
    if (mode === "beats") {
      beatsRef.current[pass] = [...beatsRef.current[pass], t].sort((x, y) => x - y);
      beatHist.current[pass].push(t);
      rerender();
      return;
    }
    const s = lyrRef.current;
    if (s.line >= lines.length) return;
    lyrHist.current.push(s);
    const marks = s.marks.map((m) => ({ ...m, words: [...m.words] }));
    const m = marks[s.line];
    const n = m.words.length;
    let { line, word } = s;
    if (word === 0) {
      m.start = t;
      m.words[0] = t;
      const prev = marks[line - 1];
      if (prev && prev.start != null && (prev.end == null || prev.endAuto)) {
        prev.end = r3(t - 0.05);
        prev.endAuto = true;
      }
      if (wordMode && n > 1) word = 1;
      else {
        line += 1;
        word = 0;
      }
    } else {
      m.words[word] = t;
      word += 1;
      if (word >= n) {
        line += 1;
        word = 0;
      }
    }
    lyrRef.current = { marks, line, word };
    rerender();
  }, [clipTime, lines.length, mode, pass, wordMode]);

  const markEnd = useCallback(() => {
    const t = clipTime();
    const s = lyrRef.current;
    const idx = s.word > 0 ? s.line : s.line - 1;
    if (idx < 0 || idx >= s.marks.length) return;
    const start=s.marks[idx].start;
    if(start==null||t<=start)return;
    lyrHist.current.push(s);
    const marks = s.marks.map((m) => ({ ...m, words: [...m.words] }));
    marks[idx].end = t;
    marks[idx].endAuto = false;
    lyrRef.current = { ...s, marks, line: s.word > 0 ? s.line + 1 : s.line, word: 0 };
    rerender();
  }, [clipTime]);

  const markPhrase = useCallback(() => {
    const s=lyrRef.current;
    const idx=s.word>0?s.line:s.line-1;
    const m=s.marks[idx];
    const t=clipTime();
    if(!m || m.start==null || t<=m.start || (!m.endAuto && m.end!=null && t>=m.end))return;
    if(m.phrases.some(other=>Math.abs(other-t)<.04))return;
    lyrHist.current.push(s);
    const marks=s.marks.slice();
    marks[idx]={...m,phrases:[...m.phrases,t].sort((a,b)=>a-b)};
    lyrRef.current={...s,marks};
    pulse();rerender();
  }, [clipTime]);

  const undo = useCallback(() => {
    if (mode === "beats") {
      const lastTap = beatHist.current[pass].pop();
      if (lastTap == null) return;
      const b = beatsRef.current[pass];
      const i = b.lastIndexOf(lastTap);
      if (i >= 0) beatsRef.current[pass] = [...b.slice(0, i), ...b.slice(i + 1)];
    } else {
      const prev = lyrHist.current.pop();
      if (!prev) return;
      lyrRef.current = prev;
    }
    rerender();
  }, [mode,pass]);

  // keyboard: Space tap · Z undo · E end line · K play/pause · ←/→ seek
  useEffect(() => {
    const isField = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");
    };
    const down = (e: KeyboardEvent) => {
      if (isField(e)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) tap();
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        undo();
      } else if ((e.key === "e" || e.key === "E") && mode === "lyrics") {
        e.preventDefault();
        markEnd();
      } else if (e.key.toLowerCase()==="p" && mode==="lyrics") {
        e.preventDefault();
        if(!e.repeat)markPhrase();
      } else if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        seekBy(-2);
      } else if (e.key === "ArrowRight") {
        seekBy(2);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isField(e)) e.preventDefault(); // stop focused buttons from also clicking
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [tap, undo, markEnd, markPhrase, togglePlay, seekBy, mode]);

  const json = useMemo(() => {
    const out = {
      leadInBeats: beatsRef.current.intro.length ? beatsRef.current.intro : GB.leadInBeats,
      act2: {leadInBeats:beatsRef.current.verseTwo.length ? beatsRef.current.verseTwo : GB.act2.leadInBeats},
      lyrics: lines.flatMap((l, i) => {
        const m = lyrRef.current.marks[i];
        if(m.start==null&&!GB.lyrics.some(cue=>cue.id===l.id))return [];
        const start=m.start??l.start;
        const nextStart=lyrRef.current.marks[i+1]?.start;
        const duration=l.end-l.start;
        const end=m.end!=null&&m.end>start?m.end:m.start!=null&&nextStart!=null&&nextStart>start+.10?r3(nextStart-.05):r3(start+duration);
        const source=m.phrases.length?m.phrases:(l.phrases??[]).map(p=>r3(start+p-l.start));
        const timing:LyricTiming={id:l.id,start,end,phrases:source.filter(p=>p>start&&p<end)};
        if (m.words.length && m.words.every((word) => word != null)) timing.words=m.words as number[];
        else if(l.words)timing.words=l.words.map(w=>r3(start+w-l.start));
        if(l.emphasis)timing.emphasis=l.emphasis;
        return [timing];
      }),
    };
    return JSON.stringify(out, null, 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ver, lines]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied("Copied. Replace leadInBeats, act2.leadInBeats, and lyrics in config.ts.");
    } catch {
      const ta = document.querySelector<HTMLTextAreaElement>(".gbt-json");
      ta?.select();
      const ok = document.execCommand?.("copy");
      setCopied(ok ? "Copied." : "Select the text below and copy it manually.");
    }
    window.setTimeout(() => setCopied(""), 4000);
  };

  return (
    <div className="gbt">
      <h1>GOLDEN BROWN · TAPPER</h1>
      <p className="gbt-sub">dev tool · times are relative to the trimmed clip start ({GB.clip.startSec}s) · {GB.clip.src}</p>

      <audio
        ref={audio}
        src={publicMedia(GB.clip.src)}
        preload="auto"
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onError={() => setError(`Could not load ${GB.clip.src}. Add the file at public${GB.clip.src}.`)}
      />

      <div className="gbt-card">
        <div className="gbt-row">
          <span className="gbt-time">{Math.max(0, time).toFixed(3)}</span>
          <span className="gbt-dur">/ {(dur - GB.clip.startSec || 0).toFixed(1)}s</span>
        </div>
        <input
          className="gbt-range"
          type="range"
          min={0}
          max={Math.max(1, dur - GB.clip.startSec)}
          step={0.01}
          value={Math.max(0, time)}
          onChange={(e) => {
            if (audio.current) audio.current.currentTime = GB.clip.startSec + Number(e.target.value);
          }}
        />
        <div className="gbt-row">
          <button type="button" onClick={togglePlay}>{playing ? "pause (K)" : "play (K)"}</button>
          <button type="button" onClick={() => seekBy(-5)}>−5s</button>
          <button type="button" onClick={() => seekBy(-2)}>−2s</button>
          <button type="button" onClick={() => seekBy(2)}>+2s</button>
          <button type="button" onClick={() => audio.current && (audio.current.currentTime = GB.clip.startSec)}>⟲ start</button>
          {[0.5, 0.75, 1].map((r) => (
            <button key={r} type="button" className={rate === r ? "on" : ""} onClick={() => setRate(r)}>
              {r}x
            </button>
          ))}
        </div>
        {error && <p style={{ color: "#D9768E", margin: "8px 0 0" }}>{error}</p>}
      </div>

      <div className="gbt-card">
        <div className="gbt-row">
          <button type="button" className={mode === "beats" ? "on" : ""} onClick={() => setMode("beats")}>BEATS</button>
          <button type="button" className={mode === "lyrics" ? "on" : ""} onClick={() => setMode("lyrics")}>LYRICS</button>
          {mode === "lyrics" && (
            <button type="button" className={wordMode ? "on" : ""} onClick={() => setWordMode((w) => !w)}>
              words {wordMode ? "on" : "off"}
            </button>
          )}
          {mode === "lyrics" && <button type="button" onClick={()=>chooseLine(4,true)}>cue verse two</button>}
          {mode === "beats" && <>
            <button type="button" className={pass==="intro"?"on":""} onClick={()=>{setPass("intro");seekTo(0);}}>intro</button>
            <button type="button" className={pass==="verseTwo"?"on":""} onClick={()=>{setPass("verseTwo");seekTo(GB.act2.leadInBeats[0]-1);}}>verse two</button>
          </>}
        </div>
        <button
          type="button"
          className={`gbt-pad${flash ? " flash" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            tap();
          }}
        >
          TAP
        </button>
        <div className="gbt-row">
          <button type="button" onClick={undo}>undo (Z)</button>
          {mode === "lyrics" && <><button type="button" onClick={markPhrase}>phrase split (P)</button><button type="button" onClick={markEnd}>end line (E)</button></>}
          {mode === "beats" ? (
            <button type="button" onClick={() => { beatsRef.current[pass] = []; beatHist.current[pass] = []; rerender(); }}>clear this pass</button>
          ) : (
            <button type="button" onClick={() => { lyrRef.current = freshLyrics(lines); lyrHist.current = []; rerender(); }}>clear lyrics</button>
          )}
        </div>
        <p className="gbt-help">
          {mode === "beats"
            ? "Tap on every lead-in beat (the extra beat before each group of three). Use 0.5x / 0.75x to make it easier."
            : "Tap the line start (or each word). P marks the next phrase, E ends the line. Select any row to resume tapping there."}{" "}
          Keys: <kbd>Space</kbd> tap · <kbd>Z</kbd> undo · <kbd>K</kbd> play · <kbd>←</kbd>/<kbd>→</kbd> seek
        </p>
      </div>

      {mode === "beats" ? (
        <div className="gbt-card">
          <div className="gbt-row" style={{ marginBottom: 8 }}>
            <strong>{beats.length} beats</strong>
            {beats.length > 1 && <span className="gbt-help">avg gap {((beats[beats.length - 1] - beats[0]) / (beats.length - 1)).toFixed(3)}s</span>}
          </div>
          <div className="gbt-chips">
            {beats.map((b, i) => (
              <span key={`${b}-${i}`} className="gbt-chip">{b.toFixed(3)}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="gbt-card">
          <table className="gbt-lines">
            <thead>
              <tr>
                <th>line</th>
                <th>start</th>
                <th>end</th>
                <th>phrases</th>
                <th>words</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const m = lyr.marks[i];
                return (
                  <tr key={l.id} className={lyr.line === i ? "cur" : ""}>
                    <td>
                      <button type="button" className="gbt-line-select" onClick={()=>chooseLine(i)} aria-label={`Tap from ${l.id}`}>{l.id}</button>
                      <div className="gbt-words">{l.text}</div>
                    </td>
                    <td>{fmt(m?.start)}</td>
                    <td>
                      {fmt(m?.end)}
                      {m?.endAuto ? "*" : ""}
                    </td>
                    <td>{m.phrases.length?m.phrases.map(fmt).join(" / "):fmt(null)}</td>
                    <td className="gbt-words">{m?.words.map((w) => fmt(w)).join(" ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="gbt-help">* end set automatically from the next line's start.</p>
        </div>
      )}

      <div className="gbt-card">
        <div className="gbt-row">
          <button type="button" className="on" onClick={copy}>Copy JSON</button>
          {copied && <span className="gbt-help">{copied}</span>}
        </div>
        <textarea className="gbt-json" readOnly value={json} />
      </div>
    </div>
  );
}
