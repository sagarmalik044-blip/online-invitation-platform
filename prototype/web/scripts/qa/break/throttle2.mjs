// Follow-up to throttle.mjs: (a) control at rate 1 and 2 with the same method, (b) a second (warm) pass right after
// the first, to separate first-visit work from steady-state cost, (c) what the visitor sees during a throttled
// opening (captures at 5, 15, 30 s), (d) the frame cost of an idle page (no scrolling) under throttling, and
// (e) whether the governor steps the tier down while idle in the journey.
//   node throttle2.mjs <profile> <tier> <rates comma list>
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, log } from './lib.mjs';

const [profile = 'desk-1x', tier = '3d-low', rates = '1,2,4'] = process.argv.slice(2);
const dir = capDir('throttle');
const LOG = path.join(dir, 'throttle2.jsonl');
const browser = await launch();
for (const rate of rates.split(',').map(Number)) {
  const { page, context, cdp } = await newPage(browser, profile);
  const errors = watchErrors(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const t0 = Date.now();
  await page.goto(`${BASE}/?tier=${tier}`, { waitUntil: 'commit' });
  const seen = [];
  for (const t of [5000, 15000, 30000]) {
    const wait = t - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    const ph = await page.evaluate(() => (window.__ihMeasure ? window.__ihMeasure.opening().phase : 'no app yet')).catch(() => 'n/a');
    seen.push(`${t / 1000}s: ${ph}`);
    if (rate >= 4) await page.screenshot({ path: path.join(dir, `opening-${profile}-${tier}-x${rate}-${t / 1000}s.png`) });
    if (ph === 'done') break;
  }
  await page.waitForFunction(() => window.__ihMeasure?.opening().phase === 'done', null, { timeout: 240000, polling: 250 });
  const openMs = Date.now() - t0;
  await sleep(1500);
  const idle = await page.evaluate(() => window.__ihMeasure.idle(3000));
  const to = await page.evaluate(() => Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY));
  const pick = (r) => ({ frames: r.frames, p50: r.p50, p90: r.p90, p99: r.p99, max: r.max, overBudgetPct: r.overBudgetPct });
  const first = await page.evaluate((t) => window.__ihMeasure.scroll(0, t, 1500), to);
  const second = await page.evaluate((t) => window.__ihMeasure.scroll(0, t, 1500), to);
  // idle 12 s in the journey's second hero: does the governor step down?
  await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hero(1)));
  const idleJourney = await page.evaluate(() => window.__ihMeasure.idle(12000));
  const tierAfter = await page.evaluate(() => document.documentElement.dataset.tier);
  log(LOG, { profile, tier, rate, openingSeen: seen, openMs, idleTop: pick(idle), firstPass: pick(first), secondPass: pick(second), idleJourney12s: pick(idleJourney), tierAfter, errors: errors.slice(0, 4) });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await context.close();
}
await browser.close();
