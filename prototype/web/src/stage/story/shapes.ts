/**
 * Geometry helpers for the invitation story (run 4). Everything is indexed and wraps around without a UV seam, so
 * computeVertexNormals gives smooth, unbroken shading (no faceting, no seam line): sculpted forms read as porcelain,
 * silk and polished metal only if their normals are continuous.
 */
import * as THREE from 'three';

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** sign-preserving power, for superellipse cross-sections */
export const spow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);

/** a rounded rectangle centred on the origin (as a Shape, or drawn into a hole Path) */
export function roundedRect<T extends THREE.Path>(w: number, h: number, r: number, path: T): T {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h);
  path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r);
  path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/** Smooth interpolation of a table of rows (sorted by key) with Catmull-Rom splines per column. */
export function table(rows: number[][]): (key: number, col: number) => number {
  const n = rows.length;
  return (key: number, col: number) => {
    if (key <= rows[0]![0]!) return rows[0]![col]!;
    if (key >= rows[n - 1]![0]!) return rows[n - 1]![col]!;
    let i = 0;
    while (i < n - 2 && key > rows[i + 1]![0]!) i++;
    const k0 = rows[i]![0]!;
    const k1 = rows[i + 1]![0]!;
    const t = (key - k0) / (k1 - k0);
    const p0 = rows[Math.max(0, i - 1)]![col]!;
    const p1 = rows[i]![col]!;
    const p2 = rows[i + 1]![col]!;
    const p3 = rows[Math.min(n - 1, i + 2)]![col]!;
    // centripetal-free uniform Catmull-Rom on the values (keys are near-uniform)
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  };
}

export interface LoftOptions {
  seg: number;
  rows: number;
  /** close the s = 0 end with a pole at this point (or leave it open) */
  poleStart?: THREE.Vector3;
  /** close the s = 1 end with a pole at this point */
  poleEnd?: THREE.Vector3;
}

/**
 * A closed surface around the y axis: `point(theta, s, out)` for s in [0, 1] along the surface and theta around it.
 * Rows run in +s; triangles face outward when s runs upward (+y) and theta turns from +x toward +z.
 */
export function loft(point: (theta: number, s: number, out: THREE.Vector3) => void, o: LoftOptions): THREE.BufferGeometry {
  const { seg, rows } = o;
  const verts = (rows + 1) * seg + (o.poleStart ? 1 : 0) + (o.poleEnd ? 1 : 0);
  const pos = new Float32Array(verts * 3);
  const v = new THREE.Vector3();
  let k = 0;
  for (let r = 0; r <= rows; r++) {
    const s = r / rows;
    for (let j = 0; j < seg; j++) {
      point((j / seg) * Math.PI * 2, s, v);
      pos[k++] = v.x;
      pos[k++] = v.y;
      pos[k++] = v.z;
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j < seg; j++) {
      const a = r * seg + j;
      const b = r * seg + ((j + 1) % seg);
      const c = (r + 1) * seg + j;
      const d = (r + 1) * seg + ((j + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  let next = (rows + 1) * seg;
  if (o.poleStart) {
    pos[next * 3] = o.poleStart.x;
    pos[next * 3 + 1] = o.poleStart.y;
    pos[next * 3 + 2] = o.poleStart.z;
    for (let j = 0; j < seg; j++) idx.push(next, j, (j + 1) % seg);
    next++;
  }
  if (o.poleEnd) {
    pos[next * 3] = o.poleEnd.x;
    pos[next * 3 + 1] = o.poleEnd.y;
    pos[next * 3 + 2] = o.poleEnd.z;
    const base = rows * seg;
    for (let j = 0; j < seg; j++) idx.push(next, base + ((j + 1) % seg), base + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export interface SweepOptions {
  segs: number;
  radial: number;
  /** half-size along the frame's side axis (perpendicular to `up`) at t (0..1) */
  rx: (t: number) => number;
  /** half-size along `up` at t (0..1); defaults to rx */
  ry?: (t: number) => number;
  /** reference direction for the cross-section's `ry` axis (keeps flat forms like hands from twisting) */
  up: THREE.Vector3;
  /** rounded end caps: rings in the cap (0 = open end) and how far the cap reaches (x the end radius) */
  capStart?: number;
  capEnd?: number;
  capLength?: number;
}

/**
 * A tube of varying, optionally elliptical cross-section along a smooth curve through `points`, with rounded ends.
 * Frames are built from `up` (projected off the tangent), so they do not twist.
 */
export function sweep(points: THREE.Vector3[], o: SweepOptions): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const ry = o.ry ?? o.rx;
  const capL = o.capLength ?? 1;
  type Ring = { c: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3; ax: number; ay: number };
  const rings: Ring[] = [];
  const T = new THREE.Vector3();
  const frame = (t: number) => {
    curve.getTangentAt(t, T).normalize();
    const n = o.up.clone().addScaledVector(T, -o.up.dot(T));
    if (n.lengthSq() < 1e-8) n.set(1, 0, 0).addScaledVector(T, -T.x);
    n.normalize();
    const b = new THREE.Vector3().crossVectors(T, n).normalize();
    return { n, b, tan: T.clone() };
  };
  // start cap
  const cs = o.capStart ?? 0;
  if (cs > 0) {
    const f = frame(0);
    const p = curve.getPointAt(0);
    const ax = o.rx(0);
    const ay = ry(0);
    for (let k = cs; k >= 1; k--) {
      const phi = (k / (cs + 1)) * (Math.PI / 2);
      rings.push({ c: p.clone().addScaledVector(f.tan, -Math.sin(phi) * Math.min(ax, ay) * capL), n: f.n, b: f.b, ax: ax * Math.cos(phi), ay: ay * Math.cos(phi) });
    }
  }
  for (let i = 0; i <= o.segs; i++) {
    const t = i / o.segs;
    const f = frame(t);
    rings.push({ c: curve.getPointAt(t), n: f.n, b: f.b, ax: o.rx(t), ay: ry(t) });
  }
  const ce = o.capEnd ?? 0;
  if (ce > 0) {
    const f = frame(1);
    const p = curve.getPointAt(1);
    const ax = o.rx(1);
    const ay = ry(1);
    for (let k = 1; k <= ce; k++) {
      const phi = (k / (ce + 1)) * (Math.PI / 2);
      rings.push({ c: p.clone().addScaledVector(f.tan, Math.sin(phi) * Math.min(ax, ay) * capL), n: f.n, b: f.b, ax: ax * Math.cos(phi), ay: ay * Math.cos(phi) });
    }
  }
  const R = o.radial;
  const nr = rings.length;
  const pos = new Float32Array((nr * R + (cs > 0 ? 1 : 0) + (ce > 0 ? 1 : 0)) * 3);
  let k = 0;
  for (const r of rings) {
    for (let j = 0; j < R; j++) {
      const a = (j / R) * Math.PI * 2;
      const ca = Math.cos(a) * r.ax;
      const sa = Math.sin(a) * r.ay;
      pos[k++] = r.c.x + r.b.x * ca + r.n.x * sa;
      pos[k++] = r.c.y + r.b.y * ca + r.n.y * sa;
      pos[k++] = r.c.z + r.b.z * ca + r.n.z * sa;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nr - 1; i++) {
    for (let j = 0; j < R; j++) {
      const a = i * R + j;
      const b = i * R + ((j + 1) % R);
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + ((j + 1) % R);
      idx.push(a, c, b, b, c, d);
    }
  }
  let next = nr * R;
  if (cs > 0) {
    const f = frame(0);
    const tip = curve.getPointAt(0).addScaledVector(f.tan, -Math.min(o.rx(0), ry(0)) * capL);
    pos[next * 3] = tip.x;
    pos[next * 3 + 1] = tip.y;
    pos[next * 3 + 2] = tip.z;
    for (let j = 0; j < R; j++) idx.push(next, j, (j + 1) % R);
    next++;
  }
  if (ce > 0) {
    const f = frame(1);
    const tip = curve.getPointAt(1).addScaledVector(f.tan, Math.min(o.rx(1), ry(1)) * capL);
    pos[next * 3] = tip.x;
    pos[next * 3 + 1] = tip.y;
    pos[next * 3 + 2] = tip.z;
    const base = (nr - 1) * R;
    for (let j = 0; j < R; j++) idx.push(next, base + ((j + 1) % R), base + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** triangles of a geometry (indexed or not) */
export function triCount(g: THREE.BufferGeometry): number {
  return Math.round((g.index ? g.index.count : g.attributes.position!.count) / 3);
}
