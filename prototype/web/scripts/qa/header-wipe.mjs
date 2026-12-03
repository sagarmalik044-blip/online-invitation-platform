// Step 3, second pass: P1-04 footer, QA-35 header colour against the pixels under it, QA-32 line widths.
// node <this> <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const { PNG } = createRequire(path.join(WEB, 'package.json'))('pngjs');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const report = [];
const log = (s) => { report.push(s); console.log(s); };
const browser = await launch();

async function ready(page, url) {
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
}
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const parse = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);

// ---- QA-35: every section boundary; the ground just left of the monogram and just right of the wordmark, each
// against the wordmark's colour; a frame fails when both sides are under 3:1 (the logo sits wholly on the wrong colour)
{
  const { context, page } = await newPage(browser, 'desk-1x');
  await ready(page, 'http://localhost:5174/');
  const secs = await page.evaluate(() => [...document.querySelectorAll('main [data-surface]:not([data-surface-local])')].map((s) => ({ id: s.id || 'zone', top: s.getBoundingClientRect().top + scrollY, surf: s.dataset.surface, lead: Number(s.dataset.wipeLead ?? 0) })));
  const lg = await page.evaluate(() => { const r = document.querySelector('.site-header .hd-logo').getBoundingClientRect(); return { l: r.left, r: r.right, cy: r.top + r.height / 2 }; });
  let frames = 0, both = 0, minBest = 99, at = '';
  for (let i = 1; i < secs.length; i++) {
    const s = secs[i];
    if (secs[i - 1].surf === s.surf || s.top < 10000) continue;
    const a0 = s.top - 800 * (0.6 + s.lead), a1 = s.top - 800 * (0.1 + s.lead);
    for (let y = a0 - 40; y <= a1 + 40; y += 20) {
      await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
      await sleep(140);
      const fg = await page.evaluate(() => getComputedStyle(document.querySelector('.site-header .wordmark-text')).color);
      const buf = await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 90 } });
      const png = PNG.sync.read(buf);
      const med = (x0, x1) => { const v = []; for (let x = Math.max(0, x0); x < x1; x++) for (let yy = Math.round(lg.cy) - 6; yy <= Math.round(lg.cy) + 6; yy += 2) { const k = (yy * png.width + x) * 4; v.push([png.data[k], png.data[k + 1], png.data[k + 2]]); } v.sort((p, q) => lum(p) - lum(q)); return v[Math.floor(v.length / 2)]; };
      const cl = contrast(parse(fg), med(Math.round(lg.l) - 16, Math.round(lg.l) - 4));
      const cr = contrast(parse(fg), med(Math.round(lg.r) + 4, Math.round(lg.r) + 16));
      frames++;
      const best = Math.max(cl, cr);
      if (best < minBest) { minBest = best; at = `${s.id} y${Math.round(y)} (left ${cl.toFixed(1)}, right ${cr.toFixed(1)})`; }
      if (cl < 3 && cr < 3) { both++; fs.writeFileSync(path.join(out, `qa35-both-${s.id}-${Math.round(y)}.png`), buf); }
    }
  }
  log(`QA-35 logo against the ground on both sides: ${frames} frames across every wipe; frames with both sides under 3:1: ${both}; lowest best side ${minBest.toFixed(2)} at ${at}`);
  await context.close();
}

// ---- QA-32: the Hindi story headline's lines at 1280, 1440, 1920
for (const w of [1280, 1440, 1920]) {
  const context = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, locale: 'en-GB' });
  const page = await context.newPage();
  await ready(page, 'http://localhost:5174/hi/');
  await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hold(1, 0.15)));
  await sleep(1600);
  const m = await page.evaluate(() => {
    const t = document.querySelector('.jr-copy[data-hero="1"] .jr-title');
    const col = t.closest('.jr-par').getBoundingClientRect().width;
    const lines = [...t.querySelectorAll('.ln-i')].map((ln) => { const ws = ln.style.whiteSpace; ln.style.whiteSpace = 'nowrap'; const r = ln.getBoundingClientRect().width; ln.style.whiteSpace = ws; return Math.round(r); });
    return { col: Math.round(col), lines, fs: getComputedStyle(t).fontSize };
  });
  log(`QA-32 /hi/ ${w}: column ${m.col}, line natural widths ${m.lines.join(' / ')} at ${m.fs}`);
  await context.close();
}

fs.writeFileSync(path.join(out, 'report-c.txt'), report.join('\n'));
await browser.close();
