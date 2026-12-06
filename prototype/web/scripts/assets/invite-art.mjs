// Turns a template's art kit (art-inbox/<template>/: the owner's ChatGPT downloads renamed to their kit numbers, kept
// out of git) into the template's web images in public/templates/<template>/, with the installed Chrome (canvas), so
// no image library is added. Per job (art-briefs/<template>-art-jobs.json): cuts out the flat magenta (#FF00FF) or
// green (#00FF00) areas with soft, colour-cleaned edges, trims empty margins, resizes and saves WebP.
// Writes qa/invite-art-<template>.json: each original's SHA-256 and size (for ASSET-MANIFEST.md), the output size and
// bytes, and the box of each cut-out opening in percent of the output image (for the template pack).
//   node scripts/assets/invite-art.mjs --template rajmahal
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { launch, parseArgs } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = parseArgs();
const template = args.template || 'rajmahal';
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, `art-briefs/${template}-art-jobs.json`), 'utf8'));
const inbox = path.join(ROOT, 'art-inbox', template);
const outDir = path.join(ROOT, 'public/templates', template);
fs.mkdirSync(outDir, { recursive: true });

/** runs in the page: one picture in, one WebP out (base64), with the measurements */
async function processInPage([b64, job]) {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const N = W * H;
  const src = document.createElement('canvas');
  src.width = W;
  src.height = H;
  const sx = src.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  sx.drawImage(img, 0, 0);
  const id = sx.getImageData(0, 0, W, H);
  const d = id.data;
  const KEY = { magenta: [255, 0, 255], green: [0, 255, 0] };
  // how much a pixel looks like the key colour: about 255 for the flat key, below 0 for gold, sandstone or maroon
  const K = (i, k) => (k === 'magenta' ? Math.min(d[i], d[i + 2]) - d[i + 1] - Math.abs(d[i] - d[i + 2]) * 0.5 : d[i + 1] - Math.max(d[i], d[i + 2]));
  let key = job.key;
  if (key === 'auto') {
    let m = 0;
    let g = 0;
    let n = 0;
    for (let p = 0; p < N; p += 3) {
      const i = p * 4;
      n++;
      if (d[i + 3] < 16) continue;
      if (K(i, 'magenta') > 170) m++;
      else if (K(i, 'green') > 170) g++;
    }
    key = m > n * 0.01 ? 'magenta' : g > n * 0.01 ? 'green' : null;
  }
  let hole = null;
  let cutShare = 0;
  if (key) {
    const core = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      const i = p * 4;
      if (d[i + 3] >= 16 && K(i, key) > 150) core[p] = 1;
    }
    // connected areas of the key colour; specks smaller than 0.05% of the picture are part of the art and stay
    const lab = new Int32Array(N).fill(-1);
    const stack = new Int32Array(N);
    const comps = [];
    for (let p = 0; p < N; p++) {
      if (!core[p] || lab[p] !== -1) continue;
      const c = comps.length;
      let sp = 0;
      stack[sp++] = p;
      lab[p] = c;
      let n = 0;
      let x0 = W;
      let y0 = H;
      let x1 = -1;
      let y1 = -1;
      while (sp) {
        const q = stack[--sp];
        n++;
        const qx = q % W;
        const qy = (q / W) | 0;
        if (qx < x0) x0 = qx;
        if (qx > x1) x1 = qx;
        if (qy < y0) y0 = qy;
        if (qy > y1) y1 = qy;
        if (qx > 0 && core[q - 1] && lab[q - 1] === -1) (lab[q - 1] = c), (stack[sp++] = q - 1);
        if (qx < W - 1 && core[q + 1] && lab[q + 1] === -1) (lab[q + 1] = c), (stack[sp++] = q + 1);
        if (qy > 0 && core[q - W] && lab[q - W] === -1) (lab[q - W] = c), (stack[sp++] = q - W);
        if (qy < H - 1 && core[q + W] && lab[q + W] === -1) (lab[q + W] = c), (stack[sp++] = q + W);
      }
      comps.push({ n, x0, y0, x1, y1 });
    }
    const keep = comps.map((c) => c.n >= N * 0.0005);
    const cut = new Uint8Array(N);
    let biggest = -1;
    comps.forEach((c, k) => {
      if (keep[k] && (biggest < 0 || c.n > comps[biggest].n)) biggest = k;
    });
    for (let p = 0; p < N; p++) if (lab[p] >= 0 && keep[lab[p]]) cut[p] = 1;
    if (biggest >= 0) {
      const b = comps[biggest];
      hole = { x0: b.x0, y0: b.y0, x1: b.x1 + 1, y1: b.y1 + 1 };
    }
    // the edge band: distance (in steps) from the cut-out, up to BAND + 2
    const BAND = 3;
    const FAR = BAND + 2;
    const dist = new Uint8Array(N).fill(255);
    const layers = [[]];
    for (let p = 0; p < N; p++)
      if (cut[p]) {
        dist[p] = 0;
        layers[0].push(p);
      }
    for (let s = 1; s <= FAR; s++) {
      const next = [];
      for (const q of layers[s - 1]) {
        const qx = q % W;
        const qy = (q / W) | 0;
        const ns = [qx > 0 ? q - 1 : -1, qx < W - 1 ? q + 1 : -1, qy > 0 ? q - W : -1, qy < H - 1 ? q + W : -1];
        for (const r of ns) {
          if (r < 0 || dist[r] !== 255) continue;
          dist[r] = s;
          next.push(r);
        }
      }
      layers.push(next);
    }
    // the colour of the art next to each edge pixel: carried inward from the pixels just outside the band
    const F = new Float32Array(N * 3);
    const hasF = new Uint8Array(N);
    for (const q of layers[FAR]) {
      F[q * 3] = d[q * 4];
      F[q * 3 + 1] = d[q * 4 + 1];
      F[q * 3 + 2] = d[q * 4 + 2];
      hasF[q] = 1;
    }
    for (let s = FAR - 1; s >= 1; s--) {
      for (const q of layers[s]) {
        const qx = q % W;
        const qy = (q / W) | 0;
        let r0 = 0;
        let g0 = 0;
        let b0 = 0;
        let n = 0;
        const ns = [qx > 0 ? q - 1 : -1, qx < W - 1 ? q + 1 : -1, qy > 0 ? q - W : -1, qy < H - 1 ? q + W : -1];
        for (const r of ns) {
          if (r < 0 || !hasF[r] || dist[r] !== s + 1) continue;
          r0 += F[r * 3];
          g0 += F[r * 3 + 1];
          b0 += F[r * 3 + 2];
          n++;
        }
        if (n) {
          F[q * 3] = r0 / n;
          F[q * 3 + 1] = g0 / n;
          F[q * 3 + 2] = b0 / n;
          hasF[q] = 1;
        }
      }
    }
    const [mr, mg, mb] = KEY[key];
    let cutN = 0;
    for (let p = 0; p < N; p++) {
      const i = p * 4;
      if (cut[p]) {
        d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        cutN++;
        continue;
      }
      const s = dist[p];
      if (s < 1 || s > BAND) continue;
      // a soft edge pixel is a mix of the art's colour and the key colour: its share of the art is its alpha
      const fr = hasF[p] ? F[p * 3] : d[i];
      const fg = hasF[p] ? F[p * 3 + 1] : d[i + 1];
      const fb = hasF[p] ? F[p * 3 + 2] : d[i + 2];
      const vr = fr - mr;
      const vg = fg - mg;
      const vb = fb - mb;
      const L2 = vr * vr + vg * vg + vb * vb;
      if (L2 < 3000) continue; // the art is too close to the key colour here to separate: keep the pixel as it is
      const t = Math.max(0, Math.min(1, ((d[i] - mr) * vr + (d[i + 1] - mg) * vg + (d[i + 2] - mb) * vb) / L2));
      if (t < 0.04) {
        d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        continue;
      }
      // the art's own colour, without the key colour mixed in (leaning on the neighbour colour where alpha is low)
      const un = (c, m) => Math.max(0, Math.min(255, (c - (1 - t) * m) / t));
      d[i] = Math.round(fr + (un(d[i], mr) - fr) * t);
      d[i + 1] = Math.round(fg + (un(d[i + 1], mg) - fg) * t);
      d[i + 2] = Math.round(fb + (un(d[i + 2], mb) - fb) * t);
      d[i + 3] = Math.round(d[i + 3] * t);
      // never more of the key colour than the art beside it (sharp corners leave a pink or green tint otherwise)
      const kNow = key === 'magenta' ? Math.min(d[i], d[i + 2]) - d[i + 1] - Math.abs(d[i] - d[i + 2]) * 0.5 : d[i + 1] - Math.max(d[i], d[i + 2]);
      const kArt = key === 'magenta' ? Math.min(fr, fb) - fg - Math.abs(fr - fb) * 0.5 : fg - Math.max(fr, fb);
      if (kNow > kArt + 12) {
        d[i] = Math.round(fr);
        d[i + 1] = Math.round(fg);
        d[i + 2] = Math.round(fb);
      }
    }
    cutShare = cutN / N;
    sx.putImageData(id, 0, 0);
  }
  // trim the empty (transparent) margins
  let cx = 0;
  let cy = 0;
  let cw = W;
  let ch = H;
  if (job.trim) {
    let x0 = W;
    let y0 = H;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (d[(y * W + x) * 4 + 3] > 10) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 >= 0) {
      const pad = 2;
      cx = Math.max(0, x0 - pad);
      cy = Math.max(0, y0 - pad);
      cw = Math.min(W, x1 + 1 + pad) - cx;
      ch = Math.min(H, y1 + 1 + pad) - cy;
    }
  }
  // resize (never enlarge): halve while more than twice too big, then one last high-quality step
  const s = Math.min(1, job.max[0] / cw, job.max[1] / ch);
  const ow = Math.round(cw * s);
  const oh = Math.round(ch * s);
  let cur = document.createElement('canvas');
  cur.width = cw;
  cur.height = ch;
  cur.getContext('2d').drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
  while (cur.width / 2 >= ow * 1.0001 && cur.height / 2 >= oh * 1.0001 && cur.width > ow * 2) {
    const h2 = document.createElement('canvas');
    h2.width = Math.round(cur.width / 2);
    h2.height = Math.round(cur.height / 2);
    const x2 = h2.getContext('2d');
    x2.imageSmoothingEnabled = true;
    x2.imageSmoothingQuality = 'high';
    x2.drawImage(cur, 0, 0, h2.width, h2.height);
    cur = h2;
  }
  const out = document.createElement('canvas');
  out.width = ow;
  out.height = oh;
  const ox = out.getContext('2d');
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(cur, 0, 0, ow, oh);
  const blob = await new Promise((r) => out.toBlob(r, 'image/webp', job.q));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  const pct = (v, of) => Math.round((v / of) * 10000) / 100;
  return {
    original: `${W}x${H}`,
    key,
    cutShare: Math.round(cutShare * 1000) / 10,
    crop: job.trim ? { x: cx, y: cy, w: cw, h: ch } : null,
    output: `${ow}x${oh}`,
    hole: job.hole && hole ? { x: pct(hole.x0 - cx, cw), y: pct(hole.y0 - cy, ch), w: pct(hole.x1 - hole.x0, cw), h: pct(hole.y1 - hole.y0, ch) } : null,
    b64: btoa(bin),
  };
}

const browser = await launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');
const results = [];
for (const job of spec.jobs) {
  const file = path.join(inbox, job.src);
  if (!fs.existsSync(file)) {
    results.push({ n: job.n, src: job.src, missing: true });
    console.log(`${job.n} ${job.src}: missing, skipped`);
    continue;
  }
  const raw = fs.readFileSync(file);
  const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
  const r = await page.evaluate(processInPage, [raw.toString('base64'), job]);
  const bytes = Buffer.from(r.b64, 'base64');
  fs.writeFileSync(path.join(outDir, job.out), bytes);
  const row = { n: job.n, src: job.src, sha256, srcBytes: raw.length, original: r.original, key: r.key, cutPct: r.cutShare, crop: r.crop, out: `public/templates/${template}/${job.out}`, output: r.output, bytes: bytes.length, quality: job.q, hole: r.hole };
  results.push(row);
  console.log(`${job.n} ${job.src} (${r.original}) -> ${job.out} ${r.output} ${(bytes.length / 1024).toFixed(1)} KB${r.key ? ` key ${r.key} cut ${r.cutShare}%` : ''}${r.hole ? ` hole ${JSON.stringify(r.hole)}` : ''}`);
}
await browser.close();
const total = results.reduce((a, r) => a + (r.bytes || 0), 0);
console.log(`total ${(total / 1024).toFixed(1)} KB in ${results.filter((r) => !r.missing).length} files, ${results.filter((r) => r.missing).length} missing`);
fs.writeFileSync(
  path.join(ROOT, `qa/invite-art-${template}.json`),
  JSON.stringify({ generated: new Date().toISOString(), tool: 'Chrome canvas: key-colour cut-out with colour-cleaned edges, trim, halving then high-quality drawImage, toBlob image/webp', template, results }, null, 1),
);
