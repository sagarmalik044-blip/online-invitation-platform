// P2-02 measured again: desk-2x (1440 x 900 at DPR 2), the detected tier, resting on hero one for 30 s after the
// opening; every governor and tier line with its time after the opening, and the frame sampler's p90 in 3 s slices.
//   node scripts/qa/diag/p202.mjs [runs=2]  (cwd: prototype/web, preview on 5174)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const lib = await import(pathToFileURL(path.resolve('scripts/qa/break/lib.mjs')).href);
const { launch, newPage, sleep, BASE, openAndWait, tierOf } = lib;
const runs = Number(process.argv[2] || 2);
const browser = await launch();
for (let run = 1; run <= runs; run++) {
  const { page, context } = await newPage(browser, 'desk-2x');
  let tOpen = 0;
  const lines = [];
  page.on('console', (m) => { const t = m.text(); if (/\[governor\]|\[tier\]/.test(t)) lines.push(`${((Date.now() - tOpen) / 1000).toFixed(1)}s ${t}`); });
  const open = await openAndWait(page, `${BASE}/`, 120000);
  tOpen = Date.now();
  const t0 = await tierOf(page);
  const slices = [];
  for (let i = 0; i < 10; i++) {
    const r = await page.evaluate(() => window.__ihMeasure.idle(3000)).catch(() => null);
    if (r) slices.push(r.p90); else await sleep(3000);
  }
  console.log(JSON.stringify({ run, opening: open.ms, tier: t0.cls.split(' | ')[0], p90per3s: slices, governor: lines, tierAfter: (await tierOf(page)).cls.split(' | ')[0] }));
  await context.close();
}
await browser.close();
