// PDF text layer via pdfjs-dist (Apache-2.0). Output: raw text items with coordinates.
// Run: node scripts/pipeline/pdf_text_layer.mjs samples/a_typed_pdf.pdf evidence/raw/pdfjs_text_layer.json
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const [pdfPath, outPath] = process.argv.slice(2);
if (!pdfPath || !outPath) {
  console.error('usage: node pdf_text_layer.mjs <pdf> <out.json>');
  process.exit(2);
}

const data = new Uint8Array(fs.readFileSync(pdfPath));
const doc = await pdfjs.getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
const pages = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const [a, b, c, d, e, f] = it.transform;
    const fontH = Math.hypot(c, d) || it.height || 12;
    const width = it.width || it.str.length * fontH * 0.5;
    items.push({
      text: it.str.trim(),
      x0: e,
      y0: f,
      x1: e + width,
      y1: f + fontH,
      conf: 1,
    });
  }
  pages.push({ page: p, width: vp.width, height: vp.height, items });
}
const out = {
  engine: 'pdfjs-text-layer',
  version: pdfjs.version,
  file: path.basename(pdfPath),
  num_pages: doc.numPages,
  total_chars: pages.reduce((s, p) => s + p.items.reduce((a, i) => a + i.text.length, 0), 0),
  pages,
};
fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
console.log(`pdfjs ${pdfjs.version}: pages=${doc.numPages} chars=${out.total_chars} items=${pages[0].items.length} -> ${outPath}`);
