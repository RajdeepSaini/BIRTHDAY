import { WISH } from "../config";
import { sfx } from "../audio/sfx";

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

/**
 * One continuous instrumental bed under the whole Wish sequence.
 * Default: a synthesized pad with soft eighth-note plucks, scheduled on the
 * audio clock at WISH.audio.bpm. Set WISH.audio.bed to a URL to loop a file
 * instead. Riser, silence and hit are fired by the timeline so they always
 * line up with the picture. Uses the context unlocked by tap-to-begin.
 */
export class AudioBed {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null; // the bed (muted during silences)
  private fx: GainNode | null = null; // riser + hit
  private noise: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  private riserGain: GainNode | null = null;
  private timer = 0;
  private nextBar = 0;
  private bar = 0;
  private creditsBus: GainNode | null = null;
  private creditsTimer = 0;
  private creditsSrc: AudioBufferSourceNode | null = null;
  private creditsBar = 0;
  private creditsNextBar = 0;
  private rewindSrc: AudioBufferSourceNode | null = null;

  start() {
    const g = sfx.graph;
    if (!g || this.ctx) return;
    const c = (this.ctx = g.ctx);
    const t = c.currentTime;
    this.bus = c.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(WISH.audio.volume, t, 0.3);
    this.bus.connect(g.out);
    this.fx = c.createGain();
    this.fx.gain.value = WISH.audio.volume;
    this.fx.connect(g.out);

    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    if (WISH.audio.bed) void this.playFile(WISH.audio.bed);
    else this.startSynth();
  }

  private startSynth() {
    if (!this.ctx) return;
    this.nextBar = this.ctx.currentTime + 0.03;
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), 90);
  }

  private async playFile(url: string) {
    try {
      const res = await fetch(url);
      const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer());
      if (!this.ctx || !this.bus) return;
      this.src = this.ctx.createBufferSource();
      this.src.buffer = buf;
      this.src.loop = true;
      this.src.connect(this.bus);
      this.src.start();
    } catch {
      console.warn(`[wish] could not load ${url}; using the synth bed`);
      this.startSynth();
    }
  }

  /** Schedules whole bars slightly ahead of the audio clock. */
  private schedule() {
    const c = this.ctx;
    if (!c) return;
    const chords = WISH.audio.chords;
    while (this.nextBar < c.currentTime + 0.5) {
      this.playBar(this.nextBar, chords[this.bar % chords.length]);
      this.nextBar += WISH.beat * 4;
      this.bar++;
    }
  }

  private playBar(t: number, chord: number[]) {
    const c = this.ctx;
    const bus = this.bus;
    if (!c || !bus) return;
    const beat = WISH.beat;
    const len = beat * 4;

    // pad: detuned pairs through a low-pass, slow swell in and out
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1100;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.1, t + beat * 0.8);
    env.gain.setValueAtTime(0.1, t + len - beat * 0.3);
    env.gain.linearRampToValueAtTime(0.0001, t + len + beat * 0.6);
    lp.connect(env).connect(bus);
    chord.forEach((m, i) => {
      for (const det of [-5, 6]) {
        const o = c.createOscillator();
        o.type = i === 0 ? "sine" : "triangle";
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + len + beat * 0.7);
      }
    });

    // plucks: eighth notes an octave up, so the beat is audible to cut against
    [0, 1, 2, 1, 0, 2, 1, 2].forEach((idx, k) => {
      const tt = t + (k * beat) / 2;
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.value = mtof(chord[1 + idx] + 12);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(k % 2 ? 0.035 : 0.06, tt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.5);
      o.connect(g).connect(bus);
      o.start(tt);
      o.stop(tt + 0.55);
    });
  }

  /** Rising noise + pitch sweep that cuts dead after `dur` seconds. */
  riser(dur: number) {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    g.connect(this.fx);

    const n = c.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(250, t);
    bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
    n.connect(bp).connect(g);
    n.start(t);
    n.stop(t + dur + 0.1);

    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(880, t + dur);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.exponentialRampToValueAtTime(5000, t + dur);
    const og = c.createGain();
    og.gain.value = 0.22;
    o.connect(lp).connect(og).connect(g);
    o.start(t);
    o.stop(t + dur + 0.1);
    this.riserGain = g;
  }

  /** Mutes the bed for `len` seconds, then brings it straight back. */
  silence(len: number) {
    const c = this.ctx;
    if (!c || !this.bus) return;
    const t = c.currentTime;
    const p = this.bus.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(0, t + 0.03);
    p.setValueAtTime(0, t + Math.max(0.05, len - 0.01));
    p.linearRampToValueAtTime(WISH.audio.volume, t + len + 0.02);
  }

  /** Warm low thump + a bright chord, for the heart. */
  hit() {
    const c = this.ctx;
    if (!c || !this.fx) return;
    const t = c.currentTime;
    const tone = (f0: number, f1: number, peak: number, dur: number) => {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.fx!);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    tone(120, 46, 0.6, 0.6);
    [72, 76, 79, 84].forEach((m) => tone(mtof(m), mtof(m), 0.07, 1.8));
  }

  /** Soft airy zoom whoosh + delicate arrival tick for each scale-comparison step. */
  zoomStep(stepIndex: number, totalSteps: number, dur: number) {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;
    const progress = totalSteps > 1 ? stepIndex / (totalSteps - 1) : 0;

    // 1. Soft bandpass whoosh across the zoom-out
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(300 + progress * 180, t);
    bp.frequency.exponentialRampToValueAtTime(760 + progress * 340, t + dur * 0.65);
    bp.frequency.exponentialRampToValueAtTime(420, t + dur);
    const wg = c.createGain();
    wg.gain.setValueAtTime(0.0001, t);
    wg.gain.exponentialRampToValueAtTime(0.036, t + dur * 0.42);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(wg).connect(this.fx);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.04);

    // 2. Gentle settle tick as the new item locks into view (finale heart uses hit() on timeline)
    if (stepIndex >= totalSteps - 1) return;
    const notes = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
    const midi = notes[Math.min(notes.length - 1, Math.floor(progress * notes.length))];
    const tickAt = t + dur * 0.9;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(mtof(midi), tickAt);
    o.frequency.exponentialRampToValueAtTime(mtof(midi) * 0.96, tickAt + 0.11);
    const tg = c.createGain();
    tg.gain.setValueAtTime(0.0001, tickAt);
    tg.gain.exponentialRampToValueAtTime(0.045, tickAt + 0.006);
    tg.gain.exponentialRampToValueAtTime(0.0001, tickAt + 0.12);
    o.connect(tg).connect(this.fx);
    o.start(tickAt);
    o.stop(tickAt + 0.14);
  }

  /** Smoothly fades out the primary wish bed (chords + plucks). */
  fadeWishBed(fade = 1.0) {
    window.clearInterval(this.timer);
    this.timer = 0;
    if (!this.ctx || !this.bus) return;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    this.bus.gain.linearRampToValueAtTime(0.0001, t + fade);
    this.src?.stop(t + fade + 0.1);
    this.src = null;
  }

  /**
   * Starts soft, bittersweet end-credits music (gentle piano & warm strings).
   * Supports an mp3 file override from config, otherwise synthesized.
   */
  playCreditsMusic(fadeTime = 1.2) {
    const g = sfx.graph;
    if (!g) return;
    const c = (this.ctx = g.ctx);
    const t = c.currentTime;

    this.stopCreditsMusic(0.1);

    this.creditsBus = c.createGain();
    this.creditsBus.gain.setValueAtTime(0.0001, t);
    this.creditsBus.gain.linearRampToValueAtTime(WISH.fakeEnding.audio.volume, t + fadeTime);
    this.creditsBus.connect(g.out);

    if (WISH.fakeEnding.audio.creditsMusic) {
      void this.playCreditsFile(WISH.fakeEnding.audio.creditsMusic);
      return;
    }

    this.creditsBar = 0;
    this.creditsNextBar = t + 0.05;
    this.scheduleCredits();
    this.creditsTimer = window.setInterval(() => this.scheduleCredits(), 120);
  }

  private async playCreditsFile(url: string) {
    try {
      const res = await fetch(url);
      const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer());
      if (!this.ctx || !this.creditsBus) return;
      this.creditsSrc = this.ctx.createBufferSource();
      this.creditsSrc.buffer = buf;
      this.creditsSrc.loop = true;
      this.creditsSrc.connect(this.creditsBus);
      this.creditsSrc.start();
    } catch {
      console.warn(`[fakeEnding] could not load credits audio ${url}, falling back to synth`);
      this.creditsBar = 0;
      this.creditsNextBar = this.ctx!.currentTime + 0.05;
      this.scheduleCredits();
      this.creditsTimer = window.setInterval(() => this.scheduleCredits(), 120);
    }
  }

  private scheduleCredits() {
    const c = this.ctx;
    if (!c || !this.creditsBus) return;
    // Bittersweet progression: Am9 -> Fmaj7 -> Cmaj7 -> Em9 (slow 3.2s bars)
    const chords = [
      { bass: 45, chord: [57, 60, 64, 67, 71] }, // Am9
      { bass: 41, chord: [57, 60, 64, 69] },     // Fmaj7
      { bass: 48, chord: [55, 59, 64, 67] },     // Cmaj7
      { bass: 40, chord: [55, 59, 62, 66] },     // Em9
    ];
    const barLen = 3.2;

    while (this.creditsNextBar < c.currentTime + 0.8) {
      const t = this.creditsNextBar;
      const { bass, chord } = chords[this.creditsBar % chords.length];

      // 1. Soft warm strings: 2 detuned filtered waves
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 750;
      const strEnv = c.createGain();
      strEnv.gain.setValueAtTime(0.0001, t);
      strEnv.gain.linearRampToValueAtTime(0.045, t + 0.8);
      strEnv.gain.setValueAtTime(0.045, t + barLen - 0.4);
      strEnv.gain.linearRampToValueAtTime(0.0001, t + barLen + 0.4);
      lp.connect(strEnv).connect(this.creditsBus);

      [bass, chord[0], chord[1]].forEach((m) => {
        for (const det of [-4, 4]) {
          const osc = c.createOscillator();
          osc.type = "triangle";
          osc.frequency.value = mtof(m);
          osc.detune.value = det;
          osc.connect(lp);
          osc.start(t);
          osc.stop(t + barLen + 0.6);
        }
      });

      // 2. Bittersweet gentle piano arpeggios
      chord.forEach((m, idx) => {
        const pt = t + idx * 0.42;
        const pOsc = c.createOscillator();
        pOsc.type = "sine";
        pOsc.frequency.value = mtof(m);

        const p2 = c.createOscillator();
        p2.type = "triangle";
        p2.frequency.value = mtof(m);

        const pGain = c.createGain();
        pGain.gain.setValueAtTime(0.0001, pt);
        pGain.gain.exponentialRampToValueAtTime(0.038, pt + 0.008);
        pGain.gain.exponentialRampToValueAtTime(0.0001, pt + 1.8);

        pOsc.connect(pGain);
        p2.connect(pGain);
        pGain.connect(this.creditsBus!);

        pOsc.start(pt);
        p2.start(pt);
        pOsc.stop(pt + 1.9);
        p2.stop(pt + 1.9);
      });

      this.creditsNextBar += barLen;
      this.creditsBar++;
    }
  }

  /** Stops credits music with an optional fade. */
  stopCreditsMusic(fade = 0.5) {
    window.clearInterval(this.creditsTimer);
    this.creditsTimer = 0;
    if (this.ctx && this.creditsBus) {
      const t = this.ctx.currentTime;
      this.creditsBus.gain.cancelScheduledValues(t);
      this.creditsBus.gain.setValueAtTime(this.creditsBus.gain.value, t);
      this.creditsBus.gain.linearRampToValueAtTime(0.0001, t + fade);
      this.creditsSrc?.stop(t + fade + 0.05);
      this.creditsSrc = null;
    }
  }

  /** Audio glitch when credits are interrupted: sudden pitch drop & crackle. */
  creditsGlitchSound() {
    window.clearInterval(this.creditsTimer);
    this.creditsTimer = 0;
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;

    // Tape-stop: choke credits bus immediately
    if (this.creditsBus) {
      this.creditsBus.gain.cancelScheduledValues(t);
      this.creditsBus.gain.setValueAtTime(this.creditsBus.gain.value, t);
      this.creditsBus.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      this.creditsSrc?.stop(t + 0.1);
      this.creditsSrc = null;
    }

    // Harsh electrical/tape drop crackle
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.24, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(hp).connect(g).connect(this.fx);
    src.start(t, Math.random() * 0.5, 0.16);

    // Tape motor dive tone
    const osc = c.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.22);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.22);
    const og = c.createGain();
    og.gain.setValueAtTime(0.12, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(lp).connect(og).connect(this.fx);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  /** High-speed tape rewind whoosh & chatter. */
  tapeRewindSound(duration = 2.4) {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;

    // Spool flutter whoosh
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(450, t);
    bp.frequency.exponentialRampToValueAtTime(2600, t + duration * 0.4);
    bp.frequency.exponentialRampToValueAtTime(700, t + duration);
    const wg = c.createGain();
    wg.gain.setValueAtTime(0.0001, t);
    wg.gain.exponentialRampToValueAtTime(0.18, t + 0.06);
    wg.gain.setValueAtTime(0.18, t + duration - 0.15);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(bp).connect(wg).connect(this.fx);
    src.start(t);
    src.stop(t + duration + 0.05);
    this.rewindSrc = src;

    // Fast motor whine
    const osc = c.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(820, t + duration * 0.5);
    osc.frequency.exponentialRampToValueAtTime(320, t + duration);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.05, t + 0.06);
    og.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(og).connect(this.fx);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  /** Quiet mechanical projector shutter click when interruption text appears. */
  projectorClick() {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 3200;
    f.Q.value = 2.0;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t, Math.random() * 0.4, 0.05);

    // subtle wood/relay body click
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.035);
    const og = c.createGain();
    og.gain.setValueAtTime(0.04, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    o.connect(og).connect(this.fx);
    o.start(t);
    o.stop(t + 0.045);
  }

  /** Soft film leader tick on each countdown number. */
  countdownTick(number = 3) {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;

    // Vintage sync pop (1000Hz sine burst with punchy mechanical click)
    const o = c.createOscillator();
    o.type = "sine";
    const freq = number === 1 ? 1200 : number === 2 ? 1000 : 850;
    o.frequency.setValueAtTime(freq, t);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.12, t + 0.003);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(og).connect(this.fx);
    o.start(t);
    o.stop(t + 0.07);

    // crisp mechanical tick
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3600;
    bp.Q.value = 2.5;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(0.14, t + 0.002);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    src.connect(bp).connect(bg).connect(this.fx);
    src.start(t, Math.random() * 0.4, 0.04);
  }

  /** Mechanical shutter click: two short filtered ticks (used by the camera visual). */
  click() {
    const c = this.ctx;
    if (!c || !this.fx || !this.noise) return;
    const t = c.currentTime;
    [0, 0.045].forEach((dt, i) => {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = i ? 2400 : 4200;
      f.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(i ? 0.2 : 0.28, t + dt + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.035);
      src.connect(f).connect(g).connect(this.fx!);
      src.start(t + dt, Math.random() * 0.5, 0.06);
    });
  }

  /** Stops any ongoing transient sound effects (risers, rewinds, clicks). */
  cancelFx() {
    if (this.ctx && this.riserGain) {
      const t = this.ctx.currentTime;
      this.riserGain.gain.cancelScheduledValues(t);
      this.riserGain.gain.setTargetAtTime(0, t, 0.02);
      this.riserGain = null;
    }
    if (this.rewindSrc) {
      try { this.rewindSrc.stop(); } catch { /* noop */ }
      this.rewindSrc = null;
    }
  }

  stop(fade = WISH.audio.tail) {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.stopCreditsMusic(fade);
    const c = this.ctx;
    if (!c || !this.bus) return;
    const t = c.currentTime;
    this.cancelFx();
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(0, t, fade / 4);
    this.src?.stop(t + fade + 0.2);
    this.src = null;
    this.ctx = null;
  }
}
