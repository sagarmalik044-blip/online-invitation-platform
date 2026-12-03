import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
const b = await launch();
for (const lang of ['en', 'hi']) for (const w of [320, 375, 381, 412, 480, 641, 680, 720, 760, 761, 800, 900, 1024, 1280, 1440]) {
  const context = await b.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: w < 700, hasTouch: w < 700, locale: 'en-GB' });
  const page = await context.newPage();
  await page.goto(`http://localhost:5174${lang === 'hi' ? '/hi/' : '/'}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(700);
  const r = await page.evaluate(() => {
    const L = document.querySelector('.site-header .hd-logo').getBoundingClientRect();
    const R = [...document.querySelectorAll('.site-header .hd-right > *')].map((e) => e.getBoundingClientRect()).filter((x) => x.width > 0);
    const rl = Math.min(...R.map((x) => x.left)), rr = Math.max(...R.map((x) => x.right));
    return { logoL: Math.round(L.left), logoR: Math.round(L.right), rightL: Math.round(rl), rightR: Math.round(rr), vw: innerWidth, sw: document.documentElement.scrollWidth };
  });
  const gap = r.rightL - r.logoR;
  console.log(`${lang} w${w}: logo ${r.logoL}-${r.logoR}, controls ${r.rightL}-${r.rightR} (viewport ${r.vw}, scrollWidth ${r.sw}) gap ${gap}${gap < 6 || r.logoL < 0 || r.rightR > r.vw ? '  <-- PROBLEM' : ''}`);
  if (out && w <= 412) await page.screenshot({ path: path.join(out, `hdr-${lang}-${w}.png`), clip: { x: 0, y: 0, width: w, height: 70 } });
  await context.close();
}
await b.close();
