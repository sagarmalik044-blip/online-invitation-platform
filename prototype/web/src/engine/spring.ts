/**
 * Frame-rate independent spring-damper helpers (INTERACTION_AND_3D_SPEC §5, L-31 "gather, never scatter").
 * Critically damped springs move toward a formation target and settle without overshoot; the
 * under-damped variant adds one soft overshoot for "lock into place" moments. Both use the exact
 * analytic solution, so any dt gives the same curve (no per-frame constants).
 */

/** In-place state for a scalar spring. */
export interface Spring1 {
  x: number;
  v: number;
}

const LN2 = Math.LN2;

/**
 * Critically damped spring toward `target`. `halflife` = seconds to cover half the remaining distance.
 * Writes the new position and velocity into `s`.
 */
export function springCrit(s: Spring1, target: number, halflife: number, dt: number): void {
  const y = (4 * LN2) / Math.max(halflife, 1e-4) / 2;
  const j0 = s.x - target;
  const j1 = s.v + j0 * y;
  const eydt = Math.exp(-y * dt);
  s.x = eydt * (j0 + j1 * dt) + target;
  s.v = eydt * (s.v - j1 * y * dt);
}

/**
 * Under-damped spring (one soft overshoot). `freq` in Hz, `damping` ratio 0..1 (0.6 to 0.8 reads as "lock").
 */
export function springUnder(s: Spring1, target: number, freq: number, damping: number, dt: number): void {
  const w = 2 * Math.PI * freq;
  const z = Math.min(Math.max(damping, 0.01), 0.999);
  const wd = w * Math.sqrt(1 - z * z);
  const x0 = s.x - target;
  const v0 = s.v;
  const e = Math.exp(-z * w * dt);
  const c = Math.cos(wd * dt);
  const sn = Math.sin(wd * dt);
  const a = x0;
  const b = (v0 + z * w * x0) / wd;
  s.x = target + e * (a * c + b * sn);
  s.v = e * (-z * w * (a * c + b * sn) + (-a * wd * sn + b * wd * c));
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
/** Remap x from [a,b] to [0,1], clamped. */
export const range = (a: number, b: number, x: number) => clamp01((x - a) / (b - a));

/* Easing set matched to the reference's timing character: long soft settle, nothing linear. */
export const ease = {
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outQuart: (t: number) => 1 - Math.pow(1 - t, 4),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutQuart: (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  /** ease-out with one gentle overshoot (lock into place) */
  outBack: (t: number, s = 1.25) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
};
