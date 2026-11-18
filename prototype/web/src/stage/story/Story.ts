/**
 * Hero two, the invitation story (run 4), on the shared canvas. One scroll-scrubbed sequence (the hero's hold `u`,
 * 0..1), one continuous camera move, six beats (config story.beats):
 *  1 the phone      a premium phone floats in; its screen (DOM over the 3D screen plane) shows a chat
 *  2 it arrives     typing, then a message with a personal link and its preview card
 *  3 it opens       the tap; the invitation opens behind a gate inside the phone
 *  4 into her hands the phone glides down into the guest's hands (seen first through her eyes), the camera rises
 *                   over her shoulder and pulls back: a sculptural, faceless figure in a silk gown
 *  5 transport      a replaceable module (transport.ts): a ribbon of light runs from the phone to the venue door and
 *                   carries her along it; the camera follows from behind
 *  6 the function   she reaches the arch of roses and greenery and steps into its light; the next world (hero three)
 *                   opens out of the door and the camera flies through it
 * Sharpness: the screen is DOM text while it is large (snapped to the pixel grid when square to the camera); when it is
 * small and her body can pass in front of it, a mipmapped copy of the same DOM is drawn in WebGL instead.
 * Budgets: the phone is built at start (compiled behind the opening); the figure, venue and transport are built
 * lazily when the journey is within one hero of the story and disposed when it is far (materials stay compiled). At
 * the first load the journey starts within reach, so the stage builds them (and the screen's WebGL copy) behind the
 * opening instead: built after the reveal they cost hero one's first frames up to 150 ms (B15, 2026-11-18).
 */
import * as THREE from 'three';
import config from '../../config/site.config.json';
import { ease } from '../../engine/spring';
import { pointer } from '../../engine/pointer';
import { hideOverlay, overlay, placeOverlay } from '../../app/phoneScreen';
import type { Lib } from '../materials';
import { Phone, SCREEN_H, SCREEN_W, GLASS_Z, type PhoneColors } from './phone';
import { Figure, figureMaterials, PHONE_IN_HAND, type FigureColors, type FigureMaterials } from './figure';
import { ARCH, DOOR_CENTRE, Venue, venueMaterials, type VenueColors, type VenueMaterials } from './venue';
import { ribbonMaterial, TRANSPORTS, type TransportModule } from './transport';
import { roundedRect, smoothstep } from './shapes';
import { snapshotOpened } from './snapshot';

const B = config.story.beats;
/** the DOM screen's width in CSS px (config story.screen) */
const SCREEN_W_PX = config.story.screen.width;
const range = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const io = ease.inOutCubic;
const sine = ease.inOutSine;

/** story-local layout (units; the guest is 5.2 tall) */
const FLOOR = -3.4;
const START = new THREE.Vector3(0, FLOOR, 0);
/**
 * The venue door. It stands left of her start, so from the last pose the arch hides hero three's objects (left of
 * centre in their own composition) until the camera has passed through the doorway.
 */
const DOOR = new THREE.Vector3(-2.6, FLOOR, -14);
const BEYOND = 2.8;
/** the DOM screen gives way to the WebGL copy here: over her shoulder, the screen in full view, nothing covering it */
const SWAP = B.transport + 0.015;
/** timeline inside the hero (shares of the hold) */
const TL = {
  glidePhone: [B.hands, B.hands + 0.085],
  tilt: [B.hands + 0.02, B.hands + 0.1],
  grip: [B.hands + 0.065, B.hands + 0.1],
  camPov: [B.hands, B.hands + 0.085],
  camCrane: [B.hands + 0.065, B.transport + 0.005],
  camFollow: [B.transport + 0.015, B.transport + 0.095],
  draw: [B.transport + 0.005, B.transport + 0.07],
  drain: [B.transport + 0.065, B.transport + 0.1],
  glide: [B.transport + 0.05, 0.985],
  doorOn: [B.transport + 0.06, B.transport + 0.14],
  venueShow: B.hands + 0.1,
  camEnd: [B.venue, B.venue + 0.11],
} as const;

export interface StoryColors {
  phone: PhoneColors;
  figure: FigureColors;
  venue: VenueColors;
  ribbon: { core: THREE.Color; edge: THREE.Color };
  floor: THREE.Color;
}

export interface StoryOptions {
  lib: Lib;
  colors: StoryColors;
  bgUniforms: Record<string, THREE.IUniform>;
  doorLight: THREE.PointLight;
  maxAnisotropy: number;
  counts: { roses: number; leaves: number };
}

export class Story {
  readonly group = new THREE.Group();
  readonly phone: Phone;
  private high: boolean;
  private figMats: FigureMaterials;
  private venMats: VenueMaterials;
  private ribbonMat: THREE.ShaderMaterial;
  private figure: Figure | null = null;
  private venue: Venue | null = null;
  private transport: TransportModule | null = null;
  private floor: THREE.Mesh;
  private floorU = { c: { value: new THREE.Vector2() }, r: { value: 5 }, soft: { value: 2.4 } };
  private shadow: THREE.Mesh;
  private screen: THREE.Mesh;
  private screenMat: THREE.MeshBasicMaterial;
  private snapLang = '';
  private snapBusy = false;
  private warm: THREE.Group | null = new THREE.Group();
  private building = 0;
  private wantBuilt = false;
  private disposed = false;
  // keyframes (story local)
  private C = {
    read: new THREE.Vector3(),
    readT: new THREE.Vector3(),
    float: new THREE.Vector3(),
    pov: new THREE.Vector3(),
    povOff: new THREE.Vector3(),
    crane: new THREE.Vector3(),
    osh: new THREE.Vector3(),
    oshT: new THREE.Vector3(),
    rig: new THREE.Vector3(),
    rigT: new THREE.Vector3(),
    end: new THREE.Vector3(),
    endT: new THREE.Vector3(),
    /** the flight out bends through this point, so the camera passes the doorway on its axis */
    exit: new THREE.Vector3(),
  };
  // scratch
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private e1 = new THREE.Euler();
  private m1 = new THREE.Matrix4();
  private hand = new THREE.Matrix4();
  private feet = new THREE.Vector3();
  private heading = 0;
  private corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private pts = new Float64Array(8);
  private swayV = new THREE.Vector3();
  private lastFeetZ = 0;
  private doorLight: THREE.PointLight;
  private opts: StoryOptions;
  /** for the debug HUD */
  triangles = 0;

  constructor(o: StoryOptions) {
    this.opts = o;
    this.high = o.lib.quality === 'high';
    this.doorLight = o.doorLight;
    this.phone = new Phone(o.lib, o.colors.phone);
    this.group.add(this.phone.group);
    this.figMats = figureMaterials(o.lib, o.colors.figure);
    this.venMats = venueMaterials(o.lib, o.colors.venue, o.bgUniforms);
    this.ribbonMat = ribbonMaterial(o.colors.ribbon);
    // the hand pose of the phone (figure frame)
    this.hand.compose(PHONE_IN_HAND.pos, this.q1.setFromEuler(new THREE.Euler(PHONE_IN_HAND.tiltX, 0, 0)), new THREE.Vector3(1, 1, 1));

    // the floor: polished dark stone in the world's colour; it exists only as a pool of light around the guest
    // (its edge is a radial mask, so it never shows as a horizon line in the close-up beats)
    // honed (not mirror) stone: the studio's strip lights must not show as a grey sheen across it (that read as haze)
    const floorMat = new THREE.MeshStandardMaterial({ color: o.colors.floor, roughness: 0.62, metalness: 0, envMapIntensity: 0.1, transparent: true, depthWrite: false });
    const fu = this.floorU;
    floorMat.onBeforeCompile = (sh) => {
      sh.uniforms.uMaskC = fu.c;
      sh.uniforms.uMaskR = fu.r;
      sh.uniforms.uMaskSoft = fu.soft;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFloorXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorXZ;\nuniform vec2 uMaskC; uniform float uMaskR; uniform float uMaskSoft;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= 1.0 - smoothstep(uMaskR - uMaskSoft, uMaskR, length(vFloorXZ - uMaskC));');
    };
    floorMat.customProgramCacheKey = () => 'story-floor-mask';
    const floorGeo = new THREE.CircleGeometry(30, this.high ? 96 : 48);
    floorGeo.rotateX(-Math.PI / 2);
    floorGeo.deleteAttribute('uv');
    this.floor = new THREE.Mesh(floorGeo, floorMat);
    this.floor.position.set(0, FLOOR, -8);
    this.floor.renderOrder = 1;
    this.group.add(this.floor);
    // her soft contact shadow on the floor
    const shTex = radialTexture();
    const shMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: shTex, transparent: true, opacity: 0.55, depthWrite: false });
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(shGeo, shMat);
    this.shadow.renderOrder = 2;
    this.group.add(this.shadow);
    // the WebGL copy of the opened invitation on the phone's glass (far beats only)
    const placeholder = new THREE.DataTexture(new Uint8Array([245, 240, 231, 255]), 1, 1);
    placeholder.colorSpace = THREE.SRGBColorSpace;
    placeholder.needsUpdate = true;
    this.screenMat = new THREE.MeshBasicMaterial({ map: placeholder, toneMapped: false });
    const sg = new THREE.ShapeGeometry(roundedRect(SCREEN_W, SCREEN_H, (40 / 360) * SCREEN_W, new THREE.Shape()), 10);
    const uv = sg.attributes.uv!;
    const sp = sg.attributes.position!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, sp.getX(i) / SCREEN_W + 0.5, sp.getY(i) / SCREEN_H + 0.5);
    this.screen = new THREE.Mesh(sg, this.screenMat);
    this.screen.position.z = GLASS_Z + 0.0003;
    // visible for the warm-up compile; update() decides from the first frame on
    this.phone.group.add(this.screen);

    // warm-up: one tiny mesh per lazily used material, so every program compiles behind the opening
    const tiny = new THREE.BufferGeometry();
    tiny.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0], 3));
    tiny.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    tiny.setAttribute('aS', new THREE.Float32BufferAttribute([0, 0, 0], 1));
    tiny.setAttribute('aV', new THREE.Float32BufferAttribute([0, 0, 0], 1));
    tiny.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    const w = this.warm!;
    for (const m of [this.figMats.skin, this.figMats.silk, this.figMats.hair, this.figMats.gold, this.venMats.stone, this.venMats.gold, this.venMats.curtain, this.ribbonMat])
      w.add(new THREE.Mesh(tiny, m));
    for (const m of [this.venMats.petal, this.venMats.leaf]) {
      const im = new THREE.InstancedMesh(tiny, m, 1);
      im.setMatrixAt(0, new THREE.Matrix4());
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      w.add(im);
    }
    w.position.set(0, 1.4, -1.8);
    this.group.add(w);
  }

  /** remove the warm-up meshes once the programs are compiled */
  afterWarmup() {
    if (!this.warm) return;
    this.group.remove(this.warm);
    this.warm = null;
  }

  /** keyframes for this viewport (story local) */
  layout(aspect: number) {
    const portrait = aspect < 0.9;
    const C = this.C;
    const tanV = Math.tan(THREE.MathUtils.degToRad(16));
    const tanH = tanV * aspect;
    // 1-3: the phone floats in front of her eyes, square to the camera; landscape: on the right, words on the left
    C.read.set(0, FLOOR + 4.87, -0.52);
    const d = portrait ? 0.515 / (2 * tanV * 0.5) : aspect < 1.3 ? 1.22 : 1.1;
    const nx = portrait ? 0 : aspect < 1.3 ? 0.36 : 0.42;
    const ny = portrait ? 0.3 : 0.02;
    C.float.set(C.read.x + nx * d * tanH, C.read.y + ny * d * tanV, C.read.z - d);
    C.readT.copy(C.read).add(this.v1.set(0, 0, -1));
    // 4: looking down at the phone in her hands from just above her eyes (the camera never enters her head)
    C.pov.set(0.05, FLOOR + 5.62, -0.78);
    C.povOff.set(portrait ? 0 : -0.24, portrait ? -0.14 : 0, 0);
    // up over her head (well clear of the hair) and down behind her left shoulder: words on the left, so she stands
    // right of centre
    C.crane.set(-0.42, FLOOR + 6.55, 0.2);
    C.osh.set(portrait ? -0.6 : -1.15, FLOOR + 6.05, 1.85);
    C.oshT.set(portrait ? 0 : 0.25, FLOOR + 3.6, -1.7);
    // 5: the camera pulls back behind her and follows: her full figure, the path, the door far ahead
    C.rig.set(portrait ? -0.5 : -1.55, 6.55, portrait ? 11.5 : 9.0);
    C.rigT.set(portrait ? -0.5 : -2.3, 2.5, -9.5);
    // 6: it settles with the arch on the right of the words while she walks on into the light
    C.end.copy(DOOR).add(this.v1.set(portrait ? 0 : -3.6, 4.6, portrait ? 23 : 18.5));
    C.endT.set(C.end.x, FLOOR + 3.3, DOOR.z);
    C.exit.copy(DOOR).add(this.v1.set(-0.6, 3.6, 4));
  }

  /**
   * The screen's paint scale at the start of the hold (projected width over the DOM screen's width), for the GPU
   * warm-up of the DOM screen (P2-01). Poses the phone as at the hold start; the next update() poses it again.
   */
  holdScreenScale(camera: THREE.PerspectiveCamera, w: number): number {
    const cam = (this.scratchCam ??= new THREE.PerspectiveCamera());
    cam.copy(camera, false);
    this.startPose(cam.position, this.v2);
    cam.lookAt(this.v2);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    this.carry(0);
    this.phonePose(0, 1);
    const g = this.phone.group;
    g.updateWorldMatrix(true, false);
    const a = Phone.screenCorner(0, this.corners[0]!).applyMatrix4(g.matrixWorld).project(cam);
    const b = Phone.screenCorner(1, this.corners[1]!).applyMatrix4(g.matrixWorld).project(cam);
    return (Math.abs(b.x - a.x) * 0.5 * w) / SCREEN_W_PX;
  }
  private scratchCam: THREE.PerspectiveCamera | null = null;

  /** the point the flight out of the story bends through (world) */
  exitControl(out: THREE.Vector3) {
    return this.world(this.C.exit, out);
  }

  /** the centre of the doorway (world) */
  doorWorld(out: THREE.Vector3) {
    return this.world(out.copy(DOOR).add(DOOR_CENTRE), out);
  }

  private world(local: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(local).add(this.group.position);
  }

  /** camera pose at the start of the hold (the flight in ends here) */
  startPose(cam: THREE.Vector3, target: THREE.Vector3) {
    this.world(this.C.read, cam);
    this.world(this.C.readT, target);
  }

  /** camera pose at the end of the hold (the flight out starts here) */
  endPose(cam: THREE.Vector3, target: THREE.Vector3) {
    this.world(this.C.end, cam);
    this.world(this.C.endT, target);
  }

  /** her feet (story local) and heading at hold progress u */
  private carry(u: number) {
    const t = sine(range(TL.glide[0], TL.glide[1], u));
    if (this.transport) this.heading = this.transport.carry(t, this.feet);
    else {
      this.feet.copy(START).lerp(this.v3.copy(DOOR).setZ(DOOR.z - BEYOND), t);
      this.heading = 0;
    }
    return t;
  }

  /** the phone's pose (story local) at u: floating square to the camera, then gliding into her hands */
  private phonePose(u: number, fIn: number) {
    const g = this.phone.group;
    const k = io(range(TL.glidePhone[0], TL.glidePhone[1], u));
    // in her hands: the figure's transform times the hand pose
    this.m1.makeRotationY(this.heading).setPosition(this.feet).multiply(this.hand);
    this.m1.decompose(this.v1, this.q1, this.v2);
    if (k >= 1) {
      g.position.copy(this.v1);
      g.quaternion.copy(this.q1);
      return;
    }
    // floating: square to the camera (identity), arriving from depth during the flight in
    const a = 1 - ease.outCubic(Math.min(1, fIn));
    this.v2.copy(this.C.float);
    this.v2.y -= 1.2 * a;
    this.v2.z -= 3.4 * a;
    this.q2.setFromEuler(this.e1.set(0.35 * a, Math.PI * 0.9 * a, 0.08 * a));
    // a gentle arc on the way down into her hands
    g.position.copy(this.v2).lerp(this.v1, k);
    g.position.z -= Math.sin(Math.PI * k) * 0.12;
    g.quaternion.copy(this.q2).slerp(this.q1, k);
  }

  /** camera (world) during the hold */
  camera(u: number, outPos: THREE.Vector3, outTarget: THREE.Vector3) {
    const C = this.C;
    this.carry(u);
    const p = outPos.copy(C.read);
    const t = outTarget.copy(C.readT);
    // 4a: through her eyes, following the phone down into her hands
    const k1 = io(range(TL.camPov[0], TL.camPov[1], u));
    if (k1 > 0) {
      this.phonePose(u, 1);
      p.lerp(C.pov, k1);
      t.lerp(this.v3.copy(this.phone.group.position).add(C.povOff), k1);
    }
    // 4b: up over her head and down behind her left shoulder (a curve, so the camera never passes through her)
    const k2 = io(range(TL.camCrane[0], TL.camCrane[1], u));
    if (k2 > 0) {
      const a = 1 - k2;
      this.v1.copy(C.pov).multiplyScalar(a * a).addScaledVector(C.crane, 2 * a * k2).addScaledVector(C.osh, k2 * k2);
      p.lerp(this.v1, Math.min(1, k2 * 1.6));
      t.lerp(C.oshT, k2);
    }
    // 5: back and behind her, then following her along the path
    const k4 = io(range(TL.camFollow[0], TL.camFollow[1], u));
    if (k4 > 0) {
      const c = Math.cos(this.heading);
      const s = Math.sin(this.heading);
      const rx = C.rig.x * c + C.rig.z * s;
      const rz = -C.rig.x * s + C.rig.z * c;
      this.v1.set(this.feet.x + rx, this.feet.y + C.rig.y, this.feet.z + rz);
      const tx = C.rigT.x * c + C.rigT.z * s;
      const tz = -C.rigT.x * s + C.rigT.z * c;
      this.v2.set(this.feet.x + tx, this.feet.y + C.rigT.y, this.feet.z + tz);
      p.lerp(this.v1, k4);
      t.lerp(this.v2, k4);
    }
    // 6: the camera settles and holds the doorway while she walks on into it
    const k5 = io(range(TL.camEnd[0], TL.camEnd[1], u));
    if (k5 > 0) {
      p.lerp(C.end, k5);
      t.lerp(C.endT, k5);
    }
    this.world(p, outPos);
    this.world(t, outTarget);
  }

  /** dust: quiet in the close-up beats (motes near the lens would read as blur), present on the path */
  dustLevel(u: number) {
    return 0.15 + 0.85 * smoothstep(B.transport, B.transport + 0.08, u);
  }

  /** where the dust gathers (world) */
  focus(u: number, out: THREE.Vector3) {
    if (u < B.transport) return this.world(this.phone.group.position, out);
    this.carry(u);
    return this.world(this.v1.copy(this.feet).add(this.v2.set(0, 2.6, -2)), out);
  }

  /** the door's centre on screen (viewport px), for the wipe that opens hero three out of the door */
  doorScreen(camera: THREE.Camera, w: number, h: number, out: { x: number; y: number }): boolean {
    this.doorWorld(this.v1).project(camera);
    if (this.v1.z > 1) return false;
    out.x = (this.v1.x * 0.5 + 0.5) * w;
    out.y = (-this.v1.y * 0.5 + 0.5) * h;
    return true;
  }

  /** lazy build (one part per frame) and disposal, from the journey's camera coordinate */
  near(isNear: boolean, isFar: boolean) {
    if (this.disposed) return;
    if (isNear) this.wantBuilt = true;
    else if (isFar) this.wantBuilt = false;
    if (this.wantBuilt) this.buildStep();
    else if (this.figure || this.venue || this.transport) this.release();
    if (this.wantBuilt && !this.snapBusy && overlay.screen && this.snapLang !== (overlay.screen.dataset.lang ?? '-')) void this.snapshot();
  }

  /**
   * Build the next lazily built part now (the stage calls it behind the opening, one part per frame); false once
   * every part is built. near() then finds nothing left to build.
   */
  buildNext(): boolean {
    if (this.disposed || this.building > 2) return false;
    this.wantBuilt = true;
    this.buildStep();
    return this.building <= 2;
  }

  /** draw the screen's WebGL copy now (behind the opening); resolves once the texture is in place */
  snapshotNow(): Promise<void> {
    if (this.disposed || this.snapBusy || !overlay.screen) return Promise.resolve();
    return this.snapshot();
  }

  /** show the built parts for the stage's warm-up render (their geometry uploads there); update() decides again */
  showBuilt(on: boolean) {
    for (const g of [this.figure?.group, this.venue?.group, this.transport?.group]) if (g) g.visible = on;
  }

  /** re-draw the WebGL copy of the screen (language changed) */
  refreshScreen() {
    this.snapLang = '';
  }

  private snapshot(): Promise<void> {
    const src = document.querySelector<HTMLElement>('[data-ps-snap] .ps');
    if (!src) return Promise.resolve();
    this.snapBusy = true;
    const key = overlay.screen?.dataset.lang ?? '-';
    return document.fonts.ready
      .then(() => snapshotOpened(src, 2))
      .then((canvas) => {
        if (this.disposed) return;
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(16, this.opts.maxAnisotropy);
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        const old = this.screenMat.map;
        this.screenMat.map = tex;
        old?.dispose();
        this.snapLang = key;
      })
      .catch(() => {})
      .finally(() => {
        this.snapBusy = false;
      });
  }

  private buildStep() {
    if (this.building > 2) return;
    const lib = this.opts.lib;
    if (this.building === 0) {
      if (config.story.figure) {
        this.figure = new Figure(this.figMats, this.high);
        this.figure.group.visible = false;
        this.group.add(this.figure.group);
      }
    } else if (this.building === 1) {
      if (config.story.venue) {
        this.venue = new Venue(this.venMats, this.opts.colors.venue, this.high, this.opts.counts);
        this.venue.group.position.copy(DOOR);
        this.venue.group.visible = false;
        this.group.add(this.venue.group);
      }
    } else {
      const make = TRANSPORTS[config.story.transport] ?? TRANSPORTS.ribbon!;
      const phoneAt = this.v1.copy(PHONE_IN_HAND.pos).add(START);
      const n = this.v2.set(0, 0, 1).applyEuler(new THREE.Euler(PHONE_IN_HAND.tiltX, 0, 0));
      this.transport = make(
        {
          start: START.clone(),
          phone: phoneAt.clone().addScaledVector(n, 0.02),
          door: DOOR.clone(),
          beyond: BEYOND,
          floorY: FLOOR,
          colors: this.opts.colors.ribbon,
          high: this.high,
        },
        this.ribbonMat,
      );
      this.transport.group.visible = false;
      this.group.add(this.transport.group);
    }
    void lib;
    this.building++;
    this.updateTris();
  }

  private release() {
    if (this.figure) {
      this.group.remove(this.figure.group);
      this.figure.dispose();
      this.figure = null;
    }
    if (this.venue) {
      this.group.remove(this.venue.group);
      this.venue.dispose();
      this.venue = null;
    }
    if (this.transport) {
      this.group.remove(this.transport.group);
      this.transport.dispose();
      this.transport = null;
    }
    this.building = 0;
    this.updateTris();
  }

  private updateTris() {
    this.triangles = this.phone.triangles + (this.figure?.triangles ?? 0) + (this.venue?.triangles ?? 0) + (this.transport?.triangles ?? 0);
  }

  /**
   * Pose everything for hold progress `u` (`fIn` arrival flight, `fOut` departing flight) and place the DOM screen.
   * Call after the camera is updated for this frame.
   */
  update(u: number, fIn: number, fOut: number, amb: number, camera: THREE.PerspectiveCamera, w: number, h: number, inView: boolean, curtainRes: THREE.Vector2) {
    const inHold = fIn >= 1 && fOut <= 0;
    const t = this.carry(u);
    // her motion this frame drives the hem's trail (no allocation: a damped scalar of her speed along z)
    const dz = this.feet.z - this.lastFeetZ;
    this.lastFeetZ = this.feet.z;
    this.phonePose(u, fIn);
    const doorZ = DOOR.z;
    const past = this.feet.z < doorZ - 1.6;
    // the figure
    if (this.figure) {
      const fg = this.figure.group;
      fg.visible = inView && fIn >= 1 && fOut <= 0 && !past;
      fg.position.copy(this.feet);
      fg.rotation.set(0, this.heading, 0);
      const tilt = io(range(TL.tilt[0], TL.tilt[1], u));
      const grip = io(range(TL.grip[0], TL.grip[1], u));
      const speed = Math.min(1, Math.abs(dz) * 18);
      this.swayV.set(0, 0, this.swayV.z + (0.16 * speed - this.swayV.z) * 0.08);
      this.figure.pose(tilt, grip, this.swayV);
    }
    this.phone.group.visible = inView && fOut <= 0 && this.phone.group.position.z > doorZ - 0.25;
    // her shadow on the floor
    this.shadow.visible = !!this.figure && inHold && !past;
    this.shadow.position.set(this.feet.x, FLOOR + 0.004, this.feet.z + 0.12);
    this.shadow.scale.set(2.5, 1, 2.9);
    this.shadow.rotation.y = this.heading;
    // the floor: a pool round her that opens along the path as the ribbon draws
    const draw = io(range(TL.draw[0], TL.draw[1], u));
    this.floor.visible = inView && (inHold || fOut > 0);
    this.floorU.c.value.set(this.group.position.x, this.group.position.z + START.z - 7.5 * draw);
    this.floorU.r.value = 5.2 + 17 * draw;
    // the venue appears once the camera looks down at her hands (it is never seen arriving), then its light comes on
    if (this.venue) {
      this.venue.group.visible = inView && (u >= TL.venueShow || fOut > 0);
      const on = smoothstep(TL.doorOn[0], TL.doorOn[1], u);
      this.venue.setLight(on);
      this.doorLight.intensity = inView ? 24 * on : 0;
      this.venue.group.updateWorldMatrix(true, false);
      this.doorLight.position.set(0, 3.0, -1.7).applyMatrix4(this.venue.group.matrixWorld);
    } else this.doorLight.intensity = 0;
    this.venMats.curtainU.res.value.copy(curtainRes);
    // the transport
    if (this.transport) {
      this.transport.group.visible = inView && inHold;
      this.transport.pose(draw, t, io(range(TL.drain[0], TL.drain[1], u)), amb);
    }
    // the screen: DOM over the glass while it is large and clear; the WebGL copy once she carries it. The phone flies
    // in with its screen off and the screen wakes when it arrives (a DOM screen under a changing perspective made
    // the GPU rasteriser compile new shaders mid-flight, P2-01, 2026-11-18)
    const useDom = inView && this.phone.group.visible && fIn >= 1 && u < SWAP;
    this.screen.visible = this.phone.group.visible && !useDom && u >= SWAP && !!this.screenMat.map && this.snapLang !== '';
    if (useDom) this.placeScreen(camera, w, h);
    else hideOverlay();
  }

  private placeScreen(camera: THREE.PerspectiveCamera, w: number, h: number) {
    const g = this.phone.group;
    g.updateWorldMatrix(true, false);
    const mw = g.matrixWorld;
    // facing the camera?
    const n = this.v1.set(0, 0, 1).transformDirection(mw);
    const toCam = this.v2.setFromMatrixPosition(camera.matrixWorld).sub(this.v3.setFromMatrixPosition(mw)).normalize();
    if (n.dot(toCam) < 0.03) {
      hideOverlay();
      return;
    }
    for (let i = 0; i < 4; i++) {
      const c = Phone.screenCorner(i, this.corners[i]!).applyMatrix4(mw);
      this.v3.copy(c).applyMatrix4(camera.matrixWorldInverse);
      if (this.v3.z > -camera.near * 1.5) {
        hideOverlay();
        return;
      }
      c.project(camera);
      this.pts[i * 2] = (c.x * 0.5 + 0.5) * w;
      this.pts[i * 2 + 1] = (-c.y * 0.5 + 0.5) * h;
    }
    // the glass reflection band follows the phone's turn and, faintly, the pointer
    const right = this.v3.set(1, 0, 0).transformDirection(camera.matrixWorld);
    const sheen = Math.max(-1, Math.min(1, n.dot(right) * 1.8 + (pointer.inside && pointer.fine ? pointer.nx * 0.25 : 0)));
    placeOverlay(this.pts, null, sheen);
  }

  dispose() {
    this.disposed = true;
    this.release();
    hideOverlay();
    this.phone.dispose();
    const mats = [this.figMats.skin, this.figMats.silk, this.figMats.hair, this.figMats.gold, this.venMats.stone, this.venMats.gold, this.venMats.petal, this.venMats.leaf, this.venMats.curtain, this.ribbonMat];
    mats.forEach((m) => m.dispose());
    this.floor.geometry.dispose();
    (this.floor.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
    const sm = this.shadow.material as THREE.MeshBasicMaterial;
    sm.map?.dispose();
    sm.dispose();
    this.screen.geometry.dispose();
    this.screenMat.map?.dispose();
    this.screenMat.dispose();
    void ARCH;
  }
}

/** a soft round shadow (computed per pixel, no canvas filter) */
function radialTexture(size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.sqrt(dx * dx + dy * dy) * 2;
      const a = Math.max(0, 1 - r);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
      img.data[i + 3] = Math.round(a * a * (3 - 2 * a) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
}
