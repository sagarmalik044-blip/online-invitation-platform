/**
 * The one post-processing pass allowed on 3d-high (spec §3): a light bloom (soft-threshold prefilter, dual-filter
 * down and up chain at 1/2..1/16 resolution) composited with tone mapping, a vignette and fine film grain.
 * The scene renders into a multisampled half-float target, so highlights above 1.0 survive for the bloom.
 * 3d-low skips this class entirely (direct render; grain and vignette come from a CSS overlay).
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const PREFILTER = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold; uniform float knee;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv + texel * vec2(-0.5, -0.5)).rgb;
    c += texture2D(tSrc, vUv + texel * vec2(0.5, -0.5)).rgb;
    c += texture2D(tSrc, vUv + texel * vec2(-0.5, 0.5)).rgb;
    c += texture2D(tSrc, vUv + texel * vec2(0.5, 0.5)).rgb;
    c *= 0.25;
    float br = max(c.r, max(c.g, c.b));
    float rq = clamp(br - threshold + knee, 0.0, 2.0 * knee);
    rq = rq * rq / (4.0 * knee + 1e-4);
    float w = max(rq, br - threshold) / max(br, 1e-4);
    // clamp single hot reflections so a sliding highlight glints instead of blooming into a blob
    gl_FragColor = vec4(min(c * w, vec3(2.5)), 1.0);
  }`;

const DOWN = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec2 h = texel * 0.5;
    vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
    s += texture2D(tSrc, vUv - h).rgb;
    s += texture2D(tSrc, vUv + h).rgb;
    s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb;
    s += texture2D(tSrc, vUv - vec2(h.x, -h.y)).rgb;
    gl_FragColor = vec4(s / 8.0, 1.0);
  }`;

const UP = /* glsl */ `
  uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 texel; uniform float radius;
  varying vec2 vUv;
  void main() {
    vec2 h = texel * 0.5 * radius;
    vec3 s = texture2D(tSrc, vUv + vec2(-h.x * 2.0, 0.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0, h.y * 2.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(h.x, h.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2(h.x * 2.0, 0.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb * 2.0;
    s += texture2D(tSrc, vUv + vec2(0.0, -h.y * 2.0)).rgb;
    s += texture2D(tSrc, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
    gl_FragColor = vec4(s / 12.0 + texture2D(tAdd, vUv).rgb, 1.0);
  }`;

const COMPOSITE = /* glsl */ `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform float strength; uniform float vignette;
  uniform float grain; uniform float time; uniform vec2 res; uniform float aspect; uniform float bloomOn;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec3 col = texture2D(tScene, vUv).rgb;
    if (bloomOn > 0.5) col += texture2D(tBloom, vUv).rgb * strength;
    vec2 q = vUv - 0.5; q.x *= aspect;
    col *= 1.0 - vignette * smoothstep(0.35, 1.25, length(q) * 1.35);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float n = hash(vUv * res + fract(time * 7.13) * 97.0) - 0.5;
    gl_FragColor.rgb += n * grain;
  }`;

export interface PostOptions {
  samples: number;
  strength: number;
  threshold: number;
  knee: number;
  grain: number;
  vignette: number;
}

export class Post {
  readonly sceneRT: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private qScene = new THREE.Scene();
  private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mPre: THREE.ShaderMaterial;
  private mDown: THREE.ShaderMaterial;
  private mUp: THREE.ShaderMaterial;
  readonly mComp: THREE.ShaderMaterial;
  bloom = true;
  private levels = 4;

  constructor(opts: PostOptions) {
    const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as const;
    this.sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: opts.samples, depthBuffer: true });
    for (let i = 0; i < this.levels; i++) {
      this.down.push(new THREE.WebGLRenderTarget(4, 4, rtOpts));
      this.up.push(new THREE.WebGLRenderTarget(4, 4, rtOpts));
    }
    const mk = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.mPre = mk(PREFILTER, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: opts.threshold }, knee: { value: opts.knee } });
    this.mDown = mk(DOWN, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
    this.mUp = mk(UP, { tSrc: { value: null }, tAdd: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 1.0 } });
    this.mComp = mk(COMPOSITE, {
      tScene: { value: this.sceneRT.texture },
      tBloom: { value: null },
      strength: { value: opts.strength },
      vignette: { value: opts.vignette },
      grain: { value: opts.grain },
      time: { value: 0 },
      res: { value: new THREE.Vector2(1, 1) },
      aspect: { value: 1 },
      bloomOn: { value: 1 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mComp);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
  }

  setSize(w: number, h: number) {
    this.sceneRT.setSize(w, h);
    let lw = Math.max(1, w >> 1);
    let lh = Math.max(1, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.down[i]!.setSize(lw, lh);
      this.up[i]!.setSize(lw, lh);
      lw = Math.max(1, lw >> 1);
      lh = Math.max(1, lh >> 1);
    }
    (this.mComp.uniforms.res!.value as THREE.Vector2).set(w, h);
    this.mComp.uniforms.aspect!.value = w / Math.max(1, h);
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    r.setRenderTarget(target);
    r.render(this.qScene, this.qCam);
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, time: number) {
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);
    const on = this.bloom;
    if (on) {
      const src = this.sceneRT;
      this.mPre.uniforms.tSrc!.value = src.texture;
      (this.mPre.uniforms.texel!.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
      this.pass(r, this.mPre, this.down[0]!);
      for (let i = 1; i < this.levels; i++) {
        const s = this.down[i - 1]!;
        this.mDown.uniforms.tSrc!.value = s.texture;
        (this.mDown.uniforms.texel!.value as THREE.Vector2).set(1 / s.width, 1 / s.height);
        this.pass(r, this.mDown, this.down[i]!);
      }
      // up chain: start from the smallest level, add each larger downsample on the way up
      let prev = this.down[this.levels - 1]!;
      for (let i = this.levels - 2; i >= 0; i--) {
        this.mUp.uniforms.tSrc!.value = prev.texture;
        this.mUp.uniforms.tAdd!.value = this.down[i]!.texture;
        (this.mUp.uniforms.texel!.value as THREE.Vector2).set(1 / prev.width, 1 / prev.height);
        this.pass(r, this.mUp, this.up[i]!);
        prev = this.up[i]!;
      }
      this.mComp.uniforms.tBloom!.value = this.up[0]!.texture;
    }
    this.mComp.uniforms.bloomOn!.value = on ? 1 : 0;
    this.mComp.uniforms.time!.value = time;
    this.pass(r, this.mComp, null);
  }

  dispose() {
    this.sceneRT.dispose();
    this.down.forEach((d) => d.dispose());
    this.up.forEach((d) => d.dispose());
    this.mPre.dispose();
    this.mDown.dispose();
    this.mUp.dispose();
    this.mComp.dispose();
    this.quad.geometry.dispose();
  }
}
