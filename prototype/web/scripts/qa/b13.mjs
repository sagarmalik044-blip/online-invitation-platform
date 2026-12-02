// B13 (reference match, VISUAL; motion-audit.md rows 25 and 26): objective checks, by script, that
//   1. hero one's frame and the journey's end card bend with the scroll speed and flatten again, and
//   2. the thread between the sections is drawn on along its path (not shown at once), moves with the page (its
//      z = 0 points 1:1, nearer points a little more: perspective) and retracts when the page goes back.
// The thread's pixels are found by comparing the screen with the shared canvas shown and hidden (gold-coloured
// pixels that only exist with the canvas). Writes qa/results/b13.json.
//   pnpm build && pnpm preview   (port 5174), then: node scripts/qa/b13.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const URL = 'http://localhost:5174/';
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
const results = [];
const at = () => new Date().toISOString();
const add = (check, ok, value, tolerance, note = '') =>
  results.push({ source: 'script', at: at(), id: 'B13', check, value, tolerance, status: ok ? 'PASS' : 'FAIL', evidence: 'scripts/qa/b13.mjs', note });

await page.goto(URL, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1500);
await page.mouse.move(640, 500);

// ------------------------------------------------------------------ 1. card bend with the scroll speed
await page.evaluate(() => {
  const s = (window.__b13 = { max: 0 });
  const f = () => {
    const b = Math.abs(window.__ihMeasure.journey().bend || 0);
    if (b > s.max) s.max = b;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
const burst = async () => { for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 100); await sleep(16); } };
for (const [name, where] of [['hero one\'s frame', 'top'], ['the journey\'s end card', 'end']]) {
  await page.evaluate((w) => {
    const j = window.__ihMeasure.journey();
    window.__ihMeasure.goto(w === 'top' ? 0 : j.top + j.total - j.vh * 0.2);
  }, where);
  await sleep(1500);
  await page.evaluate(() => { window.__b13.max = 0; });
  await burst();
  await sleep(300);
  const peak = await page.evaluate(() => window.__b13.max);
  await sleep(1500);
  const rest = await page.evaluate(() => Math.abs(window.__ihMeasure.journey().bend || 0));
  add(`${name} bends during a fast scroll (6 wheel steps of 100 px, 16 ms apart)`, peak >= 0.25, `peak bend ${peak.toFixed(2)}`, 'at least 0.25 of the full bend');
  add(`${name} is flat again 1.5 s after the scroll`, rest < 0.02, `bend ${rest.toFixed(3)}`, 'below 0.02');
}

// ------------------------------------------------------------------ 2. the thread between the sections
const geo = await page.evaluate(() => {
  const f = document.querySelector('#featured');
  const r = f.getBoundingClientRect();
  return { F: Math.round(r.top + scrollY), vh: innerHeight, pad: parseFloat(getComputedStyle(f).paddingTop) || 0 };
});
const goto = (y) => page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.round(y));
const shot = async () => PNG.sync.read(await page.screenshot());
const setCanvas = (v) => page.evaluate((vv) => { const c = document.querySelector('.stage-canvas'); if (c) c.style.visibility = vv; }, v);
const frames = (n) => page.evaluate((k) => new Promise((r) => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/** pixels that are gold with the canvas and not without it */
function mask(a, b) {
  const m = new Uint8Array(a.width * a.height);
  let n = 0;
  for (let i = 0, p = 0; i < m.length; i++, p += 4) {
    const r = a.data[p], g = a.data[p + 1], bl = a.data[p + 2];
    const d = Math.abs(r - b.data[p]) + Math.abs(g - b.data[p + 1]) + Math.abs(bl - b.data[p + 2]);
    if (d > 60 && r > 110 && r - bl > 55 && g > 60 && r >= g) { m[i] = 1; n++; }
  }
  return { m, n, share: n / m.length, w: a.width, h: a.height };
}
async function without() {
  await setCanvas('hidden');
  await frames(2);
  const b = await shot();
  await setCanvas('visible');
  await frames(2);
  return b;
}
const mode = () => page.evaluate(() => document.querySelector('.stage-canvas')?.dataset.mode || '');

// before the thread: nothing of it
const yBefore = geo.F - geo.vh * 0.6;
const yDrawn = geo.F - geo.vh * 0.15;
await goto(yBefore);
await sleep(1500);
// drawn on: shortly after the page brings it up, much less of it than once it is drawn
await goto(yDrawn);
await sleep(60);
const early = await shot();
await sleep(1500);
const late = await shot();
const base = await without();
const mEarly = mask(early, base);
const mLate = mask(late, base);
add('the thread shows once the journey has left (share of the screen, drawn)', mLate.share >= 0.005, `${(mLate.share * 100).toFixed(2)} %`, 'at least 0.5 %', `canvas mode ${await mode()}`);
add('the thread is drawn on along its path, not shown at once (60 ms after the page brings it up)', mEarly.n < mLate.n * 0.6, `${(mEarly.share * 100).toFixed(2)} % then ${(mLate.share * 100).toFixed(2)} %`, 'below 60 % of the drawn thread');

// moves with the page: where the whole drawn part stays on screen, 120 px of scroll moves the thread up by 120 px at
// its z = 0 points and a little more at the points nearer the viewer (perspective, as the reference's tube); the same
// amount of thread stays in view
const DY = 80;
const centroid = (k) => {
  let sy = 0;
  for (let i = 0; i < k.m.length; i++) if (k.m[i]) sy += Math.floor(i / k.w);
  return k.n ? sy / k.n : NaN;
};
// the first stretch of the thread (in the featured section's top padding, down to 0.75 of it) just fully drawn: the
// page is where the draw line (config ribbon.drawLine) has passed its lowest point
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/config/site.config.json'), 'utf8'));
const yMid = geo.F + 0.75 * geo.pad + 5 - cfg.ribbon.drawLine * geo.vh;
await goto(yMid);
await sleep(1500);
const m1 = mask(await shot(), await without());
await goto(yMid + DY);
await sleep(400);
const m2 = mask(await shot(), await without());
const shift = centroid(m1) - centroid(m2);
const ratio = shift / DY;
const keep = m1.n ? m2.n / m1.n : 0;
add(
  'the thread moves with the page (80 px of scroll, centroid of the drawn thread; nearer parts move a little more, perspective)',
  ratio >= 1 && ratio <= 1.35 && keep >= 0.85 && keep <= 1.15,
  `moved ${shift.toFixed(1)} px (${ratio.toFixed(2)} x the scroll), ${(keep * 100).toFixed(0)} % of it still in view`,
  '1.00 to 1.35 x the scroll; 85 to 115 % in view',
);

// retracts: back above its start, nothing of it after the head has gone back
await goto(yBefore);
await sleep(2500);
const back = mask(await shot(), await without());
add('the thread retracts when the page goes back above it', back.share < 0.0005, `${(back.share * 100).toFixed(3)} %, canvas mode ${await mode()}`, 'below 0.05 %');

await context.close();
await browser.close();

const out = path.join(ROOT, 'qa/results/b13.json');
fs.writeFileSync(out, JSON.stringify({ generated: at(), results }, null, 1) + '\n');
for (const r of results) console.log(`${r.status}  ${r.check}: ${r.value}`);
