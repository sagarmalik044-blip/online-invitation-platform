/**
 * Hero one's keepsake cluster: real 3D objects that move with the scroll (owner, 2026-11-17: "real object movement
 * in scroll effect", L-34; reference behaviour: motion-audit.md rows 20 to 26, a cluster of glossy objects that
 * tumbles by itself and rises and turns faster than the page when the reader scrolls).
 *
 * Faith-neutral celebration objects only (L-31): gold and rose-gold rings, pearls, hearts, four-point sparkles and
 * small gift boxes. Gather, never scatter (L-31): after the opening they gather in from depth; while the reader
 * scrolls through hero one they rise, orbit and tumble around the name (faster when the scroll is fast); on the
 * flight to hero two they swirl around the camera path like a vortex and pass by; the pointer only attracts and
 * tilts. Nothing is pushed or thrown, and every motion is a pure function of scroll, time and the damped pointer
 * (frame-rate independent). Objects keep to the arcs above and beside the name, clear of the hero copy.
 * Each object type is one InstancedMesh (one draw call per type).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { lacquer, metal, pearl, type Lib } from './materials';
import { smoothExtrude } from './geometry';
import { clamp01, ease, smoothstep } from '../engine/spring';

export interface ClusterColors {
  metalGold: THREE.Color;
  metalRose: THREE.Color;
  pearl: THREE.Color;
  rose: THREE.Color;
}
export interface ClusterCounts {
  ringGold: number;
  ringRose: number;
  pearls: number;
  hearts: number;
  sparkles: number;
  gifts: number;
}

interface Item {
  mesh: number;
  idx: number;
  theta: number;
  r: number;
  yOff: number;
  z: number;
  depth: number;
  axis: THREE.Vector3;
  spin: number;
  phase: number;
  scale: number;
  order: number;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function heartGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.22);
  s.bezierCurveTo(0, 0.42, -0.34, 0.52, -0.45, 0.28);
  s.bezierCurveTo(-0.55, 0.04, -0.3, -0.16, 0, -0.42);
  s.bezierCurveTo(0.3, -0.16, 0.55, 0.04, 0.45, 0.28);
  s.bezierCurveTo(0.34, 0.52, 0, 0.42, 0, 0.22);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 3, curveSegments: 10 });
  g.center();
  return smoothExtrude(g, 50);
}
function sparkleGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 0.46 : 0.11;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 });
  g.center();
  return smoothExtrude(g, 35);
}

export class Cluster {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private items: Item[] = [];
  private bag: { dispose(): void }[] = [];
  private spinAcc = 0;
  private shownAt = -1;
  // scratch
  private center = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3();

  constructor(lib: Lib, c: ClusterColors, counts: ClusterCounts) {
    const high = lib.quality === 'high';
    const kinds: [THREE.BufferGeometry, THREE.Material, number, number][] = [
      // geometry kept light (about 15k triangles for the whole cluster on 3d-high): the objects are small on screen
      [new THREE.TorusGeometry(0.42, 0.075, high ? 10 : 8, high ? 32 : 22), metal(lib, c.metalGold, 0.13), counts.ringGold, 1.0],
      [new THREE.TorusGeometry(0.36, 0.07, high ? 10 : 8, high ? 28 : 20), metal(lib, c.metalRose, 0.15), counts.ringRose, 1.0],
      [new THREE.SphereGeometry(0.2, high ? 16 : 10, high ? 11 : 7), pearl(lib, c.pearl, c.rose), counts.pearls, 1.0],
      [heartGeometry(), metal(lib, c.metalRose, 0.16), counts.hearts, 1.0],
      [sparkleGeometry(), metal(lib, c.metalGold, 0.12), counts.sparkles, 1.0],
      [new RoundedBoxGeometry(0.5, 0.5, 0.5, 2, 0.07), lacquer(lib, c.pearl.clone()), counts.gifts, 1.0],
    ];
    const rand = rng(20261117);
    let order = 0;
    kinds.forEach(([geo, mat, n], k) => {
      this.bag.push(geo, mat);
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
      mesh.count = n;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
      for (let i = 0; i < n; i++) {
        // arcs above and beside the name: from 0.1 pi to 0.9 pi (above), and small side arcs, never the lower arc
        const side = rand();
        let theta: number;
        if (side < 0.7) theta = Math.PI * (0.06 + 0.88 * rand());
        else if (side < 0.85) theta = Math.PI * (-0.1 + 0.16 * rand());
        else theta = Math.PI * (0.94 + 0.16 * rand());
        const depth = 0.6 + rand() * 1.0;
        const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
        this.items.push({
          mesh: k,
          idx: i,
          theta,
          r: 5.4 + rand() * 3.4,
          yOff: (rand() - 0.5) * 0.6,
          // behind the letters near the middle, a little forward only at the far sides
          z: Math.abs(Math.cos(theta)) > 0.75 ? -2.2 + rand() * 2.6 : -3.6 + rand() * 2.0,
          depth,
          axis,
          spin: (0.25 + rand() * 0.55) * (rand() < 0.5 ? -1 : 1),
          phase: rand() * Math.PI * 2,
          scale: (k === 2 ? 0.7 + rand() * 0.6 : 0.75 + rand() * 0.5) * (k === 5 ? 0.9 : 1),
          order: order++,
        });
      }
    });
  }

  /**
   * `u` hold progress of hero one, `f` flight progress to hero two, `amb` ambient seconds, `center` the hero
   * station (the name's centre), `scale` the name's layout scale, `pnx`/`pny` the damped pointer (-1..1),
   * `velocity` the scroll speed (px/s), `now` seconds.
   */
  pose(u: number, f: number, amb: number, dt: number, station: THREE.Vector3, front: THREE.Vector3, scale: number, pnx: number, pny: number, velocity: number, now: number) {
    if (this.shownAt < 0) this.shownAt = now;
    // fast scrolling makes the cluster tumble faster (the reference reacts to scroll speed)
    this.spinAcc += Math.min(3, Math.abs(velocity) * 0.0011) * dt;
    const fl = ease.inOutCubic(clamp01(f));
    const lift = ease.inOutSine(clamp01(u));
    const s = scale / 0.86;
    // through the flight the cluster travels with the camera (it swirls just ahead of it), then gathers into the
    // arriving invitation and is gone by the time hero two holds
    // timed so the cluster has gathered (small, near the centre) before hero two's words fade in at about 0.6
    const follow = smoothstep(0.05, 0.4, f);
    const gather = smoothstep(0.38, 0.62, f);
    const fade = 1 - smoothstep(0.5, 0.66, f);
    const center = this.center.copy(station).lerp(front, follow);
    // pointer target in the cluster's plane (attraction only)
    const ptx = pnx * 7 * s, pty = pny * 3.2 * s;
    for (const it of this.items) {
      const mesh = this.meshes[it.mesh]!;
      // gather in from depth after the opening, one after another
      const g = ease.outCubic(clamp01((now - this.shownAt - it.order * 0.03) / 1.1));
      // orbit inside its own arc (time), rise and turn with the scroll through the hold, then swirl around the
      // camera path through the flight to hero two (a vortex that passes beside the camera, never at the reader)
      const th = it.theta + Math.sin(amb * 0.18 + it.phase) * 0.12 + lift * 0.35 * Math.sign(Math.cos(it.theta) || 1) + fl * 2.6;
      const open = (1 + fl * 0.35) * (1 - gather * 0.92);
      // while following the camera the ring tightens to the camera's own view (about 4.5 by 2.8 units at 9 ahead)
      const rx = it.r * s * open * (1 - follow * 0.55);
      const ry = it.r * 0.34 * s * open * (1 + follow * 0.25);
      let x = Math.cos(th) * rx;
      let y = Math.sin(th) * ry + (0.3 * s + it.yOff * s + lift * 1.5 * it.depth * s) * (1 - follow) + Math.sin(amb * 0.4 + it.phase) * 0.12 * s;
      let z = (it.z + fl * 3 * it.depth) * (1 - follow) + (it.depth - 1.1) * 2.5 * follow - (1 - g) * 12;
      // attraction toward the pointer, strongest near it, never a push
      const dx = ptx - x, dy = pty - y;
      const fall = Math.exp(-(dx * dx + dy * dy) / (18 * s * s));
      x += dx * 0.09 * fall;
      y += dy * 0.09 * fall;
      this.p.set(center.x + x, center.y + y, center.z + z);
      const ang = amb * it.spin + lift * 2.2 * it.depth + fl * 3.2 * it.spin + this.spinAcc * it.spin * 2;
      this.q.setFromAxisAngle(it.axis, ang);
      const k = it.scale * s * 0.82 * (0.15 + 0.85 * g) * fade;
      this.sc.set(k, k, k);
      this.m4.compose(this.p, this.q, this.sc);
      mesh.setMatrixAt(it.idx, this.m4);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.bag.forEach((d) => d.dispose());
    this.meshes.forEach((m) => m.dispose());
  }
}
