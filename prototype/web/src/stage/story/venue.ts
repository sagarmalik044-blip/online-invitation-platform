/**
 * The venue entrance: a tall round-top arch in ivory stone (a plain semicircle: no pointed, horseshoe or lobed form,
 * so it belongs to no one tradition), a fine gold inlay round the opening, stone bases and imposts, an asymmetric
 * cascade of roses and greenery from the upper left down the left jamb and a small cluster at the right base, and
 * the doorway's light: a warm, even light inside the opening (the function beyond), drawn crisp to the stone edge.
 * The doorway light also shows the colour wipe of the next world in screen space (same disc as the background), so
 * hero three opens out of the door.
 *
 * Local frame: the threshold's centre on the floor is the origin; the arch faces +z (toward the arriving guest);
 * the light curtain is the plane z = 0 (she passes through it and is hidden behind it, a real depth occlusion).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metal, type Lib } from '../materials';
import { smoothExtrude } from '../geometry';
import { WORLD_GLSL } from '../background';
import { mix, triCount } from './shapes';

/** opening and outer sizes (units; the guest is 5.2 tall) */
export const ARCH = { innerW: 3.4, outerW: 5.4, spring: 5.6, depth: 0.62 };
/** where the doorway light is aimed at for the wipe origin (arch local) */
export const DOOR_CENTRE = new THREE.Vector3(0, 3.6, 0);

export interface VenueColors {
  stone: THREE.Color;
  gold: THREE.Color;
  leaf: THREE.Color;
  bloom: THREE.Color;
  bloomDeep: THREE.Color;
  pearl: THREE.Color;
  doorLight: THREE.Color;
}

export function venueMaterials(lib: Lib, c: VenueColors, bgUniforms: Record<string, THREE.IUniform>) {
  const high = lib.quality === 'high';
  const stone = high
    ? new THREE.MeshPhysicalMaterial({
        color: c.stone,
        roughness: 0.62,
        metalness: 0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.5,
        sheen: 0.18,
        sheenColor: new THREE.Color(1, 0.98, 0.95),
        sheenRoughness: 0.6,
        envMapIntensity: 0.85,
      })
    : new THREE.MeshStandardMaterial({ color: c.stone, roughness: 0.64, metalness: 0, envMapIntensity: 0.85 });
  const gold = metal(lib, c.gold, 0.17, 1.1);
  const petal = high
    ? new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.52,
        metalness: 0,
        sheen: 0.7,
        sheenColor: new THREE.Color(1, 0.95, 0.94),
        sheenRoughness: 0.45,
        side: THREE.DoubleSide,
        envMapIntensity: 0.8,
      })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  const leaf = high
    ? new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0,
        clearcoat: 0.35,
        clearcoatRoughness: 0.3,
        sheen: 0.2,
        sheenColor: new THREE.Color(0.8, 1, 0.85),
        side: THREE.DoubleSide,
        envMapIntensity: 0.85,
      })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.85 });
  // the doorway's light (unlit): warm and even, brightest low in the middle; inside the wipe disc it shows the next
  // world exactly as the background does, so the hand-over to hero three opens out of the door
  // a bright core low in the middle of the doorway, falling to a warm amber at the jambs and the crown (linear
  // values: the core stays under the bloom threshold, so the light is crisp to the stone edge)
  const curtainU = {
    res: { value: new THREE.Vector2(1, 1) },
    warmLo: { value: c.doorLight.clone().lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(1.85) },
    warmHi: { value: c.doorLight.clone().multiplyScalar(0.62) },
    lightK: { value: 0 },
    restC: { value: new THREE.Color() },
  };
  const curtain = new THREE.ShaderMaterial({
    uniforms: { ...bgUniforms, ...curtainU },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec2 res; uniform vec3 warmLo; uniform vec3 warmHi; uniform float lightK; uniform vec3 restC;
      varying vec2 vUv;
      ${WORLD_GLSL}
      void main() {
        vec2 suv = gl_FragCoord.xy / res;
        vec3 next = bgWorld(toC, toE, suv, bgFocus());
        float cx = (vUv.x - 0.5) * 2.0;
        float core = exp(-cx * cx * 1.7) * mix(1.0, 0.42, smoothstep(0.05, 0.95, vUv.y));
        vec3 warm = mix(warmHi, warmLo, core);
        // before the light comes on the doorway shows the world behind it (the background colour at this pixel)
        vec3 rest = bgWorld(fromC, fromE, suv, bgFocus());
        vec3 col = mix(rest, warm, lightK);
        col = mix(col, next, bgDisc(suv));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { stone, gold, petal, leaf, curtain, curtainU };
}
export type VenueMaterials = ReturnType<typeof venueMaterials>;

/** deterministic noise so every load looks the same */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** a rose head: rings of cupped petals round a closed bud (local +y = the bloom's axis); ~0.4 units across */
function roseGeometry(high: boolean): THREE.BufferGeometry {
  const rings = [
    { n: 3, r0: 0.016, h: 0.12, w: 1.25, tilt: -0.08, cup: 0.012, curl: 0.0, off: 0.0 },
    { n: 4, r0: 0.04, h: 0.14, w: 0.98, tilt: 0.14, cup: 0.02, curl: 0.012, off: 0.45 },
    { n: 5, r0: 0.07, h: 0.15, w: 0.84, tilt: 0.42, cup: 0.03, curl: 0.03, off: 0.15 },
    { n: 5, r0: 0.098, h: 0.14, w: 0.8, tilt: 0.86, cup: 0.035, curl: 0.045, off: 0.75 },
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  rings.forEach((rg, ri) => {
    // the inner petals are small: coarser grids there, finer on the open outer petals that shape the silhouette
    const NA = high && ri >= 2 ? 4 : 3;
    const NU = high && ri >= 2 ? 3 : 2;
    for (let k = 0; k < rg.n; k++) {
      const phi = ((k + rg.off) / rg.n) * Math.PI * 2 + ri * 0.4;
      const base = pos.length / 3;
      for (let j = 0; j <= NU; j++) {
        const v = j / NU;
        for (let i = 0; i <= NA; i++) {
          const x = i / NA - 0.5;
          const width = rg.w * (0.55 + 0.45 * Math.sin(Math.min(1, v * 1.5) * (Math.PI / 2)));
          const a = phi + x * 2 * width;
          const lean = rg.tilt * v;
          let r = rg.r0 + rg.h * Math.sin(lean) * v + rg.cup * (1 - 4 * x * x) * Math.sin(Math.PI * v) * 0.6;
          r += rg.curl * Math.pow(v, 2.5) * (1 + 1.5 * x * x);
          const y = rg.h * Math.cos(lean) * v - rg.curl * 0.4 * Math.pow(v, 3);
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
        }
      }
      for (let j = 0; j < NU; j++) {
        for (let i = 0; i < NA; i++) {
          const a = base + j * (NA + 1) + i;
          const b = a + 1;
          const c = a + NA + 1;
          const d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** a leaf: a pointed blade folded along its midrib and bent back a little (local +y = toward the tip) */
function leafGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const N = 3;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = 0.07 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.85);
    const y = 0.24 * t;
    const bend = -0.04 * t * t;
    pos.push(-w, y, bend - 0.012 * (w / 0.07), 0, y, bend + 0.008, w, y, bend - 0.012 * (w / 0.07));
  }
  for (let i = 0; i < N; i++) {
    const a = i * 3;
    const b = a + 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Venue {
  readonly group = new THREE.Group();
  readonly curtain: THREE.Mesh;
  triangles = 0;
  private geos: THREE.BufferGeometry[] = [];
  private inst: THREE.InstancedMesh[] = [];

  constructor(private m: VenueMaterials, c: VenueColors, high: boolean, counts: { roses: number; leaves: number }) {
    const { innerW, outerW, spring, depth } = ARCH;
    const ri = innerW / 2;
    const ro = outerW / 2;
    const add = (g: THREE.BufferGeometry, mat: THREE.Material) => {
      this.geos.push(g);
      const mesh = new THREE.Mesh(g, mat);
      this.group.add(mesh);
      this.triangles += triCount(g);
      return mesh;
    };

    // the arch: one U-shaped profile, extruded with soft, smooth-shaded edges
    const s = new THREE.Shape();
    s.moveTo(-ro, 0);
    s.lineTo(-ro, spring);
    s.absarc(0, spring, ro, Math.PI, 0, true);
    s.lineTo(ro, 0);
    s.lineTo(ri, 0);
    s.lineTo(ri, spring);
    s.absarc(0, spring, ri, 0, Math.PI, false);
    s.lineTo(-ri, 0);
    s.lineTo(-ro, 0);
    const bev = 0.05;
    const archGeo = smoothExtrude(
      new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: high ? 3 : 2, curveSegments: high ? 30 : 16 }),
      38,
      0.001,
    );
    archGeo.translate(0, 0, -(depth - 2 * bev) / 2);
    add(archGeo, m.stone);

    // gold inlay round the opening on the front face
    const pts: THREE.Vector3[] = [];
    const rr = ri + 0.17;
    const zf = depth / 2 + 0.004;
    for (let y = 0.35; y < spring; y += 0.5) pts.push(new THREE.Vector3(-rr, y, zf));
    const AN = high ? 28 : 14;
    for (let i = 0; i <= AN; i++) {
      const a = Math.PI - (i / AN) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * rr, spring + Math.sin(a) * rr, zf));
    }
    for (let y = spring - 0.5; y >= 0.35; y -= 0.5) pts.push(new THREE.Vector3(rr, y, zf));
    const inlay = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), high ? 96 : 56, 0.026, high ? 5 : 4, false);
    inlay.deleteAttribute('uv');
    add(inlay, m.gold);

    // stone bases and imposts (classical, plain)
    const baseGeo = new RoundedBoxGeometry(1.32, 0.34, depth + 0.34, 1, 0.05);
    const impGeo = new RoundedBoxGeometry(1.22, 0.14, depth + 0.16, 1, 0.04);
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(baseGeo, m.stone);
      b.position.set(sx * (ri + (ro - ri) / 2), 0.17, 0);
      const im = new THREE.Mesh(impGeo, m.stone);
      im.position.set(sx * (ri + (ro - ri) / 2), spring - 0.07, 0);
      this.group.add(b, im);
      this.triangles += triCount(baseGeo) + triCount(impGeo);
    }
    this.geos.push(baseGeo, impGeo);

    // the doorway's light: the opening's shape, flat, at z = 0
    const os = new THREE.Shape();
    os.moveTo(-ri + 0.002, 0);
    os.lineTo(-ri + 0.002, spring);
    os.absarc(0, spring, ri - 0.002, Math.PI, 0, true);
    os.lineTo(ri - 0.002, 0);
    os.lineTo(-ri + 0.002, 0);
    const cg = new THREE.ShapeGeometry(os, high ? 30 : 16);
    const uv = cg.attributes.uv!;
    const p = cg.attributes.position!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + ri) / innerW, p.getY(i) / (spring + ri));
    this.curtain = add(cg, m.curtain);

    // flowers: an asymmetric cascade from the crown down the left jamb, and a small cluster at the right base
    const r = rng(23);
    const along = (t: number, out: THREE.Vector3) => {
      // t 0..1: from just right of the crown, over the top, down the left jamb to about a third of its height
      const mid = (ri + ro) / 2;
      if (t < 0.62) {
        const a = Math.PI * (0.42 + (t / 0.62) * 0.58);
        return out.set(Math.cos(a) * mid, spring + Math.sin(a) * mid, 0);
      }
      const k = (t - 0.62) / 0.38;
      return out.set(-mid, spring - k * (spring - 1.9), 0);
    };
    const tmp = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    const mtx = new THREE.Matrix4();
    const col = new THREE.Color();
    const roseGeo = roseGeometry(high);
    const leafGeo = leafGeometry();
    this.geos.push(roseGeo, leafGeo);
    const roses = new THREE.InstancedMesh(roseGeo, m.petal, counts.roses);
    const leaves = new THREE.InstancedMesh(leafGeo, m.leaf, counts.leaves);
    this.inst.push(roses, leaves);
    const nCascade = Math.max(1, counts.roses - Math.round(counts.roses * 0.22));
    for (let i = 0; i < counts.roses; i++) {
      const cascade = i < nCascade;
      if (cascade) {
        const t = Math.pow(i / Math.max(1, nCascade - 1), 0.9);
        along(t, tmp);
        // fuller at the shoulder of the arch, thinning toward both ends
        const spread = 0.42 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        tmp.x += (r() - 0.5) * spread * 1.6;
        tmp.y += (r() - 0.5) * spread * 1.2;
      } else {
        tmp.set(ro - 0.2 + (r() - 0.5) * 0.9, 0.55 + r() * 0.75, 0);
      }
      tmp.z = depth / 2 + 0.06 + r() * 0.16;
      // blooms face out and a little toward the path; sizes vary
      e.set(Math.PI / 2 - 0.25 + (r() - 0.5) * 0.7, (r() - 0.5) * 0.8, r() * Math.PI * 2);
      q.setFromEuler(e);
      const size = (cascade ? 0.75 : 0.68) + r() * 0.42;
      sc.setScalar(size);
      mtx.compose(tmp, q, sc);
      roses.setMatrixAt(i, mtx);
      const pick = r();
      col.copy(pick < 0.55 ? c.bloom : pick < 0.82 ? c.pearl : c.bloomDeep).offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.05);
      roses.setColorAt(i, col);
    }
    for (let i = 0; i < counts.leaves; i++) {
      const cascade = i < Math.round(counts.leaves * 0.8);
      if (cascade) {
        const t = r();
        along(t, tmp);
        const spread = 0.62 * (0.6 + 0.4 * Math.sin(Math.PI * t));
        tmp.x += (r() - 0.5) * spread * 1.8;
        tmp.y += (r() - 0.5) * spread * 1.4;
      } else {
        tmp.set(ro - 0.2 + (r() - 0.5) * 1.4, 0.35 + r() * 1.0, 0);
      }
      tmp.z = depth / 2 + 0.02 + r() * 0.2;
      // leaves point outward from the cluster and hang a little
      const out = Math.atan2(tmp.y - spring * 0.75, tmp.x) - Math.PI / 2;
      e.set(-0.25 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, out + (r() - 0.5) * 1.6);
      q.setFromEuler(e);
      sc.setScalar(0.85 + r() * 0.75);
      mtx.compose(tmp, q, sc);
      leaves.setMatrixAt(i, mtx);
      col.copy(c.leaf).offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
      leaves.setColorAt(i, col);
    }
    roses.computeBoundingSphere();
    leaves.computeBoundingSphere();
    this.group.add(roses, leaves);
    this.triangles += triCount(roseGeo) * counts.roses + triCount(leafGeo) * counts.leaves;
    void mix;
  }

  /** the doorway's light: 0 dark, 1 on */
  setLight(k: number) {
    this.m.curtainU.lightK.value = k;
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.inst.forEach((i) => i.dispose());
    this.geos.length = 0;
  }
}
