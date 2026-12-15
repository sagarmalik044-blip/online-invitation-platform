import fs from 'node:fs';
import { itemsToLines, estimateSkew } from './lib.mjs';
const raw = JSON.parse(fs.readFileSync('evidence/raw/easyocr.json', 'utf8'));
const run = raw.runs.find(r => r.sample === 'd_whatsapp');
const h = run.items.map(i => i.y1 - i.y0).sort((a, b) => a - b)[Math.floor(run.items.length / 2)];
console.log('median height', h, 'estimated k', estimateSkew(run.items, h));
const lines = itemsToLines(run.items, { source: 'image' });
for (const l of lines.slice(8, 22)) console.log(JSON.stringify(l.text), l.y0, l.y1);
