// Checks that the layout's glyph centre (the outline's bounds at curveSegments divisions, used before a letter is
// built) is exactly the centre the old code read from the extruded geometry's bounding box (QA-42 refactor).
//   node scripts/qa/diag/glyph-cx.mjs ["Invitation Hub"] [high|low]
import fs from 'node:fs';
import * as THREE from 'three';

const [wordArg = 'Invitation Hub', quality = 'high'] = process.argv.slice(2);
const G = JSON.parse(fs.readFileSync('src/scenes/wordmark/glyphs.json', 'utf8'));
const cs = quality === 'high' ? 7 : 4;
const bevel = quality === 'high' ? 26 : 20;
const ext = { depth: 118, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: quality === 'high' ? 4 : 2, curveSegments: cs };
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
let worst = 0;
for (const ch of new Set(wordArg.replace(/ /g, ''))) {
  const shapes = shapesFromPath(G.glyphs[ch].d);
  let minX = Infinity;
  let maxX = -Infinity;
  for (const sh of shapes) for (const pt of sh.extractPoints(cs).shape) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
  }
  const cxOutline = (minX + maxX) / 2;
  const geo = new THREE.ExtrudeGeometry(shapes, ext);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const cxGeo = (bb.min.x + bb.max.x) / 2;
  const d = Math.abs(cxOutline - cxGeo);
  worst = Math.max(worst, d);
  console.log(`${ch}: outline centre ${cxOutline} vs extruded box centre ${cxGeo} -> diff ${d.toExponential(2)}  (box ${bb.min.x}..${bb.max.x})`);
  geo.dispose();
}
console.log(`largest centre difference: ${worst.toExponential(3)} font units (${(worst / 1000).toExponential(2)} of an em)`);
