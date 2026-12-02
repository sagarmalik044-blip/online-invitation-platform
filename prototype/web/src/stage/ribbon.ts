/**
 * The thread between sections (reference B13, motion-audit.md row 26): a glossy tube that enters from the left edge
 * and runs between the page's sections, drawn by the shared canvas once the journey's card has left the screen (the
 * canvas is then transparent everywhere else, so the page's own colours show around it).
 *
 * It is anchored to the page: its points sit at fixed places inside DOM elements (config `ribbon.points`), measured
 * again on every layout change; its z = 0 plane moves 1:1 with the scroll and the parts nearer the viewer a little
 * faster (perspective, as the reference's tube). As in the reference, it is drawn on along its path
 * with a rounded head: the path is revealed up to the first place still below a line across the screen
 * (`drawLine`), and the head follows that place smoothly, so the thread pulls itself in from the left edge as the
 * page brings it up and retracts when the page goes back. A perspective camera maps the z = 0 plane to CSS pixels, so
 * the points' z values bring parts of the thread towards the viewer. Framework-agnostic.
 */
import * as THREE from 'three';
import config from '../config/site.config.json';

const R = config.ribbon;
const FOV = 30;

/**
 * A point of the path: inside the element `at`, `fy` of its height plus `fp` of its top padding plus `dy` px down
 * (sections' padding grows with the screen, so the thread keeps to the space between their words); `x` (or `xn` on
 * screens up to narrowMaxPx wide) is a share of the screen width, `z` px towards the viewer
 */
type RibbonPoint = { at: string; fy?: number; fp?: number; dy?: number; x: number; xn?: number; z: number };

// the multisampled scene target holds linear colour premultiplied by coverage (cleared transparent); this pass tone
// maps it like the rest of the stage and writes it to the transparent canvas, premultiplied, with soft edges
const PRESENT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const PRESENT_FRAG = /* glsl */ `
  uniform sampler2D tMap;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(tMap, vUv);
    float a = clamp(t.a, 0.0, 1.0);
    if (a < 0.002) { gl_FragColor = vec4(0.0); return; }
    gl_FragColor = vec4(t.rgb / a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a);
  }`;

/** an element's top in document px from layout alone (a transform on it or on a parent, such as a reveal, is ignored) */
function docTop(el: HTMLElement): number {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

export class Ribbon {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 10, 8000);
  private mesh: THREE.Mesh<THREE.TubeGeometry, THREE.MeshPhysicalMaterial> | null = null;
  private head: THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>;
  private material: THREE.MeshPhysicalMaterial;
  private group = new THREE.Group();
  private pScene = new THREE.Scene();
  private pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pMat: THREE.ShaderMaterial;
  private keepColor = new THREE.Color();
  private curve: THREE.CatmullRomCurve3 | null = null;
  /** document y of each ring along the tube (its segments are equal lengths of the path) */
  private ringY = new Float32Array(0);
  private segs = 0;
  private length = 0;
  /** how much of the path is drawn (px along it), and whether the next frame takes the target at once */
  private shown = 0;
  private snap = true;
  /** the thread's extent in document px (top, bottom); empty when the page has none of its anchors */
  private top = 0;
  private bottom = 0;
  private built = false;
  private w = 1;
  private h = 1;

  constructor(env: THREE.Texture | null, color: THREE.Color) {
    const M = R.material;
    this.material = new THREE.MeshPhysicalMaterial({
      color,
      metalness: M.metalness,
      roughness: M.roughness,
      clearcoat: M.clearcoat,
      clearcoatRoughness: M.clearcoatRoughness,
      envMapIntensity: M.envMapIntensity,
    });
    this.scene.environment = env;
    const key = new THREE.DirectionalLight(0xffffff, M.keyLight);
    key.position.set(-0.4, 0.8, 1);
    // the rounded head the thread is drawn with (scaled to the tube's radius on every measure)
    this.head = new THREE.Mesh(new THREE.SphereGeometry(1, R.radialSegments, Math.max(8, R.radialSegments >> 1)), this.material);
    this.head.frustumCulled = false;
    this.head.visible = false;
    this.group.add(this.head);
    this.scene.add(key, this.group);
    this.pMat = new THREE.ShaderMaterial({
      vertexShader: PRESENT_VERT,
      fragmentShader: PRESENT_FRAG,
      uniforms: { tMap: { value: null } },
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pMat);
    quad.frustumCulled = false;
    this.pScene.add(quad);
  }

  setEnvironment(env: THREE.Texture | null) {
    this.scene.environment = env;
  }

  /** the environment turns with the pointer, as the journey's does, so the highlights travel along the thread */
  setEnvRotation(x: number, y: number) {
    this.scene.environmentRotation.set(x, y, 0);
  }

  /** read the anchors from the page and build the tube; false when the page lacks any of them (other pages) */
  measure(w: number, h: number): boolean {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h;
    // the z = 0 plane fills the viewport exactly: one unit = one CSS pixel
    this.camera.position.set(this.w / 2, 0, this.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.camera.updateProjectionMatrix();
    const pts: THREE.Vector3[] = [];
    let top = Infinity;
    let bottom = -Infinity;
    const narrow = this.w <= R.narrowMaxPx;
    const pads = new Map<HTMLElement, number>();
    for (const p of R.points as RibbonPoint[]) {
      const el = document.querySelector<HTMLElement>(p.at);
      if (!el) {
        this.clear();
        return false;
      }
      let pad = pads.get(el);
      if (pad === undefined) {
        pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
        pads.set(el, pad);
      }
      const docY = docTop(el) + (p.fy ?? 0) * el.offsetHeight + (p.fp ?? 0) * pad + (p.dy ?? 0);
      top = Math.min(top, docY);
      bottom = Math.max(bottom, docY);
      const x = narrow && p.xn !== undefined ? p.xn : p.x;
      // document y grows downwards, scene y upwards
      pts.push(new THREE.Vector3(x * this.w, -docY, p.z));
    }
    // the reference's tube is about 34 px thick on a 1280 px wide screen; it scales with the width, never below a minimum
    const radius = Math.max(R.radiusMinPx, (R.radiusPx * this.w) / R.designWidthPx);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    curve.arcLengthDivisions = Math.max(200, pts.length * 60);
    const length = curve.getLength();
    // segments short enough that the head (a sphere of the tube's radius) always covers the open end behind it
    const segs = Math.max(8, Math.ceil(length / Math.min(R.segmentPx, radius * 0.8)));
    const geo = new THREE.TubeGeometry(curve, segs, radius, R.radialSegments, false);
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = geo;
    } else {
      this.mesh = new THREE.Mesh(geo, this.material);
      this.mesh.frustumCulled = false;
      this.group.add(this.mesh);
    }
    this.head.scale.setScalar(radius);
    const ringY = new Float32Array(segs + 1);
    const v = new THREE.Vector3();
    for (let j = 0; j <= segs; j++) ringY[j] = -curve.getPointAt(j / segs, v).y;
    // a new layout keeps the share already drawn; a thread that was not there before starts where the page is
    if (!this.built) this.snap = true;
    else if (this.length > 0) this.shown *= length / this.length;
    this.curve = curve;
    this.ringY = ringY;
    this.segs = segs;
    this.length = length;
    // the curve swings beyond its points and the parts nearest the viewer look larger: a generous margin
    const pad = radius * 2 + R.marginPx;
    this.top = top - pad;
    this.bottom = bottom + pad;
    this.built = true;
    return true;
  }

  private clear() {
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.curve = null;
    this.head.visible = false;
    this.built = false;
    this.shown = 0;
    this.length = 0;
  }

  /**
   * Follow the page at document scroll `y` (every frame, shown or not, so the thread is where it should be when it
   * comes into view): the path is revealed up to its first ring still below the draw line, and the head eases there.
   */
  track(dt: number, y: number) {
    if (!this.built || !this.curve || !this.mesh) return;
    const line = y + R.drawLine * this.h;
    let k = 0;
    while (k <= this.segs && this.ringY[k]! <= line) k++;
    const target = k <= 1 ? 0 : ((k - 1) / this.segs) * this.length;
    const diff = target - this.shown;
    if (this.snap) {
      this.shown = target;
      this.snap = false;
    } else if (diff !== 0) {
      // eases out over long stretches, never slower than drawMinSpeed near the end (no creeping)
      const step = Math.max(Math.abs(diff) * (1 - Math.exp(-R.drawLambda * dt)), R.drawMinSpeed * dt);
      this.shown += Math.sign(diff) * Math.min(Math.abs(diff), step);
    }
    const u = this.length > 0 ? this.shown / this.length : 0;
    const segsShown = Math.floor(u * this.segs);
    this.mesh.geometry.setDrawRange(0, segsShown * R.radialSegments * 6);
    this.head.visible = u > 0 && u < 1;
    if (this.head.visible) this.curve.getPointAt(u, this.head.position);
  }

  /** whether any part of the thread is on screen at document scroll `y` */
  inView(y: number): boolean {
    return this.built && this.shown > 0 && this.bottom > y && this.top < y + this.h;
  }

  /**
   * Draw it for document scroll `y` onto the canvas, transparent around it. With `msaa` (3d-high, whose canvas has no
   * antialiasing of its own) it renders into that multisampled target first and is then written to the canvas.
   */
  render(renderer: THREE.WebGLRenderer, y: number, msaa: THREE.WebGLRenderTarget | null) {
    if (!this.built) return;
    // the camera looks at the slice of the document on screen
    this.camera.position.y = -(y + this.h / 2);
    this.camera.lookAt(this.w / 2, this.camera.position.y, 0);
    renderer.getClearColor(this.keepColor);
    const keepAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    if (msaa) {
      renderer.setRenderTarget(msaa);
      renderer.render(this.scene, this.camera);
      this.pMat.uniforms.tMap!.value = msaa.texture;
      renderer.setRenderTarget(null);
      renderer.render(this.pScene, this.pCam);
    } else {
      renderer.setRenderTarget(null);
      renderer.render(this.scene, this.camera);
    }
    renderer.setClearColor(this.keepColor, keepAlpha);
  }

  dispose() {
    this.clear();
    this.head.geometry.dispose();
    this.material.dispose();
    this.pMat.dispose();
    (this.pScene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
