// Measures the runtime cost and the data size of the 3D wordmark's glyph geometry (QA-42): builds every letter of the
// brand name the way src/stage/wordmark.ts does (ExtrudeGeometry -> smoothExtrude -> domeFace -> translate), times each
// step in Node, and prints vertex/triangle counts and the bytes a pre-baked copy would take. Diagnostic only.
//   node scripts/qa/diag/glyph-cost.mjs ["Invitation Hub"] [high|low]
import fs from 'node:fs';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const [wordArg = 'Invitation Hub', quality = 'high'] = process.argv.slice(2);
const G = JSON.parse(fs.readFileSync('src/scenes/wordmark/glyphs.json', 'utf8'));
const high = quality === 'high';

function shapesFromPath(d) {
  const sp = new THREE.ShapePath();
  const re = /([MLQCZ])([^MLQCZ]*)/g;
  let m;
  while ((m = re.exec(d))) {
    const n = (m[2] ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
    const c = m[1];
    if (c === 'M') sp.moveTo(n[0], n[1]);
    else if (c === 'L') sp.lineTo(n[0], n[1]);
    else if (c === 'Q') sp.quadraticCurveTo(n[0], n[1], n[2], n[3]);
    else if (c === 'C') sp.bezierCurveTo(n[0], n[1], n[2], n[3], n[4], n[5]);
  }
  return sp.toShapes();
}
function domeFace(geo, bb, kx, ky) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const cx = (bb.min.x + bb.max.x) / 2;
  const cy = (bb.min.y + bb.max.y) / 2;
  const hx = Math.max(1e-6, (bb.max.x - bb.min.x) / 2);
  const hy = Math.max(1e-6, (bb.max.y - bb.min.y) / 2);
  const caps = geo.groups.find((g) => g.materialIndex === 0);
  if (!caps) return;
  const n = new THREE.Vector3();
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    if (nor.getZ(i) < 0.5) continue;
    n.set(((pos.getX(i) - cx) / hx) * kx, ((pos.getY(i) - cy) / hy) * ky, 1).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  nor.needsUpdate = true;
}
const ext = {
  depth: 118,
  bevelEnabled: true,
  bevelThickness: high ? 26 : 20,
  bevelSize: high ? 26 : 20,
  bevelOffset: high ? -26 : -20,
  bevelSegments: high ? 4 : 2,
  curveSegments: high ? 7 : 4,
};
const t = { total: 0, extrude: 0, smooth: 0, dome: 0, other: 0 };
let verts = 0;
let tris = 0;
let bytes = 0;
const per = [];
for (const ch of wordArg) {
  if (ch === ' ') continue;
  const gd = G.glyphs[ch];
  if (!gd) throw new Error('no glyph ' + ch);
  const t0 = performance.now();
  let geo = new THREE.ExtrudeGeometry(shapesFromPath(gd.d), ext);
  const t1 = performance.now();
  geo = toCreasedNormals(geo, (52 * Math.PI) / 180);
  const t2 = performance.now();
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  domeFace(geo, bb, 0.22, 0.4);
  const t3 = performance.now();
  const cx = (bb.min.x + bb.max.x) / 2;
  geo.translate(-cx, -G.capHeight / 2, -118 / 2);
  const t4 = performance.now();
  t.extrude += t1 - t0;
  t.smooth += t2 - t1;
  t.dome += t3 - t2;
  t.other += t4 - t3;
  t.total += t4 - t0;
  const v = geo.attributes.position.count;
  const n = geo.attributes.normal?.count ?? 0;
  const uv = geo.attributes.uv?.count ?? 0;
  const g = geo.groups.map((x) => `${x.materialIndex}:${x.start}+${x.count}`).join(',');
  verts += v;
  tris += v / 3;
  bytes += v * 4 * 3 + (n ? n * 4 * 3 : 0); // position + normal as Float32
  per.push(`  ${ch}: ${v} verts, ${Math.round(v / 3)} tris, uv ${uv}, groups ${g}, ${(t4 - t0).toFixed(1)} ms`);
}
console.log(per.join('\n'));
console.log(`word "${wordArg}" (${quality})`);
console.log(`  letters ${wordArg.replace(/ /g, '').length}, ${verts} verts, ${tris} tris`);
console.log(`  time: extrude ${t.extrude.toFixed(1)} ms, toCreasedNormals ${t.smooth.toFixed(1)} ms, dome ${t.dome.toFixed(1)} ms, other ${t.other.toFixed(1)} ms, total ${t.total.toFixed(1)} ms`);
console.log(`  pre-baked position+normal as Float32: ${(bytes / 1024).toFixed(1)} KiB raw`);
console.log(`  as JSON numbers (~10 chars/number): ${((bytes / 4) * 10 / 1024).toFixed(0)} KiB`);
