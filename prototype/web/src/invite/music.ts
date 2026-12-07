/**
 * Invitation music (FR-REN-10, FR-CUST-10). A template's own tracks are made in the browser: a tanpura-like drone and
 * a santoor-like melody in a raga's notes, played with the Web Audio API, so nothing is downloaded and no third-party
 * licence applies. The platform's music library (music-library.json, FR-MED-10) adds recorded tracks of kind "file",
 * CC0 or public domain, each with its manifest row; they stream as they play (nothing is fetched before the tap).
 * Either starts only after a tap (browsers allow sound only after a user gesture), pauses while the page is hidden,
 * and takes its volume and timings from the track (R-1).
 */
import library from './music-library.json';

export interface MusicPreset {
  /** the tonic's frequency in hertz (Sa) */
  sa: number;
  /** the raga's notes as semitones above Sa, low to high, within one octave */
  scale: number[];
  /** beats per minute of the melody */
  tempo: number;
  /** note lengths to choose from, in beats */
  beats: number[];
  /** notes per phrase, smallest and largest */
  phrase: number[];
  /** silence between phrases, in beats */
  rest: number;
  /** loudness, 0 to 1 */
  volume: number;
  /** seconds between two plucks of the drone */
  dronePulse: number;
  /** a number that makes the same melody every time */
  seed: number;
}
export interface Track {
  id: string;
  name: Record<string, string>;
  /** 'generated': played by this code from the preset; 'file': a recording from the music library */
  kind: string;
  licence: string;
  preset?: MusicPreset;
  /** a recording's address (kind 'file') */
  src?: string;
  /** a recording's loudness, 0 to 1 */
  volume?: number;
}
/** what the invitation and the studio need of any track's player */
export interface Player {
  start(): void;
  setMuted(m: boolean): void;
  stop(): void;
}
/** the platform's recorded tracks (FR-MED-10), offered by every template after its own */
export const LIBRARY = library.tracks as Track[];

export class Music implements Player {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** the hall's input: every note is sent here as well as straight out */
  private hall: ConvolverNode | null = null;
  private timer = 0;
  private next = 0;
  private droneNext = 0;
  private droneStep = 0;
  private notesLeft = 0;
  private degree = 0;
  private rng: () => number;
  private onVis = () => (document.hidden ? void this.ctx?.suspend() : !this.muted && void this.ctx?.resume());
  muted = false;

  constructor(private p: MusicPreset) {
    let s = p.seed >>> 0 || 1;
    this.rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  /** call from a tap or click */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(this.p.volume, ctx.currentTime + 2.5);
    master.connect(ctx.destination);
    // a small hall: a decaying noise impulse
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (this.rng() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    verb.connect(wet).connect(master);
    this.master = master;
    this.hall = verb;
    this.next = ctx.currentTime + 1.2;
    this.droneNext = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 120);
    document.addEventListener('visibilitychange', this.onVis);
  }

  setMuted(m: boolean) {
    this.muted = m;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(m ? 0 : this.p.volume, now + 0.4);
    if (m) window.setTimeout(() => this.muted && void ctx.suspend(), 450);
    else void ctx.resume();
  }

  stop() {
    window.clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVis);
    void this.ctx?.close();
    this.ctx = null;
  }

  private freq(degree: number) {
    const n = this.p.scale.length;
    const oct = Math.floor(degree / n);
    const semis = this.p.scale[((degree % n) + n) % n]! + 12 * oct;
    return this.p.sa * 2 ** (semis / 12);
  }

  /** a plucked string: a bright start that mellows and fades (santoor or tanpura, by its settings) */
  private pluck(at: number, f: number, dur: number, level: number, bright: number, type: OscillatorType) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(level, at + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * bright, at);
    lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.2), at + dur * 0.7);
    lp.connect(out);
    for (const [mult, g, det] of [
      [1, 1, 0],
      [2, 0.35, 3],
      [3, 0.12, -4],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start(at);
      o.stop(at + dur + 0.05);
    }
    out.connect(this.master!);
    out.connect(this.hall!);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const ahead = ctx.currentTime + 0.6;
    // the drone: Pa (low), Sa, Sa, Sa (low), as a tanpura is played
    const dronePattern = [this.p.sa * 2 ** (7 / 12) / 2, this.p.sa, this.p.sa, this.p.sa / 2];
    while (this.droneNext < ahead) {
      this.pluck(this.droneNext, dronePattern[this.droneStep % 4]! / 2, this.p.dronePulse * 3.2, 0.11, 6, 'sawtooth');
      this.droneStep++;
      this.droneNext += this.p.dronePulse;
    }
    // the melody: phrases that move mostly by step and come home to Sa or Pa
    const beat = 60 / this.p.tempo;
    const n = this.p.scale.length;
    while (this.next < ahead) {
      if (this.notesLeft <= 0) {
        const [lo = 4, hi = 8] = this.p.phrase;
        this.notesLeft = lo + Math.floor(this.rng() * (hi - lo + 1));
        this.next += this.p.rest * beat;
        continue;
      }
      const r = this.rng();
      const stepBy = r < 0.38 ? 1 : r < 0.76 ? -1 : r < 0.88 ? 2 : r < 0.96 ? -2 : 0;
      this.degree = Math.max(-2, Math.min(n + 4, this.degree + stepBy));
      this.notesLeft--;
      if (this.notesLeft === 0) {
        // end the phrase on Sa or Pa (the fifth) nearest to where the melody is
        const pa = this.p.scale.indexOf(7);
        const home = [0, n, pa >= 0 ? pa : 0, -n + (pa >= 0 ? pa : 0)];
        this.degree = home.reduce((a, b) => (Math.abs(b - this.degree) < Math.abs(a - this.degree) ? b : a));
      }
      const len = this.p.beats[Math.floor(this.rng() * this.p.beats.length)]! * beat;
      this.pluck(this.next, this.freq(this.degree) * 2, Math.max(1.2, len * 2.2), 0.16, 9, 'triangle');
      // a soft repeat, as a santoor player does on long notes
      if (len >= beat * 2) this.pluck(this.next + len / 2, this.freq(this.degree) * 2, 1.1, 0.07, 7, 'triangle');
      this.next += len;
    }
  }
}

/**
 * A recorded track (kind 'file'): an audio element that loops, streams as it plays (nothing preloaded), fades in,
 * mutes with a short fade and pauses while the page is hidden.
 */
class FilePlayer implements Player {
  private a: HTMLAudioElement | null = null;
  private fade = 0;
  private muted = false;
  private onVis = () => {
    const a = this.a;
    if (!a) return;
    if (document.hidden) a.pause();
    else if (!this.muted) void a.play().catch(() => {});
  };
  constructor(
    private src: string,
    private volume: number,
  ) {}
  start() {
    if (this.a) return;
    const a = new Audio();
    a.preload = 'none';
    a.loop = true;
    a.volume = 0;
    a.src = this.src;
    this.a = a;
    void a.play().catch(() => {});
    this.ramp(this.volume, 2500);
    document.addEventListener('visibilitychange', this.onVis);
  }
  private ramp(to: number, ms: number, then?: () => void) {
    window.clearInterval(this.fade);
    const a = this.a;
    if (!a) return;
    const from = a.volume;
    const t0 = performance.now();
    this.fade = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) {
        window.clearInterval(this.fade);
        then?.();
      }
    }, 50);
  }
  setMuted(m: boolean) {
    this.muted = m;
    const a = this.a;
    if (!a) return;
    if (m) this.ramp(0, 400, () => this.muted && a.pause());
    else {
      void a.play().catch(() => {});
      this.ramp(this.volume, 400);
    }
  }
  stop() {
    window.clearInterval(this.fade);
    document.removeEventListener('visibilitychange', this.onVis);
    if (this.a) {
      this.a.pause();
      this.a.removeAttribute('src');
      this.a.load();
    }
    this.a = null;
  }
}

/** the player for a track: a recording, or the music made from a preset */
export function playerFor(t: Track): Player | null {
  if (t.kind === 'file' && t.src) return new FilePlayer(t.src, t.volume ?? 0.5);
  return t.preset ? new Music(t.preset) : null;
}

/** every track a template offers: its own, then the platform's library */
export const tracksFor = (own: Track[]): Track[] => [...own, ...LIBRARY];

/** the track the event plays: the host's choice, the template's default, or none ("off") */
export function trackFor(tracks: Track[], fallback: string, choice: string | null): Track | null {
  if (choice === 'off') return null;
  return tracks.find((t) => t.id === (choice ?? fallback)) ?? null;
}
