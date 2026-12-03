// Captures for judging by eye: the opening at fixed times, each journey hero at three points of its hold, desktop and
// phone. Also measures overlap of DOM copy with bright 3D pixels is NOT attempted here (judged by eye only).
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, log } from './lib.mjs';

const dir = capDir('heroes');
const LOG = path.join(dir, 'heroes.jsonl');
const browser = await launch();
for (const profile of ['desk-1x', 'touch']) {
  const { page, context } = await newPage(browser, profile);
  const t0 = Date.now();
  await page.goto(`${BASE}/`, { waitUntil: 'commit' });
  for (const t of [800, 2000, 3500, 5000, 6500, 8000]) {
    const wait = t - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    await page.screenshot({ path: path.join(dir, `${profile}-opening-${t}ms.png`) });
  }
  await page.waitForFunction(() => window.__ihMeasure?.opening().phase === 'done', null, { timeout: 90000 });
  const o = await page.evaluate(() => window.__ihMeasure.opening());
  await sleep(1500);
  await page.screenshot({ path: path.join(dir, `${profile}-opening-done.png`) });
  const heroes = await page.evaluate(() => window.__ihMeasure.journey().heroes);
  for (let i = 0; i < heroes.length; i++) for (const u of [0.1, 0.5, 0.9]) {
    await page.evaluate(([ii, uu]) => window.__ihMeasure.goto(window.__ihMeasure.hold(ii, uu)), [i, u]);
    await sleep(1800);
    await page.screenshot({ path: path.join(dir, `${profile}-hero${i + 1}-${heroes[i]}-u${u}.png`) });
  }
  log(LOG, { profile, opening: o, heroes });
  await context.close();
}
await browser.close();
