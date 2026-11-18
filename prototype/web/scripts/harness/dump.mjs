// Prints a compact time series from a raw recording, for checking what the analysis reads.
//   node scripts/harness/dump.mjs --out <dir> --site ref --profile desk-1x --path scroll.s1.0 --probe off --el 0 --field 0 --sub 1 [--every 3]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from './lib/browser.mjs';

const a = parseArgs();
const raw = JSON.parse(fs.readFileSync(path.join(a.out, `raw-${a.site}-${a.profile || 'desk-1x'}.json`), 'utf8'));
let rec = raw;
for (const k of a.path.split('.')) rec = rec?.[k];
if (!rec?.t) { console.log('no recording at', a.path, Object.keys(rec || {})); process.exit(0); }
const t0 = Number(a.t0 ?? rec.t[0]);
const every = Number(a.every || 3);
console.log('events:', (rec.events || []).filter((e) => !a.ev || a.ev.split(',').includes(e[1])).slice(0, Number(a.nev || 30)).map((e) => `${e[1]}@${Math.round(e[0] - t0)}${e[3] != null ? '(' + [e[2], e[3]].map((x) => (typeof x === 'number' ? Math.round(x) : x)).join(',') + ')' : ''}`).join(' '));
if (rec.goneAt) console.log('goneAt', Math.round(rec.goneAt - t0), 'seenAt', Math.round((rec.seenAt || 0) - t0));
const els = a.el === 'all' ? Array.from({ length: Math.max(...rec.data[a.probe].map((r) => (r ? r.length : 0))) }, (_, i) => i) : [Number(a.el || 0)];
const lines = [];
for (let f = 0; f < rec.t.length; f += every) {
  const vals = els.map((ei) => {
    const v = rec.data[a.probe]?.[f]?.[ei]?.[Number(a.field || 0)];
    const x = a.sub != null && Array.isArray(v) ? v[Number(a.sub)] : v;
    return typeof x === 'number' ? Math.round(x * 10) / 10 : Array.isArray(x) ? x.map((q) => Math.round(q)).join('/') : String(x).slice(0, 40);
  });
  if (a.from && rec.t[f] - t0 < Number(a.from)) continue;
  if (a.to && rec.t[f] - t0 > Number(a.to)) break;
  lines.push(`${Math.round(rec.t[f] - t0)}: ${vals.join(' ')}`);
}
console.log(lines.join(a.inline ? ' | ' : '\n'));
