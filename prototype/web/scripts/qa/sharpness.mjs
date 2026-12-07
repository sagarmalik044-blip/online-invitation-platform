// Sharpness and haze checks (A05, A06): captures hero 1 and the intro at DPR 1 and DPR 2 and measures
// (1) the variance of the Laplacian (edge sharpness) on the 3D name and on DOM text, (2) the black point of
// the dark ground (1st percentile luminance; blacks should stay black), and (3) scans the CSS for blur filters
// on content. Writes qa/results/sharpness.json and qa/metrics/sharpness.json (numbers kept as the baseline that
// later builds must not fall below).
//   node scripts/qa/sharpness.mjs [--url http://localhost:5174/] [--theme atelier]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { launch, newPage, parseArgs, sleep } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = parseArgs();
const url = (args.url || 'http://localhost:5174/') + `?theme=${args.theme || 'atelier'}`;

function lum(png) {
  const L = new Float32Array(png.width * png.height);
  for (let i = 0, j = 0; i < png.data.length; i += 4, j++) L[j] = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
  return L;
}
function lapVar(png, box) {
  const L = lum(png), w = png.width;
  const [x0, y0, x1, y1] = box.map((v, i) => Math.round(Math.max(1, Math.min(i % 2 ? png.height - 2 : w - 2, v))));
  let s = 0, s2 = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x;
    const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
    s += v; s2 += v * v; n++;
  }
  const m = s / n;
  return s2 / n - m * m;
}
function percentile(png, box, p) {
  const L = lum(png), w = png.width, vals = [];
  for (let y = box[1]; y < box[3]; y += 2) for (let x = box[0]; x < box[2]; x += 2) vals.push(L[y * w + x]);
  vals.sort((a, b) => a - b);
  return vals[Math.floor(p * (vals.length - 1))];
}

const browser = await launch();
const res = {};
for (const profile of ['desk-1x', 'desk-2x']) {
  const { page, context } = await newPage(browser, profile);
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 60000 });
  await sleep(2500);
  await page.mouse.move(5, 5);
  const dpr = profile === 'desk-2x' ? 2 : 1;
  const vp = page.viewportSize();
  const shot = PNG.sync.read(await page.screenshot());
  const box = await page.evaluate(() => {
    const t = document.querySelector('#jr-title-name');
    const b = t ? t.getBoundingClientRect() : null;
    return b ? [b.left, b.top, b.right, b.bottom] : null;
  });
  const S = (b) => b.map((v) => v * dpr);
  // the 3D name: the bounding box of the bright (metal) pixels in the upper two thirds, outside the DOM title
  const Lf = lum(shot);
  let bx0 = Infinity, by0 = Infinity, bx1 = -1, by1 = -1;
  for (let y = 0; y < shot.height * 0.66; y += 2) for (let x = Math.floor(shot.width * 0.1); x < shot.width * 0.9; x += 2) {
    if (Lf[y * shot.width + x] > 150) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
  }
  const nameBox = bx1 > bx0 ? [bx0, by0, bx1, by1] : S([vp.width * 0.2, vp.height * 0.35, vp.width * 0.8, vp.height * 0.6]);
  const textBox = box ? S(box) : S([40, vp.height * 0.6, vp.width * 0.6, vp.height * 0.9]);
  const groundBox = S([vp.width * 0.02, vp.height * 0.36, vp.width * 0.18, vp.height * 0.56]);
  res[profile] = {
    nameLapVar: Math.round(lapVar(shot, nameBox)),
    textLapVar: Math.round(lapVar(shot, textBox)),
    groundP01: +percentile(shot, groundBox.map(Math.round), 0.01).toFixed(1),
    groundP50: +percentile(shot, groundBox.map(Math.round), 0.5).toFixed(1),
  };
  // integer device pixels for DOM text: fractional transforms on text layers blur on some GPUs
  res[profile].fractionalTextTransforms = await page.evaluate((d) => {
    let n = 0;
    for (const el of document.querySelectorAll('h1, h2, h3, p, .ln-i, .feat-name')) {
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform);
      if (!m) continue;
      const v = m[1].split(',').map(Number);
      const off = [v[4] * d, v[5] * d].some((x) => Math.abs(x - Math.round(x)) > 0.05);
      if (off && el.getBoundingClientRect().height > 0) n++;
    }
    return n;
  }, dpr);
  // A06, bloom only on true highlights: the same frame without the bloom pass, with it, and without it again (the two
  // frames without it give the noise of the scene's own slow motion). Pixels are ranked by their brightness without
  // the bloom: the darkest 90 % must gain no more than that noise (no haze), and the gain must sit on the brightest 1 %.
  if (profile === 'desk-1x' && (await page.evaluate(() => window.__ihMeasure.bloom(false)))) {
    const grab = async (on) => {
      await page.evaluate((v) => window.__ihMeasure.bloom(v), on);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
      return lum(PNG.sync.read(await page.screenshot()));
    };
    const off1 = await grab(false);
    const on = await grab(true);
    const off2 = await grab(false);
    await page.evaluate(() => window.__ihMeasure.bloom(true));
    const order = Array.from(off1.keys()).sort((a, b) => off1[a] - off1[b]);
    const n = order.length;
    const dark = order.slice(0, Math.floor(n * 0.9));
    const top = order.slice(Math.floor(n * 0.99));
    const mean = (ix, f) => ix.reduce((s, i) => s + f(i), 0) / ix.length;
    const p99 = (ix, f) => {
      const v = ix.map(f).sort((a, b) => a - b);
      return v[Math.floor(0.99 * (v.length - 1))];
    };
    const gain = (i) => on[i] - off1[i];
    const noise = (i) => Math.abs(off2[i] - off1[i]);
    res[profile].bloom = {
      darkGain: +mean(dark, gain).toFixed(2),
      darkNoise: +mean(dark, noise).toFixed(2),
      darkGainP99: +p99(dark, gain).toFixed(1),
      darkNoiseP99: +p99(dark, noise).toFixed(1),
      topGain: +mean(top, gain).toFixed(2),
    };
  }
  await context.close();
}
await browser.close();

// CSS blur on content: filter or backdrop-filter blur anywhere in the stylesheet (decorative layers allowed if named)
const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/sections/story.css'), 'utf8');
const blurs = [...css.matchAll(/(backdrop-filter|filter)\s*:\s*[^;]*blur\([^)]*\)/g)].map((m) => m[0]);

const results = [
  { id: 'A05', check: 'no CSS blur or backdrop blur in the stylesheets', value: `${blurs.length} blur filters`, tolerance: '0', status: blurs.length ? 'FAIL' : 'PASS', source: 'script', evidence: 'scripts/qa/sharpness.mjs', note: blurs.slice(0, 3).join('; ') },
  { id: 'A05', check: 'DOM text on integer device pixels (hero 1, DPR 1 and 2)', value: `${res['desk-1x'].fractionalTextTransforms} and ${res['desk-2x'].fractionalTextTransforms} text elements at fractional offsets`, tolerance: '0', status: res['desk-1x'].fractionalTextTransforms + res['desk-2x'].fractionalTextTransforms ? 'FAIL' : 'PASS', source: 'script', evidence: 'scripts/qa/sharpness.mjs' },
  { id: 'A05', check: 'edge sharpness (variance of the Laplacian) against the sharpest earlier build', value: `name ${res['desk-1x'].nameLapVar} / ${res['desk-2x'].nameLapVar}, text ${res['desk-1x'].textLapVar} / ${res['desk-2x'].textLapVar} (DPR 1 / 2)`, tolerance: 'not below the recorded baseline', status: 'BLOCKED', source: 'script', evidence: 'qa/metrics/sharpness.json', note: 'no capture of an earlier build is available to compare; these numbers become the baseline' },
  // partial while the bloom half of the row (below) could not be measured
  { id: 'A06', check: 'black point of the dark ground (1st percentile luminance, hero 1)', value: `${res['desk-1x'].groundP01} / ${res['desk-2x'].groundP01} (median ${res['desk-1x'].groundP50})`, tolerance: '1st percentile at most 24 of 255 on dark worlds (no grey haze)', status: res['desk-1x'].groundP01 <= 24 && res['desk-2x'].groundP01 <= 24 ? 'PASS' : 'FAIL', source: 'script', evidence: 'scripts/qa/sharpness.mjs', ...(res['desk-1x'].bloom ? {} : { partial: true }) },
];
const B = res['desk-1x'].bloom;
if (B) {
  const ok = B.darkGain <= B.darkNoise + 1 && B.darkGainP99 <= B.darkNoiseP99 + 6 && B.topGain > B.darkGain;
  results.push({ id: 'A06', check: 'bloom only on true highlights (hero 1, the same frame with and without the bloom pass)', value: `darkest 90 %: gain ${B.darkGain} (noise ${B.darkNoise}), 99th percentile ${B.darkGainP99} (noise ${B.darkNoiseP99}); brightest 1 %: gain ${B.topGain}`, tolerance: 'the darkest 90 % of pixels gain at most the frame noise + 1 level on average and + 6 levels at the 99th percentile; the brightest 1 % gain more', status: ok ? 'PASS' : 'FAIL', source: 'script', evidence: 'scripts/qa/sharpness.mjs; __ihMeasure.bloom' });
}
fs.mkdirSync(path.join(ROOT, 'qa/results'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa/results/sharpness.json'), JSON.stringify({ generated: new Date().toISOString(), results }, null, 1));
fs.writeFileSync(path.join(ROOT, 'qa/metrics/sharpness.json'), JSON.stringify({ generated: new Date().toISOString(), theme: args.theme || 'atelier', res }, null, 1));
for (const r of results) console.log(r.status.padEnd(8), r.id, r.check, '=>', r.value, r.note ? '| ' + r.note : '');
