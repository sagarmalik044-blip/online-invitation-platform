/**
 * Procedural studio environment (no HDRI download): a black room with neutral softboxes and strip lights,
 * captured once with PMREMGenerator. Built for polished metal the way jewellery is photographed:
 *  - the light is neutral (about 5600 K), never tinted with the theme's gold or rose: gold must reflect white
 *    light to look like gold (gold-tinted light on gold reads khaki or olive, run 3 QA-01);
 *  - bright sources sit next to deep black gaps, so reflections have range (a dim, even room makes metal muddy);
 *  - every source has a falloff, so highlights roll off instead of ending in hard lines;
 *  - behind the camera (+z, what the flat faces of the letters, the card foil and the pearls reflect) a warm-neutral
 *    gradient wall carries three vertical strips at uneven angles, so neighbouring letters catch different light and
 *    the strips slide across them when the pointer turns the studio;
 *  - an overhead box lights every upward bevel, tall side strips draw the crisp lines on ring bands and letter walls,
 *    a cool rim from behind separates silhouettes, and a small kicker gives stones and pearls their pinpoint.
 * The `tint` argument is kept for the floor only (a faint bounce of the world colour, under 3 % of the key).
 */
import * as THREE from 'three';

interface EnvTint {
  floor: THREE.Color;
}

const WHITE = new THREE.Color(1.0, 0.965, 0.92);
const COOL = new THREE.Color(0.9, 0.95, 1.0);

export function buildStudioEnv(renderer: THREE.WebGLRenderer, tint: EnvTint): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const disposables: { dispose(): void }[] = [];

  const roomGeo = new THREE.SphereGeometry(40, 48, 24);
  const roomMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0.012, 0.012, 0.014) },
      mid: { value: new THREE.Color(0.004, 0.004, 0.005) },
      bottom: { value: tint.floor.clone().multiplyScalar(0.02).add(new THREE.Color(0.002, 0.002, 0.002)) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.9, y)) : mix(mid, bottom, smoothstep(0.0, -0.6, y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(roomGeo, roomMat));
  disposables.push(roomGeo, roomMat);

  /**
   * A softbox: `edge` is the share of each half-size that falls off (0 = hard edge, 1 = all falloff),
   * `vgrad` makes it brighter in the middle of its height and darker at both ends (a strip's natural falloff),
   * `hgrad` (-1..1) tilts its brightness from one side to the other.
   */
  const box = (
    w: number,
    h: number,
    pos: [number, number, number],
    color: THREE.Color,
    intensity: number,
    o: { edge?: number; vgrad?: number; hgrad?: number; top?: number } = {},
  ) => {
    const geo = new THREE.PlaneGeometry(w, h, 1, 1);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        color: { value: color.clone().multiplyScalar(intensity) },
        edge: { value: o.edge ?? 0.35 },
        vgrad: { value: o.vgrad ?? 0 },
        hgrad: { value: o.hgrad ?? 0 },
        top: { value: o.top ?? 0 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform float edge; uniform float vgrad; uniform float hgrad; uniform float top; varying vec2 vUv;
        void main(){
          vec2 q = abs(vUv - 0.5) * 2.0;
          float a = 1.0 - edge;
          float e = (1.0 - smoothstep(a, 1.0, q.x)) * (1.0 - smoothstep(a, 1.0, q.y));
          e *= mix(1.0, 1.0 - 0.85 * pow(q.y, 1.6), vgrad);
          // horizon: bright above, falling to about 6 % toward the bottom edge
          e *= mix(1.0, mix(0.06, 1.0, smoothstep(0.18, 0.78, vUv.y)), top);
          e *= clamp(1.0 + hgrad * (vUv.x - 0.5) * 2.0, 0.0, 2.0);
          gl_FragColor = vec4(color * e, 1.0);
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
    disposables.push(geo, mat);
  };

  // what the faces of the letters and the card reflect (behind the camera): a tall warm-neutral wall that is bright
  // above and falls to near black toward the floor (a "horizon"), a little brighter on the left; with the gently
  // domed letter faces this rolls each letter from light at its top into shadow at its foot, like cast metal
  box(32, 24, [0, 6, 16], WHITE, 1.6, { edge: 0.45, hgrad: -0.3, top: 1 });
  // three vertical strips on that wall at uneven angles, with black gaps between them
  box(1.3, 11, [-8.5, 1.5, 13.5], WHITE, 6.0, { edge: 0.3, vgrad: 0.7 });
  box(0.9, 10, [-1.6, 2.0, 15.5], WHITE, 3.2, { edge: 0.3, vgrad: 0.7 });
  box(1.6, 12, [6.8, 1.0, 14.0], WHITE, 7.0, { edge: 0.3, vgrad: 0.7 });
  // overhead box: the top bevel of every letter and the crown of every ring
  box(16, 9, [0, 12, 3], WHITE, 3.6, { edge: 0.5 });
  // tall side strips: the crisp vertical lines on ring bands, keys and letter walls
  box(2.4, 16, [-12, 1.5, 1], WHITE, 7.5, { edge: 0.25, vgrad: 0.6 });
  box(2.0, 16, [12, 0.5, -2], WHITE, 5.0, { edge: 0.25, vgrad: 0.6 });
  // cool rim from behind and above: separates silhouettes from the dark world
  box(14, 2.2, [0, 6, -13], COOL, 2.6, { edge: 0.45 });
  // a faint floor bounce in the world colour, so undersides are deep but not dead black
  box(18, 8, [0, -9, 2], tint.floor.clone().lerp(WHITE, 0.25), 0.18, { edge: 0.7 });
  // a small hard kicker: the pinpoint in stones and pearls
  box(0.7, 0.7, [5.5, 6.5, 11], WHITE, 34, { edge: 0.15 });

  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.02, 0.1, 100, { size: 256 });
  pm.dispose();
  disposables.forEach((d) => d.dispose());
  return rt;
}

/**
 * Photographed studio light (Phase 1 asset 1, ASSET-MANIFEST.md): the CC0 HDRI "Monochrome Studio 02" from
 * Poly Haven, an octabox and two tall softboxes under a dark ceiling, loaded after the first frame and turned into
 * a prefiltered environment. The procedural studio above stays as the first frame, the fallback and the low tier.
 */
export async function loadStudioHdri(url: string): Promise<THREE.DataTexture> {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
  const tex = await new HDRLoader().loadAsync(url);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function prefilterHdri(renderer: THREE.WebGLRenderer, tex: THREE.DataTexture): THREE.WebGLRenderTarget {
  const pm = new THREE.PMREMGenerator(renderer);
  tex.needsUpdate = true;
  const rt = pm.fromEquirectangular(tex);
  pm.dispose();
  return rt;
}
