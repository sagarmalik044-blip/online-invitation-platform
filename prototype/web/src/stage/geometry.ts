/**
 * Geometry helpers (run 3, QA-07).
 * ExtrudeGeometry is non-indexed, so its computed normals are per face: bevels and walls shade as visible
 * stair-steps and the highlights on letters, hearts and stars break into facets. `smoothExtrude` gives the walls
 * and bevels smooth normals within a crease angle (hard corners stay hard) and keeps the caps perfectly flat
 * (smoothing a cap with its bevel would bend the light across the whole face, because caps have no inner vertices).
 */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * `geo` must be an ExtrudeGeometry (group 0 = caps, group 1 = walls and bevels). `unit` is the size of one unit of
 * detail in the geometry's own units: the welding of shared vertices works at 1/100 of a unit, so geometry in font
 * units (1000 per em) uses 1 and geometry in scene units (about 1 per object) uses 0.001.
 */
export function smoothExtrude(geo: THREE.BufferGeometry, creaseDeg = 50, unit = 1): THREE.BufferGeometry {
  const k = 1 / unit;
  if (k !== 1) geo.scale(k, k, k);
  const out = toCreasedNormals(geo, (creaseDeg * Math.PI) / 180);
  if (k !== 1) out.scale(unit, unit, unit);
  const caps = out.groups.find((g) => g.materialIndex === 0);
  if (caps) {
    const pos = out.attributes.position!;
    const nor = out.attributes.normal!;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const end = Math.min(pos.count, caps.start + caps.count);
    for (let i = caps.start; i + 2 < end; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      c.sub(b);
      a.sub(b);
      c.cross(a).normalize();
      for (let j = 0; j < 3; j++) nor.setXYZ(i + j, c.x, c.y, c.z);
    }
    nor.needsUpdate = true;
  }
  return out;
}

/**
 * A gently domed face, like a cast letter: the front face's normals lean outward in proportion to the distance from
 * the letter's centre (up to `kx` across and `ky` along the height). The lean is linear in x and y, so interpolation
 * across the face's triangles reproduces it exactly, whatever the triangulation. The geometry stays flat; only the
 * light rolls across each letter, bright at its top and darker at its foot.
 */
export function domeFace(geo: THREE.BufferGeometry, bb: THREE.Box3, kx: number, ky: number) {
  const pos = geo.attributes.position!;
  const nor = geo.attributes.normal!;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cy = (bb.min.y + bb.max.y) / 2;
  const hx = Math.max(1e-6, (bb.max.x - bb.min.x) / 2);
  const hy = Math.max(1e-6, (bb.max.y - bb.min.y) / 2);
  const caps = geo.groups.find((g) => g.materialIndex === 0);
  if (!caps) return;
  const n = new THREE.Vector3();
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    if (nor.getZ(i) < 0.5) continue; // the back face stays flat
    n.set(((pos.getX(i) - cx) / hx) * kx, ((pos.getY(i) - cy) / hy) * ky, 1).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  nor.needsUpdate = true;
}
