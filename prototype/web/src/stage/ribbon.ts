/**
 * The page-anchored scene the shared canvas draws once the journey's card has left the screen (the canvas is then
 * transparent everywhere else, so the page's own colours show around it):
 *
 * - The thread between sections (reference B13, motion-audit.md row 26): glossy tubes that enter from a screen edge
 *   and run between the page's sections. The thread is made of strands (config `ribbon.strands`), each a path whose
 *   points sit at fixed places inside DOM elements, measured again on every layout change; a strand starts and ends
 *   beyond a screen edge, so the thread reads as one that leaves and comes back, while nothing is built for the long
 *   stretches off screen. The z = 0 plane moves 1:1 with the scroll and the parts nearer the viewer a little faster
 *   (perspective, as the reference's tube). As in the reference, each strand is drawn on along its path with a
 *   rounded head: it is revealed up to its first place still below a line across the screen (`drawLine`), and the
 *   head follows that place smoothly, so it pulls itself in as the page brings it up and retracts when the page goes
 *   back.
 * - Soft light blooms behind page elements (config `pageBlooms`; spec homepage row 9: the gifts section's golden
 *   bloom is a shader on the 3D tiers): additive light that brightens as its element comes to the middle of the
 *   screen and shimmers slowly. The DOM shows a CSS glow instead on the other tiers.
 *
 * A perspective camera maps the z = 0 plane to CSS pixels. Framework-agnostic.
 */
import * as THREE from 'three';
import config from '../config/site.config.json';

const R = config.ribbon;
const BLOOMS = config.pageBlooms;
const FOV = 30;

/**
 * A point of a strand: inside the element `at`, `fy` of its height plus `fp` of its top padding plus `dy` px down
 * (sections' padding grows with the screen, so the thread keeps to the space between their words); `x` (or `xn` on
 * screens up to narrowMaxPx wide) is a share of the screen width, `z` px towards the viewer
 */
type RibbonPoint = { at: string; fy?: number; fp?: number; dy?: number; x: number; xn?: number; z: number };

// The multisampled scene target holds linear colour premultiplied by coverage (cleared transparent) plus additive
// light where nothing covers (blooms, alpha 0). This pass tone maps it like the rest of the stage and writes it to the
// transparent canvas, premultiplied: covered pixels with soft edges, light as pure addition over the page.
const PRESENT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const PRESENT_FRAG = /* glsl */ `
  uniform sampler2D tMap;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(tMap, vUv);
    float a = clamp(t.a, 0.0, 1.0);
    bool covered = a > 0.002;
    gl_FragColor = vec4(covered ? t.rgb / a : t.rgb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = covered ? vec4(gl_FragColor.rgb * a, a) : vec4(gl_FragColor.rgb, 0.0);
  }`;

// a bloom: soft round light with a slow shimmer, added to whatever lies behind (rgb only; alpha stays as it is)
const BLOOM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BLOOM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uK;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float g = exp(-r * r * 3.4) * (1.0 - smoothstep(0.72, 1.0, r));
    float s = 0.86 + 0.14 * sin(uTime * 0.55 + p.x * 2.1) * cos(uTime * 0.41 + p.y * 2.6);
    gl_FragColor = vec4(uColor * g * s * uK, 0.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** the bloom's material: additive light on rgb, alpha left as it is (so the canvas adds it over the page) */
function bloomMaterial(color: THREE.Color) {
  return new THREE.ShaderMaterial({
    vertexShader: BLOOM_VERT,
    fragmentShader: BLOOM_FRAG,
    uniforms: { uColor: { value: color }, uK: { value: 0 }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/** an element's top and left in document px from layout alone (transforms on it or a parent are ignored) */
function docPos(el: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
}

type Strand = {
  mesh: THREE.Mesh<THREE.TubeGeometry, THREE.MeshPhysicalMaterial>;
  head: THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>;
  curve: THREE.CatmullRomCurve3;
  /** document y of each ring along the tube (its segments are equal lengths of the path) */
  ringY: Float32Array;
  segs: number;
  length: number;
  /** how much of the path is drawn (px along it), and whether the next frame takes the target at once */
  shown: number;
  snap: boolean;
  /** the strand's extent in document px */
  top: number;
  bottom: number;
};

type Bloom = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; cy: number; top: number; bottom: number; k: number; intensity: number; reach: number };

export class Ribbon {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 10, 8000);
  private material: THREE.MeshPhysicalMaterial;
  private headGeo: THREE.SphereGeometry;
  private group = new THREE.Group();
  private pScene = new THREE.Scene();
  private pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pMat: THREE.ShaderMaterial;
  private keepColor = new THREE.Color();
  private brand: (key: string) => THREE.Color;
  private strands: Strand[] = [];
  private blooms: Bloom[] = [];
  private time = 0;
  private w = 1;
  private h = 1;

  constructor(env: THREE.Texture | null, color: THREE.Color, brand: (key: string) => THREE.Color) {
    const M = R.material;
    this.brand = brand;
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
    // the rounded head each strand is drawn with (scaled to the tube's radius on every measure)
    this.headGeo = new THREE.SphereGeometry(1, R.radialSegments, Math.max(8, R.radialSegments >> 1));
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

  /** read the anchors from the page and build the strands and the blooms; false when the page has none of them */
  measure(w: number, h: number): boolean {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h;
    // the z = 0 plane fills the viewport exactly: one unit = one CSS pixel
    this.camera.position.set(this.w / 2, 0, this.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.camera.updateProjectionMatrix();
    this.measureThread();
    this.measureBlooms();
    return this.strands.length > 0 || this.blooms.length > 0;
  }

  /** the strands' points in document px, or null when the page lacks any anchor (other pages: no thread) */
  private readStrands(): THREE.Vector3[][] | null {
    const narrow = this.w <= R.narrowMaxPx;
    const pads = new Map<HTMLElement, number>();
    const out: THREE.Vector3[][] = [];
    for (const strand of R.strands as RibbonPoint[][]) {
      const pts: THREE.Vector3[] = [];
      for (const p of strand) {
        const el = document.querySelector<HTMLElement>(p.at);
        if (!el) return null;
        let pad = pads.get(el);
        if (pad === undefined) {
          pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
          pads.set(el, pad);
        }
        const docY = docPos(el).y + (p.fy ?? 0) * el.offsetHeight + (p.fp ?? 0) * pad + (p.dy ?? 0);
        const x = narrow && p.xn !== undefined ? p.xn : p.x;
        // document y grows downwards, scene y upwards
        pts.push(new THREE.Vector3(x * this.w, -docY, p.z));
      }
      out.push(pts);
    }
    return out;
  }

  private measureThread() {
    const all = this.readStrands();
    if (!all) {
      this.clearThread();
      return;
    }
    // the reference's tube is about 34 px thick on a 1280 px wide screen; it scales with the width, never below a minimum
    const radius = Math.max(R.radiusMinPx, (R.radiusPx * this.w) / R.designWidthPx);
    // a page that changes its strands' count starts afresh
    if (this.strands.length !== all.length) this.clearThread();
    const v = new THREE.Vector3();
    all.forEach((pts, i) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      curve.arcLengthDivisions = Math.max(200, pts.length * 60);
      const length = curve.getLength();
      // segments short enough that the head (a sphere of the tube's radius) always covers the open end behind it
      const segs = Math.max(8, Math.ceil(length / Math.min(R.segmentPx, radius * 0.8)));
      const geo = new THREE.TubeGeometry(curve, segs, radius, R.radialSegments, false);
      const ringY = new Float32Array(segs + 1);
      for (let j = 0; j <= segs; j++) ringY[j] = -curve.getPointAt(j / segs, v).y;
      let top = Infinity;
      let bottom = -Infinity;
      for (const p of pts) {
        top = Math.min(top, -p.y);
        bottom = Math.max(bottom, -p.y);
      }
      // the curve swings beyond its points and the parts nearest the viewer look larger: a generous margin
      const pad = radius * 2 + R.marginPx;
      const old = this.strands[i];
      if (old) {
        old.mesh.geometry.dispose();
        old.mesh.geometry = geo;
        // a new layout keeps the share already drawn
        if (old.length > 0) old.shown *= length / old.length;
        Object.assign(old, { curve, ringY, segs, length, top: top - pad, bottom: bottom + pad });
        old.head.scale.setScalar(radius);
      } else {
        const mesh = new THREE.Mesh(geo, this.material);
        mesh.frustumCulled = false;
        const head = new THREE.Mesh(this.headGeo, this.material);
        head.frustumCulled = false;
        head.visible = false;
        head.scale.setScalar(radius);
        this.group.add(mesh, head);
        // a strand that was not there before starts where the page is
        this.strands.push({ mesh, head, curve, ringY, segs, length, shown: 0, snap: true, top: top - pad, bottom: bottom + pad });
      }
    });
  }

  private clearThread() {
    for (const s of this.strands) {
      this.group.remove(s.mesh, s.head);
      s.mesh.geometry.dispose();
    }
    this.strands = [];
  }

  private measureBlooms() {
    this.clearBlooms();
    for (const b of BLOOMS) {
      if (!b.enabled) continue;
      const el = document.querySelector<HTMLElement>(b.at);
      if (!el || !el.offsetWidth) continue;
      const pos = docPos(el);
      const ew = el.offsetWidth * b.scale;
      const eh = el.offsetHeight * b.scale;
      const mat = bloomMaterial(this.brand(b.colorKey));
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = -1;
      const cy = pos.y + el.offsetHeight / 2;
      mesh.position.set(pos.x + el.offsetWidth / 2, -cy, b.z);
      mesh.scale.set(ew, eh, 1);
      this.group.add(mesh);
      this.blooms.push({ mesh, cy, top: cy - eh / 2, bottom: cy + eh / 2, k: 0, intensity: b.intensity, reach: b.reach });
    }
  }

  private clearBlooms() {
    for (const b of this.blooms) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mesh.material.dispose();
    }
    this.blooms = [];
  }

  /**
   * Follow the page at document scroll `y` (every frame, shown or not, so everything is where it should be when it
   * comes into view): each strand is revealed up to its first ring still below the draw line and its head eases
   * there; each bloom is brightest while its element is in the middle of the screen.
   */
  track(dt: number, y: number) {
    this.time += dt;
    for (const b of this.blooms) {
      // lit while its centre is within `reach` screen heights of the screen's middle
      const off = Math.abs(b.cy - y - this.h / 2) / (this.h * b.reach);
      const q = Math.max(0, 1 - off);
      b.k = b.intensity * q * q * (3 - 2 * q);
      b.mesh.material.uniforms.uK!.value = b.k;
      b.mesh.material.uniforms.uTime!.value = this.time;
      b.mesh.visible = b.k > 0.001;
    }
    const line = y + R.drawLine * this.h;
    for (const s of this.strands) {
      let k = 0;
      while (k <= s.segs && s.ringY[k]! <= line) k++;
      const target = k <= 1 ? 0 : ((k - 1) / s.segs) * s.length;
      const diff = target - s.shown;
      if (s.snap) {
        s.shown = target;
        s.snap = false;
      } else if (diff !== 0) {
        // eases out over long stretches, never slower than drawMinSpeed near the end (no creeping)
        const step = Math.max(Math.abs(diff) * (1 - Math.exp(-R.drawLambda * dt)), R.drawMinSpeed * dt);
        s.shown += Math.sign(diff) * Math.min(Math.abs(diff), step);
      }
      const u = s.length > 0 ? s.shown / s.length : 0;
      s.mesh.geometry.setDrawRange(0, Math.floor(u * s.segs) * R.radialSegments * 6);
      s.mesh.visible = u > 0;
      s.head.visible = u > 0 && u < 1;
      if (s.head.visible) s.curve.getPointAt(u, s.head.position);
    }
  }

  /** whether anything of the page scene is on screen at document scroll `y` */
  inView(y: number): boolean {
    const on = (top: number, bottom: number) => bottom > y && top < y + this.h;
    if (this.strands.some((s) => s.shown > 0 && on(s.top, s.bottom))) return true;
    return this.blooms.some((b) => b.k > 0.001 && on(b.top, b.bottom));
  }

  /**
   * Draw it for document scroll `y` onto the canvas, transparent around it. With `msaa` (3d-high, whose canvas has no
   * antialiasing of its own) it renders into that multisampled target first and is then written to the canvas.
   */
  render(renderer: THREE.WebGLRenderer, y: number, msaa: THREE.WebGLRenderTarget | null) {
    if (!this.strands.length && !this.blooms.length) return;
    this.draw(renderer, y, msaa);
  }

  /**
   * Compile the page scene's programs once, behind the opening (Stage.init): a short piece of tube, a head and a bloom
   * are drawn through the same path as the real ones, so the thread's and the bloom's first frames on the page do not
   * stall (they did: 117 to 200 ms when the thread first appeared, 2026-12-02).
   */
  warm(renderer: THREE.WebGLRenderer, msaa: THREE.WebGLRenderTarget | null) {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const keep = [this.w, this.h];
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this.camera.position.set(w / 2, 0, h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.camera.updateProjectionMatrix();
    const line = new THREE.LineCurve3(new THREE.Vector3(w * 0.3, -h / 2, 0), new THREE.Vector3(w * 0.7, -h / 2, 0));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(line, 8, 12, R.radialSegments, false), this.material);
    const head = new THREE.Mesh(this.headGeo, this.material);
    head.position.set(w / 2, -h / 2, 0);
    head.scale.setScalar(12);
    const bmat = bloomMaterial(this.brand(BLOOMS[0]?.colorKey ?? 'gold'));
    bmat.uniforms.uK!.value = 0.5;
    const bloom = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bmat);
    bloom.position.set(w / 2, -h / 2, -40);
    bloom.scale.set(240, 240, 1);
    for (const m of [tube, head, bloom]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.draw(renderer, 0, msaa);
    this.group.remove(tube, head, bloom);
    tube.geometry.dispose();
    bloom.geometry.dispose();
    bmat.dispose();
    [this.w, this.h] = keep as [number, number];
  }

  private draw(renderer: THREE.WebGLRenderer, y: number, msaa: THREE.WebGLRenderTarget | null) {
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
    this.clearThread();
    this.clearBlooms();
    this.headGeo.dispose();
    this.material.dispose();
    this.pMat.dispose();
    (this.pScene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
