// Compares building a glyph the way the site does now (Bézier path -> ExtrudeGeometry) with building it from a
// polyline pre-flattened at build time (the same points Shape.extractPoints(curveSegments) produces): time, vertex
// count, an exact hash of the vertex buffer, and the bytes the flattened outlines would take in the bundle.
//   node scripts/qa/diag/glyph-flat.mjs ["Invitation Hub"] [high|low]
import fs from 'node:fs';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const [wordArg = 'Invitation Hub', quality = 'high'] = process.argv.slice(2);
const G = JSON.parse(fs.readFileSync('src/scenes/wordmark/glyphs.json', 'utf8'));
const high = quality === 'high';
const curveSegments = high ? 7 : 4;
const ext = {
  depth: 118,
  bevelEnabled: true,
  bevelThickness: high ? 26 : 20,
  bevelSize: high ? 26 : 20,
  bevelOffset: high ? -26 : -20,
  bevelSegments: high ? 4 : 2,
  curveSegments,
};

function shapePath(d) {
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
  return sp;
}
function hash(geo) {
  const p = geo.attributes.position.array;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < p.length; i++) {
    // FNV over the float bits
    const v = Math.fround(p[i]);
    const b = new Uint8Array(new Float32Array([v]).buffer);
    for (let k = 0; k < 4; k++) {
      h ^= b[k];
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h.toString(16);
}
function smooth(geo) {
  return toCreasedNormals(geo, (52 * Math.PI) / 180);
}

// flattened outlines: what Shape.extractPoints(curveSegments) gives, per glyph and quality
const flat = {};
let flatBytes = 0;
for (const ch of new Set(wordArg.replace(/ /g, ''))) {
  const shapes = shapePath(G.glyphs[ch].d).toShapes();
  const parts = shapes.map((s) => {
    const pts = s.extractPoints(curveSegments);
    const r = (a) => a.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
    return { o: r(pts.shape), h: pts.holes.map(r) };
  });
  flat[ch] = parts;
  flatBytes += JSON.stringify(parts).length;
}
function shapeFromFlat(parts) {
  return parts.map((p) => {
    const s = new THREE.Shape();
    s.moveTo(p.o[0][0], p.o[0][1]);
    for (let i = 1; i < p.o.length; i++) s.lineTo(p.o[i][0], p.o[i][1]);
    for (const h of p.h) {
      const hole = new THREE.Path();
      hole.moveTo(h[0][0], h[0][1]);
      for (let i = 1; i < h.length; i++) hole.lineTo(h[i][0], h[i][1]);
      s.holes.push(hole);
    }
    return s;
  });
}

let tCurve = 0;
let tFlat = 0;
let nCurve = 0;
let nFlat = 0;
let hCurve = '';
let hFlat = '';
for (const ch of wordArg) {
  if (ch === ' ') continue;
  let t = performance.now();
  let a = new THREE.ExtrudeGeometry(shapePath(G.glyphs[ch].d).toShapes(), ext);
  a = smooth(a);
  tCurve += performance.now() - t;
  t = performance.now();
  let b = new THREE.ExtrudeGeometry(shapeFromFlat(flat[ch]), ext);
  b = smooth(b);
  tFlat += performance.now() - t;
  nCurve += a.attributes.position.count;
  nFlat += b.attributes.position.count;
  hCurve = hash(a);
  hFlat = hash(b);
  if (hCurve !== hFlat) console.log(`  ${ch}: VERTEX BUFFERS DIFFER ${hCurve} vs ${hFlat} (${a.attributes.position.count} vs ${b.attributes.position.count})`);
}
console.log(`word "${wordArg}" (${quality}): curve path ${tCurve.toFixed(1)} ms, pre-flattened ${tFlat.toFixed(1)} ms, saved ${(tCurve - tFlat).toFixed(1)} ms`);
console.log(`  verts ${nCurve} vs ${nFlat}; last hash ${hCurve} / ${hFlat}`);
console.log(`  flattened outlines: ${(flatBytes / 1024).toFixed(1)} KiB as JSON for ${new Set(wordArg.replace(/ /g, '')).size} distinct letters`);
