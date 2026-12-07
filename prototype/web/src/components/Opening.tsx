import { useEffect, useRef, useState } from 'react';
import { addTick, damp } from '../engine/ticker';
import { bootProgress, markRevealed, registerBootTask } from '../app/boot';
import { opening, skipOpening, timing } from '../app/opening';
import { config, useLang } from '../app/i18n';
import { lockScroll, scrollToTop } from '../engine/scroll';
import { journey, releaseJourney } from '../engine/journey';
import { clamp01, ease, range, smoothstep } from '../engine/spring';
import { useTier } from '../app/useTier';
import { is3D } from '../engine/tier';

/**
 * The counter's course (config `opening.counter`): the reference's measured course over the counter's whole run, from
 * the first 1 to 100 at the lock (`curve`: [share of that run, counter share]). The last 3 percent always take
 * `tailMs`, ending at the lock. The run starts while the page still loads, so its share already spent when the gather
 * begins depends on the loading time: the low plateau then continues while that share is below `plateauEnd`, and when
 * the loading took longer the rest of the course up to 97 is fitted into the time left (it never jumps ahead).
 */
const COUNTER = config.opening.counter;
/** the share of the run at which the reference's course reaches 97 */
const C97 = (COUNTER.curve as [number, number][]).find((p) => p[1] >= 0.97)?.[0] ?? 0.86;
/**
 * The odometer always rolls forward, like a real one (9 to 0 is one step, never nine steps back): each digit strip
 * holds the ten digits REPEAT times, enough for the counter's whole run from 0 to 100 without resetting.
 */
const REPEAT = 11;
const STRIP = '0123456789'.repeat(REPEAT);
function counterCurve(g: number): number {
  const P = COUNTER.curve as [number, number][];
  if (g <= P[0]![0]) return P[0]![1];
  for (let i = 1; i < P.length; i++) {
    const [b, vb] = P[i]!;
    if (g <= b) {
      const [a, va] = P[i - 1]!;
      return va + ((vb - va) * (g - a)) / Math.max(1e-6, b - a);
    }
  }
  return P[P.length - 1]![1];
}

/**
 * The opening ("name in light", brief Part C), DOM side: an obsidian screen with a hairline gold progress line
 * and a rolling three-digit counter at the bottom left. On the 3D tiers the wordmark itself is drawn by the
 * shared canvas behind this layer; on the 2d tier the same choreography runs on DOM letters; under reduced
 * motion (static tier) the 2D wordmark quietly fades in and out. Any key or click skips (the rest of the beat
 * plays at speed, it never cuts).
 */
export function Opening() {
  const { c } = useLang();
  const { tier } = useTier();
  const [mode] = useState<'3d' | '2d' | 'static'>(() => (tier === 'static' ? 'static' : is3D(tier) ? '3d' : '2d'));
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const digits = useRef<(HTMLSpanElement | null)[]>([]);
  const line = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const word2dMode = mode !== '3d';

  useEffect(() => {
    const el = root.current!;
    scrollToTop(true);
    lockScroll(true);
    const fonts = Promise.all([
      document.fonts.load('640 64px "Bricolage Grotesque Variable"'),
      document.fonts.load('italic 400 64px "Instrument Serif"'),
    ]).catch(() => []);
    registerBootTask(fonts, 1);
    let fontsDone = false;
    // the counter and status appear only once the display font is ready (no fallback-font flash, QA-06)
    fonts.then(() => {
      fontsDone = true;
      el.classList.add('is-fonts');
    });
    let shown = 0;
    let lastN = -1;
    // the counter's run: when it first showed 1, and how long it had run when the gather began (s)
    let tFirst = 0;
    let loadSec = 0;
    let uStart = 0;
    let finished = false;
    let tStatic = 0;
    const freezeParam = new URLSearchParams(window.location.search).get('freeze');
    const freezeAt = freezeParam !== null && !Number.isNaN(Number(freezeParam)) ? Number(freezeParam) : -1;
    const letters = word2dMode ? Array.from(word.current?.querySelectorAll<HTMLSpanElement>('[data-l]') ?? []) : [];
    const sweep = word.current?.querySelector<HTMLSpanElement>('.op-sweep') ?? null;

    const finish = () => {
      if (finished) return;
      finished = true;
      timing.done = Math.round(performance.now());
      opening.phase = 'done';
      releaseJourney();
      lockScroll(false);
      markRevealed();
      el.classList.add('is-done');
      window.setTimeout(() => setGone(true), 900);
    };

    // each strip's position in slots (forward only)
    const pos = [0, 0, 0];
    let lastStep = -1e9;
    const setCounter = (v: number) => {
      const n = Math.min(100, Math.floor(v * 100 + 1e-4));
      if (n === lastN) return;
      lastN = n;
      if (n >= 1 && !tFirst) tFirst = performance.now();
      const s = String(n).padStart(3, '0');
      for (let i = 0; i < 3; i++) {
        const want = Number(s[i]);
        const cur = pos[i]! % 10;
        if (want === cur) continue;
        pos[i] = Math.min(STRIP.length - 1, pos[i]! - cur + (want > cur ? want : 10 + want));
        const d = digits.current[i];
        if (d) d.style.transform = `translate3d(0, ${((-pos[i]! / STRIP.length) * 100).toFixed(4)}%, 0)`;
      }
      el.setAttribute('aria-valuenow', String(n));
      if (line.current) line.current.style.transform = `scaleX(${(n / 100).toFixed(3)})`;
    };

    // the beat keeps real time on a slow device: the shared tick's dt stops at 1/20 s per frame, which stretched the
    // 3.9 s beat to almost a minute at 2 to 5 frames per second (the audit's A2-01); a frame still counts at most
    // 0.25 s, so a tab that comes back from the background does not jump
    let lastFrame = -1;
    const un = addTick((dt, _time, frameMs) => {
      const realDt = lastFrame < 0 ? dt : Math.min(0.25, Math.max(0, (frameMs - lastFrame) / 1000));
      lastFrame = frameMs;
      if (finished) return;
      if (mode === 'static') {
        tStatic += realDt;
        const hold = config.opening.staticHoldMs / 1000;
        const o = Math.min(smoothstep(0, 0.35, tStatic), 1 - smoothstep(0.35 + hold, 0.7 + hold, tStatic));
        if (word.current) word.current.style.opacity = o.toFixed(3);
        setCounter(clamp01(tStatic / (0.35 + hold)));
        if (tStatic > 0.75 + hold || opening.skipped) finish();
        return;
      }
      const real = bootProgress().ratio;
      const ready = mode === '3d' ? opening.ready : fontsDone;
      if (opening.phase === 'loading') {
        // the counter follows real work and never runs ahead of it; it stays low until the gather (reference B02)
        const target = Math.min(real, COUNTER.loadingCap);
        shown += (target - shown) * damp(5, dt);
        if (ready) {
          timing.ready = Math.round(performance.now());
          opening.phase = 'gather';
          opening.t = 0;
          opening.target = journey.mounted ? 'journey' : 'reveal';
          loadSec = tFirst ? (performance.now() - tFirst) / 1000 : 0;
          uStart = loadSec / (loadSec + opening.lockAt);
          el.classList.add('is-gathering');
          if (status.current) status.current.textContent = '';
        }
      } else {
        opening.t += realDt * opening.speed;
        // review aid: ?freeze=2.4 holds the beat at 2.4 s so a frame can be inspected
        if (freezeAt >= 0 && opening.t > freezeAt) opening.t = freezeAt;
        // share of the counter's run (from its first 1 to 100 at the lock); the last 3 percent take tailMs before the
        // lock, and the course up to 97 fills the time before that (its plateau shortened by the loading time)
        const run = loadSec + opening.lockAt;
        const u = clamp01((loadSec + opening.t) / run);
        const u97 = Math.max(uStart, 1 - COUNTER.tailMs / 1000 / run);
        const pe = COUNTER.plateauEnd;
        let uc: number;
        if (u >= u97) uc = C97 + ((u - u97) * (1 - C97)) / Math.max(1e-6, 1 - u97);
        else if (uStart <= pe) uc = (u * C97) / u97;
        else uc = pe + ((u - uStart) * (C97 - pe)) / Math.max(1e-6, u97 - uStart);
        // in steps of stepMs (the digits then roll once per step, as on the reference), or continuously when 0; a step
        // always falls where the last 3 percent begin and at 100
        const now = performance.now();
        const tailNow = u >= u97 && shown < 0.97;
        if (!COUNTER.stepMs || u >= 1 || tailNow || now - lastStep >= COUNTER.stepMs) {
          // before the last 3 percent the course is read leadMs ahead: the digits take rollMs to land, so what is seen
          // then follows the course (the last 3 percent keep their timing to the lock)
          const lead = u < u97 ? (COUNTER.leadMs ?? 0) / 1000 / run : 0;
          shown = Math.max(shown, counterCurve(u < u97 ? Math.min(C97, uc + lead) : uc));
          lastStep = now;
        }
        if (opening.t >= opening.lockAt) el.classList.add('is-locked');
        if (opening.t >= opening.pushAt && opening.phase === 'gather') {
          opening.phase = 'push';
          el.classList.add('is-pushing');
        }
        if (opening.t >= opening.endAt) finish();
      }
      setCounter(shown);
      if (word2dMode) pose2d(letters, sweep, opening.t, opening.phase === 'loading' ? -1 : opening.t);
    }, 0);

    // skip by any key or click (the beat finishes at speed)
    const onSkip = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.key === 'Tab' || e.altKey || e.metaKey || e.ctrlKey)) {
        skipOpening();
        return;
      }
      skipOpening();
    };
    window.addEventListener('keydown', onSkip);
    window.addEventListener('pointerdown', onSkip);
    return () => {
      un();
      window.removeEventListener('keydown', onSkip);
      window.removeEventListener('pointerdown', onSkip);
    };
  }, [mode, word2dMode]);

  if (gone) return null;
  const name = c.brand.name;
  return (
    <div
      ref={root}
      className={`opening opening--${mode}`}
      role="progressbar"
      aria-label={c.opening.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      {word2dMode && (
        <div ref={word} className="op-word" aria-hidden="true">
          <span className="op-glow" />
          <span className="op-letters">
            {Array.from(name).map((ch, i) => (
              <span key={i} data-l={i} className={i >= c.brand.wordA.length ? 'is-b' : undefined}>
                {ch}
              </span>
            ))}
          </span>
          <span className="op-sweep" />
        </div>
      )}
      <div className="op-foot" aria-hidden="true">
        <div className="op-count tabular">
          {[0, 1, 2].map((i) => (
            <span key={i} className="op-digit">
              <span ref={(r) => void (digits.current[i] = r)} className="op-strip">
                {STRIP.split('').map((d, k) => (
                  <span key={k}>{d}</span>
                ))}
              </span>
            </span>
          ))}
        </div>
        <div className="op-side">
          <p ref={status} className="op-status t-eyebrow">
            {c.opening.status}
          </p>
          <p className="op-skip">{c.opening.skip}</p>
        </div>
      </div>
      <div className="op-line">
        <div ref={line} className="op-line-fill" />
      </div>
    </div>
  );
}

/** 2d tier: the same arrive-and-lock choreography on DOM letters (transform and opacity only). */
function pose2d(letters: HTMLSpanElement[], sweep: HTMLSpanElement | null, t: number, started: number) {
  const n = letters.length;
  const span = Math.max(0.6, opening.lockAt - 1.1);
  for (let i = 0; i < n; i++) {
    const L = letters[i]!;
    if (started < 0) {
      L.style.opacity = '0';
      continue;
    }
    const start = (i / Math.max(1, n - 1)) * span;
    const q = clamp01((t - start) / 1.1);
    const e = ease.outQuart(q);
    const th = i * 2.399 + 0.6;
    const x = Math.cos(th) * 70 * (1 - e);
    const y = Math.sin(th) * 46 * (1 - e) + 30 * (1 - e);
    const s = 0.4 + 0.6 * e;
    const push = range(opening.pushAt, opening.endAt, t);
    const mid = n / 2;
    const side = i < mid ? -1 : 1;
    const dp = ease.inOutCubic(range(0, 0.55, push));
    const back = ease.inOutCubic(range(0.45, 1, push));
    const px = side * dp * 90 * (1 - back);
    L.style.opacity = (smoothstep(0, 0.35, q) * (1 - 0.6 * dp * (1 - back))).toFixed(3);
    L.style.transform = `translate3d(${(x + px).toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)}) rotate(${((1 - e) * (i % 2 ? 14 : -14)).toFixed(2)}deg)`;
  }
  if (sweep) {
    const sw = range(opening.lockAt - 0.25, opening.lockAt + 0.85, t);
    sweep.style.transform = `translate3d(${(-60 + sw * 220).toFixed(1)}%, 0, 0)`;
    sweep.style.opacity = (Math.sin(Math.PI * sw) * 0.9).toFixed(3);
  }
}
