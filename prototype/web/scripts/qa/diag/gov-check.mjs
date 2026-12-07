// Does the governor stay quiet on an unthrottled machine now that it also samples the thread-only frames?
// Loads Home on desk-1x and touch at the detected tier, scrolls to the footer at 1500 px/s, waits 12 s in the
// sections, scrolls back up and down once more, and prints every governor and tier console line and the final tier.
//   node scripts/qa/diag/gov-check.mjs  (cwd: prototype/web, preview on 5174)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const lib = await import(pathToFileURL(path.resolve('scripts/qa/break/lib.mjs')).href);
const { launch, newPage, sleep, BASE, openAndWait, tierOf } = lib;
const browser = await launch();
for (const profile of ['desk-1x', 'touch']) {
  const { page, context } = await newPage(browser, profile);
  const lines = [];
  page.on('console', (m) => { const t = m.text(); if (/\[governor\]|\[tier\]/.test(t)) lines.push(`${Math.round(performance.now() / 1000)}s ${t}`); });
  const open = await openAndWait(page, `${BASE}/`, 120000);
  const t0 = await tierOf(page);
  await sleep(1500);
  const to = await page.evaluate(() => Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY));
  const r1 = await page.evaluate((y) => window.__ihMeasure.scroll(0, y, 1500), to);
  await sleep(12000);
  const r2 = await page.evaluate((y) => window.__ihMeasure.scroll(y, 0, 1500), to);
  await sleep(3000);
  const r3 = await page.evaluate((y) => window.__ihMeasure.scroll(0, y, 1500), to);
  const t1 = await tierOf(page);
  console.log(JSON.stringify({ profile, opening: open.ok, tierBefore: t0.cls, tierAfter: t1.cls, p90: [r1.p90, r2.p90, r3.p90], governor: lines }));
  await context.close();
}
await browser.close();
