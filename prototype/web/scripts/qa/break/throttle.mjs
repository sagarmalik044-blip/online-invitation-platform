// C05 / weak device: CPU throttling (CDP Emulation.setCPUThrottlingRate) on ?tier=3d-low and ?tier=2d, desktop and
// touch. Throttling starts before navigation, so the opening runs throttled too. Then one scripted scroll through the
// whole Home (top to the footer) at 1500 px/s with the app's own frame sampler, and a capture at the end.
//   node throttle.mjs [rates=4,6] [tiers=3d-low,2d] [profiles=desk-1x,touch]
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, tierOf, log } from './lib.mjs';

const [rates = '4,6', tiers = '3d-low,2d', profiles = 'desk-1x,touch'] = process.argv.slice(2);
const dir = capDir('throttle');
const LOG = path.join(dir, 'throttle.jsonl');
const browser = await launch();
for (const profile of profiles.split(',')) for (const tier of tiers.split(',')) for (const rate of rates.split(',').map(Number)) {
  const { page, context, cdp } = await newPage(browser, profile);
  const errors = watchErrors(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const open = await openAndWait(page, `${BASE}/?tier=${tier}`, 240000);
  const t0 = await tierOf(page);
  const row = { profile, tier, rate, openingDone: open.ok, openingMs: open.ms, openingPhase: open.phase, tierAfterOpening: t0.cls };
  if (open.ok) {
    await sleep(1500);
    const span = await page.evaluate(() => ({ to: Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY), H: document.documentElement.scrollHeight }));
    const t1 = Date.now();
    const r = await page.evaluate((to) => window.__ihMeasure.scroll(0, to, 1500), span.to).catch((e) => ({ error: String(e) }));
    row.scroll = { from: 0, to: span.to, wallMs: Date.now() - t1, frames: r.frames, seconds: r.seconds, p50: r.p50, p90: r.p90, p99: r.p99, max: r.max, overBudgetPct: r.overBudgetPct, longestDropRun: r.longestDropRun, error: r.error };
    row.tierAfterScroll = (await tierOf(page)).cls;
    row.atEnd = await page.evaluate(() => ({ y: Math.round(scrollY), path: location.pathname, cover: !!document.querySelector('.route-cover.is-on, .rt-cover.is-on') }));
    await sleep(800);
    await page.screenshot({ path: path.join(dir, `${profile}-${tier}-x${rate}-end.png`) });
    // back to the journey's second hero: does a throttled page still draw it (not blank)?
    await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hero(1)));
    await sleep(2500);
    await page.screenshot({ path: path.join(dir, `${profile}-${tier}-x${rate}-hero2.png`) });
  } else {
    await page.screenshot({ path: path.join(dir, `${profile}-${tier}-x${rate}-stuck.png`) });
  }
  row.errors = errors.slice(0, 6);
  log(LOG, row);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
  await context.close();
}
await browser.close();
