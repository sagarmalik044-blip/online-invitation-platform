// Captures the moments the 3D wordmark decides (QA-42: "no visual change" before/after): the opening held at four
// points of its beat, then hero one, the flight to the story, the story and the occasions at fixed scroll positions.
// Every moment is a pure function of time or scroll progress, so two builds on the same machine produce the same
// frame.   node scripts/qa/diag/shots-wordmark.mjs <url> <outDir> [profile=desk-1x]
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5180/', out = '', profile = 'desk-1x', only = ''] = process.argv.slice(2);
if (!out) throw new Error('usage: shots-wordmark.mjs <url> <outDir> [profile] [only=name,name]');
fs.mkdirSync(out, { recursive: true });
const wanted = only ? new Set(only.split(',')) : null;
const take = (n) => !wanted || wanted.has(n.replace(/\.png$/, ''));
const browser = await launch();

async function fresh(query, name, act) {
  if (!take(name)) return;
  const { page, context } = await newPage(browser, profile);
  // freeze the ambient clock (dust, glints, the hero bob): the only motion left is the beat's own t / the scroll
  await context.addInitScript({ content: `try { sessionStorage.setItem('ih.motionPaused', '1'); } catch (e) {}` });
  const sep = url.includes('?') ? '&' : '?';
  await page.goto(url + (query ? sep + query.slice(1) : ''), { waitUntil: 'commit', timeout: 90000 });
  await page.waitForFunction(() => !!window.__ihMeasure, null, { timeout: 60000 });
  if (act) await act(page);
  // the counter (bottom left) reads the loading time, which differs between runs by design: it is not part of the
  // 3D wordmark being compared
  const vp = page.viewportSize();
  const clip = { x: 0, y: 0, width: vp.width, height: Math.max(1, vp.height - 170) };
  fs.writeFileSync(path.join(out, name), await page.screenshot({ clip }));
  await context.close();
}

const at = () => async (page) => {
  // ?freeze holds the beat at t: the base pose never advances past it, so the frame is the same on every run; the
  // wait lets the photographed studio (HDRI) arrive, so both builds reflect the same light
  await page.waitForFunction(() => window.__ihMeasure.opening().phase !== 'loading', null, { timeout: 60000 });
  await sleep(3200);
};
await fresh('?freeze=0.5', 'opening-0.5.png', at(0.5));
await fresh('?freeze=1.4', 'opening-1.4.png', at(1.4));
await fresh('?freeze=2.1', 'opening-2.1.png', at(2.1));
await fresh('?freeze=2.7', 'opening-2.7.png', at(2.7));

const scrollTo = async (page, fn, arg) => {
  await page.evaluate(([f, a]) => window.__ihMeasure[f](a), [fn, arg]);
  await sleep(1400);
};
await fresh('', 'hero-1.png', async (page) => {
  await page.waitForFunction(() => window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
  await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hold(0, 0.35)));
  await sleep(1600);
});
await fresh('', 'flight-1-2.png', async (page) => {
  await page.waitForFunction(() => window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
  const seg = await page.evaluate(() => window.__ihMeasure.segs().find((s) => s.kind === 'flight' && s.hero === 0));
  await page.evaluate((y) => window.__ihMeasure.goto(y), seg.a + (seg.b - seg.a) * 0.5);
  await sleep(1400);
});
await fresh('', 'story-0.5.png', async (page) => {
  await page.waitForFunction(() => window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1000);
  await page.evaluate(() => window.__ihMeasure.story(0.5));
  await sleep(1600);
});
await fresh('', 'occasions-0.4.png', async (page) => {
  await page.waitForFunction(() => window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1000);
  const i = await page.evaluate(() => window.__ihMeasure.journey().heroes.indexOf('occasions'));
  // hold() returns the scroll offset; goto() moves there
  await page.evaluate((k) => window.__ihMeasure.goto(window.__ihMeasure.hold(k, 0.4)), i);
  await sleep(1600);
});
await browser.close();
console.log(`wrote ${fs.readdirSync(out).length} captures to ${out}`);
