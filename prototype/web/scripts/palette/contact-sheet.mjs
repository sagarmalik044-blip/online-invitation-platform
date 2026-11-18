// Contact sheet of the live themes (MASTER_PROMPT section 5.3): for every theme in themes.json `order`,
// captures the opening, each hero, the intro, the featured list with a hover, the footer, the open menu, the
// templates and about pages and the phone view, and joins them into one sheet per theme (cells in that order, left
// to right, top to bottom).
//   node scripts/palette/contact-sheet.mjs --out <dir> [--url http://localhost:5174/]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { launch, newPage, outDir, parseArgs, sleep } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = parseArgs();
const base = (args.url || 'http://localhost:5174/').replace(/\/$/, '/');
const dir = path.join(outDir(args), 'contact');
fs.mkdirSync(dir, { recursive: true });
const themes = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/config/themes.json'), 'utf8')).order;
const only = args.themes ? args.themes.split(',') : themes;

const CELL_W = 480, CELL_H = 300, COLS = 4;
function down(png, w, h) {
  const out = new PNG({ width: w, height: h });
  const sx = png.width / w, sy = png.height / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx)), y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) { const i = (yy * png.width + xx) * 4; r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++; }
    const o = (y * w + x) * 4;
    out.data[o] = r / n; out.data[o + 1] = g / n; out.data[o + 2] = b / n; out.data[o + 3] = 255;
  }
  return out;
}
function sheet(cells) {
  const rows = Math.ceil(cells.length / COLS), gap = 8;
  const W = COLS * CELL_W + (COLS + 1) * gap, H = rows * CELL_H + (rows + 1) * gap;
  const out = new PNG({ width: W, height: H });
  out.data.fill(40);
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  cells.forEach((c, k) => {
    const ox = gap + (k % COLS) * (CELL_W + gap), oy = gap + Math.floor(k / COLS) * (CELL_H + gap);
    const img = c.width === CELL_W && c.height === CELL_H ? c : down(c, CELL_W, CELL_H);
    for (let y = 0; y < CELL_H; y++) img.data.copy(out.data, ((oy + y) * W + ox) * 4, y * CELL_W * 4, (y + 1) * CELL_W * 4);
  });
  return out;
}

const browser = await launch();
const index = [];
for (const theme of only) {
  const cells = [], names = [];
  const shot = async (page, name) => { cells.push(PNG.sync.read(await page.screenshot())); names.push(name); };
  // opening, held at 2.4 s
  {
    const { page, context } = await newPage(browser, 'desk-1x');
    await page.goto(`${base}?theme=${theme}&freeze=2.4`, { waitUntil: 'commit' });
    await sleep(6500);
    await shot(page, 'opening at 2.4 s');
    await context.close();
  }
  const { page, context } = await newPage(browser, 'desk-1x');
  await page.goto(`${base}?theme=${theme}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 60000 });
  await sleep(1500);
  await page.mouse.move(900, 420);
  const heroes = await page.evaluate(() => window.__ihMeasure.journey().heroes);
  const at = async (y) => { await page.evaluate((v) => window.__ihMeasure.goto(v), y); await sleep(1400); };
  for (const [i, id] of heroes.entries()) {
    const us = id === 'invite' ? [0.3, 0.62] : id === 'occasions' ? [null] : [0.55];
    for (const u of us) {
      if (u === null) {
        for (const k of [0, 3]) { await page.evaluate(([h, kk]) => window.__ihMeasure.goto(window.__ihMeasure.hero(h, kk)), [i, k]); await sleep(1600); await shot(page, `hero ${i + 1} ${id}, occasion ${k}`); }
      } else { await at(await page.evaluate(([h, uu]) => window.__ihMeasure.hold(h, uu), [i, u])); await shot(page, `hero ${i + 1} ${id} at ${u}`); }
    }
  }
  for (const [sel, name, hover] of [['#approach', 'intro', null], ['#featured', 'featured with a hover', '.feat-row']]) {
    const y = await page.evaluate((s) => { const el = document.querySelector(s); return el ? el.getBoundingClientRect().top + scrollY - 40 : null; }, sel);
    if (y == null) continue;
    await at(y + (hover ? 120 : 0));
    if (hover) { const b = await page.locator(hover).first().boundingBox(); if (b) { await page.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2); await sleep(900); } }
    await shot(page, name);
  }
  await page.mouse.move(900, 420);
  // the footer with its top at the top of the view: the whole footer, before the keep-scrolling band's wipe begins
  const fy = await page.evaluate(() => { const f = document.querySelector('.site-footer'); return f ? f.getBoundingClientRect().top + scrollY : document.scrollingElement.scrollHeight - innerHeight * 1.6; });
  await at(fy);
  await shot(page, 'footer');
  // a short scroll up brings the tucked header back, so the menu button is on screen to be clicked
  await at(fy - 160);
  const mb = await page.locator('.menu-btn').first().boundingBox();
  if (mb && mb.y >= 0) { await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await sleep(1400); await shot(page, 'menu open'); }
  else console.warn(`${theme}: the menu button is off screen; no menu cell`);
  await context.close();
  // the two pages on their own surfaces (L-34a)
  for (const [route, name] of [['templates', 'templates page'], ['about', 'about page']]) {
    const { page: pp, context: pc } = await newPage(browser, 'desk-1x');
    await pp.goto(`${base}${route}?theme=${theme}`, { waitUntil: 'commit' });
    // a direct load plays the loader first; the page's words rise in after the reveal
    await pp.waitForFunction(() => document.documentElement.classList.contains('is-revealed'), null, { timeout: 60000 });
    await sleep(2600);
    await shot(pp, name);
    await pc.close();
  }
  // phone view
  {
    const { page: p2, context: c2 } = await newPage(browser, 'touch');
    await p2.goto(`${base}?theme=${theme}`, { waitUntil: 'commit' });
    await p2.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 60000 });
    await sleep(1500);
    const img = PNG.sync.read(await p2.screenshot());
    // phone capture into a 480 x 300 cell: scale to height, centre on the theme's dark ground
    const h = CELL_H, w = Math.round((img.width / img.height) * h);
    const small = down(img, w, h);
    const cell = new PNG({ width: CELL_W, height: CELL_H });
    cell.data.fill(20);
    for (let i = 3; i < cell.data.length; i += 4) cell.data[i] = 255;
    const ox = Math.round((CELL_W - w) / 2);
    for (let y = 0; y < h; y++) small.data.copy(cell.data, (y * CELL_W + ox) * 4, y * w * 4, (y + 1) * w * 4);
    cells.push(cell); names.push('phone 375 x 812');
    await c2.close();
  }
  const file = path.join(dir, `contact-${theme}.png`);
  fs.writeFileSync(file, PNG.sync.write(sheet(cells)));
  index.push({ theme, file, cells: names });
  console.log(`${theme}: ${names.length} cells -> ${file}`);
}
await browser.close();
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1));
console.log('cells (left to right, top to bottom):', index[0]?.cells.join(' | '));
