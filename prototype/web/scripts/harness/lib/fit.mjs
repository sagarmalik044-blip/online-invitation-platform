// Numeric helpers for the harness: series extraction, step responses, exponential fits, motion
// segments, easing curves. Pure functions, no dependencies.

export const median = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); if (!b.length) return NaN; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
export const mean = (a) => { const b = a.filter(Number.isFinite); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : NaN; };
export const r = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

// value of field `fi` (and sub-index `si`) of element `ei` of probe `pid` at every frame
export function series(rec, pid, ei, fi, si) {
  const frames = rec.data?.[pid] || [];
  return frames.map((row) => {
    const el = row?.[ei];
    if (!el) return NaN;
    const f = el[fi];
    if (si === undefined) return typeof f === 'number' ? f : parseFloat(f);
    return Array.isArray(f) ? f[si] : NaN;
  });
}
export const count = (rec, pid) => Math.max(0, ...(rec.data?.[pid] || []).map((row) => (row ? row.length : 0)));

// first input event of a type after the recording start
export function eventTimes(rec, type) { return (rec.events || []).filter((e) => e[1] === type).map((e) => e[0]); }

export function interp(t, y, at) {
  if (at <= t[0]) return y[0];
  for (let i = 1; i < t.length; i++) if (t[i] >= at) { const k = (at - t[i - 1]) / (t[i] - t[i - 1] || 1); return y[i - 1] + (y[i] - y[i - 1]) * k; }
  return y[y.length - 1];
}

// linear regression of ln(remaining) against time (seconds): returns the decay rate lambda (1/s)
export function decayRate(t, rem, lo = 0.05, hi = 0.9) {
  const pts = [];
  for (let i = 0; i < t.length; i++) if (rem[i] > lo && rem[i] < hi) pts.push([t[i] / 1000, Math.log(rem[i])]);
  if (pts.length < 3) return NaN;
  const n = pts.length, sx = pts.reduce((s, p) => s + p[0], 0), sy = pts.reduce((s, p) => s + p[1], 0);
  const sxx = pts.reduce((s, p) => s + p[0] * p[0], 0), sxy = pts.reduce((s, p) => s + p[0] * p[1], 0);
  return -(n * sxy - sx * sy) / (n * sxx - sx * sx);
}

// response of a position series to an input at time tIn
export function stepResponse(t, y, tIn) {
  // a rAF timestamp is the frame start, which can precede the input handler of the same frame:
  // the rest position is taken from a frame at least 18 ms before the input
  const i0 = Math.max(0, t.findIndex((x) => x >= tIn - 18) - 1);
  const y0 = y[i0];
  const tail = y.slice(-8).filter(Number.isFinite);
  const yEnd = median(tail);
  const D = yEnd - y0;
  const out = { disp: D, latency: NaN, t50: NaN, t90: NaN, t99: NaN, settle2: NaN, lambda: NaN, lambdaEarly: NaN, lambdaLate: NaN };
  if (!Number.isFinite(D) || Math.abs(D) < 1) return out;
  const tt = [], rem = [];
  for (let i = i0; i < t.length; i++) {
    const p = (y[i] - y0) / D;
    const dt = t[i] - tIn;
    if (Number.isNaN(out.latency) && Math.abs(y[i] - y0) > 0.5) out.latency = dt;
    if (Number.isNaN(out.t50) && p >= 0.5) out.t50 = dt;
    if (Number.isNaN(out.t90) && p >= 0.9) out.t90 = dt;
    if (Number.isNaN(out.t99) && p >= 0.99) out.t99 = dt;
    tt.push(dt); rem.push(1 - p);
  }
  for (let i = t.length - 1; i >= i0; i--) if (Math.abs(y[i] - yEnd) > 2) { out.settle2 = (t[Math.min(t.length - 1, i + 1)] - tIn); break; }
  out.lambda = decayRate(tt, rem, 0.05, 0.9);
  out.lambdaEarly = decayRate(tt, rem, 0.3, 0.9);
  out.lambdaLate = decayRate(tt, rem, 0.02, 0.3);
  return out;
}

// a moving segment of a scalar series: start, end, travel, overshoot, normalised curve
// Durations are reported as t90 and t99 (time from the first departure to 90 and 99 percent of the
// travel), the same definition on both sites; `dur` is t99. The curve is normalised over [start, t99].
// `win` limits the analysis to a time window [from, until] (ms, same clock as t).
export function motion(t, v, { eps = 0.01, minTravel = 0.5, win } = {}) {
  const all = v.map((x, i) => (Number.isFinite(x) && (!win || (t[i] >= (win[0] ?? -Infinity) && t[i] <= (win[1] ?? Infinity))) ? i : -1)).filter((i) => i >= 0);
  if (all.length < 3) return null;
  const v1 = median(all.slice(-5).map((i) => v[i]));
  // the final approach starts at the last frame that is (almost) as far from the end value as the
  // furthest one: earlier jumps (layout changes, initial set-up) are ignored
  const maxDist = Math.max(...all.map((i) => Math.abs(v[i] - v1)));
  if (maxDist < minTravel) return null;
  let p = all[0];
  for (const i of all) if (Math.abs(v[i] - v1) >= maxDist * 0.98) p = i;
  const idx = all.filter((i) => i >= p);
  const v0 = v[p];
  const travel = v1 - v0;
  if (Math.abs(travel) < minTravel) return null;
  let s = -1;
  for (const i of idx) if (Math.abs(v[i] - v0) > Math.abs(travel) * eps) { s = i; break; }
  if (s < 0) return null;
  const sPrev = idx[Math.max(0, idx.indexOf(s) - 1)];
  const start = t[sPrev];
  const prog = (i) => (v[i] - v0) / travel;
  const firstAt = (q) => { for (const i of idx) if (t[i] >= start && prog(i) >= q) return t[i]; return NaN; };
  const t50 = firstAt(0.5) - start, t90 = firstAt(0.9) - start, t99 = firstAt(0.99) - start;
  if (!Number.isFinite(t99) || t99 <= 0) return null;
  const end = start + t99;
  let over = 0;
  for (const i of idx) if (t[i] >= start) over = Math.max(over, ((v[i] - v1) * Math.sign(travel)) / Math.abs(travel));
  const curve = [];
  for (let k = 0; k <= 20; k++) { const at = start + ((end - start) * k) / 20; curve.push((interp(t, v, at) - v0) / travel); }
  return { start, end, dur: t99, t50, t90, t99, from: v0, to: v1, travel, over, curve };
}

export function rmse(a, b) {
  if (!a || !b || a.length !== b.length) return NaN;
  return Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);
}

// common easing references, for a readable label
const EASES = {
  linear: (x) => x,
  'quad-out': (x) => 1 - (1 - x) ** 2,
  'cubic-out': (x) => 1 - (1 - x) ** 3,
  'quart-out': (x) => 1 - (1 - x) ** 4,
  'expo-out': (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  'sine-in-out': (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  'cubic-in-out': (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  'quart-in-out': (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
  'expo-in-out': (x) => (x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  'quad-in': (x) => x * x,
  'cubic-in': (x) => x ** 3,
};
export function nearestEase(curve) {
  if (!curve) return null;
  let best = null;
  for (const [name, f] of Object.entries(EASES)) {
    const ref = curve.map((_, k) => f(k / 20));
    const e = rmse(curve, ref);
    if (!best || e < best[1]) best = [name, e];
  }
  return { name: best[0], rmse: r(best[1], 3) };
}

// velocity series (px/s) from positions
export function velocity(t, y) {
  const v = [NaN];
  for (let i = 1; i < t.length; i++) v.push(((y[i] - y[i - 1]) / Math.max(1e-6, t[i] - t[i - 1])) * 1000);
  return v;
}

export function pct(a, b) { return Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? ((a - b) / Math.abs(b)) * 100 : NaN; }
