// Chrome trace of the scroll that shows A2-12's long frame: the same worst-case page-change sequence as
// routes-frames.mjs / scripts/qa/break/worst.mjs on a cold load, then the app's own scroll sampler (0 -> footer at
// 3000 px/s) with tracing on from before the navigation, so the trace names the long task and its file:line.
// Diagnostic only. Writes <out>/trace-<tag>.json.gz (analyse with analyze-trace.mjs), trace-<tag>-frames.json
// ([now, gap, y] per animation frame) and trace-<tag>-report.txt.
//   node scripts/qa/diag/trace-routes.mjs [url] [outDir] [tag] [profile] [routes|plain] [speed]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5186/', out = '', tag = 'routes', profile = 'touch', mode = 'routes', speedArg = '3000'] = process.argv.slice(2);
const OUT = out || path.join(process.cwd(), 'qa', 'results');
fs.mkdirSync(OUT, { recursive: true });
const speed = Number(speedArg);

// In-page frame recorder from document start: [performance.now(), gap ms, scrollY].
const INIT = `(() => {
  const S = { f: [] };
  window.__frames = S;
  let last = -1;
  const loop = (ts) => {
    const now = performance.now();
    S.f.push([Math.round(now * 10) / 10, last < 0 ? 0 : Math.round((now - last) * 10) / 10, Math.round(scrollY)]);
    last = now;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();`;

const CATS =
  'devtools.timeline,disabled-by-default-devtools.timeline,cc,gpu,blink,v8.execute,toplevel,blink.user_timing,disabled-by-default-v8.cpu_profiler';

const browser = await launch();
const { page, context } = await newPage(browser, profile);
await context.addInitScript({ content: INIT });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
const cdp = await context.newCDPSession(page);
const events = [];
cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) events.push(e); });
const traceDone = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReportEvents' });
await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
await sleep(1500);
const tap = async (sel) => { const el = await page.$(sel); if (!el) return false; await el.tap().catch(() => {}); return true; };
const menuGo = async (route, gap) => { await tap('.menu-btn'); await sleep(gap); await tap(`#site-menu a[href$="${route}"]`); };
if (mode === 'routes') {
  for (let round = 0; round < 3; round++) {
    await menuGo('/templates', 250);
    await sleep(250);
    await tap('.hd-logo');
    await sleep(250);
    await menuGo('/about', 250);
    await sleep(250);
  }
  await sleep(4000);
  for (let i = 0; i < 4; i++) { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  for (let i = 0; i < 2; i++) { await page.goForward({ waitUntil: 'commit' }).catch(() => {}); await sleep(120); }
  await sleep(4000);
  await tap('.hd-logo');
  await sleep(4000);
}
const state = await page.evaluate(() => ({ path: location.pathname, y: Math.round(scrollY), H: document.documentElement.scrollHeight, triggers: window.__ihMeasure.triggers() }));
const to = await page.evaluate(() => Math.round(document.querySelector('.site-footer').getBoundingClientRect().top + scrollY));
const t0 = await page.evaluate(() => performance.now());
const report = await page.evaluate(([to, speed]) => window.__ihMeasure.scroll(0, to, speed), [to, speed]);
const t1 = await page.evaluate(() => performance.now());
const frames = await page.evaluate(() => window.__frames.f);
await cdp.send('Tracing.end');
await traceDone;
await context.close();
await browser.close();

const gaps = frames.filter((f, i) => i > 0 && f[1] > 50).map((f) => ({ at: Math.round(f[0]), gap: f[1], y: f[2] }));
const lines = [];
lines.push(`trace of the A2-12 scroll · ${url} · ${profile} · mode ${mode} · speed ${speed}`);
lines.push(`after the sequence: ${JSON.stringify(state)}`);
lines.push(`scroll window ${Math.round(t0)} -> ${Math.round(t1)} ms (page clock), 0 -> ${to} px`);
lines.push(`report ${JSON.stringify({ frames: report.frames, p50: report.p50, p90: report.p90, p99: report.p99, max: report.max, overBudgetPct: report.overBudgetPct, longestDropRun: report.longestDropRun })}`);
lines.push(`frame gaps > 50 ms: ${gaps.length}`);
for (const g of gaps) lines.push(`  ${String(g.at).padStart(6)} ms  gap ${String(g.gap).padStart(5)} ms  y ${g.y}`);
lines.push(`console errors: ${errors.length}`);
for (const e of errors.slice(0, 8)) lines.push(`  ${e}`);
const text = lines.join('\n');
console.log(text);
fs.writeFileSync(path.join(OUT, `trace-${tag}-report.txt`), text);
fs.writeFileSync(path.join(OUT, `trace-${tag}-frames.json`), JSON.stringify(frames));
fs.writeFileSync(path.join(OUT, `trace-${tag}.json.gz`), zlib.gzipSync(JSON.stringify(events)));
console.log(`\nwrote ${path.join(OUT, `trace-${tag}.json.gz`)} (${(fs.statSync(path.join(OUT, `trace-${tag}.json.gz`)).size / 1e6).toFixed(1)} MB gz)`);
