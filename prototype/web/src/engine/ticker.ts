/**
 * One shared animation loop for the whole page (INTERACTION_AND_3D_SPEC §5 rule 3).
 * GSAP's ticker owns the single requestAnimationFrame; everything else (Lenis, the hero
 * scene, the cursor, the hover preview, the frame sampler) subscribes here.
 * dt is in seconds, clamped to 1/20 s so a background tab never causes a jump.
 */
import { gsap } from 'gsap';

/**
 * `dt` (s, clamped) and `time` (s) come from GSAP's clock, read when the callback runs (smooth for animation);
 * `frameMs` is the frame's own vsync timestamp from requestAnimationFrame, which shows dropped frames as they really
 * are (the quality governor must measure with it: callback times smooth a dropped frame away, run 3 QA-05).
 */
export type TickFn = (dt: number, time: number, frameMs: number) => void;

const MAX_DT = 1 / 20;
const subs: TickFn[] = [];
let lastTime = -1;
let started = false;

function onTick(time: number, _delta?: number, _frame?: number, rafTs?: unknown) {
  const raw = lastTime < 0 ? 1 / 60 : time - lastTime;
  lastTime = time;
  const dt = raw > MAX_DT ? MAX_DT : raw < 0 ? 0 : raw;
  const frameMs = typeof rafTs === 'number' ? rafTs : time * 1000;
  for (let i = 0; i < subs.length; i++) subs[i]!(dt, time, frameMs);
}

function ensureStarted() {
  if (started) return;
  started = true;
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add(onTick);
}

/** Subscribe; returns an unsubscribe function. Order = priority (lower runs first). */
export function addTick(fn: TickFn, priority = 0): () => void {
  ensureStarted();
  (fn as TickFn & { __p?: number }).__p = priority;
  subs.push(fn);
  subs.sort((a, b) => ((a as TickFn & { __p?: number }).__p ?? 0) - ((b as TickFn & { __p?: number }).__p ?? 0));
  return () => {
    const i = subs.indexOf(fn);
    if (i >= 0) subs.splice(i, 1);
  };
}

/** Exponential, frame-rate independent damping factor (spec §5 rule 2). */
export function damp(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}
