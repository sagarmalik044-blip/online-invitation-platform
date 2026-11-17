/**
 * Hero three, "two become one": a yellow-gold band and a rose-gold ring with a round stone orbit slowly, then glide
 * together into an interlocked pose (each passes in front of and behind the other, like the classic linked rings)
 * while one strand of pearls is drawn in along a curl into a heart around them. Gathering only: every pearl moves
 * toward its place in the formation with a critically damped spring, nothing scatters.
 *
 * Run 3 (visual QA): metals are polished gold and rose gold lit by the neutral studio (they read black-olive and
 * brown before, QA-01); the stone is a faceted round "brilliant" in a clear high-index material instead of a grey
 * squashed octahedron (QA-19); pearls are rounder and white (QA-17); the additive star glints are gone (QA-02);
 * the pearls gather from the left and from above and below, inside the left half of the frame, so the strand never
 * crosses the headline or the paragraph (QA-13).
 */
import * as THREE from 'three';
import { ease, range, smoothstep, springCrit, type Spring1 } from '../engine/spring';
import { gem, metal, pearl, type Lib } from './materials';

function bandGeometry(R: number, width: number, thick: number, seg: number, high: boolean): THREE.BufferGeometry {
  // rounded comfort-fit profile revolved around the ring axis
  const pts: THREE.Vector2[] = [];
  const n = high ? 14 : 8;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * thick * 0.5;
    const y = Math.sin(a) * width * 0.5;
    // squash into a rounded rectangle: flatter inside, domed outside
    const sx = x > 0 ? x : x * 0.55;
    pts.push(new THREE.Vector2(R + sx, y));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** a round "brilliant": pavilion to a point below, a girdle, a crown up to a flat table (faceted by flat shading) */
export function brilliantGeometry(r: number, facets: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0001, -0.86 * r),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(r, 0.07 * r),
    new THREE.Vector2(0.56 * r, 0.42 * r),
    new THREE.Vector2(0.0001, 0.42 * r),
  ];
  return new THREE.LatheGeometry(pts, facets);
}

function heartPoint(t: number, out: THREE.Vector3) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  out.set(x / 16, y / 16, 0);
}

export class Rings {
  readonly group = new THREE.Group();
  private ringA = new THREE.Group();
  private ringB = new THREE.Group();
  private pearls: THREE.InstancedMesh;
  private n: number;
  private active: number;
  private spr: Spring1[] = [];
  private target = new THREE.Vector3();
  private heart = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();
  private sizes: Float32Array;
  private disposables: { dispose(): void }[] = [];
  private first = true;
  tiltX = 0;
  tiltY = 0;

  constructor(lib: Lib, colors: { metalGold: THREE.Color; metalRose: THREE.Color; rose: THREE.Color; pearl: THREE.Color }, pearlCount: number) {
    const high = lib.quality === 'high';
    const R = 1.18;
    const gA = bandGeometry(R, 0.42, 0.17, high ? 160 : 72, high);
    const gB = bandGeometry(R * 0.96, 0.3, 0.15, high ? 160 : 72, high);
    const goldMat = metal(lib, colors.metalGold, 0.12, 1.0);
    const roseMat = metal(lib, colors.metalRose, 0.14, 1.0);
    const a = new THREE.Mesh(gA, goldMat);
    const b = new THREE.Mesh(gB, roseMat);
    this.ringA.add(a);
    this.ringB.add(b);
    // a round stone on the rose-gold ring, held by four small prongs
    const stoneGeo = brilliantGeometry(0.2, high ? 16 : 10);
    const stone = new THREE.Mesh(stoneGeo, gem(lib));
    stone.position.set(0, R * 0.96 + 0.25, 0);
    const prongGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.24, 8);
    for (let i = 0; i < 4; i++) {
      const pr = new THREE.Mesh(prongGeo, roseMat);
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      pr.position.set(Math.cos(ang) * 0.15, R * 0.96 + 0.17, Math.sin(ang) * 0.15);
      pr.rotation.set(Math.sin(ang) * 0.25, 0, -Math.cos(ang) * 0.25);
      this.ringB.add(pr);
    }
    this.ringB.add(stone);
    this.group.add(this.ringA, this.ringB);
    this.disposables.push(gA, gB, goldMat, roseMat, stoneGeo, prongGeo, stone.material as THREE.Material);

    // pearls (instanced): smooth enough for the silhouette to stay round at device scale factor 2
    this.n = pearlCount;
    this.active = pearlCount;
    // 14 x 10 segments keep the silhouette round at device scale 2 and the hero inside the 60k triangle budget
    // together with the next hero during the flight (16 x 12 took the peak to 63k)
    const pg = new THREE.SphereGeometry(0.085, high ? 14 : 10, high ? 10 : 8);
    const pm = pearl(lib, colors.pearl.clone().lerp(new THREE.Color(1, 1, 1), 0.45), colors.rose);
    this.pearls = new THREE.InstancedMesh(pg, pm, pearlCount);
    this.pearls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sizes = new Float32Array(pearlCount);
    const c = new THREE.Color();
    for (let i = 0; i < pearlCount; i++) {
      this.sizes[i] = 0.9 + ((i * 7919) % 100) / 100 * 0.25;
      // pearls of one strand vary a little in tone: some cream, some faintly rosé
      c.copy(colors.pearl).lerp(new THREE.Color(1, 1, 1), 0.45).offsetHSL(((i * 31) % 10) / 600 - 0.008, 0, ((i * 13) % 10) / 400 - 0.012);
      this.pearls.setColorAt(i, c);
      this.spr.push({ x: 0, v: 0 }, { x: 0, v: 0 }, { x: 0, v: 0 });
    }
    this.group.add(this.pearls);
    this.disposables.push(pg, pm);
  }

  setPearlCount(n: number) {
    this.active = Math.max(0, Math.min(this.n, n));
    this.pearls.count = this.active;
  }

  get triangleCount() {
    let t = 0;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        const g = m.geometry;
        const tris = (g.index ? g.index.count : g.attributes.position!.count) / 3;
        t += (o as THREE.InstancedMesh).isInstancedMesh ? tris * this.active : tris;
      }
    });
    return Math.round(t);
  }

  /** `u` hold progress, `fIn`/`fOut` flights, `ambient` pausable clock, `dt` for the pearl springs */
  pose(u: number, fIn: number, fOut: number, ambient: number, dt: number) {
    const join = ease.inOutCubic(range(0.0, 0.62, u));
    const orbit = ambient * 0.35;
    // rings: from slow, separate orbits (kept inside the left half) to the linked pose
    const sep = 1 - join;
    const tilt = 0.36 * join;
    this.ringA.position.set(-0.56 * join - sep * 1.5 * Math.cos(orbit), sep * 1.0 * Math.sin(orbit * 0.8), sep * 0.8 * Math.sin(orbit));
    this.ringB.position.set(0.56 * join + sep * 1.1 * Math.cos(orbit), -sep * 0.9 * Math.sin(orbit * 0.8), -sep * 0.8 * Math.sin(orbit));
    this.ringA.rotation.set(tilt + sep * 0.9 * Math.sin(orbit * 0.7), sep * (0.8 + orbit * 0.6), 0.12 * join);
    this.ringB.rotation.set(-tilt + sep * 0.7 * Math.cos(orbit * 0.6), -sep * (0.9 + orbit * 0.5), -0.1 * join);

    // pearls: one strand lying in an arc on the left of the rings (from upper left round to lower left) is drawn in,
    // pearl after pearl, along gentle curves into a heart around the rings. Each path is a straight line bent by a
    // curl that always bends toward the left, so no pearl ever passes further right than the heart's own edge:
    // the strand never crosses the headline or the paragraph (QA-13)
    const N = this.active;
    const hd = Math.min(dt, 1 / 20);
    for (let i = 0; i < N; i++) {
      const k = i / Math.max(1, N - 1);
      const start = 0.1 + k * 0.5;
      const g = ease.inOutCubic(range(start, start + 0.32, u));
      heartPoint(k * Math.PI * 2, this.heart);
      this.heart.multiplyScalar(1.85).add(this.p.set(0, 0.1, -0.5 + 0.22 * Math.sin(k * Math.PI * 6)));
      const a0 = (112 + 136 * k) * (Math.PI / 180) + Math.sin(ambient * 0.25 + k * 3) * 0.035;
      const r0 = 2.6 + 0.55 * Math.sin(k * Math.PI);
      const x0 = Math.cos(a0) * r0;
      const y0 = Math.sin(a0) * r0 * 0.84;
      const dx = this.heart.x - x0;
      const dy = this.heart.y - y0;
      const len = Math.max(1e-3, Math.hypot(dx, dy));
      let px = -dy / len;
      let py = dx / len;
      if (px > 0) {
        px = -px;
        py = -py;
      }
      const curl = 0.85 * Math.sin(Math.PI * g) * Math.min(1, len / 2);
      this.target.set(x0 + dx * g + px * curl, y0 + dy * g + py * curl, -1.4 * (1 - g) + this.heart.z * g);
      const sx = this.spr[i * 3]!;
      const sy = this.spr[i * 3 + 1]!;
      const sz = this.spr[i * 3 + 2]!;
      if (this.first) {
        sx.x = this.target.x;
        sy.x = this.target.y;
        sz.x = this.target.z;
      } else {
        springCrit(sx, this.target.x, 0.22, hd);
        springCrit(sy, this.target.y, 0.22, hd);
        springCrit(sz, this.target.z, 0.22, hd);
      }
      const size = this.sizes[i]! * (0.55 + 0.45 * smoothstep(0, 0.4, g + 0.2));
      this.p.set(sx.x, sy.x, sz.x);
      this.s.setScalar(size);
      this.m4.compose(this.p, this.q, this.s);
      this.pearls.setMatrixAt(i, this.m4);
    }
    this.first = false;
    this.pearls.instanceMatrix.needsUpdate = true;

    const arrive = 1 - ease.outCubic(fIn);
    const leave = ease.inOutCubic(fOut);
    this.group.position.set(0, -arrive * 1.8 - leave * 0.6, -arrive * 2.5 + leave * 1.2);
    this.group.scale.setScalar(0.9);
    this.group.rotation.set(this.tiltX, this.tiltY + Math.sin(ambient * 0.3) * 0.05, 0);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
