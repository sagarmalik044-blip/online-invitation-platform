// Resizes and re-encodes downloaded texture maps for the web with the installed Chrome (canvas, WebP), so no
// image library is added. Originals stay outside the repository; outputs go to public/assets/textures/.
//   node scripts/assets/optimise.mjs --src <folder with originals> --size 512
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, parseArgs } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = parseArgs();
const src = args.src;
const size = Number(args.size || 512);
// [source relative to --src, output relative to public/assets/textures, quality]
const JOBS = [
  ['velvet/velour_velvet_diff_1k.jpg', 'velvet/color.webp', 0.86],
  ['velvet/velour_velvet_nor_gl_1k.jpg', 'velvet/normal.webp', 0.92],
  ['velvet/velour_velvet_rough_1k.jpg', 'velvet/roughness.webp', 0.86],
  ['satin/crepe_satin_diff_1k.jpg', 'satin/color.webp', 0.86],
  ['satin/crepe_satin_nor_gl_1k.jpg', 'satin/normal.webp', 0.92],
  ['satin/crepe_satin_rough_1k.jpg', 'satin/roughness.webp', 0.86],
  ['paper/Paper001_1K-JPG_Color.jpg', 'paper/color.webp', 0.86],
  ['paper/Paper001_1K-JPG_NormalGL.jpg', 'paper/normal.webp', 0.92],
  ['paper/Paper001_1K-JPG_Roughness.jpg', 'paper/roughness.webp', 0.86],
];

const browser = await launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
const results = [];
for (const [from, to, q] of JOBS) {
  const file = path.join(src, from);
  const b64 = fs.readFileSync(file).toString('base64');
  const out = await page.evaluate(async ([data, s, quality]) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${data}`;
    await img.decode();
    // keep the aspect ratio: the width becomes `s`, the height follows (non-square maps would otherwise stretch)
    const c = document.createElement('canvas');
    c.width = s;
    c.height = Math.round((s * img.naturalHeight) / img.naturalWidth);
    const ctx = c.getContext('2d', { colorSpace: 'srgb' });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', quality));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    return { w: img.naturalWidth, h: img.naturalHeight, ow: c.width, oh: c.height, b64: btoa(bin) };
  }, [b64, size, q]);
  const dest = path.join(ROOT, 'public/assets/textures', to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const bytes = Buffer.from(out.b64, 'base64');
  fs.writeFileSync(dest, bytes);
  results.push({ from, to: `public/assets/textures/${to}`, original: `${out.w}x${out.h}`, size: `${out.ow}x${out.oh}`, quality: q, bytes: bytes.length });
  console.log(`${from} (${out.w}x${out.h}) -> ${to} ${out.ow}x${out.oh} WebP q${q}: ${(bytes.length / 1024).toFixed(1)} KB`);
}
await browser.close();
fs.writeFileSync(path.join(ROOT, 'qa/asset-optimise-log.json'), JSON.stringify({ generated: new Date().toISOString(), tool: 'Chrome canvas drawImage (high quality smoothing) and toBlob image/webp', results }, null, 1));
