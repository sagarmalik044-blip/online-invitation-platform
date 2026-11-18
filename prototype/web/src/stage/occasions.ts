/**
 * Hero four, "every occasion": a ring-shaped carousel of faith-neutral keepsakes (ring box, heart, balloon,
 * gift, key, rose, sparkle) that scroll turns, one occasion at a time. Each token is built procedurally and
 * kept small (roughly 0.5k to 2k triangles); they sway slowly (paused with ambient motion).
 *
 * Run 3 (visual QA): the keepsake in front is the one focal object, large, in the free space above the words;
 * the others are small, further back, on an arc above it, so nothing overlaps the copy or another token (QA-14).
 * Metals come from the neutral studio and the theme's metal reflectances; extrusions have smooth walls (the heart
 * read as chocolate with stair-stepped edges, QA-18); the balloon is a champagne foil balloon (it read as a grey
 * egg, QA-20); the velvet is deep with a visible sheen (QA-21); stones are faceted round brilliants (QA-19).
 *
 * L-34a: in a theme built in colour pairs each keepsake's non-metal surfaces take its own occasion's pair (the ring
 * box's velvet, the balloon, the gift's ribbon, the porcelain rose); metals keep the theme's physical reflectances.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ease, range, smoothstep } from '../engine/spring';
import { gem, lacquer, metal, satin, velvet, type Lib } from './materials';
import { domeFace, smoothExtrude } from './geometry';
import { brilliantGeometry } from './rings';

export type TokenId = 'ringBox' | 'heart' | 'balloon' | 'gift' | 'key' | 'rose' | 'sparkle';

interface Colors {
  gold: THREE.Color;
  goldHi: THREE.Color;
  goldDeep: THREE.Color;
  rose: THREE.Color;
  pearl: THREE.Color;
  wine: THREE.Color;
  secondary: THREE.Color;
  metalGold: THREE.Color;
  metalRose: THREE.Color;
  velvet: THREE.Color;
}

/** an occasion's own colour pair (themes.json world: centre, accent, light); null keeps the theme's shared colours */
export interface Pair {
  deep: THREE.Color;
  bright: THREE.Color;
  light: THREE.Color;
}

type Bag = { dispose(): void }[];

function heartShape(s: number): THREE.Shape {
  const h = new THREE.Shape();
  h.moveTo(0, -0.95 * s);
  h.bezierCurveTo(-0.15 * s, -0.75 * s, -1.0 * s, -0.25 * s, -1.0 * s, 0.25 * s);
  h.bezierCurveTo(-1.0 * s, 0.75 * s, -0.45 * s, 0.98 * s, 0, 0.55 * s);
  h.bezierCurveTo(0.45 * s, 0.98 * s, 1.0 * s, 0.75 * s, 1.0 * s, 0.25 * s);
  h.bezierCurveTo(1.0 * s, -0.25 * s, 0.15 * s, -0.75 * s, 0, -0.95 * s);
  return h;
}

function starShape(r: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    // slightly concave sides: curve toward the centre between points
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function ringBox(lib: Lib, c: Colors, bag: Bag, high: boolean, p: Pair | null): THREE.Group {
  const g = new THREE.Group();
  // in a pair: velvet in the bright colour leaning into the deep one, its sheen in the pair's light tint
  const velCol = p ? p.bright.clone().lerp(p.deep, 0.35) : c.velvet;
  const vel = velvet(lib, velCol, p ? p.light.clone() : c.rose.clone().lerp(new THREE.Color(1, 0.8, 0.86), 0.5));
  const baseGeo = new RoundedBoxGeometry(1.15, 0.62, 1.0, high ? 3 : 1, 0.1);
  const lidGeo = new RoundedBoxGeometry(1.15, 0.3, 1.0, high ? 3 : 1, 0.1);
  const base = new THREE.Mesh(baseGeo, vel);
  base.position.y = -0.3;
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.02, -0.5);
  const lid = new THREE.Mesh(lidGeo, vel);
  lid.position.set(0, 0.15, 0.5);
  hinge.add(lid);
  hinge.rotation.x = -1.95;
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.2, 0.75, 2, 0.08), velvet(lib, velCol.clone().multiplyScalar(0.75), p ? p.bright.clone() : c.rose));
  cushion.position.y = 0.02;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, high ? 16 : 8, high ? 56 : 24), metal(lib, c.metalGold, 0.12));
  band.position.set(0, 0.3, 0);
  const stone = new THREE.Mesh(brilliantGeometry(0.12, high ? 16 : 10), gem(lib));
  stone.position.set(0, 0.64, 0);
  g.add(base, hinge, cushion, band, stone);
  bag.push(baseGeo, lidGeo, vel, cushion.geometry, cushion.material as THREE.Material, band.geometry, band.material as THREE.Material, stone.geometry, stone.material as THREE.Material);
  return g;
}

function heart(lib: Lib, c: Colors, bag: Bag, high: boolean, _p: Pair | null): THREE.Group {
  const raw = new THREE.ExtrudeGeometry(heartShape(0.62), { depth: 0.28, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: high ? 6 : 3, curveSegments: high ? 28 : 12 });
  const geo = smoothExtrude(raw, 60, 0.001);
  geo.center();
  geo.computeBoundingBox();
  // a softly domed face: the light rolls across the heart instead of one flat (dark) reflection
  domeFace(geo, geo.boundingBox!, 0.35, 0.45);
  const m = metal(lib, c.metalRose, 0.16);
  const mesh = new THREE.Mesh(geo, m);
  bag.push(geo, m);
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

function balloon(lib: Lib, c: Colors, bag: Bag, high: boolean, p: Pair | null): THREE.Group {
  const pts: THREE.Vector2[] = [];
  const n = high ? 24 : 12;
  for (let i = 0; i <= n; i++) {
    // phi runs from the top of the dome (0) to the knot (pi): a round crown, a soft taper below
    const phi = (i / n) * Math.PI;
    const taper = 1 - 0.42 * Math.pow(Math.max(0, (phi - Math.PI * 0.45) / (Math.PI * 0.55)), 1.6);
    const r = Math.sin(phi) * 0.6 * taper;
    const y = Math.cos(phi) * 0.72 - (phi > Math.PI * 0.5 ? (phi - Math.PI * 0.5) * 0.12 : 0);
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, high ? 48 : 20);
  // a pearl-white glossy balloon: ivory latex under a clear coat (a metal skin reflected the black studio and read
  // as a dark balloon; the old pearl material under warm light read as a grey-cream egg, QA-20); in a pair, the
  // balloon is the pair's bright colour under the same clear coat
  const mat = lacquer(lib, p ? p.bright.clone() : c.pearl.clone());
  const body = new THREE.Mesh(geo, mat);
  body.position.y = 0.3;
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 10), mat);
  knot.position.y = -0.52;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.52, 0), new THREE.Vector3(0.08, -0.85, 0.02), new THREE.Vector3(-0.06, -1.15, 0), new THREE.Vector3(0.04, -1.45, 0)]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curve, high ? 32 : 12, 0.012, 6, false), satin(lib, c.metalGold, c.goldHi));
  const g = new THREE.Group();
  g.add(body, knot, ribbon);
  bag.push(geo, mat, knot.geometry, ribbon.geometry, ribbon.material as THREE.Material);
  return g;
}

function gift(lib: Lib, c: Colors, bag: Bag, high: boolean, p: Pair | null): THREE.Group {
  const g = new THREE.Group();
  const boxGeo = new RoundedBoxGeometry(1.0, 0.86, 1.0, high ? 3 : 1, 0.06);
  // in a pair: the box in the pair's light tint, the satin ribbon in its bright colour
  const box = new THREE.Mesh(boxGeo, lacquer(lib, p ? p.light.clone() : c.pearl));
  const rib = satin(lib, p ? p.bright.clone() : c.metalGold, p ? p.light.clone() : c.goldHi);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.88, 0.18), rib);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 1.03), rib);
  const loopGeo = new THREE.TorusGeometry(0.2, 0.055, high ? 10 : 6, high ? 28 : 14);
  const l1 = new THREE.Mesh(loopGeo, rib);
  l1.position.set(-0.16, 0.56, 0);
  l1.rotation.set(0, 0, 0.5);
  l1.scale.set(1, 0.7, 0.55);
  const l2 = new THREE.Mesh(loopGeo, rib);
  l2.position.set(0.16, 0.56, 0);
  l2.rotation.set(0, 0, -0.5);
  l2.scale.set(1, 0.7, 0.55);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), rib);
  knot.position.y = 0.47;
  g.add(box, b1, b2, l1, l2, knot);
  bag.push(boxGeo, box.material as THREE.Material, rib, b1.geometry, b2.geometry, loopGeo, knot.geometry);
  return g;
}

function key(lib: Lib, c: Colors, bag: Bag, high: boolean, _p: Pair | null): THREE.Group {
  const g = new THREE.Group();
  const m = metal(lib, c.metalGold, 0.16);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, high ? 16 : 8, high ? 48 : 20), m);
  bow.position.y = 0.6;
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, high ? 28 : 14), m);
  inner.position.y = 0.6;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.25, high ? 16 : 8), m);
  shaft.position.y = -0.25;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 8, 16), m);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.22;
  const bit1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.06), m);
  bit1.position.set(0.14, -0.72, 0);
  const bit2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.06), m);
  bit2.position.set(0.11, -0.56, 0);
  g.add(bow, inner, shaft, collar, bit1, bit2);
  bag.push(m, bow.geometry, inner.geometry, shaft.geometry, collar.geometry, bit1.geometry, bit2.geometry);
  return g;
}

function rose(lib: Lib, c: Colors, bag: Bag, high: boolean, p: Pair | null): THREE.Group {
  // a porcelain rose: three rings of cupped petals (sphere segments) around a closed bud, in a blush glaze, on a
  // gold stem (rose-gold petals reflected the black studio and read as a brown blob, QA-22; a sculpted rose still
  // needs a modelled asset, see QA-DEFECT-REPORT section 4); in a pair, the glaze leans to the pair's bright colour
  const g = new THREE.Group();
  const m = lacquer(lib, c.pearl.clone().lerp(p ? p.bright : c.rose, p ? 0.4 : 0.32));
  m.side = THREE.DoubleSide;
  // lower band of a sphere: a cupped petal whose hollow faces up and in
  const petalGeo = new THREE.SphereGeometry(0.34, high ? 14 : 8, high ? 10 : 6, 0, Math.PI * 0.62, Math.PI * 0.5, Math.PI * 0.38);
  const bloom = new THREE.Group();
  const rings: [number, number, number, number][] = [
    // count, radius scale, outward tilt, height
    [5, 1.0, 0.95, 0.0],
    [4, 0.78, 0.55, 0.08],
    [3, 0.58, 0.25, 0.15],
  ];
  rings.forEach(([count, sc, tilt, h], ri) => {
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(petalGeo, m);
      const a = (i / count) * Math.PI * 2 + ri * 0.6;
      const holder = new THREE.Group();
      holder.rotation.y = a;
      p.scale.setScalar(sc);
      p.rotation.set(tilt * 0.5, 0, 0);
      p.position.set(0, h + 0.3, 0.02 * (3 - ri));
      holder.add(p);
      bloom.add(holder);
    }
  });
  const bud = new THREE.Mesh(new THREE.SphereGeometry(0.12, high ? 16 : 8, high ? 12 : 6), m);
  bud.scale.set(1, 1.35, 1);
  bud.position.y = 0.18;
  bloom.add(bud);
  bloom.position.y = 0.34;
  const stemM = metal(lib, c.metalGold, 0.3);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.05, 8), stemM);
  stem.position.y = -0.3;
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.22, 0.12, 0.42, 0);
  leafShape.quadraticCurveTo(0.22, -0.1, 0, 0);
  const leafGeo = smoothExtrude(new THREE.ExtrudeGeometry(leafShape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: high ? 12 : 5 }), 70, 0.001);
  const leaf = new THREE.Mesh(leafGeo, stemM);
  leaf.position.set(0.02, -0.36, 0);
  leaf.rotation.z = 0.5;
  g.add(bloom, stem, leaf);
  bag.push(petalGeo, m, bud.geometry, stemM, stem.geometry, leafGeo);
  return g;
}

function sparkle(lib: Lib, c: Colors, bag: Bag, high: boolean, _p: Pair | null): THREE.Group {
  const geo = smoothExtrude(new THREE.ExtrudeGeometry(starShape(0.78, 0.26), { depth: 0.14, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: high ? 4 : 2, curveSegments: 1 }), 40, 0.001);
  geo.center();
  geo.computeBoundingBox();
  domeFace(geo, geo.boundingBox!, 0.3, 0.3);
  const m = metal(lib, c.metalGold, 0.12);
  const star = new THREE.Mesh(geo, m);
  const small = new THREE.Mesh(geo, m);
  small.scale.setScalar(0.32);
  small.position.set(0.62, 0.62, 0.05);
  const g = new THREE.Group();
  g.add(star, small);
  bag.push(geo, m);
  return g;
}

const BUILD: Record<TokenId, (lib: Lib, c: Colors, bag: Bag, high: boolean, p: Pair | null) => THREE.Group> = { ringBox, heart, balloon, gift, key, rose, sparkle };

export class Occasions {
  readonly group = new THREE.Group();
  private wheel = new THREE.Group();
  private tokens: THREE.Group[] = [];
  private bag: Bag = [];
  private radius = 4.1;
  tiltX = 0;
  tiltY = 0;

  /** `pairs[i]`: the colour pair of the occasion that token `i` stands for (null: the theme's shared colours) */
  constructor(lib: Lib, colors: Colors, ids: TokenId[], pairs: (Pair | null)[] = []) {
    const high = lib.quality === 'high';
    ids.forEach((id, i) => {
      const holder = new THREE.Group();
      const t = (BUILD[id] ?? sparkle)(lib, colors, this.bag, high, pairs[i] ?? null);
      holder.add(t);
      const a = (i / ids.length) * Math.PI * 2;
      holder.position.set(Math.sin(a) * this.radius, 0, Math.cos(a) * this.radius);
      holder.userData.angle = a;
      // optical sizes: tall keepsakes (balloon with its ribbon, rose, key) are set a little smaller
      holder.userData.scale = id === 'balloon' ? 0.8 : id === 'rose' || id === 'key' ? 0.9 : 1;
      this.wheel.add(holder);
      this.tokens.push(holder);
    });
    this.group.add(this.wheel);
  }

  get count() {
    return this.tokens.length;
  }

  /** `occ` active index (float), `fIn` arrival flight, `exit` the closing contraction, `ambient` clock */
  pose(occ: number, fIn: number, exit: number, ambient: number) {
    const n = this.tokens.length;
    const step = (Math.PI * 2) / n;
    this.wheel.rotation.y = -occ * step;
    for (let i = 0; i < n; i++) {
      const h = this.tokens[i]!;
      // distance (in slots) from the front of the wheel
      let d = Math.abs(i - occ) % n;
      d = Math.min(d, n - d);
      // one focal keepsake in front; the others small and lifted onto an arc above it, clear of the words
      const front = 1 - smoothstep(0, 1.0, d);
      const back = smoothstep(1.2, 3.2, d);
      const s = (0.46 + 1.06 * front * front - 0.06 * back) * ((h.userData.scale as number) ?? 1);
      h.scale.setScalar(s);
      h.position.y = (1 - front) * 1.55 + 0.3 * back + Math.sin(ambient * 0.6 + i) * 0.04 * (0.4 + front);
      // each keepsake faces the viewer and sways gently (no spinning)
      const child = h.children[0]!;
      child.rotation.y = -0.35 + Math.sin(ambient * 0.45 + i * 1.3) * 0.32;
      child.rotation.x = -0.1 + Math.sin(ambient * 0.4 + i) * 0.05;
      // keep each token facing the viewer as the wheel turns
      h.rotation.y = this.wheel.rotation.y * -1;
    }
    const arrive = 1 - ease.outCubic(fIn);
    this.group.position.set(0, -arrive * 1.6 + exit * 0.6, -arrive * 3);
    this.group.rotation.set(0.02 + this.tiltX, this.tiltY, 0);
    void range;
  }

  /** world position of the token at the front (for hover tests) */
  frontPosition(occ: number, out: THREE.Vector3) {
    const i = Math.round(occ) % this.tokens.length;
    return this.tokens[i]!.getWorldPosition(out);
  }

  dispose() {
    this.bag.forEach((d) => d.dispose());
  }
}
