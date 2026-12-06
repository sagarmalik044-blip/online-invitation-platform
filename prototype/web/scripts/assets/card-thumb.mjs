// A design's picture for its card in the marketplace list (E02, FR-MKT-01): a crop of one of the design's own art
// files at the card's shape, small enough for a page of cards. Made in the browser (canvas, WebP), like the art
// pipeline (invite-art.mjs), so no image library is needed. Run from prototype/web:
//   node scripts/assets/card-thumb.mjs --src <art file> --out <card file> --aspect 0.74 --width 560 --focusY 0.6 --quality 0.8
// aspect: width / height of the card (market.css .mk-art); focusY: where the crop sits when the art is taller than the
// card (0 top, 1 bottom); focusX the same across.
import fs from 'node:fs';
import path from 'node:path';
import { launch, parseArgs } from '../harness/lib/browser.mjs';

const a = parseArgs();
if (!a.src || !a.out) {
  console.error('usage: --src <art file> --out <card file> [--aspect 0.74] [--width 560] [--focusX 0.5] [--focusY 0.5] [--quality 0.8]');
  process.exit(1);
}
const opts = {
  aspect: Number(a.aspect ?? 0.74),
  width: Math.round(Number(a.width ?? 560)),
  focusX: Number(a.focusX ?? 0.5),
  focusY: Number(a.focusY ?? 0.5),
  quality: Number(a.quality ?? 0.8),
};
const src = path.resolve(a.src);
const ext = path.extname(src).slice(1).toLowerCase();
const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
const dataUrl = `data:${mime};base64,${fs.readFileSync(src).toString('base64')}`;

const browser = await launch();
const page = await (await browser.newContext()).newPage();
const out = await page.evaluate(
  async ({ dataUrl, o }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    // the largest box of the card's shape inside the art, placed by the focus
    let cw = W;
    let ch = W / o.aspect;
    if (ch > H) {
      ch = H;
      cw = H * o.aspect;
    }
    const x0 = Math.round((W - cw) * Math.min(1, Math.max(0, o.focusX)));
    const y0 = Math.round((H - ch) * Math.min(1, Math.max(0, o.focusY)));
    const c = document.createElement('canvas');
    c.width = o.width;
    c.height = Math.round(o.width / o.aspect);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x0, y0, cw, ch, 0, 0, c.width, c.height);
    return { url: c.toDataURL('image/webp', o.quality), w: c.width, h: c.height, crop: [x0, y0, Math.round(cw), Math.round(ch)], art: [W, H] };
  },
  { dataUrl, o: opts },
);
await browser.close();
if (!out.url.startsWith('data:image/webp')) {
  console.error('this browser did not make a WebP');
  process.exit(1);
}
const bytes = Buffer.from(out.url.split(',')[1], 'base64');
fs.writeFileSync(path.resolve(a.out), bytes);
console.log(`${path.basename(a.out)}: ${out.w} x ${out.h}, ${(bytes.length / 1024).toFixed(1)} KiB, from ${out.art.join(' x ')} (crop ${out.crop.join(', ')})`);
