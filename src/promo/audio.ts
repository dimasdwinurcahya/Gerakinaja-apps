/**
 * Soundtrack for the SaaS launch film, synthesised deterministically with an OfflineAudioContext
 * (no samples or network): glitches, impacts, clock ticks, a riser into the drop, a 120 bpm drum and
 * bass bed, whooshes, UI clicks and a success chime. The narrator is a pre-rendered track baked
 * into the app (generated offline with ffmpeg's flite "rms" voice, pitched down ×0.8, slowed 4 %,
 * bass/presence EQ, compression and a short room echo) and is mixed in with the music ducked under it.
 *
 * The same AudioBuffer drives the live preview and is muxed into the exported MP4/WebM.
 */
import narrationUrl from './audio/narration-en.mp3';
import { LAUNCH_DURATION, NARRATION } from './timeline';

export interface SoundOptions {
  sfx: boolean;
  voice: boolean;
}

export const SAMPLE_RATE = 48000;

/* ---------- deterministic helpers ---------- */

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed: number) {
  const rnd = mulberry32(seed);
  const buf = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return buf;
}

function impulse(ctx: BaseAudioContext, seconds: number, decay: number) {
  const rnd = mulberry32(7);
  const len = Math.ceil(seconds * ctx.sampleRate);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/* ---------- synth voices ---------- */

class Synth {
  readonly noise: AudioBuffer;
  constructor(
    readonly ctx: OfflineAudioContext,
    readonly sfx: AudioNode,
    readonly music: AudioNode,
    readonly verb: AudioNode,
  ) {
    this.noise = noiseBuffer(ctx, 3, 1234);
  }

  private env(t: number, peak: number, attack: number, decay: number, out: AudioNode) {
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(peak, t + attack);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    gn.connect(out);
    return gn;
  }

  private noiseSrc(t: number, dur: number, offset = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, offset % 2.5, dur);
    return s;
  }

  private filter(type: BiquadFilterType, freq: number, q = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, out: AudioNode) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  kick(t: number, v = 1, out = this.music) {
    this.osc('sine', 160, 42, t, 0.14, this.env(t, 0.95 * v, 0.002, 0.42, out));
    this.noiseSrc(t, 0.02, t * 3)
      .connect(this.filter('highpass', 3000))
      .connect(this.env(t, 0.15 * v, 0.001, 0.02, out));
  }

  snare(t: number, v = 1) {
    const bp = this.filter('bandpass', 1900, 0.7);
    this.noiseSrc(t, 0.25, t * 7).connect(bp).connect(this.env(t, 0.42 * v, 0.002, 0.17, this.music));
    bp.connect(this.env(t, 0.12 * v, 0.002, 0.2, this.verb));
    this.osc('triangle', 210, 160, t, 0.08, this.env(t, 0.25 * v, 0.002, 0.08, this.music));
  }

  hat(t: number, v = 1, open = false) {
    this.noiseSrc(t, open ? 0.3 : 0.06, t * 11)
      .connect(this.filter('highpass', 7500))
      .connect(this.env(t, 0.13 * v, 0.001, open ? 0.22 : 0.035, this.music));
  }

  crash(t: number, v = 1) {
    const hp = this.filter('highpass', 4200);
    this.noiseSrc(t, 2.4, t * 5).connect(hp).connect(this.env(t, 0.22 * v, 0.003, 2.0, this.sfx));
    hp.connect(this.env(t, 0.1 * v, 0.003, 2.2, this.verb));
  }

  /** Cinematic hit: sub drop + filtered noise body + reverb tail. */
  impact(t: number, v = 1) {
    this.osc('sine', 95, 28, t, 1.3, this.env(t, 0.9 * v, 0.004, 1.4, this.sfx));
    this.osc('triangle', 70, 35, t, 0.5, this.env(t, 0.35 * v, 0.003, 0.5, this.sfx));
    const lp = this.filter('lowpass', 2400);
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.7);
    this.noiseSrc(t, 0.9, t * 13).connect(lp).connect(this.env(t, 0.5 * v, 0.002, 0.75, this.sfx));
    lp.connect(this.env(t, 0.35 * v, 0.002, 0.9, this.verb));
  }

  whoosh(t: number, dur: number, v = 1, rising = true) {
    const bp = this.filter('bandpass', 300, 1.4);
    bp.frequency.setValueAtTime(rising ? 300 : 5000, t);
    bp.frequency.exponentialRampToValueAtTime(rising ? 5000 : 260, t + dur);
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.5 * v, t + dur * 0.65);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pan = this.ctx.createStereoPanner();
    pan.pan.setValueAtTime(rising ? -0.6 : 0.6, t);
    pan.pan.linearRampToValueAtTime(rising ? 0.6 : -0.6, t + dur);
    this.noiseSrc(t, dur + 0.1, t * 17).connect(bp).connect(gn).connect(pan).connect(this.sfx);
    gn.connect(this.verb);
  }

  riser(t0: number, t1: number) {
    const dur = t1 - t0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.32, t1 - 0.02);
    g.gain.linearRampToValueAtTime(0, t1);
    g.connect(this.sfx);
    g.connect(this.verb);
    const lp = this.filter('lowpass', 400);
    lp.frequency.setValueAtTime(400, t0);
    lp.frequency.exponentialRampToValueAtTime(9000, t1);
    lp.connect(g);
    for (const det of [-9, 0, 7]) this.osc('sawtooth', 110, 880, t0, dur, lp).detune.value = det;
    const hp = this.filter('highpass', 800);
    hp.frequency.setValueAtTime(800, t0);
    hp.frequency.exponentialRampToValueAtTime(9000, t1);
    const ng = this.ctx.createGain();
    ng.gain.value = 0.35;
    this.noiseSrc(t0, dur, 3).connect(hp).connect(ng).connect(g);
  }

  glitch(t: number, dur: number, seed: number) {
    const rnd = mulberry32(seed);
    let x = t;
    while (x < t + dur) {
      const len = 0.018 + rnd() * 0.05;
      if (rnd() < 0.55) {
        this.osc('square', 120 + rnd() * 2400, 80 + rnd() * 1200, x, len, this.env(x, 0.16, 0.001, len, this.sfx));
      } else {
        this.noiseSrc(x, len, rnd() * 2)
          .connect(this.filter('bandpass', 400 + rnd() * 5000, 3))
          .connect(this.env(x, 0.45, 0.001, len, this.sfx));
      }
      x += len + rnd() * 0.02;
    }
  }

  click(t: number, v = 1) {
    this.osc('sine', 2400, 1200, t, 0.03, this.env(t, 0.18 * v, 0.001, 0.03, this.sfx));
  }

  pop(t: number, f = 600, v = 1) {
    this.osc('sine', f * 1.8, f, t, 0.09, this.env(t, 0.22 * v, 0.002, 0.12, this.sfx));
  }

  tick(t: number, v = 1) {
    this.noiseSrc(t, 0.015, t * 19)
      .connect(this.filter('bandpass', 3400, 8))
      .connect(this.env(t, 0.5 * v, 0.0005, 0.02, this.sfx));
  }

  buzz(t: number) {
    for (const k of [0, 0.17]) this.osc('square', 98, 96, t + k, 0.12, this.env(t + k, 0.09, 0.002, 0.12, this.sfx));
  }

  chime(t: number) {
    [76, 83, 88].forEach((n, i) => {
      const at = t + i * 0.07;
      this.osc('sine', midi(n), midi(n), at, 1.2, this.env(at, 0.16, 0.003, 1.1, this.sfx));
      this.osc('sine', midi(n + 12), midi(n + 12), at, 0.6, this.env(at, 0.05, 0.003, 0.5, this.verb));
    });
  }

  /** Rising "progress" sweep under the export bar. */
  zip(t0: number, t1: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.12, t1 - 0.05);
    g.gain.linearRampToValueAtTime(0, t1);
    g.connect(this.sfx);
    const lp = this.filter('lowpass', 600);
    lp.frequency.setValueAtTime(600, t0);
    lp.frequency.exponentialRampToValueAtTime(5000, t1);
    lp.connect(g);
    this.osc('sawtooth', 180, 1400, t0, t1 - t0, lp);
  }

  /** Dark sustained drone for the problem act. */
  drone(t0: number, t1: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 1.2);
    g.gain.setValueAtTime(0.16, t1 - 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    g.connect(this.music);
    const lp = this.filter('lowpass', 220);
    lp.frequency.setValueAtTime(220, t0);
    lp.frequency.linearRampToValueAtTime(520, t1);
    lp.connect(g);
    const voices: [number, number][] = [
      [33, -6],
      [33, 6],
      [40, 0],
      [45, 3],
    ];
    for (const [n, det] of voices) this.osc('sawtooth', midi(n), midi(n), t0, t1 - t0, lp).detune.value = det;
  }

  bass(t: number, note: number, dur: number) {
    const lp = this.filter('lowpass', 1400, 6);
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(200, t + dur);
    lp.connect(this.env(t, 0.32, 0.005, dur, this.music));
    this.osc('sawtooth', midi(note), midi(note), t, dur, lp);
    this.osc('square', midi(note - 12), midi(note - 12), t, dur, lp);
  }

  pad(t0: number, t1: number, notes: number[], v = 0.05) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.4);
    g.gain.setValueAtTime(v, t1 - 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    g.connect(this.music);
    g.connect(this.verb);
    const lp = this.filter('lowpass', 2200);
    lp.connect(g);
    for (const n of notes) for (const det of [-8, 8]) this.osc('sawtooth', midi(n), midi(n), t0, t1 - t0, lp).detune.value = det;
  }
}

/* ---------- score (seconds match the beats in ./launch.ts) ---------- */

const BEAT = 0.5; // 120 bpm
const DROP = 12.0;

function score(s: Synth) {
  // Open: the dashboard glitches away.
  s.whoosh(0.15, 0.35, 0.7);
  s.glitch(0.48, 0.32, 11);
  s.impact(0.5, 0.8);

  // Problem act — dark drone, a hit on every claim, a heartbeat kick.
  s.drone(0.5, 11.8);
  for (let t = 1.0; t < 9.5; t += 1.0) s.kick(t, 0.55);
  for (let i = 0; i < 8; i++) s.pop(0.6 + i * 0.12, 260 + i * 15, 0.6);
  s.impact(2.7, 0.9);
  s.glitch(2.72, 0.12, 21);
  for (let i = 0; i < 8; i++) s.click(3.1 + i * 0.12, 0.7);
  s.impact(4.6, 0.95);
  s.buzz(5.0);
  s.buzz(5.45);
  s.buzz(5.8);
  s.glitch(5.8, 0.18, 31);
  s.impact(6.2, 1);
  // Clock ticks accelerating.
  let t = 6.3;
  let gap = 0.32;
  while (t < 9.3) {
    s.tick(t, 0.8);
    t += gap;
    gap = Math.max(0.045, gap * 0.9);
  }
  s.whoosh(9.2, 0.5, 0.6, false);

  // Turn: riser into silence, then the drop.
  s.riser(9.9, 11.85);
  s.impact(DROP, 1.25);
  s.crash(DROP, 1.1);
  s.whoosh(DROP - 0.4, 0.4, 0.8);

  // Drop: 120 bpm bed (Am – F – C – G) until the call to action.
  const prog: [number, number[]][] = [
    [45, [57, 60, 64]],
    [41, [53, 57, 60]],
    [48, [55, 60, 64]],
    [43, [55, 59, 62]],
  ];
  for (let bar = 0; bar < 8; bar++) {
    const t0 = DROP + bar * 4 * BEAT;
    if (t0 >= 28) break;
    const [root, chord] = prog[bar % 4];
    s.pad(t0, t0 + 4 * BEAT, chord, 0.035);
    for (let b = 0; b < 4; b++) {
      const tb = t0 + b * BEAT;
      s.kick(tb, b === 0 ? 1 : 0.85);
      if (b % 2 === 1) s.snare(tb);
      s.hat(tb + BEAT / 2, 0.9, b === 3);
      s.hat(tb, 0.5);
      s.bass(tb, root, BEAT * 0.45);
      s.bass(tb + BEAT / 2, root + (b === 3 ? 7 : 0), BEAT * 0.4);
    }
  }
  // Montage accents.
  s.whoosh(14.0, 0.35, 0.8);
  for (let i = 0; i < 8; i++) s.pop(16.0 + i * 0.1, 500 + i * 60, 0.8);
  [17.5, 18.0, 18.5, 19.0].forEach((x) => s.click(x, 1.2));
  s.whoosh(19.4, 0.35, 0.8);
  s.zip(20.1, 21.55);
  s.chime(21.6);
  [22.0, 22.15, 22.3, 22.45].forEach((x, i) => s.pop(x, 700 + i * 120));
  // Call to action.
  s.whoosh(23.9, 0.5, 0.9);
  s.impact(24.4, 1.1);
  s.crash(24.4, 0.8);
  s.pad(24.4, 28.4, [57, 64, 69, 72], 0.05);
  // Close: back to the dashboard.
  s.whoosh(28.5, 0.7, 0.8, false);
  s.click(29.45, 0.6);
}

/* ---------- building ---------- */

let narration: Promise<ArrayBuffer> | null = null;
const cache = new Map<string, Promise<AudioBuffer | null>>();

function loadNarration() {
  narration ??= fetch(narrationUrl).then((r) => {
    if (!r.ok) throw new Error('Narration track missing');
    return r.arrayBuffer();
  });
  narration.catch(() => (narration = null));
  return narration;
}

async function render(opts: SoundOptions): Promise<AudioBuffer | null> {
  if (!opts.sfx && !opts.voice) return null;
  const ctx = new OfflineAudioContext(2, Math.round(LAUNCH_DURATION * SAMPLE_RATE), SAMPLE_RATE);
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -10;
  master.ratio.value = 4;
  master.attack.value = 0.003;
  master.release.value = 0.2;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  master.connect(out).connect(ctx.destination);

  if (opts.sfx) {
    const sfx = ctx.createGain();
    sfx.gain.value = 0.85;
    sfx.connect(master);
    const music = ctx.createGain();
    music.gain.value = 0.7;
    music.connect(master);
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 2.2, 3);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.35;
    verb.connect(verbOut).connect(master);
    // Duck the music under the narrator.
    if (opts.voice) {
      for (const l of NARRATION) {
        music.gain.setTargetAtTime(0.38, Math.max(0, l.start - 0.08), 0.05);
        music.gain.setTargetAtTime(0.7, l.start + l.dur, 0.25);
      }
    }
    score(new Synth(ctx, sfx, music, verb));
  }

  if (opts.voice) {
    const data = await loadNarration();
    const src = ctx.createBufferSource();
    src.buffer = await ctx.decodeAudioData(data.slice(0));
    const vg = ctx.createGain();
    vg.gain.value = 1.15;
    src.connect(vg).connect(master);
    src.start(0);
  }
  const buf = await ctx.startRendering();
  // Keep peaks at or below -1 dBFS so the lossy encoders never clip on the big hits.
  const CEILING = 0.89;
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  if (peak > CEILING) {
    const k = CEILING / peak;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
  }
  return buf;
}

/** Renders (once per option set) the launch film's soundtrack. Resolves to null when everything is off. */
export function buildSoundtrack(opts: SoundOptions): Promise<AudioBuffer | null> {
  const key = `${opts.sfx ? 1 : 0}${opts.voice ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    p = render(opts);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

/** Copies [from, to) seconds of a buffer into a new AudioBuffer (for chunked encoding). */
export function sliceBuffer(buf: AudioBuffer, from: number, to: number): AudioBuffer {
  const a = Math.max(0, Math.round(from * buf.sampleRate));
  const b = Math.min(buf.length, Math.round(to * buf.sampleRate));
  const out = new AudioBuffer({ length: Math.max(1, b - a), numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < buf.numberOfChannels; ch++) out.copyToChannel(buf.getChannelData(ch).subarray(a, b), ch);
  return out;
}

/* ---------- live preview ---------- */

/** Plays a soundtrack in sync with an external clock (seek, pause and loop aware). */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private src: AudioBufferSourceNode | null = null;
  private startedAt = 0;
  private buffer: AudioBuffer | null = null;

  setBuffer(buf: AudioBuffer | null) {
    if (buf === this.buffer) return;
    this.stop();
    this.buffer = buf;
  }

  /** Call on every clock change. Starts, stops or re-syncs playback as needed. */
  sync(time: number, playing: boolean, muted: boolean) {
    if (!this.buffer || !playing || muted) {
      this.stop();
      return;
    }
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const pos = this.ctx.currentTime - this.startedAt;
    if (!this.src || Math.abs(pos - time) > 0.15) this.start(time);
  }

  private start(time: number) {
    if (!this.ctx || !this.buffer) return;
    this.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.ctx.destination);
    const offset = Math.max(0, Math.min(this.buffer.duration - 0.01, time));
    src.start(0, offset);
    this.startedAt = this.ctx.currentTime - offset;
    this.src = src;
  }

  stop() {
    if (!this.src) return;
    try {
      this.src.stop();
    } catch {
      /* already stopped */
    }
    this.src.disconnect();
    this.src = null;
  }

  dispose() {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}
