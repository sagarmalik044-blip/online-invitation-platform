/**
 * The story phone: a generic modern smartphone (thin bezels, a polished gold-titanium frame with rounded edges, black
 * front glass, a satin glass back with a small two-lens island; no real product's shape or trade dress). The display
 * itself is not drawn here: it is the DOM screen laid over the front glass (app/phoneScreen.ts), so its words stay
 * crisp. Local frame: x right, y up along the phone, z out of the screen; the screen's corners are `screenCorner()`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import config from '../../config/site.config.json';
import { metal, type Lib } from '../materials';
import { smoothExtrude } from '../geometry';
import { roundedRect, triCount } from './shapes';

/** frame outer size (units; the guest is 5.2 tall) */
const W = 0.245;
const RIM = 0.0035;
const BEZEL = 0.0078;
export const SCREEN_W = W - 2 * (RIM + BEZEL);
export const SCREEN_H = (SCREEN_W * config.story.screen.height) / config.story.screen.width;
const H = SCREEN_H + 2 * (RIM + BEZEL);
const T = 0.027;
const R = 0.037;
/** front face of the glass (the DOM screen is placed a hair above it) */
export const GLASS_Z = T / 2 + 0.0012;
export const PHONE = { W, H, T };

export interface PhoneColors {
  frame: THREE.Color;
  back: THREE.Color;
}

export class Phone {
  readonly group = new THREE.Group();
  /** what the DOM screen is attached to (the group itself; kept separate for clarity) */
  readonly screenAnchor: THREE.Object3D;
  readonly triangles: number;
  private disposables: { dispose(): void }[] = [];

  constructor(lib: Lib, c: PhoneColors) {
    const high = lib.quality === 'high';
    const frameMat = metal(lib, c.frame, 0.2, 1.05);
    const glassMat =
      lib.quality === 'high'
        ? new THREE.MeshPhysicalMaterial({ color: 0x040405, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 1.3 })
        : new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.1, metalness: 0.1, envMapIntensity: 1.2 });
    const backMat =
      lib.quality === 'high'
        ? new THREE.MeshPhysicalMaterial({ color: c.back, roughness: 0.34, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.14, envMapIntensity: 0.95 })
        : new THREE.MeshStandardMaterial({ color: c.back, roughness: 0.36, metalness: 0, envMapIntensity: 0.95 });
    const flashMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.32, metalness: 0 });
    this.disposables.push(frameMat, glassMat, backMat, flashMat);
    const cs = high ? 12 : 6;

    // the frame: one slab with deep rounded edges (the glass panels sit on its faces)
    const b = 0.0055;
    const bodyShape = roundedRect(W - 2 * b, H - 2 * b, R - b, new THREE.Shape());
    const body = smoothExtrude(
      new THREE.ExtrudeGeometry(bodyShape, { depth: T - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: high ? 5 : 3, curveSegments: cs }),
      40,
      0.0001,
    );
    body.translate(0, 0, -(T - 2 * b) / 2);
    const bodyM = new THREE.Mesh(body, frameMat);

    // front and back glass: thin slabs with a soft rolled edge, inset by the visible metal rim
    const glassShape = roundedRect(W - 2 * RIM - 0.002, H - 2 * RIM - 0.002, R - RIM - 0.001, new THREE.Shape());
    const gb = 0.0012;
    const glassGeo = smoothExtrude(
      new THREE.ExtrudeGeometry(glassShape, { depth: 0.0006, bevelEnabled: true, bevelThickness: gb, bevelSize: gb, bevelSegments: high ? 3 : 2, curveSegments: cs }),
      45,
      0.0001,
    );
    const front = new THREE.Mesh(glassGeo, glassMat);
    front.position.z = T / 2 - 0.0006 - gb + 0.0012;
    const back = new THREE.Mesh(glassGeo, backMat);
    back.rotation.y = Math.PI;
    back.position.z = -(T / 2 - 0.0006 - gb + 0.0012);

    // camera island on the back (top left as seen from the back): a raised rounded plate, two lenses, a flash
    const island = new THREE.Mesh(new RoundedBoxGeometry(0.074, 0.106, 0.006, 2, 0.016), backMat);
    island.position.set(W / 2 - 0.055, H / 2 - 0.072, -T / 2 - 0.0028);
    const lensRingGeo = new THREE.CylinderGeometry(0.0185, 0.0195, 0.005, high ? 40 : 20);
    lensRingGeo.rotateX(Math.PI / 2);
    const lensGeo = new THREE.CircleGeometry(0.0145, high ? 36 : 18);
    lensGeo.rotateY(Math.PI);
    const flashGeo = new THREE.CircleGeometry(0.0058, 16);
    flashGeo.rotateY(Math.PI);
    this.disposables.push(body, glassGeo, island.geometry, lensRingGeo, lensGeo, flashGeo);
    const parts: THREE.Object3D[] = [bodyM, front, back, island];
    for (const dy of [0.024, -0.024]) {
      const ring = new THREE.Mesh(lensRingGeo, frameMat);
      ring.position.set(island.position.x - 0.008, island.position.y + dy, -T / 2 - 0.006);
      const lens = new THREE.Mesh(lensGeo, glassMat);
      lens.position.set(ring.position.x, ring.position.y, -T / 2 - 0.0086);
      parts.push(ring, lens);
    }
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.set(island.position.x + 0.022, island.position.y + 0.034, -T / 2 - 0.0059);
    parts.push(flash);

    // side keys: power on the right, volume on the left (frame metal)
    const keyGeo = new RoundedBoxGeometry(0.004, 0.058, 0.0075, 1, 0.0018);
    const volGeo = new RoundedBoxGeometry(0.004, 0.034, 0.0075, 1, 0.0018);
    this.disposables.push(keyGeo, volGeo);
    const power = new THREE.Mesh(keyGeo, frameMat);
    power.position.set(W / 2 + 0.0008, 0.085, 0);
    const v1 = new THREE.Mesh(volGeo, frameMat);
    v1.position.set(-W / 2 - 0.0008, 0.13, 0);
    const v2 = new THREE.Mesh(volGeo, frameMat);
    v2.position.set(-W / 2 - 0.0008, 0.084, 0);
    parts.push(power, v1, v2);

    this.group.add(...parts);
    this.screenAnchor = this.group;
    let tris = 0;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) tris += triCount(m.geometry);
    });
    this.triangles = tris;
  }

  /** corner `i` (0 TL, 1 TR, 2 BR, 3 BL) of the display in the phone's local frame */
  static screenCorner(i: number, out: THREE.Vector3): THREE.Vector3 {
    const x = (i === 1 || i === 2 ? 1 : -1) * (SCREEN_W / 2);
    const y = (i === 0 || i === 1 ? 1 : -1) * (SCREEN_H / 2);
    return out.set(x, y, GLASS_Z);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
