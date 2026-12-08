/**
 * The 3D wordmark: real extruded, bevelled letters from the headline font's outlines (glyphs.json, built from
 * Bricolage Grotesque, OFL-1.1). Used twice: the opening ("name in light": letters arrive from depth along
 * curved paths and lock into place one after another, a light sweep rakes across them, then the word parts
 * like doors as the camera pushes in and the letters re-gather as hero one) and hero one itself.
 * All poses are pure functions of time or scroll progress, so every move is reversible and never scatters.
 *
 * Run 3 (visual QA):
 *  - cast-metal letters: a polished face over satin walls, with an inset four-segment bevel that catches the
 *    studio's overhead box as a crisp line (the old bevel was 1.5 % of the cap height) and smooth wall normals
 *    (QA-07); no emissive rim and no emissive sweep (QA-02): the sweep is a real light that travels because the
 *    studio turns (`sweepTurn`, read by the stage);
 *  - the doors part between the two words of the name ("Invitation | Hub"), never mid-word (QA-08), and the
 *    colour world opens through that gap (`gapWorld`).
 */
import * as THREE from 'three';
import glyphData from '../scenes/wordmark/glyphs.json';
import { clamp01, ease, range, smoothstep } from '../engine/spring';
import { metal, pearl, type Lib } from './materials';
import { domeFace, smoothExtrude } from './geometry';

interface GlyphJSON {
  upm: number;
  capHeight: number;
  space: number;
  glyphs: Record<string, { adv: number; d: string }>;
  kern: Record<string, number>;
}
const G = glyphData as GlyphJSON;

export function canBuild(word: string) {
  for (const ch of word) if (ch !== ' ' && !G.glyphs[ch]) return false;
  return word.length > 0;
}

function shapesFromPath(d: string): THREE.Shape[] {
  const sp = new THREE.ShapePath();
  const re = /([MLQCZ])([^MLQCZ]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const n = (m[2] ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
    const c = m[1];
    if (c === 'M') sp.moveTo(n[0]!, n[1]!);
    else if (c === 'L') sp.lineTo(n[0]!, n[1]!);
    else if (c === 'Q') sp.quadraticCurveTo(n[0]!, n[1]!, n[2]!, n[3]!);
    else if (c === 'C') sp.bezierCurveTo(n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!);
  }
  return sp.toShapes();
}

interface Letter {
  mesh: THREE.Mesh;
  /** final x in word space (world units, word centred) */
  fx: number;
  /** -1 for the first word, +1 for the second */
  side: number;
  /** 1 at the gap between the words, up to 2 at the far ends */
  away: number;
  seed: number;
}

export interface WordmarkOptions {
  word: string;
  splitAt: number;
  width: number;
  colors: { metalGold: THREE.Color; metalRose: THREE.Color; pearl: THREE.Color; rose: THREE.Color };
}

const tmpV = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const p2 = new THREE.Vector3();
const p3 = new THREE.Vector3();

function bezier(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number) {
  const it = 1 - t;
  const w0 = it * it * it;
  const w1 = 3 * it * it * t;
  const w2 = 3 * it * t * t;
  const w3 = t * t * t;
  out.set(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3);
}

export class Wordmark {
  readonly group = new THREE.Group();
  /** holds the letters; tilted by the pointer */
  readonly inner = new THREE.Group();
  readonly letters: Letter[] = [];
  readonly width: number;
  readonly height: number;
  /** x of the gap between the two words, in word space */
  readonly gapX: number;
  /** one entry per letter; letters built from the same glyph share one geometry (QA-42) */
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  /** < 1 on narrow (portrait) screens so the opening word fits the width */
  fit = 1;
  /** damped pointer tilt, set by the stage each frame */
  tiltX = 0;
  tiltY = 0;
  /** extra turn of the studio (radians) during the opening's light sweep; the stage applies it */
  sweepTurn = 0;
  /** current door opening 0..1 and the gap's scale, for gapWorld() */
  private doorScale = 1;
  private gapZ = 0;
  /** how the letters are built, for the QA hook (A07: extruded, bevelled, smooth-normalled) */
  meta = { extruded: true, bevelEnabled: false, bevelSegments: 0, smoothNormals: 0, letters: 0 };
  // the layout, kept so the letters can be built one frame at a time (buildNext; QA-42: building all 13 at once
  // held the main thread for 50 to 70 ms under the opening's counter)
  private readonly word: string;
  private readonly unit: number;
  private readonly depth = 118;
  private readonly split: number;
  private readonly half: number;
  /** pen positions and the word's width in font units (the letters are placed as they are built) */
  private readonly xs: number[] = [];
  private readonly total: number;
  /** each glyph's own centre, in font units, as the extruded geometry's box gives it (shared by its letters) */
  private readonly glyphCx = new Map<string, number>();
  private readonly order: number[] = [];
  private next = 0;
  private readonly ext: THREE.ExtrudeGeometryOptions;
  private readonly face: THREE.Material;
  private readonly wall: THREE.Material;
  private readonly faceB: THREE.Material;
  private readonly glyphGeo = new Map<string, THREE.BufferGeometry>();

  constructor(lib: Lib, opts: WordmarkOptions) {
    const high = lib.quality === 'high';
    const word = opts.word;
    this.word = word;
    // layout in font units with kerning
    let pen = 0;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      this.xs.push(pen);
      const adv = ch === ' ' ? G.space : (G.glyphs[ch]?.adv ?? 0);
      const k = i < word.length - 1 ? (G.kern[ch + word[i + 1]!] ?? 0) : 0;
      pen += adv + k;
    }
    this.total = pen;
    const S = opts.width / pen;
    this.unit = S;
    this.width = opts.width;
    this.height = G.capHeight * S;
    const depth = this.depth;
    // inset bevel (negative offset): the silhouette stays the font's outline, the face shrinks by the bevel,
    // so the letters keep their weight and spacing while the chamfer catches the light
    const bevel = high ? 26 : 20;
    this.ext = {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: high ? 4 : 2,
      curveSegments: high ? 7 : 4,
    };
    // cast metal: polished face, satin walls (the contrast between the two is what reads as "metal")
    const face = metal(lib, opts.colors.metalGold, 0.14, 1.0);
    const wall = metal(lib, opts.colors.metalGold.clone().multiplyScalar(0.94), 0.3, 1.0);
    const faceB = pearl(lib, opts.colors.pearl.clone().lerp(new THREE.Color(1, 1, 1), 0.5), opts.colors.rose);
    this.face = face;
    this.wall = wall;
    this.faceB = faceB;
    this.mats.push(face, wall, faceB);

    const split = Math.max(1, Math.min(word.length - 1, opts.splitAt));
    this.split = split;
    this.half = opts.width / 2;
    let gap = 0;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      if (ch === ' ') continue;
      this.order.push(i);
      // the x of the gap between the two words depends on the advances only (not on a glyph's own box)
      if (i === split) gap = ((this.xs[i - 1]! + (G.glyphs[word[i - 1]!]?.adv ?? 0) + this.xs[i]!) / 2 - this.total / 2) * S;
    }
    this.gapX = gap;
    this.group.add(this.inner);
  }

  /**
   * Build up to `n` more letters and add them to the word. Returns true while letters remain, so the stage can
   * spread the work over frames: `while (word.buildNext(2)) await nextFrame()`. Letters with the same glyph share
   * one geometry (three of the word's thirteen letters repeat in "Invitation Hub").
   */
  buildNext(n = 1): boolean {
    for (let k = 0; k < n && this.next < this.order.length; k++) this.buildLetter(this.order[this.next++]!);
    return this.next < this.order.length;
  }

  private buildLetter(i: number): void {
    const ch = this.word[i]!;
    let geo = this.glyphGeo.get(ch);
    let cx = this.glyphCx.get(ch);
    if (!geo) {
      const gd = G.glyphs[ch]!;
      let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shapesFromPath(gd.d), this.ext);
      // smooth walls and bevels in font units (the welding precision suits 1000-unit glyphs), flat faces
      g = smoothExtrude(g, 52, 1);
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      domeFace(g, bb, 0.22, 0.4);
      cx = (bb.min.x + bb.max.x) / 2;
      g.translate(-cx, -G.capHeight / 2, -this.depth / 2);
      g.scale(this.unit, this.unit, this.unit);
      this.glyphGeo.set(ch, g);
      this.glyphCx.set(ch, cx);
      geo = g;
      if (!this.meta.bevelEnabled) {
        // the share of wall triangles whose three vertex normals differ (smooth shading), measured on the first letter
        const walls = g.groups.find((x) => x.materialIndex === 1);
        const nor = g.attributes.normal;
        let nTri = 0;
        let sTri = 0;
        if (walls && nor) {
          for (let v = walls.start; v + 2 < walls.start + walls.count; v += 3) {
            nTri++;
            for (let j = 1; j < 3; j++) {
              if (Math.abs(nor.getX(v + j) - nor.getX(v)) + Math.abs(nor.getY(v + j) - nor.getY(v)) + Math.abs(nor.getZ(v + j) - nor.getZ(v)) > 1e-3) {
                sTri++;
                break;
              }
            }
          }
        }
        this.meta = {
          extruded: true,
          bevelEnabled: !!this.ext.bevelEnabled,
          bevelSegments: this.ext.bevelSegments ?? 0,
          smoothNormals: Math.round((nTri ? sTri / nTri : 0) * 1000) / 1000,
          letters: 0,
        };
      }
    }
    const capMat = i >= this.split ? this.faceB : this.face;
    const mesh = new THREE.Mesh(geo, [capMat, this.wall]);
    const fx = (this.xs[i]! + cx! - this.total / 2) * this.unit;
    mesh.position.set(fx, 0, 0);
    this.inner.add(mesh);
    const side = i < this.split ? -1 : 1;
    const away = 1 + Math.min(1, Math.abs(fx - this.gapX) / this.half);
    this.letters.push({ mesh, fx, side, away, seed: i * 2.399 + 0.6 });
    this.geos.push(geo);
    this.meta.letters = this.letters.length;
  }

  /** triangles in the word (for the budget HUD); shared glyphs count once per letter, as they are drawn */
  triangles(): number {
    let n = 0;
    for (const geo of this.geos) n += (geo.index ? geo.index.count : geo.attributes.position!.count) / 3;
    return Math.round(n);
  }

  /** world position of the gap between the two words (the opening's colour world opens there) */
  gapWorld(out: THREE.Vector3): THREE.Vector3 {
    out.set(this.gapX * this.doorScale, 0, this.gapZ);
    return this.inner.localToWorld(out);
  }

  /**
   * Opening pose. `t` seconds since the gather began, `lockAt` the lock moment, `push` 0..1 camera push,
   * `ambient` the pausable clock.
   */
  poseOpening(t: number, lockAt: number, push: number, ambient: number, heroY: number, heroScale: number, heroZ: number) {
    const n = this.letters.length;
    const span = Math.max(0.6, lockAt - 1.25);
    void ambient;
    for (let i = 0; i < n; i++) {
      const L = this.letters[i]!;
      const start = (i / Math.max(1, n - 1)) * span;
      const q = clamp01((t - start) / 1.25);
      const e = ease.outQuart(q);
      const th = L.seed;
      const rho = 5.2 + (i % 3) * 0.9;
      const fx = L.fx * this.fit;
      p0.set(fx + Math.cos(th) * rho * 1.3, Math.sin(th) * rho * 0.75, -30 - (i % 4) * 3.5);
      p1.set(p0.x * 0.6, p0.y * 0.5, -10);
      p2.set(fx + Math.cos(th) * 1.1 * this.fit, Math.sin(th) * 0.7 * this.fit, -2.2);
      p3.set(fx, 0, 0);
      bezier(tmpV, p0, p1, p2, p3, e);
      // lock: a small, quick settle forward then back (under 2 % of the letter height)
      const lock = q >= 1 ? 0 : Math.sin(Math.PI * smoothstep(0.82, 1, q)) * 0.06;
      const m = L.mesh;
      const turn = 1 - e;
      let rx = turn * 0.9 * Math.sin(th * 1.7);
      let ry = turn * (i % 2 ? 1.5 : -1.5);
      let rz = turn * 0.45 * Math.cos(th);
      let x = tmpV.x;
      let y = tmpV.y;
      let z = tmpV.z + lock;
      let s = this.fit;
      this.doorScale = this.fit;
      // push ("a parting curtain"): as the camera closes in, the word parts between its two words and both halves
      // glide apart and back like two doors; the camera moves into the gap, and ahead of it the halves close
      // again into hero one. The letters stay in view the whole time; nothing is thrown or dropped.
      if (push > 0) {
        const part = ease.inOutCubic(range(0.06, 0.52, push));
        const close = ease.inOutCubic(range(0.42 + (L.away - 1) * 0.08, 1.0, push));
        const open = part * (1 - close);
        const depth = -part * 5.2;
        const sc = this.fit + (heroScale - this.fit) * close;
        x = L.fx * sc + L.side * open * (1.5 + 1.6 * L.away) * this.fit;
        y = y + (heroY - y) * close;
        z = z + depth * (1 - close) + heroZ * close;
        ry = ry * (1 - part) + L.side * -open * 0.8;
        rx *= 1 - part;
        rz *= 1 - part;
        s = sc;
        this.doorScale = sc;
      }
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.scale.setScalar(s);
      if (L.side > 0 && (i === 0 || this.letters[i - 1]!.side < 0)) this.gapZ = z;
    }
    // the pointer tilts the word while it stands at the centre; the tilt hands over to the hero pose
    const keep = 1 - smoothstep(0, 0.35, push);
    // the word turns slowly from a three-quarter view into place while it gathers, so the bevels catch the light
    const settle = smoothstep(0.1, lockAt + 0.7, t);
    const baseX = (0.12 - 0.09 * settle) * keep;
    const baseY = (-0.34 + 0.28 * settle) * keep;
    this.inner.position.set(0, 0, 0);
    this.inner.rotation.set(this.tiltX * keep + baseX, this.tiltY * keep + baseY, 0);
    // the light sweep after the lock: the studio turns 0.85 rad, so its strip lights travel across the letters
    const sw = range(lockAt - 0.35, lockAt + 0.95, t);
    this.sweepTurn = (ease.inOutCubic(sw) - 1) * 0.85;
  }

  /**
   * Hero pose (journey). `u` hold progress, `f` flight progress to the next hero (0..1, reversible),
   * `scale`/`y`/`z` the hero layout. The doors open again (between the two words) as the camera flies on.
   */
  poseHero(u: number, f: number, ambient: number, y: number, scale: number, z: number) {
    const n = this.letters.length;
    const dp = ease.inOutCubic(range(0.0, 0.7, f));
    for (let i = 0; i < n; i++) {
      const L = this.letters[i]!;
      const bob = Math.sin(ambient * 0.55 + i * 0.45) * 0.035;
      const m = L.mesh;
      m.position.set(L.fx * scale + L.side * dp * 7.5 * L.away, bob, dp * 2.6);
      m.rotation.set(0, L.side * -dp * 1.1, 0);
      m.scale.setScalar(scale);
    }
    this.doorScale = scale;
    this.gapZ = dp * 2.6;
    this.inner.position.set(0, y, z);
    this.inner.rotation.set(this.tiltX - 0.12 * u, this.tiltY, 0);
    this.sweepTurn = 0;
  }

  dispose() {
    // a geometry shared by repeated letters is disposed once
    for (const g of new Set(this.geos)) g.dispose();
    this.mats.forEach((m) => m.dispose());
  }
}
