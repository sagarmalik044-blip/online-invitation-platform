// Same measurement as scripts/qa/home-frames.mjs (a scripted scroll at 1500 px/s from the featured section to the
// footer with the app's own frame sampler, first and second pass), but against any URL: the check there is pinned to
// port 5174 and this card runs its build on another port. Diagnostic only; the check itself is not changed.
//   node scripts/qa/diag/frames-url.mjs <url> [profile=desk-1x] [query]
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5180/', profile = 'desk-1x', query = ''] = process.argv.slice(2);
const browser = await launch();
const { page, context } = await newPage(browser, profile);
await page.goto(query ? `${url}${query}` : url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1500);
const span = await page.evaluate(() => {
  const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
  return { from: Math.round(top('#featured')), to: Math.round(top('.site-footer')) };
});
for (const pass of ['first', 'second']) {
  const r = await page.evaluate(({ from, to }) => window.__ihMeasure.scroll(from, to, 1500), span);
  console.log(pass, JSON.stringify({ frames: r.frames, p50: r.p50, p90: r.p90, p99: r.p99, max: r.max, overBudgetPct: r.overBudgetPct, longestDropRun: r.longestDropRun }));
  await sleep(800);
}
await context.close();
await browser.close();
