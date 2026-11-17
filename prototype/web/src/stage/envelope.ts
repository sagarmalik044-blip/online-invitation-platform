/**
 * Hero two, "the invitation opens": an ivory envelope with a foil-lined flap closed by a garnet wax seal. Scroll
 * scrubs the flap lifting (the seal rides on its tip), the card rising out of the pocket, then coming forward and
 * opening toward the guest, a portrait card in front of the opened envelope with a soft contact shadow.
 *
 * Run 3 (visual QA):
 *  - the card stays inside the envelope, between the lining and the pocket front, until it has cleared the opening,
 *    and only then comes forward (it used to be drawn in front of the pocket from its first move, "pasted on", with
 *    half of the seal over its text, QA-11);
 *  - one seal on the flap (the cracked halves left a red "crown" on the envelope front, QA-25), with a raised rim and
 *    a gold-leaf spark;
 *  - paper with thickness (card halves are thin boxes with paper edges; the envelope has edges, QA-26);
 *  - the card is a portrait bi-fold set like stationery, gold foil as a real metal (see textures.ts, QA-24);
 *  - the opened card rests in front of the envelope inside the right half of the frame (it used to stack above the
 *    envelope, touch the top and cover the rail, QA-12);
 *  - no additive glow sprite and no point light inside the envelope (QA-02).
 */
import * as THREE from 'three';
import { ease, range, smoothstep } from '../engine/spring';
import { metal, paper, wax, type Lib } from './materials';
import { smoothExtrude } from './geometry';
import { cardTextures, envelopeFrontTexture, liningTextures, paperTexture, shadowTexture, type CardText, type Palette } from './textures';

const W = 5.2;
const H = 3.4;
const FLAP_H = H * 0.6;
/** the card: a bi-fold whose halves are landscape, so the opened card is portrait */
const CW = 4.6;
const CH = 3.0;
const CT = 0.012;
/** z layout inside the envelope (local units): lining face, card (folded, two thicknesses), pocket front, flap */
const Z_BACK = -0.03;
const Z_CARD = -0.022;
const Z_FRONT = 0.006;
const Z_FLAP = 0.011;
/** how far the card rises inside the envelope before it can come forward without crossing the pocket */
const RISE = 3.3;
const CARD_Y0 = 1.35;

function sparkShape(r: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.26;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** a puddle of wax: a slightly irregular disc */
function waxDisc(r: number): THREE.Shape {
  const s = new THREE.Shape();
  const N = 72;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const rr = r * (1 + 0.035 * Math.sin(a * 5 + 0.7) + 0.022 * Math.sin(a * 9 + 1.3) + 0.012 * Math.sin(a * 17));
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}

export class Envelope {
  readonly group = new THREE.Group();
  /** the envelope (body and flap); the card lives inside it */
  private env = new THREE.Group();
  private body = new THREE.Group();
  private flapPivot = new THREE.Group();
  private card = new THREE.Group();
  private cardTopPivot = new THREE.Group();
  private shadow: THREE.Mesh;
  private disposables: { dispose(): void }[] = [];
  /** face materials in the order bottom inside, top inside, cover, back */
  private faceMats: THREE.MeshStandardMaterial[] = [];
  private pal: Palette;
  tiltX = 0;
  tiltY = 0;
  /** portrait screens: the opened card is centred (the side-by-side shift would push the envelope off screen) */
  compact = false;

  constructor(lib: Lib, pal: Palette, text: CardText) {
    this.pal = pal;
    const high = lib.quality === 'high';
    const paperTex = paperTexture(pal);
    const frontTex = envelopeFrontTexture(pal);
    const lining = liningTextures(pal);
    this.disposables.push(paperTex, frontTex, lining.map, lining.foil);
    const paperMat = paper(lib, paperTex);
    const frontMat = paper(lib, frontTex);
    const liningMat = paper(lib, lining.map, new THREE.Color(1, 1, 1), lining.foil);
    liningMat.roughness = 0.7;
    // the cut edges of the paper: the same ivory, a touch darker (edges catch less light)
    const edgeMat = paper(lib, null, new THREE.Color(pal.pearl).multiplyScalar(0.86));
    this.disposables.push(paperMat, frontMat, liningMat, edgeMat);

    // back panel: a thin box, lining inside (+z), paper outside (-z)
    const backGeo = new THREE.BoxGeometry(W, H, 0.03);
    const back = new THREE.Mesh(backGeo, [edgeMat, edgeMat, edgeMat, edgeMat, liningMat, paperMat]);
    back.position.z = Z_BACK - 0.015;
    // the pocket front with its V-shaped opening
    const pocket = new THREE.Shape();
    pocket.moveTo(-W / 2, -H / 2);
    pocket.lineTo(W / 2, -H / 2);
    pocket.lineTo(W / 2, H / 2);
    pocket.lineTo(0, H * 0.02);
    pocket.lineTo(-W / 2, H / 2);
    pocket.closePath();
    const pocketGeo = new THREE.ShapeGeometry(pocket, 1);
    const uv = pocketGeo.attributes.uv!;
    const pos = pocketGeo.attributes.position!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getY(i) / H + 0.5);
    const front = new THREE.Mesh(pocketGeo, frontMat);
    front.position.z = Z_FRONT;
    // side and bottom walls close the gap between the back and the pocket, so the envelope has edges, not slits
    const wallGeoV = new THREE.BoxGeometry(0.012, H, Z_FRONT - Z_BACK);
    const wallGeoH = new THREE.BoxGeometry(W, 0.012, Z_FRONT - Z_BACK);
    const wl = new THREE.Mesh(wallGeoV, edgeMat);
    wl.position.set(-W / 2 + 0.006, 0, (Z_FRONT + Z_BACK) / 2);
    const wr = new THREE.Mesh(wallGeoV, edgeMat);
    wr.position.set(W / 2 - 0.006, 0, (Z_FRONT + Z_BACK) / 2);
    const wb = new THREE.Mesh(wallGeoH, edgeMat);
    wb.position.set(0, -H / 2 + 0.006, (Z_FRONT + Z_BACK) / 2);
    this.body.add(back, front, wl, wr, wb);
    this.disposables.push(backGeo, pocketGeo, wallGeoV, wallGeoH);

    // the flap: hinged at the top edge, paper outside, lining inside
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-W / 2, 0);
    flapShape.quadraticCurveTo(-W * 0.12, -FLAP_H * 0.72, -0.2, -FLAP_H + 0.07);
    flapShape.quadraticCurveTo(0, -FLAP_H - 0.04, 0.2, -FLAP_H + 0.07);
    flapShape.quadraticCurveTo(W * 0.12, -FLAP_H * 0.72, W / 2, 0);
    flapShape.closePath();
    const flapGeo = new THREE.ShapeGeometry(flapShape, high ? 20 : 10);
    const fuv = flapGeo.attributes.uv!;
    const fpos = flapGeo.attributes.position!;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fpos.getX(i) / W + 0.5, fpos.getY(i) / H + 1);
    const flapOut = new THREE.Mesh(flapGeo, paperMat);
    const flapIn = new THREE.Mesh(flapGeo, liningMat);
    flapIn.rotation.y = Math.PI;
    flapIn.position.z = -0.003;
    this.flapPivot.position.set(0, H / 2, Z_FLAP);
    this.flapPivot.add(flapOut, flapIn);
    this.disposables.push(flapGeo);

    // the wax seal rides on the flap's tip: a puddle of garnet wax, a raised rim, a gold-leaf spark
    const waxMat = wax(lib, new THREE.Color(pal.wine));
    const discGeo = smoothExtrude(
      new THREE.ExtrudeGeometry(waxDisc(0.4), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: high ? 5 : 3, curveSegments: 12 }),
      70,
      0.001,
    );
    const disc = new THREE.Mesh(discGeo, waxMat);
    const rimGeo = new THREE.TorusGeometry(0.27, 0.022, high ? 10 : 6, high ? 64 : 32);
    const rim = new THREE.Mesh(rimGeo, waxMat);
    rim.position.z = 0.09;
    const goldMat = metal(lib, new THREE.Color(pal.metalGold), 0.22);
    const sparkGeo = smoothExtrude(
      new THREE.ExtrudeGeometry(sparkShape(0.17), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 1 }),
      45,
      0.001,
    );
    const sparkM = new THREE.Mesh(sparkGeo, goldMat);
    sparkM.position.z = 0.09;
    const seal = new THREE.Group();
    seal.add(disc, rim, sparkM);
    seal.position.set(0, -FLAP_H + 0.3, 0.055);
    seal.scale.setScalar(0.88);
    this.flapPivot.add(seal);
    this.disposables.push(discGeo, rimGeo, sparkGeo, waxMat, goldMat);

    // the card: two halves of real thickness; the top half folds down over the bottom half while inside
    const tx = cardTextures(pal, text, CW / CH);
    const face = (f: { map: THREE.Texture; foil: THREE.Texture }) => {
      const m = paper(lib, f.map, new THREE.Color(1, 1, 1), f.foil);
      this.faceMats.push(m);
      this.disposables.push(f.map, f.foil, m);
      return m;
    };
    const halfGeo = new THREE.BoxGeometry(CW, CH, CT);
    const bottomMat = face(tx.bottom);
    const topMat = face(tx.top);
    const coverMat = face(tx.cover);
    const backMat = face(tx.back);
    const bottom = new THREE.Mesh(halfGeo, [edgeMat, edgeMat, edgeMat, edgeMat, bottomMat, backMat]);
    bottom.position.y = -CH / 2;
    const top = new THREE.Mesh(halfGeo, [edgeMat, edgeMat, edgeMat, edgeMat, topMat, coverMat]);
    top.position.y = CH / 2;
    this.cardTopPivot.position.z = CT;
    this.cardTopPivot.add(top);
    this.card.add(bottom, this.cardTopPivot);
    this.disposables.push(halfGeo);

    // the card's soft contact shadow on the envelope (and, faintly, on the dark world beside it)
    const shTex = shadowTexture();
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shMat);
    this.disposables.push(shTex, shMat, this.shadow.geometry);

    this.env.add(this.body, this.flapPivot, this.card, this.shadow);
    this.group.add(this.env);
  }

  /** redraw the card faces for a new language or guest name */
  setText(text: CardText) {
    const tx = cardTextures(this.pal, text, CW / CH);
    const faces = [tx.bottom, tx.top, tx.cover, tx.back];
    this.faceMats.forEach((m, i) => {
      const f = faces[i]!;
      m.map?.dispose();
      m.metalnessMap?.dispose();
      m.map = f.map;
      m.metalnessMap = f.foil;
      m.roughnessMap = f.foil;
      m.needsUpdate = true;
    });
  }

  /** `u` hold progress, `fIn` arrival flight (0..1), `fOut` departing flight (0..1) */
  pose(u: number, fIn: number, fOut: number, ambient: number) {
    const flap = ease.inOutCubic(range(0.06, 0.34, u));
    const rise = ease.inOutCubic(range(0.3, 0.6, u));
    const fwd = ease.inOutCubic(range(0.58, 0.92, u));
    const unfold = ease.inOutCubic(range(0.66, 0.96, u));

    // open, the flap lies back just past the plane of the back panel (the seal rides on it, out of sight). A real flap
    // is part of the back panel: once it stands past upright, its hinge moves behind the card (unseen, edge-on), so the
    // rising card slides out in front of the open flap instead of under a strip of it
    this.flapPivot.rotation.x = -flap * Math.PI * 1.04;
    this.flapPivot.position.z = Z_FLAP + (Z_BACK - 0.004 - Z_FLAP) * smoothstep(0.5, 0.62, flap);

    // the card rises inside the envelope (behind the pocket front) until its lower edge clears the opening, then it
    // comes forward, settles in front of the envelope and opens toward the guest
    const zIn = Z_CARD;
    const zOut = 1.35;
    const yRise = CARD_Y0 + RISE * rise;
    const yEnd = 1.05;
    const fz = smoothstep(0, 0.5, fwd);
    const fy = smoothstep(0.12, 1, fwd);
    const cx = 0.3 * fy;
    const cy = yRise + (yEnd - yRise) * fy;
    const cz = zIn + (zOut - zIn) * fz;
    this.card.position.set(cx, cy, cz);
    this.card.rotation.set(-0.07 * fwd, -0.2 * fwd, -0.045 * fwd);
    // exactly flat when folded: the hinge sits one paper thickness in front, so the halves never overlap; any tilt
    // here would push the free edge (3 units from the hinge) through the pocket front
    // open, a real card does not lie flat: the top half stands about 8 degrees toward the guest, so the fold catches
    // the light differently on each half
    this.cardTopPivot.rotation.x = (1 - unfold) * Math.PI + unfold * 0.14;

    // contact shadow: offset down and to the right (the key light is up and to the left), softer and larger as the
    // card stands further from the envelope; only while the card is in front of the envelope
    const sh = this.shadow;
    const halfH = CH * (0.5 + 0.5 * unfold);
    const centreY = cy - CH * (1 - unfold) * 0.5;
    sh.position.set(cx + 0.34 * fz, centreY - 0.4 * fz, Z_FRONT + 0.012);
    sh.rotation.set(0, 0, this.card.rotation.z);
    sh.scale.set(CW * 1.22, 2 * halfH * 1.18, 1);
    (sh.material as THREE.MeshBasicMaterial).opacity = 0.5 * smoothstep(0.1, 0.55, fwd);
    sh.visible = fwd > 0.01;

    // the composition: centred while closed; as the card comes forward the view settles a little wider and lower,
    // so the opened card and the envelope behind it sit inside the right half with margins
    const arrive = 1 - ease.outCubic(fIn);
    const leave = ease.inOutCubic(fOut);
    const settle = smoothstep(0.25, 0.95, u);
    this.group.position.set((this.compact ? -0.12 : -0.55) * settle, 0.1 - 0.6 * settle - arrive * 2.2 - leave * 0.8, -arrive * 3 + leave * 1.5);
    this.group.scale.setScalar(0.74 - 0.14 * settle);
    this.group.rotation.set(-0.08 + this.tiltX - leave * 0.3, 0.14 + this.tiltY + Math.sin(ambient * 0.35) * 0.02, Math.sin(ambient * 0.27) * 0.01);
  }

  /** screen-space hit radius anchor (world position of the envelope's centre) */
  center(out: THREE.Vector3) {
    return this.group.getWorldPosition(out);
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
