/**
 * The guest: a stylised, faceless, sculptural figure in the manner of a luxury-boutique mannequin or an ivory statue.
 * Porcelain skin (matte glaze), a silk gown with soft folds and a low back, sculpted hair gathered into a low bun,
 * a fine gold bangle and gold drops. The head is tilted toward the phone, so no face is needed (and none is drawn).
 * The camera only ever sees her from behind or over her shoulder, so the phone's screen is never covered.
 *
 * Built procedurally from smooth lofts and sweeps (shapes.ts); no downloaded model. Local frame: feet at the origin,
 * she faces -z, her right is +x; 5.2 units tall. The phone is held at `PHONE_IN_HAND` with the screen toward her eyes.
 * Moving parts: the head (tilt), the thumbs (close on the phone's sides), the gown's hem (sways as she glides).
 */
import * as THREE from 'three';
import { metal, type Lib } from '../materials';
import { PHONE } from './phone';
import { loft, mix, smoothstep, spow, sweep, table, triCount } from './shapes';

/** where the phone rests in her hands (figure frame) and its tilt about x (screen normal toward her eyes) */
export const PHONE_IN_HAND = { pos: new THREE.Vector3(0, 3.86, -1.0), tiltX: -0.9 };

export interface FigureColors {
  skin: THREE.Color;
  silk: THREE.Color;
  silkSheen: THREE.Color;
  hair: THREE.Color;
  gold: THREE.Color;
}

/** materials are created once (and compiled behind the opening); geometry is built lazily */
export function figureMaterials(lib: Lib, c: FigureColors) {
  const high = lib.quality === 'high';
  const skin = high
    ? new THREE.MeshPhysicalMaterial({
        color: c.skin,
        roughness: 0.46,
        metalness: 0,
        clearcoat: 0.42,
        clearcoatRoughness: 0.34,
        sheen: 0.25,
        sheenColor: new THREE.Color(1, 0.97, 0.94),
        sheenRoughness: 0.5,
        envMapIntensity: 0.9,
      })
    : new THREE.MeshStandardMaterial({ color: c.skin, roughness: 0.48, metalness: 0, envMapIntensity: 0.9 });
  const silk = high
    ? new THREE.MeshPhysicalMaterial({
        color: c.silk,
        roughness: 0.4,
        metalness: 0,
        sheen: 1,
        sheenColor: c.silkSheen,
        sheenRoughness: 0.3,
        clearcoat: 0.12,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.95,
      })
    : new THREE.MeshStandardMaterial({ color: c.silk, roughness: 0.42, metalness: 0.08, envMapIntensity: 1 });
  // sculpted hair in a satin lacquer (a soft sheen, not a wet plastic gloss)
  const hair = high
    ? new THREE.MeshPhysicalMaterial({
        color: c.hair,
        roughness: 0.46,
        metalness: 0,
        clearcoat: 0.3,
        clearcoatRoughness: 0.32,
        sheen: 0.35,
        sheenColor: new THREE.Color(0.42, 0.33, 0.27),
        sheenRoughness: 0.45,
        envMapIntensity: 0.7,
      })
    : new THREE.MeshStandardMaterial({ color: c.hair, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.7 });
  const gold = metal(lib, c.gold, 0.13, 1.1);
  // the gown's hem trails a little as she glides (vertex shader; one uniform, no CPU work per vertex)
  const sway = { value: new THREE.Vector3() };
  silk.onBeforeCompile = (sh) => {
    sh.uniforms.uSway = sway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSway;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  float swk = smoothstep(2.7, 0.0, position.y);\n  transformed += uSway * (swk * swk);',
      );
  };
  silk.customProgramCacheKey = () => 'story-silk-sway';
  return { skin, silk, hair, gold, sway };
}
export type FigureMaterials = ReturnType<typeof figureMaterials>;

/**
 * torso (skin): y, half-width, front depth, back depth, superellipse exponent, centre z. A slender, sloping-shouldered
 * fashion silhouette: the shoulders are narrow and round (no shelf), the back tapers to a small waist.
 */
const TORSO = table([
  [2.5, 0.45, 0.3, 0.32, 2.2, 0.02],
  [2.8, 0.46, 0.3, 0.33, 2.2, 0.02],
  [3.05, 0.37, 0.25, 0.27, 2.1, 0.01],
  [3.3, 0.3, 0.215, 0.225, 2.0, 0.0],
  [3.52, 0.335, 0.255, 0.225, 2.05, -0.005],
  [3.74, 0.385, 0.3, 0.228, 2.15, -0.01],
  [3.92, 0.405, 0.27, 0.225, 2.25, 0.0],
  [4.06, 0.43, 0.225, 0.205, 2.35, 0.01],
  [4.16, 0.44, 0.185, 0.18, 2.4, 0.02],
  [4.24, 0.405, 0.15, 0.155, 2.3, 0.02],
  [4.31, 0.33, 0.125, 0.13, 2.2, 0.02],
  [4.38, 0.215, 0.108, 0.112, 2.1, 0.02],
  // the top closes inside the neck, so no opening ever shows round it
  [4.44, 0.09, 0.082, 0.086, 2.0, 0.02],
]);

/** gown (silk): y, half-width, front depth, back depth (folds added on top) */
const GOWN = table([
  [0.0, 1.02, 0.82, 1.24],
  [0.2, 0.95, 0.76, 1.02],
  [0.6, 0.86, 0.68, 0.84],
  [1.2, 0.755, 0.58, 0.68],
  [1.8, 0.66, 0.49, 0.56],
  [2.4, 0.575, 0.405, 0.45],
  [2.8, 0.487, 0.322, 0.352],
  [3.05, 0.392, 0.27, 0.29],
  [3.3, 0.316, 0.23, 0.24],
  [3.52, 0.352, 0.272, 0.242],
  [3.74, 0.405, 0.318, 0.246],
  [3.86, 0.418, 0.292, 0.244],
]);

/** head (porcelain egg, faceless): dy from the head centre, half-width, front depth, back depth */
const HEAD = table([
  [-0.3, 0.05, 0.062, 0.045],
  [-0.27, 0.105, 0.125, 0.09],
  [-0.22, 0.15, 0.172, 0.13],
  [-0.14, 0.188, 0.21, 0.172],
  [-0.05, 0.205, 0.23, 0.205],
  [0.05, 0.212, 0.236, 0.228],
  [0.15, 0.2, 0.222, 0.232],
  [0.23, 0.165, 0.182, 0.205],
  [0.285, 0.11, 0.12, 0.14],
  [0.315, 0.04, 0.045, 0.05],
]);
const HEAD_C = new THREE.Vector3(0, 4.9, -0.03);
/** neck top pivot: the head and neck tilt about it */
const NECK_PIVOT = new THREE.Vector3(0, 4.46, 0.02);

function ringPoint(theta: number, a: number, bf: number, bb: number, n: number, out: THREE.Vector3, y: number, cz = 0) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / n;
  out.set(a * spow(c, e), y, cz + (s < 0 ? bf : bb) * spow(s, e));
  return out;
}

export class Figure {
  readonly group = new THREE.Group();
  /** head, neck, hair and earrings: tilts toward the phone */
  readonly head = new THREE.Group();
  readonly thumbs: THREE.Group[] = [];
  /** the hands live in the phone's frame (placed at PHONE_IN_HAND) */
  readonly hands = new THREE.Group();
  triangles = 0;
  private geos: THREE.BufferGeometry[] = [];

  constructor(private mats: FigureMaterials, high: boolean) {
    // resolution: 3d-high about 20k triangles for the whole figure, 3d-low about 7k (budgets: INTERACTION_AND_3D_SPEC)
    const q = high ? 0.8 : 0.42;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.group) => {
      this.geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      parent.add(mesh);
      this.triangles += triCount(g);
      return mesh;
    };
    const v = new THREE.Vector3();

    // ---- torso (skin), open at the neck: the neck sits in it
    add(
      loft(
        (th, s, out) => {
          const y = mix(2.5, 4.45, s);
          return ringPoint(th, TORSO(y, 1), TORSO(y, 2), TORSO(y, 3), TORSO(y, 4), out, y, TORSO(y, 5));
        },
        { seg: Math.round(44 * q) + 6, rows: Math.round(30 * q) + 6 },
      ),
      mats.skin,
    );

    // ---- gown: from the hem up to a neckline that is level in front and dips into a low back
    const topY = (th: number) => {
      const back = Math.max(0, Math.sin(th));
      return 3.86 - 0.5 * Math.pow(back, 2.4);
    };
    const folds = (th: number, y: number) => {
      const k = smoothstep(2.75, 0.0, y);
      const drift = 0.22 * (2.75 - y);
      return 0.072 * k * (0.55 * Math.sin(6 * th + 0.3 + drift) + 0.3 * Math.sin(11 * th + 1.7 - drift * 0.6) + 0.15 * Math.sin(17 * th + 0.6));
    };
    const gownPoint = (th: number, s: number, out: THREE.Vector3) => {
      // s: 0 at the hem, 1 at the neckline; rows gather near the bodice where the shape changes fastest
      const ss = 1 - Math.pow(1 - s, 1.35);
      const y = mix(0.015, topY(th), ss);
      const f = 1 + folds(th, y);
      ringPoint(th, GOWN(y, 1) * f, GOWN(y, 2) * f, GOWN(y, 3) * f, y > 2.9 ? 2.2 : 2.05, out, y, y > 3.0 ? -0.004 : 0.01);
      return out;
    };
    add(loft(gownPoint, { seg: Math.round(72 * q) + 8, rows: Math.round(44 * q) + 6 }), mats.silk);
    // the neckline's rolled silk edge
    const edge: THREE.Vector3[] = [];
    const EN = Math.round(56 * q) + 8;
    for (let i = 0; i <= EN; i++) edge.push(gownPoint((i / EN) * Math.PI * 2, 1, new THREE.Vector3()).multiplyScalar(1).setY(topY((i / EN) * Math.PI * 2) - 0.004));
    edge.pop();
    {
      const curve = new THREE.CatmullRomCurve3(edge, true, 'centripetal');
      const g = new THREE.TubeGeometry(curve, EN + 16, 0.015, high ? 6 : 4, true);
      g.deleteAttribute('uv');
      add(g, mats.silk);
    }

    // ---- head, neck, hair, bun, earrings (tilting group, pivot at the top of the neck)
    this.head.position.copy(NECK_PIVOT);
    this.group.add(this.head);
    const hc = HEAD_C.clone().sub(NECK_PIVOT);
    add(
      loft(
        (th, s, out) => {
          const dy = mix(-0.3, 0.315, s);
          ringPoint(th, HEAD(dy, 1), HEAD(dy, 2), HEAD(dy, 3), 2, out, dy);
          return out.add(hc);
        },
        { seg: Math.round(34 * q) + 8, rows: Math.round(22 * q) + 6, poleStart: hc.clone().add(v.set(0, -0.312, 0)), poleEnd: hc.clone().add(v.set(0, 0.326, 0)) },
      ),
      mats.skin,
      this.head,
    );
    add(
      sweep([new THREE.Vector3(0, -0.12, 0.0), new THREE.Vector3(0, 0.05, -0.01), new THREE.Vector3(0, 0.26, -0.035)], {
        segs: 8,
        radial: Math.round(24 * q) + 8,
        rx: (t) => mix(0.112, 0.097, t),
        ry: (t) => mix(0.106, 0.095, t),
        up: new THREE.Vector3(0, 0, -1),
      }),
      mats.skin,
      this.head,
    );
    // sculpted hair: a shell over the crown and the back, from a hairline high at the brow to the nape, with
    // combed grooves that run back toward the bun
    const hairline = (th: number) => {
      const back = (1 + Math.sin(th)) / 2;
      return mix(0.17, -0.2, Math.pow(back, 1.25)) - 0.07 * Math.pow(Math.cos(th), 2) * (1 - back);
    };
    // the hair is the head's own surface pushed out from the head's centre, so the crown stays round (no peak)
    const HAIR_VOL = 0.036;
    add(
      loft(
        (th, s, out) => {
          // rows bunch toward the crown, where the curvature is greatest
          const ss = Math.sin((s * Math.PI) / 2);
          const dy = mix(hairline(th), 0.315, ss);
          const vol = mix(0.01, HAIR_VOL, smoothstep(0, 0.3, s));
          const groove = 0.0055 * smoothstep(0.04, 0.35, s) * (1 - smoothstep(0.85, 1, s)) * (0.5 + 0.5 * Math.sin(th * 28 + 0.8 * Math.sin(th * 3)));
          ringPoint(th, HEAD(dy, 1), HEAD(dy, 2), HEAD(dy, 3), 2, out, dy);
          const r = Math.max(1e-4, out.length());
          out.multiplyScalar(1 + (vol + groove) / r);
          return out.add(hc);
        },
        { seg: Math.round(48 * q) + 8, rows: Math.round(16 * q) + 6, poleEnd: hc.clone().add(v.set(0, 0.326 + HAIR_VOL, 0)) },
      ),
      mats.hair,
      this.head,
    );
    // the bun: a low chignon at the nape, wound (a spiral groove), slightly flattened
    {
      const g = new THREE.SphereGeometry(1, Math.round(22 * q) + 8, Math.round(14 * q) + 6);
      g.deleteAttribute('uv');
      const p = g.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const ang = Math.atan2(v.y, v.x);
        const wind = 1 + 0.06 * Math.sin(ang * 3 + v.z * 9);
        p.setXYZ(i, v.x * 0.16 * wind, v.y * 0.125 * wind, v.z * 0.11 * wind);
      }
      const merged = mergeSphere(g);
      merged.translate(hc.x, hc.y - 0.07, hc.z + 0.245);
      add(merged, mats.hair, this.head);
    }
    // gold drops at the ears (under the hair, on both sides)
    for (const side of [-1, 1]) {
      const drop = new THREE.SphereGeometry(0.022, 12, 8);
      drop.deleteAttribute('uv');
      drop.scale(1, 1.45, 1);
      drop.translate(hc.x + side * 0.205, hc.y - 0.14, hc.z + 0.02);
      const stud = new THREE.SphereGeometry(0.012, 8, 6);
      stud.deleteAttribute('uv');
      stud.translate(hc.x + side * 0.207, hc.y - 0.085, hc.z + 0.02);
      add(drop, mats.gold, this.head);
      add(stud, mats.gold, this.head);
    }

    // ---- hands, in the phone's frame (x right, y up the phone, z out of the screen)
    this.hands.position.copy(PHONE_IN_HAND.pos);
    this.hands.rotation.x = PHONE_IN_HAND.tiltX;
    this.group.add(this.hands);
    this.hands.updateMatrix();
    const hx = PHONE.W / 2;
    const hy = PHONE.H / 2;
    for (const side of [-1, 1]) {
      const S = (x: number, y: number, z: number) => new THREE.Vector3(side * x, y, z);
      // the hand: a slender, slightly flattened form cradling the lower half of the phone from behind, fingers
      // together and curled behind it (a mannequin's hand: no nails, no knuckles)
      add(
        sweep([S(hx + 0.01, -hy - 0.075, -0.068), S(hx - 0.012, -hy + 0.04, -0.058), S(hx - 0.06, -0.06, -0.05), S(hx - 0.11, 0.02, -0.047), S(hx - 0.135, 0.07, -0.042)], {
          segs: Math.round(16 * q) + 6,
          radial: Math.round(22 * q) + 8,
          rx: (t) => mix(0.075, 0.105, smoothstep(0, 0.35, t)) * mix(1, 0.62, smoothstep(0.55, 1, t)),
          ry: (t) => mix(0.05, 0.034, smoothstep(0.1, 1, t)),
          up: new THREE.Vector3(0, 0, 1),
          capStart: 3,
          capEnd: 4,
          capLength: 1.2,
        }),
        mats.skin,
        this.hands,
      );
      // the outer edge of the hand wrapping round the side of the phone (index finger, curled)
      add(
        sweep([S(hx + 0.016, -0.03, -0.045), S(hx + 0.03, 0.025, -0.022), S(hx + 0.022, 0.055, 0.0), S(hx + 0.004, 0.07, -0.012)], {
          segs: Math.round(10 * q) + 4,
          radial: Math.round(16 * q) + 6,
          rx: (t) => mix(0.024, 0.019, t),
          up: new THREE.Vector3(side, 0, 0),
          capStart: 3,
          capEnd: 4,
        }),
        mats.skin,
        this.hands,
      );
      // the thumb: from the heel of the hand up along the phone's side, its tip resting on the frame (never on
      // the screen), in its own group so it can close onto the phone
      const thumb = new THREE.Group();
      const base = S(hx + 0.02, -hy + 0.02, -0.03);
      thumb.position.copy(base);
      add(
        sweep([S(0, 0, 0), S(0.012, 0.07, 0.014), S(0.01, 0.145, 0.024), S(0.008, 0.2, 0.022)], {
          segs: Math.round(12 * q) + 5,
          radial: Math.round(18 * q) + 6,
          rx: (t) => mix(0.04, 0.026, smoothstep(0, 1, t)),
          ry: (t) => mix(0.034, 0.023, t),
          up: new THREE.Vector3(0, 0, 1),
          capStart: 3,
          capEnd: 5,
          capLength: 1.15,
        }),
        mats.skin,
        thumb,
      );
      thumb.userData.side = side;
      this.hands.add(thumb);
      this.thumbs.push(thumb);
    }

    // ---- arms: shoulder to wrist in one smooth sweep each (no joints to show)
    const wristL = new THREE.Vector3(-(hx + 0.006), -hy - 0.082, -0.07).applyMatrix4(this.hands.matrix);
    for (const side of [-1, 1]) {
      const wrist = wristL.clone().setX(side * Math.abs(wristL.x));
      // slender arms: a round shoulder cap, a fine upper arm, a soft elbow, a tapering forearm
      const pts = [
        new THREE.Vector3(side * 0.31, 4.19, 0.03),
        new THREE.Vector3(side * 0.425, 4.12, 0.035),
        new THREE.Vector3(side * 0.485, 3.74, -0.01),
        new THREE.Vector3(side * 0.5, 3.4, -0.11),
        new THREE.Vector3(side * 0.475, 3.29, -0.22),
        new THREE.Vector3(side * 0.37, 3.34, -0.42),
        new THREE.Vector3(side * 0.24, 3.46, -0.63),
        wrist,
      ];
      const arm = sweep(pts, {
        segs: Math.round(30 * q) + 8,
        radial: Math.round(20 * q) + 8,
        rx: (t) => (t < 0.45 ? mix(0.098, 0.066, smoothstep(0, 0.45, t)) : mix(0.066, 0.043, smoothstep(0.45, 1, t))),
        ry: (t) => (t < 0.45 ? mix(0.094, 0.063, smoothstep(0, 0.45, t)) : mix(0.063, 0.038, smoothstep(0.45, 1, t))),
        up: new THREE.Vector3(0, 1, 0.3).normalize(),
        capStart: 4,
      });
      add(arm, mats.skin);
      // a fine gold bangle on her left wrist
      if (side === -1) {
        const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        const t = 0.93;
        const at = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const bangle = new THREE.TorusGeometry(0.06, 0.008, high ? 8 : 6, high ? 44 : 28);
        bangle.deleteAttribute('uv');
        const qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        bangle.applyQuaternion(qn);
        bangle.translate(at.x, at.y, at.z);
        add(bangle, mats.gold);
        const b2 = new THREE.TorusGeometry(0.057, 0.0048, high ? 6 : 4, high ? 36 : 24);
        b2.deleteAttribute('uv');
        b2.applyQuaternion(qn);
        const at2 = curve.getPointAt(t - 0.022);
        b2.translate(at2.x, at2.y, at2.z);
        add(b2, mats.gold);
      }
    }
  }

  /**
   * `tilt` 0..1: the head bows toward the phone; `grip` 0..1: the thumbs close on its sides;
   * `sway`: hem trail (figure-local units) as she glides.
   */
  pose(tilt: number, grip: number, sway: THREE.Vector3) {
    this.head.rotation.set(-(0.2 + 0.2 * tilt), 0.05 * tilt, 0.05 + 0.03 * tilt);
    for (const th of this.thumbs) {
      const side = th.userData.side as number;
      // open: tip out and back from the phone (never toward the screen); closed: resting on the side of the frame
      th.rotation.set(-0.16 * (1 - grip), 0, side * -0.3 * (1 - grip));
    }
    this.mats.sway.value.copy(sway);
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.geos.length = 0;
  }
}

/** weld a deformed sphere's seam so its normals are continuous */
function mergeSphere(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.attributes.position!;
  const map = new Map<string, number>();
  const remap = new Int32Array(pos.count);
  const out: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    let j = map.get(key);
    if (j === undefined) {
      j = out.length / 3;
      map.set(key, j);
      out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    remap[i] = j;
  }
  const src = g.index!;
  const idx: number[] = [];
  for (let i = 0; i < src.count; i += 3) {
    const a = remap[src.getX(i)]!;
    const b = remap[src.getX(i + 1)]!;
    const c = remap[src.getX(i + 2)]!;
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  m.setIndex(idx);
  m.computeVertexNormals();
  g.dispose();
  return m;
}
