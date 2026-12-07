// Why does 3d-low at 6x CPU never reach 2d? The throttle test's sequence (throttled before navigation, opening,
// 1.5 s, one scroll to the footer at 1500 px/s), with every governor and tier console line timed, plus the canvas
// mode and the stage's activity every second.
//   node scripts/qa/diag/gov-6x.mjs [profile=desk-1x] [rate=6]  (cwd: prototype/web, preview on 5174)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const lib = await import(pathToFileURL(path.resolve('scripts/qa/break/lib.mjs')).href);
const { launch, newPage, sleep, BASE, openAndWait, tierOf } = lib;
const [profile = 'desk-1x', rate = '6'] = process.argv.slice(2);
const browser = await launch();
const { page, context, cdp } = await newPage(browser, profile);
const T0 = Date.now();
const at = () => ((Date.now() - T0) / 1000).toFixed(1) + 's';
page.on('console', (m) => { const t = m.text(); if (/\[governor\]|\[tier\]/.test(t)) console.log(at(), t); });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(rate) });
const open = await openAndWait(page, `${BASE}/?tier=3d-low&debug`, 240000);
console.log(at(), 'opening', open.ok, open.ms);
await sleep(1500);
const to = await page.evaluate(() => Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY));
const watch = setInterval(async () => {
  const m = await page.evaluate(() => ({ y: Math.round(scrollY), mode: document.querySelector('canvas')?.dataset.mode, tier: document.documentElement.dataset.tier, hud: (document.querySelector('.debug-hud')?.textContent || '').match(/p90[^n]*n \d+/)?.[0] })).catch(() => null);
  if (m) console.log(at(), JSON.stringify(m));
}, 1000);
const r = await page.evaluate((y) => window.__ihMeasure.scroll(0, y, 1500), to);
clearInterval(watch);
console.log(at(), 'scroll', r.p50, r.p90, 'tier', (await tierOf(page)).cls);
await sleep(8000);
console.log(at(), 'after 8 s idle at the footer, tier', (await tierOf(page)).cls);
await context.close();
await browser.close();
