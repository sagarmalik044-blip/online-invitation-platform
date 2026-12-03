// Keep scrolling (B11) under a long, fast wheel spin at the end of Home: how many pages does one spin pass through?
// Logs every path change with its time. Two inputs: a free-spinning wheel (120 x 600 px, 4 ms apart) and a fast
// human spin (80 x 100 px, 16 ms apart, then 40 more after a 300 ms pause).
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, openAndWait, log } from './lib.mjs';

const dir = capDir('worst');
const LOG = path.join(dir, 'chain.jsonl');
const browser = await launch();
for (const [name, n, delta, gap, extra] of [['free spin', 120, 600, 4, 0], ['fast human spin', 80, 100, 16, 40]]) {
  const { page, context } = await newPage(browser, 'desk-1x');
  await openAndWait(page, `${BASE}/`);
  await sleep(1000);
  await page.mouse.move(640, 420);
  await page.evaluate(() => window.__ihMeasure.goto(document.documentElement.scrollHeight));
  await sleep(1500);
  await page.evaluate(() => {
    window.__paths = [[0, location.pathname, Math.round(scrollY)]];
    const t0 = performance.now();
    const f = () => { const p = location.pathname; if (p !== window.__paths[window.__paths.length - 1][1]) window.__paths.push([Math.round(performance.now() - t0), p, Math.round(scrollY)]); if (performance.now() - t0 < 15000) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, delta); await sleep(gap); }
  if (extra) { await sleep(300); for (let i = 0; i < extra; i++) { await page.mouse.wheel(0, delta); await sleep(gap); } }
  await sleep(9000);
  const paths = await page.evaluate(() => window.__paths);
  await page.screenshot({ path: path.join(dir, `chain-${name.replace(/ /g, '-')}.png`) });
  log(LOG, { input: name, events: n + extra, delta, gapMs: gap, pathChanges: paths });
  await context.close();
}
await browser.close();
