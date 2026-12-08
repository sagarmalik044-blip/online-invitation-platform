// Prints what scripts/qa/scene-check.mjs reads of the wordmark and the heroes (A07: extruded, bevelled, smooth
// normals, 13 letters; D01/D04: each hero's part bounds), against any URL, so a build served on another port can be
// compared with the baseline. Diagnostic only; the check itself is not changed.
//   node scripts/qa/diag/wordmark-meta.mjs <url> [profile=desk-1x] [scrollY=heroOne]
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5180/', profile = 'desk-1x', atArg = ''] = process.argv.slice(2);
const browser = await launch();
const { page, context } = await newPage(browser, profile);
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1200);
if (atArg) {
  await page.evaluate((y) => window.__ihMeasure.hold(0, Number(y)), atArg);
  await sleep(1200);
}
const out = await page.evaluate(() => {
  const s = window.__ihMeasure.stage();
  return { word: s?.word ?? null, dpr: s?.dpr, heroes: s?.heroes ?? null };
});
console.log(JSON.stringify(out, null, 1));
await context.close();
await browser.close();
