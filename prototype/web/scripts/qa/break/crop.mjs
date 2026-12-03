// node crop.mjs <in.png> <x> <y> <w> <h> <scale> <out.png>  (nearest-neighbour zoom of a region)
import fs from 'node:fs';
import { PNG } from './lib.mjs';

const [src, x, y, w, h, s, out] = process.argv.slice(2);
const a = PNG.sync.read(fs.readFileSync(src));
const X = Number(x), Y = Number(y), W = Number(w), H = Number(h), S = Number(s);
const o = new PNG({ width: W * S, height: H * S });
for (let j = 0; j < H * S; j++) for (let i = 0; i < W * S; i++) {
  const sx = Math.min(a.width - 1, X + Math.floor(i / S)), sy = Math.min(a.height - 1, Y + Math.floor(j / S));
  const si = (sy * a.width + sx) * 4, di = (j * o.width + i) * 4;
  o.data[di] = a.data[si]; o.data[di + 1] = a.data[si + 1]; o.data[di + 2] = a.data[si + 2]; o.data[di + 3] = 255;
}
fs.writeFileSync(out, PNG.sync.write(o));
