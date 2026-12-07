/**
 * The 3D layer after the tap (L-39 design prototype, B9; `&fx=3d`): two gold rings come in from the sides and meet,
 * stay a moment, then rise and fade, while 3D petals fall through the light. A transparent canvas over the page that
 * takes no input; it removes itself when it is done. Loaded on demand after the tap, so nothing of three.js is
 * downloaded before it (NFR-PF-05), nor on a browser that cannot use it (can3d.ts). Timings from config `formats.layer3d` (R-1); colours from the template's palette.
 */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  WebGLRenderer,
} from 'three';
import inviteConfig from '../config.json';

const L = inviteConfig.formats.layer3d;
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

export function startLayer3D(host: HTMLElement, palette: { gold: string; rose: string; goldSoft: string }): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'ic-3d';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 12);
  scene.add(new AmbientLight(0xffffff, 0.7));
  const key = new DirectionalLight(new Color(palette.goldSoft), 2.4);
  key.position.set(3, 4, 6);
  scene.add(key);
  const rim = new DirectionalLight(new Color(palette.rose), 1.1);
  rim.position.set(-4, -2, 3);
  scene.add(rim);

  // the rings
  // bright polished gold: less metal (there is no environment to reflect) and a little warm light of its own
  const gold = new MeshStandardMaterial({ color: new Color(palette.gold), metalness: 0.55, roughness: 0.25, emissive: new Color(palette.goldSoft), emissiveIntensity: 0.32, transparent: true });
  const ringGeo = new TorusGeometry(1, 0.12, 24, 96);
  const ringA = new Mesh(ringGeo, gold);
  const ringB = new Mesh(ringGeo, gold);
  const rings = new Group();
  rings.add(ringA, ringB);
  // smaller than the names and above them, so the couple's names stay readable (config ringScale, ringY)
  rings.scale.setScalar(L.ringScale);
  scene.add(rings);

  // the petals: one leaf shape, many instances
  const shape = new Shape();
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(0.45, -0.2, 0.35, 0.35, 0, 0.5);
  shape.bezierCurveTo(-0.35, 0.35, -0.45, -0.2, 0, -0.5);
  const petalGeo = new ShapeGeometry(shape, 12);
  const petalMat = new MeshStandardMaterial({ color: new Color(palette.rose), roughness: 0.6, metalness: 0.05, side: DoubleSide, transparent: true, opacity: 0.9 });
  const petals = new InstancedMesh(petalGeo, petalMat, L.petals);
  scene.add(petals);
  // fixed seeds (no Math.random): the same fall every time, so captures and the video are repeatable
  const seeds = Array.from({ length: L.petals }, (_, i) => {
    const r = (k: number) => ((Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    return { x: -4.5 + 9 * r(1), y: 5 + 10 * r(2), z: -3 + 5 * r(3), s: 0.18 + 0.14 * r(4), sp: 0.5 + 0.6 * r(5), rx: 6.28 * r(6), ry: 6.28 * r(7), w: 0.6 + r(8) };
  });
  const dummy = new Object3D();

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  resize();
  window.addEventListener('resize', resize);

  let raf = 0;
  let alive = true;
  const t0 = performance.now();
  const end = Math.max(L.petalsSec, L.ringsSec + L.holdSec + L.fadeSec) + 0.5;
  const stop = () => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    ringGeo.dispose();
    petalGeo.dispose();
    gold.dispose();
    petalMat.dispose();
    renderer.dispose();
    canvas.remove();
  };
  const tick = (now: number) => {
    if (!alive) return;
    const t = (now - t0) / 1000;
    const k = easeOut(Math.min(1, t / L.ringsSec));
    const leave = Math.max(0, t - L.ringsSec - L.holdSec);
    // from beyond the screen's sides to interlocked (centres 1.2 radii apart), in the group's own units
    const from = 3.2 / L.ringScale;
    ringA.position.set(-from + (from - 0.6) * k, 0, 0);
    ringB.position.set(from - (from - 0.6) * k, 0, 0);
    ringA.rotation.set(0.35, t * 0.6, 0);
    ringB.rotation.set(-0.35, -t * 0.6 + 1.2, 0.5);
    rings.position.y = L.ringY + leave * 0.9;
    gold.opacity = Math.max(0, 1 - leave / L.fadeSec);
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]!;
      dummy.position.set(s.x + Math.sin(t * s.w + s.rx) * 0.6, s.y - t * s.sp, s.z);
      dummy.rotation.set(s.rx + t * s.w, s.ry + t * 0.7, Math.sin(t + s.ry) * 0.6);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
    petalMat.opacity = t < L.petalsSec - 2 ? 0.9 : Math.max(0, 0.9 * (1 - (t - (L.petalsSec - 2)) / 2));
    renderer.render(scene, camera);
    if (t < end) raf = requestAnimationFrame(tick);
    else stop();
  };
  raf = requestAnimationFrame(tick);
  return stop;
}
