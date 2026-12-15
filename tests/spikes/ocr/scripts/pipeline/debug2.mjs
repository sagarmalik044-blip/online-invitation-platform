import fs from 'node:fs';
import { itemsToLines, estimateSkew } from './lib.mjs';
for (const eng of ['easyocr', 'tesseract']) {
  const raw = JSON.parse(fs.readFileSync(`evidence/raw/${eng}.json`, 'utf8'));
  for (const s of ['b_scanned_pdf', 'c_printed_photo', 'e_hinglish_devanagari', 'f_handwritten']) {
    const run = raw.runs.find(r => r.sample === s);
    const hs = run.items.map(i => i.y1 - i.y0).sort((a, b) => a - b);
    const h = hs[Math.floor(hs.length / 2)];
    console.log(eng, s, 'k=', estimateSkew(run.items, h).toFixed(4), 'n=', run.items.length);
    if (eng === 'easyocr' && s === 'c_printed_photo') {
      const lines = itemsToLines(run.items, { source: 'image' });
      for (const l of lines.slice(0, 24)) console.log('   ', JSON.stringify(l.text.slice(0, 80)), Math.round(l.y0), Math.round(l.y1));
    }
  }
}
