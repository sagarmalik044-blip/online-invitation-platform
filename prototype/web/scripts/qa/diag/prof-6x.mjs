// Where does the main thread go on 3d-low at 6x CPU in the DOM sections (canvas inactive)? A sampling CPU profile of
// one scroll from y0 to y1 at 1500 px/s, self time summed by function and script, against the same on ?tier=2d.
//   node scripts/qa/diag/prof-6x.mjs [tier=3d-low] [y0=8000] [y1=20000]  (cwd: prototype/web, preview on 5174)
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const lib = await import(pathToFileURL(path.resolve('scripts/qa/break/lib.mjs')).href);
const { launch, newPage, sleep, BASE, openAndWait } = lib;
const [tier = '3d-low', y0 = '8000', y1 = '20000'] = process.argv.slice(2);
const browser = await launch();
const { page, context, cdp } = await newPage(browser, 'desk-1x');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
const open = await openAndWait(page, `${BASE}/?tier=${tier}`, 240000);
await sleep(1500);
await page.evaluate((y) => window.__ihMeasure.scroll(0, y, 3000), Number(y0));
await sleep(2000);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
const r = await page.evaluate(([a, b]) => window.__ihMeasure.scroll(a, b, 1500), [Number(y0), Number(y1)]);
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
const dt = profile.timeDeltas;
for (let i = 0; i < profile.samples.length; i++) {
  const n = byId.get(profile.samples[i]);
  const cf = n.callFrame;
  const key = `${cf.functionName || '(anon)'} @ ${(cf.url || '').split('/').pop()}:${cf.lineNumber}`;
  self.set(key, (self.get(key) || 0) + (dt[i] || 0) / 1000);
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
console.log(`${tier}: opening ${open.ms} ms; scroll p50 ${r.p50} p90 ${r.p90} frames ${r.frames}; profiled ${Math.round(total)} ms`);
for (const [k, v] of top) console.log(`${v.toFixed(0).padStart(7)} ms  ${k}`);
// by script
const byUrl = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const cf = byId.get(profile.samples[i]).callFrame;
  const u = (cf.url || cf.functionName || '').split('/').pop() || '(native)';
  byUrl.set(u, (byUrl.get(u) || 0) + (dt[i] || 0) / 1000);
}
console.log('--- by script');
for (const [k, v] of [...byUrl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`${v.toFixed(0).padStart(7)} ms  ${k}`);
await context.close();
await browser.close();
