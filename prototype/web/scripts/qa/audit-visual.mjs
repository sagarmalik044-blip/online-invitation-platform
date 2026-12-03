// Re-check of the audit's A2-02, A2-04, A2-05, A2-09, A2-18, A2-19, A2-20 on the fixed build (port 5174).
//   node audit-visual.mjs <outDir>   (from prototype/web)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, newPage, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const ready = async (page, url) => {
  await page.goto(`http://localhost:5174${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1500);
};
const R = [];
const note = (k, v) => { R.push([k, v]); console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };

// A2-02: hero one's name inside its frame (capture the frame; the canvas is clipped to it)
for (const [w, h, mob] of [[768, 1024, true], [320, 568, true], [375, 667, true], [1280, 800, false]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob, locale: 'en-GB' });
  const page = await context.newPage();
  await ready(page, '/');
  const fr = await page.evaluate(() => { const r = document.querySelector('.hero-frame').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: path.join(out, `a202-${w}x${h}.png`), clip: { x: Math.max(0, fr.x - 4), y: Math.max(0, fr.y - 4), width: Math.min(w, fr.w + 8), height: Math.min(h - fr.y, fr.h + 8) } });
  note(`A2-02 frame ${w}x${h}`, `${Math.round(fr.w)}x${Math.round(fr.h)} at ${Math.round(fr.x)},${Math.round(fr.y)}`);
  await context.close();
}

// A2-04 how rail, A2-18 gallery hearts, A2-19 phone links (desktop, English)
{
  const { context, page } = await newPage(browser, 'desk-1x');
  await ready(page, '/');
  const go = async (id, dy = 0) => { await page.evaluate(([i, d]) => window.__ihMeasure.goto(document.getElementById(i).getBoundingClientRect().top + scrollY + d), [id, dy]); await sleep(1600); };
  await go('how', 600);
  const steps = await page.$$eval('.how-num', (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width)]; }));
  const st = steps.find((s) => s[1] > 60 && s[1] < 700) ?? steps[0];
  await page.screenshot({ path: path.join(out, 'a204-how.png'), clip: { x: Math.max(0, st[0] - 20), y: Math.max(0, steps[0][1] - 20), width: 360, height: Math.min(780 - Math.max(0, steps[0][1] - 20), 420) } });
  await go('gallery', 300);
  note('A2-18 gallery like counts shown', await page.$$eval('.gl-likes', (l) => l.map((e) => e.textContent.replace(/\s+/g, ' ').trim())));
  await go('personalise', 200);
  note('A2-19 phone links', await page.$$eval('.pv-screen .ps-bar-url', (l) => l.map((e) => e.textContent)));
  await page.screenshot({ path: path.join(out, 'a219-personalise.png') });
  await context.close();
}

// A2-05 Hindi roll labels (header pills, hero call to action), A2-20 look name in the Hindi menu
{
  const { context, page } = await newPage(browser, 'desk-2x');
  await ready(page, '/hi/');
  await page.screenshot({ path: path.join(out, 'a205-hi-header.png'), clip: { x: 700, y: 0, width: 740, height: 90 } });
  const cta = await page.evaluate(() => { const r = document.querySelector('.jr-copy[data-hero="0"] .pill').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.screenshot({ path: path.join(out, 'a205-hi-cta.png'), clip: { x: cta.x - 10, y: cta.y - 10, width: cta.w + 20, height: cta.h + 20 } });
  await page.click('.menu-btn');
  await sleep(1200);
  note('A2-20 Hindi look name', await page.$eval('.menu-theme-name', (e) => e.textContent));
  await page.screenshot({ path: path.join(out, 'a205-hi-menu-open.png'), clip: { x: 900, y: 0, width: 540, height: 120 } });
  await context.close();
}

// A2-09 touch targets on a phone
{
  const { context, page } = await newPage(browser, 'touch');
  await ready(page, '/');
  await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hold(3, 0.5)));
  await sleep(1500);
  const occ = await page.$$eval('.occ-link', (l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
  await page.evaluate(() => window.__ihMeasure.goto(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY));
  await sleep(1200);
  const ft = await page.$$eval('.site-footer .u-link', (l) => l.map((e) => `${e.textContent.trim().slice(0, 14)} ${Math.round(e.getBoundingClientRect().height)}`));
  const small = await page.evaluate(() => [...document.querySelectorAll('main a, main button, main input, main select, main label')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[aria-hidden="true"], .sr-only, .mk-sheet') && (r.height < 44 && r.width < 44 || r.height < 24); }).slice(0, 12).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  note('A2-09 occasion link heights', occ);
  note('A2-09 footer link heights', ft);
  note('A2-09 other small targets (both sides under 44 or height under 24)', small);
  await context.close();
}
fs.writeFileSync(path.join(out, 'audit-visual.json'), JSON.stringify(R, null, 1));
await browser.close();
