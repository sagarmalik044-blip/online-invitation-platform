/**
 * Full-screen world background drawn first in the scene: each hero's colour world as a deep radial gradient
 * (a pool of light in the world's own colour falling off to a near-black edge), and the cursor-origin colour
 * wipe to the next world (a wide, soft-edged disc, scrubbed and reversible; its second layer is a faint lift
 * of the new colour just inside the edge, not a gold line).
 * Run 3: the pointer no longer adds a yellow glow; it moves the world's light pool a little toward itself,
 * so the background still answers the cursor, in its own colour.
 */
import * as THREE from 'three';

/**
 * The world colour and the wipe disc as GLSL functions, shared with any surface that has to show the same worlds in
 * screen space (run 4: the venue doorway's light, which opens into the next world with the very same disc).
 * Needs the uniforms of `Background.u` and `uv` = gl_FragCoord / viewport.
 */
export const WORLD_GLSL = /* glsl */ `
  uniform vec3 fromC; uniform vec3 fromE; uniform vec3 toC; uniform vec3 toE;
  uniform float wipe; uniform vec2 origin; uniform float aspect; uniform vec2 glowPos;
  uniform float glow; uniform float time; uniform vec2 focus;
  float bgHash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float bgNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bgHash(i), bgHash(i + vec2(1, 0)), f.x), mix(bgHash(i + vec2(0, 1)), bgHash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 bgWorld(vec3 c, vec3 e, vec2 uv, vec2 f) {
    vec2 q = uv - f; q.x *= aspect;
    float r = length(q * vec2(0.74, 1.0));
    float k = smoothstep(0.0, 1.05, r);
    vec3 col = mix(c, e, k * k * (3.0 - 2.0 * k));
    float n = bgNoise(uv * vec2(1.6 * aspect, 1.6) + vec2(time * 0.01, -time * 0.007));
    return col * (0.985 + 0.03 * n);
  }
  vec2 bgFocus() { return focus + (glowPos - vec2(0.5)) * vec2(0.16, 0.12) * glow; }
  // 0..1: how much of this pixel the next world's disc covers
  float bgDisc(vec2 uv) {
    vec2 d = uv - origin; d.x *= aspect;
    float dist = length(d);
    float maxD = length(vec2(max(origin.x, 1.0 - origin.x) * aspect, max(origin.y, 1.0 - origin.y)));
    float feather = 0.12;
    float e = 1.0 - pow(1.0 - wipe, 1.7);
    float r = e * (maxD + feather + 0.03);
    return 1.0 - smoothstep(r - feather, r, dist);
  }
  float bgBand(vec2 uv) {
    vec2 d = uv - origin; d.x *= aspect;
    float dist = length(d);
    float maxD = length(vec2(max(origin.x, 1.0 - origin.x) * aspect, max(origin.y, 1.0 - origin.y)));
    float feather = 0.12;
    float e = 1.0 - pow(1.0 - wipe, 1.7);
    float r = e * (maxD + feather + 0.03);
    return exp(-pow((dist - (r - feather * 0.55)) / 0.07, 2.0)) * sin(3.14159 * min(1.0, wipe * 1.05));
  }
`;

export class Background {
  readonly mesh: THREE.Mesh;
  readonly u = {
    fromC: { value: new THREE.Color() },
    fromE: { value: new THREE.Color() },
    toC: { value: new THREE.Color() },
    toE: { value: new THREE.Color() },
    ring: { value: new THREE.Color() },
    wipe: { value: 0 },
    origin: { value: new THREE.Vector2(0.5, 0.5) },
    aspect: { value: 1 },
    glowPos: { value: new THREE.Vector2(0.5, 0.5) },
    glowColor: { value: new THREE.Color() },
    glow: { value: 0 },
    time: { value: 0 },
    focus: { value: new THREE.Vector2(0.5, 0.48) },
  };

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 ring; uniform vec3 glowColor;
        varying vec2 vUv;
        ${WORLD_GLSL}
        void main() {
          vec2 uv = vUv;
          // the pointer draws the light pool a little toward itself (damped on the CPU side)
          vec2 f = bgFocus();
          // a soft pool of light: quadratic falloff to the edge colour, no visible ring; very slow, very faint
          // variation so large areas are not perfectly flat (plus or minus 1.5 %)
          vec3 a = bgWorld(fromC, fromE, uv, f);
          vec3 b = bgWorld(toC, toE, uv, f);
          // a wide feather reads as a soft edge of light, not as a drawn circle
          vec3 col = mix(a, b, bgDisc(uv));
          // second colour layer: a faint lift of the new world just inside its edge (its own hue, never gold)
          col += b * bgBand(uv) * 0.22;
          // dither against banding in the deep gradients
          col += (bgHash(uv * 1013.0 + time) - 0.5) / 255.0;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
