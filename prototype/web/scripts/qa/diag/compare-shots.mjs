// Compares two folders of captures of the same moments (before/after a change): per image, the largest channel
// difference, the mean absolute difference and the share of pixels that differ by more than a threshold.
//   node scripts/qa/diag/compare-shots.mjs <dirA> <dirB> [threshold=2]
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const [a, b, thrArg = '2'] = process.argv.slice(2);
const thr = Number(thrArg);
const names = fs.readdirSync(a).filter((n) => n.endsWith('.png')).sort();
let worst = 0;
for (const n of names) {
  const pa = path.join(a, n);
  const pb = path.join(b, n);
  if (!fs.existsSync(pb)) {
    console.log(`${n}: MISSING in ${b}`);
    continue;
  }
  const A = PNG.sync.read(fs.readFileSync(pa));
  const B = PNG.sync.read(fs.readFileSync(pb));
  if (A.width !== B.width || A.height !== B.height) {
    console.log(`${n}: SIZE ${A.width}x${A.height} vs ${B.width}x${B.height}`);
    continue;
  }
  let max = 0;
  let sum = 0;
  let over = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -1;
  let y1 = -1;
  const px = A.width * A.height;
  for (let i = 0; i < A.data.length; i += 4) {
    const dr = Math.abs(A.data[i] - B.data[i]);
    const dg = Math.abs(A.data[i + 1] - B.data[i + 1]);
    const db = Math.abs(A.data[i + 2] - B.data[i + 2]);
    const d = Math.max(dr, dg, db);
    if (d > max) max = d;
    sum += dr + dg + db;
    if (d > thr) {
      over++;
      const p = i / 4;
      const x = p % A.width;
      const y = Math.floor(p / A.width);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  worst = Math.max(worst, max);
  const box = over ? `  box ${x0},${y0}..${x1},${y1}` : '';
  console.log(`${n.padEnd(20)} max ${String(max).padStart(3)}  mean ${(sum / (px * 3)).toFixed(3)}  pixels > ${thr}: ${((over / px) * 100).toFixed(2)}%${box}`);
}
console.log(`worst channel difference: ${worst}`);
