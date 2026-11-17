/**
 * Gold dust motes, fully on the GPU (positions computed in the vertex shader from per-mote seeds, so the
 * CPU does no per-frame work). They drift slowly upward and converge into a soft orbiting shell around the
 * current composition; the pointer gently attracts nearby motes. Nothing falls and nothing is pushed away.
 */
import * as THREE from 'three';

export class Dust {
  readonly points: THREE.Points;
  readonly u = {
    time: { value: 0 },
    boxMin: { value: new THREE.Vector3(-15, -9, -170) },
    boxMax: { value: new THREE.Vector3(15, 9, 16) },
    attract: { value: new THREE.Vector3() },
    attractR: { value: 3.2 },
    converge: { value: 0 },
    pointer: { value: new THREE.Vector3(0, 0, -999) },
    pointerK: { value: 0 },
    color: { value: new THREE.Color() },
    pixelRatio: { value: 1 },
    scale: { value: 1 },
    opacity: { value: 1 },
  };
  private count: number;

  constructor(count: number) {
    this.count = count;
    const seed = new Float32Array(count * 4);
    const size = new Float32Array(count);
    let s = 1234567;
    const r = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      seed[i * 4] = r();
      seed[i * 4 + 1] = r();
      seed[i * 4 + 2] = r();
      seed[i * 4 + 3] = r();
      // fine motes only (run 3, QA-37: the 3 % of large, blurred "bokeh" motes read as dirt on the lens)
      void r();
      size[i] = 1.2 + r() * 1.9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float time; uniform vec3 boxMin; uniform vec3 boxMax; uniform vec3 attract; uniform float attractR;
        uniform float converge; uniform vec3 pointer; uniform float pointerK; uniform float pixelRatio; uniform float scale;
        uniform float opacity;
        attribute vec4 aSeed; attribute float aSize;
        varying float vA; varying float vCore;
        void main() {
          vec3 p = mix(boxMin, boxMax, aSeed.xyz);
          float h = boxMax.y - boxMin.y;
          float speed = 0.12 + 0.22 * fract(aSeed.w * 7.31);
          float y01 = fract((p.y - boxMin.y) / h + time * speed / h);
          p.y = boxMin.y + y01 * h;
          float fade = smoothstep(0.0, 0.14, y01) * (1.0 - smoothstep(0.82, 1.0, y01));
          p.x += sin(time * 0.21 + aSeed.w * 6.283) * 0.45;
          p.z += cos(time * 0.17 + aSeed.w * 4.1) * 0.45;
          // formation: a slowly orbiting shell around the current composition
          vec3 dir = normalize(vec3(aSeed.x - 0.5, (aSeed.y - 0.5) * 0.7, aSeed.z - 0.5) + vec3(1e-3));
          float rr = attractR * (0.62 + 0.75 * fract(aSeed.w * 13.7));
          float ang = time * 0.06 * (0.4 + fract(aSeed.w * 3.7)) + aSeed.w * 6.283;
          vec2 xz = vec2(dir.x, dir.z);
          xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * xz;
          vec3 shell = attract + vec3(xz.x, dir.y * 0.8 + 0.08 * sin(time * 0.3 + aSeed.w * 9.0), xz.y) * rr;
          float near = 1.0 - smoothstep(9.0, 26.0, abs(p.z - attract.z));
          float k = converge * near * (0.25 + 0.75 * fract(aSeed.w * 5.9));
          p = mix(p, shell, k);
          // the pointer only ever attracts
          vec3 tp = pointer - p;
          float dp = length(tp);
          p += tp * pointerK * 0.42 * exp(-dp * dp * 0.09);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.75 + 0.25 * sin(time * (0.6 + aSeed.w * 1.1) + aSeed.w * 40.0);
          gl_PointSize = aSize * pixelRatio * scale / max(0.6, -mv.z);
          vA = fade * tw * opacity * smoothstep(0.8, 3.0, -mv.z) * (1.0 - smoothstep(30.0, 60.0, -mv.z));
          vCore = aSize > 6.0 ? 0.35 : 1.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        varying float vA; varying float vCore;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float halo = smoothstep(0.5, 0.0, d);
          float core = smoothstep(0.2, 0.0, d);
          vec3 c = color * (halo * halo * 0.55 + core * 1.6 * vCore);
          gl_FragColor = vec4(c * vA, 1.0);
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  setCount(n: number) {
    this.points.geometry.setDrawRange(0, Math.max(0, Math.min(this.count, n)));
  }

  get total() {
    return this.count;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
