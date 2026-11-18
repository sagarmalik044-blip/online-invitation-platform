/**
 * Cubic-bezier easing for GSAP tweens (GSAP accepts a plain function as `ease`). The control points in
 * `site.config.json` → `motion` were fitted to the reference's measured curves (the harness samples a curve over
 * the time to 99 percent; the fit keeps the normalised error under 0.01). Same maths as CSS `cubic-bezier()`.
 */
export type Bezier = readonly [number, number, number, number];

const cache = new Map<string, (t: number) => number>();

export function cubicBezier(p: Bezier | number[]): (t: number) => number {
  const key = p.join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const [x1, y1, x2, y2] = p as [number, number, number, number];
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (u: number) => ((ax * u + bx) * u + cx) * u;
  const Y = (u: number) => ((ay * u + by) * u + cy) * u;
  const dX = (u: number) => (3 * ax * u + 2 * bx) * u + cx;
  const f = (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // Newton steps, then bisection if the slope is too flat
    let u = x;
    for (let i = 0; i < 8; i++) {
      const d = dX(u);
      if (Math.abs(d) < 1e-6) break;
      const nu = u - (X(u) - x) / d;
      if (nu < 0 || nu > 1) break;
      u = nu;
    }
    if (Math.abs(X(u) - x) > 1e-5) {
      let lo = 0;
      let hi = 1;
      u = x;
      for (let i = 0; i < 40 && Math.abs(X(u) - x) > 1e-6; i++) {
        if (X(u) < x) lo = u;
        else hi = u;
        u = (lo + hi) / 2;
      }
    }
    return Y(u);
  };
  cache.set(key, f);
  return f;
}
