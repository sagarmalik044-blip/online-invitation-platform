// Contact sheet of screencast frames: node sheet.mjs <framesDir> <fromMs> <toMs> <everyMs> <out.png> [cols=6] [scale=0.5]
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from './lib.mjs';

const [dir, from, to, every, out, colsArg = '6', scaleArg = '0.5'] = process.argv.slice(2);
const cols = Number(colsArg), sc = Number(scaleArg);
const files = fs.readdirSync(dir).filter((f) => /^f-\d+\.png$/.test(f)).map((f) => ({ f, t: Number(f.slice(2, -4)) })).sort((a, b) => a.t - b.t);
const pick = [];
for (let t = Number(from); t <= Number(to); t += Number(every)) {
  const c = files.reduce((best, x) => (Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best), files[0]);
  if (!pick.includes(c)) pick.push(c);
}
const imgs = pick.map((p) => ({ ...p, png: PNG.sync.read(fs.readFileSync(path.join(dir, p.f))) }));
const w = Math.round(imgs[0].png.width * sc), h = Math.round(imgs[0].png.height * sc);
const rows = Math.ceil(imgs.length / cols);
const sheet = new PNG({ width: cols * (w + 4), height: rows * (h + 4) });
sheet.data.fill(255);
imgs.forEach((im, k) => {
  const ox = (k % cols) * (w + 4), oy = Math.floor(k / cols) * (h + 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(im.png.width - 1, Math.floor(x / sc)), sy = Math.min(im.png.height - 1, Math.floor(y / sc));
    const si = (sy * im.png.width + sx) * 4, di = ((oy + y) * sheet.width + ox + x) * 4;
    sheet.data[di] = im.png.data[si]; sheet.data[di + 1] = im.png.data[si + 1]; sheet.data[di + 2] = im.png.data[si + 2]; sheet.data[di + 3] = 255;
  }
});
fs.writeFileSync(out, PNG.sync.write(sheet));
console.log(`${imgs.length} frames: ${imgs.map((i) => i.t).join(' ')}`);
