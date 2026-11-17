/**
 * Beat five, "transport", as one replaceable module (config: story.transport). The owner may want a vehicle here
 * instead: a vehicle module only has to implement `TransportModule` and be registered in `TRANSPORTS`; the story
 * asks it where the guest is (`carry`) and lets it draw itself (`pose`). Nothing else in the story depends on it.
 *
 * 'ribbon' (default): the invitation itself carries the guest. A ribbon of light runs out of the phone's screen, falls
 * to the floor in front of her and draws forward to the venue door; she glides along it (carried, not walking) while
 * the part behind her is gathered up into her steps. Real geometry with a crisp unlit shader: no blur, no bloom
 * (its brightest value stays under the bloom threshold), antialiased edges through alpha-to-coverage.
 */
import * as THREE from 'three';
import { mix, smoothstep } from './shapes';

export interface TransportSetup {
  /** her feet at the start (story local) */
  start: THREE.Vector3;
  /** the phone's screen centre in her hands at the start (story local) */
  phone: THREE.Vector3;
  /** the door threshold (story local, floor level) and how far past it she goes */
  door: THREE.Vector3;
  beyond: number;
  floorY: number;
  colors: { core: THREE.Color; edge: THREE.Color };
  high: boolean;
}

export interface TransportModule {
  readonly id: string;
  readonly group: THREE.Group;
  readonly triangles: number;
  /** her feet at transport progress t (0..1), written into `out`; returns her heading (radians about y, 0 = -z) */
  carry(t: number, out: THREE.Vector3): number;
  /** `draw` 0..1: the path appears; `t`: her progress; `drain` 0..1: the light leaves the phone; `ambient`: clock */
  pose(draw: number, t: number, drain: number, ambient: number): void;
  dispose(): void;
}

export type TransportFactory = (s: TransportSetup, material: THREE.ShaderMaterial) => TransportModule;

/** the ribbon's material is created once (compiled behind the opening) and shared with the lazily built geometry */
export function ribbonMaterial(colors: { core: THREE.Color; edge: THREE.Color }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uHead: { value: 0 },
      uTail: { value: 0 },
      uTime: { value: 0 },
      uCore: { value: colors.core.clone() },
      uEdge: { value: colors.edge.clone() },
    },
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aS; attribute float aV;
      varying float vS; varying float vV;
      void main() { vS = aS; vV = aV; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uHead; uniform float uTail; uniform float uTime; uniform vec3 uCore; uniform vec3 uEdge;
      varying float vS; varying float vV;
      void main() {
        // the leading end is a soft point, the trailing end a short taper; edges stay crisp (a few pixels)
        float lead = clamp((uHead - vS) / 0.03, 0.0, 1.0);
        float tail = clamp((vS - uTail) / 0.012, 0.0, 1.0);
        float hw = min(lead, tail);
        float across = abs(vV);
        float aa = fwidth(across) * 1.2 + 1e-4;
        float a = 1.0 - smoothstep(hw - aa, hw + aa, across);
        if (a < 0.02) discard;
        // a bright ivory core with warm gold edges; a faint, long swell of light travels forward along it
        vec3 c = mix(uCore, uEdge, smoothstep(0.18, 0.92, across));
        c *= 0.95 + 0.05 * sin(vS * 36.0 - uTime * 1.6);
        c *= mix(1.0, 1.1, smoothstep(0.08, 0.0, uHead - vS));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function makeRibbon(s: TransportSetup, material: THREE.ShaderMaterial): TransportModule {
  const group = new THREE.Group();
  const fy = s.floorY + 0.012;
  // her path along the floor: a gentle S toward the door, then on through it
  const path = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(s.start.x, s.floorY, s.start.z),
      new THREE.Vector3(s.start.x + 0.18, s.floorY, s.start.z - 3.2),
      new THREE.Vector3(s.door.x + 0.32, s.floorY, mix(s.start.z, s.door.z, 0.42)),
      new THREE.Vector3(s.door.x - 0.22, s.floorY, mix(s.start.z, s.door.z, 0.72)),
      new THREE.Vector3(s.door.x, s.floorY, s.door.z + 1.2),
      new THREE.Vector3(s.door.x, s.floorY, s.door.z),
      new THREE.Vector3(s.door.x, s.floorY, s.door.z - s.beyond),
    ],
    false,
    'centripetal',
  );
  // where the light lands in front of her hem
  const landT = 0.062;
  const land = path.getPointAt(landT);
  // the ribbon: from the screen, a falling thread of light to the floor, then the path itself
  const pts: THREE.Vector3[] = [];
  const drop = new THREE.CatmullRomCurve3(
    [
      s.phone.clone(),
      s.phone.clone().add(new THREE.Vector3(0, -0.18, -0.34)),
      new THREE.Vector3(land.x, mix(s.phone.y, fy, 0.62), land.z + 0.12),
      new THREE.Vector3(land.x, fy + 0.02, land.z),
    ],
    false,
    'centripetal',
  );
  const DN = s.high ? 40 : 20;
  const PN = s.high ? 220 : 110;
  for (let i = 0; i <= DN; i++) pts.push(drop.getPointAt(i / DN));
  for (let i = 1; i <= PN; i++) {
    const p = path.getPointAt(landT + (1 - landT) * (i / PN));
    p.y = fy;
    pts.push(p);
  }
  // arc length along the ribbon
  const n = pts.length;
  const len = new Float32Array(n);
  for (let i = 1; i < n; i++) len[i] = len[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!);
  const total = len[n - 1]!;
  const sLand = len[DN]! / total;
  // three columns across (edge, core, edge); horizontal across vector (perpendicular to the path)
  const pos = new Float32Array(n * 3 * 3);
  const aS = new Float32Array(n * 3);
  const aV = new Float32Array(n * 3);
  const tan = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    tan.copy(pts[Math.min(n - 1, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).normalize();
    across.crossVectors(tan, up);
    if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
    across.normalize();
    const sv = len[i]! / total;
    // a fine thread at the screen, widening as it falls, full width on the floor, narrowing at the far end
    const w = sv < sLand ? mix(0.03, 0.34, smoothstep(0, sLand, sv) ** 1.6) : 0.34 * (1 - 0.3 * smoothstep(0.9, 1, sv));
    for (let k = 0; k < 3; k++) {
      const v = k - 1;
      const j = (i * 3 + k) * 3;
      pos[j] = p.x + across.x * w * v;
      pos[j + 1] = p.y + across.y * w * v;
      pos[j + 2] = p.z + across.z * w * v;
      aS[i * 3 + k] = sv;
      aV[i * 3 + k] = v;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < 2; k++) {
      const a = i * 3 + k;
      const b = a + 1;
      const c = a + 3;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  geo.setAttribute('aV', new THREE.BufferAttribute(aV, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 2;
  group.add(mesh);
  const u = material.uniforms;
  const tmp = new THREE.Vector3();

  return {
    id: 'ribbon',
    group,
    triangles: idx.length / 3,
    carry(t: number, out: THREE.Vector3) {
      const tt = Math.min(1, Math.max(0, t));
      path.getPointAt(tt, out);
      path.getTangentAt(Math.min(0.999, tt), tmp);
      return Math.atan2(-tmp.x, -tmp.z);
    },
    pose(draw: number, t: number, drain: number, ambient: number) {
      u.uHead!.value = draw * 1.02;
      // the falling thread drains into the path, then the path behind her is gathered into her steps
      const sHer = sLand + (1 - sLand) * Math.max(0, (t - landT) / (1 - landT));
      u.uTail!.value = Math.max(drain * sLand, t > landT ? sHer - 0.006 : 0);
      u.uTime!.value = ambient;
      mesh.visible = draw > 0.001 && u.uTail!.value < 0.999;
    },
    dispose() {
      geo.dispose();
    },
  };
}

export const TRANSPORTS: Record<string, TransportFactory> = { ribbon: makeRibbon };
