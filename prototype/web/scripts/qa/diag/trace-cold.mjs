// Chrome trace of a COLD load of a page (QA-42): tracing starts before the navigation, so the whole load is in one
// trace; the page also records its own frame gaps and the counter's value on every animation frame, so a stall under
// the counter can be read next to the long task that caused it. Prints, and writes to <out>/:
//   trace-<tag>.json.gz       the whole trace (attachable by path)
//   trace-<tag>-tasks.json    only the events the report names (main-thread tasks over 50 ms and their children)
//   trace-<tag>-report.txt    the printed report (frame gaps, long tasks with file and line, resource timings)
//   trace-<tag>-frames.json   the in-page frame series (t, gap, counter value, opening phase)
//   node scripts/qa/diag/trace-cold.mjs [url] [outDir] [tag] [profile]
//   (from prototype/web, preview on 5180 or 5174; one browser at a time, never during a build)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch, newPage, sleep } from '../../harness/lib/browser.mjs';

const [url = 'http://localhost:5180/', out = '', tag = 'cold', profile = 'desk-1x'] = process.argv.slice(2);
const OUT = out || path.join(process.cwd(), 'qa', 'results');
fs.mkdirSync(OUT, { recursive: true });

// In-page recorder: one rAF of its own, from document start. Reads the counter's aria-valuenow and the opening phase
// (when the app has loaded). Records [performance.now(), gap ms, counter, phase] per frame.
const INIT = `(() => {
  const S = { f: [] };
  window.__cold = S;
  let last = -1;
  const phase = () => {
    try { if (window.__ihMeasure) return window.__ihMeasure.opening().phase; } catch (e) {}
    return 'boot';
  };
  const loop = (ts) => {
    const now = performance.now();
    const el = document.querySelector('.opening');
    const c = el ? Number(el.getAttribute('aria-valuenow')) : -1;
    // the counter is visible only once the display font is in (is-fonts); a gap before that is not "under the counter"
    const vis = el && el.classList.contains('is-fonts') ? 1 : 0;
    S.f.push([now, last < 0 ? 0 : now - last, Number.isFinite(c) ? c : -1, phase(), vis]);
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
const logs = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
const cdp = await context.newCDPSession(page);
const events = [];
cdp.on('Tracing.dataCollected', (d) => {
  for (const e of d.value) events.push(e);
});
const traceDone = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: CATS, transferMode: 'ReportEvents' });
const wall = Date.now();
await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
const ready = await page.evaluate(() => {
  const o = window.__ihMeasure.opening();
  return { readyAt: o.readyAt, doneAt: o.doneAt, phase: o.phase };
});
await sleep(1500);
const res = await page.evaluate(() =>
  performance
    .getEntriesByType('resource')
    .filter((r) => r.name.endsWith('.js') || r.name.endsWith('.css'))
    .map((r) => ({ name: r.name.replace(location.origin, ''), start: Math.round(r.startTime), dur: Math.round(r.duration), bytes: r.transferSize, enc: r.encodedBodySize })),
);
const cold = await page.evaluate(() => window.__cold);
await cdp.send('Tracing.end');
await traceDone;
const wallEnd = Date.now();
await context.close();
await browser.close();

// ---- navigation start and the page's main thread from the trace
const threadName = new Map();
for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args?.name);
const nav = events.find((e) => e.name === 'navigationStart' && e.ph === 'R') || events.find((e) => e.name === 'navigationStart');
const mainKey = nav ? `${nav.pid}:${nav.tid}` : null;
const t0 = nav ? nav.ts : Math.min(...events.filter((e) => e.ts > 0).map((e) => e.ts));
const rel = (ts) => Math.round((ts - t0) / 100) / 10; // ms, one decimal

const detail = (e) => {
  const a = e.args?.data ?? e.args ?? {};
  const bits = [];
  for (const k of ['functionName', 'url', 'lineNumber', 'columnNumber', 'scriptId', 'type', 'element', 'nodeId', 'timerId', 'frame']) {
    if (a[k] !== undefined && a[k] !== '') bits.push(`${k}=${a[k]}`);
  }
  if (!bits.length) {
    const s = JSON.stringify(a);
    if (s && s !== '{}') bits.push(s.slice(0, 120));
  }
  return bits.join(' ');
};
const NOISE = /^(RunTask|ThreadControllerImpl::RunTask|MessageLoop::RunTask|TaskGraphRunner::RunTask|ProxyMain::BeginMainFrame::commit|Scheduler::BeginFrame|PipelineReporter|ThreadProxy::BeginMainFrame|BeginMainFrame)$/;

// main-thread tasks over 50 ms, and the children that make up each one
const tasks = [];
for (const e of events) {
  if (e.ph !== 'X' || !(e.dur > 50000)) continue;
  if (mainKey && `${e.pid}:${e.tid}` === mainKey && /RunTask|^ThreadControllerImpl/.test(e.name)) {
    const kids = events
      .filter((k) => k.ph === 'X' && k.pid === e.pid && k.tid === e.tid && k.ts >= e.ts && k.ts + k.dur <= e.ts + e.dur + 1 && k !== e && k.dur > 1500 && !NOISE.test(k.name))
      .sort((a, b) => b.dur - a.dur)
      .slice(0, 8)
      .map((k) => ({ name: k.name, ms: Math.round(k.dur) / 1000, at: rel(k.ts), detail: detail(k) }));
    tasks.push({ at: rel(e.ts), ms: Math.round(e.dur) / 1000, name: e.name, kids });
  }
}
tasks.sort((a, b) => b.ms - a.ms);

// every long event anywhere (GPU, raster, worker), to catch shader compiles and uploads off the main thread
const elsewhere = events
  .filter((e) => e.ph === 'X' && e.dur > 50000 && !(mainKey && `${e.pid}:${e.tid}` === mainKey))
  .map((e) => ({ name: e.name, ms: Math.round(e.dur) / 1000, at: rel(e.ts), thread: threadName.get(`${e.pid}:${e.tid}`) || `${e.pid}:${e.tid}`, detail: detail(e) }))
  .filter((r) => !NOISE.test(r.name))
  .sort((a, b) => b.ms - a.ms)
  .slice(0, 30);

// in-page frames: gaps over 100 ms and the counter value through them
const frames = cold.f ?? [];
const gaps = [];
for (let i = 1; i < frames.length; i++) {
  const [, gap, c, ph] = frames[i];
  if (gap > 60) gaps.push({ at: Math.round(frames[i - 1][0]), gap: Math.round(gap), before: frames[i - 1][2], after: c, phase: ph, visible: !!frames[i - 1][4] });
}
const gaps100 = gaps.filter((g) => g.gap > 100);
const vis = gaps.filter((g) => g.visible);
const vis100 = vis.filter((g) => g.gap > 100);
const sum = (a) => a.reduce((s, g) => s + g.gap, 0);
const lines = [];
lines.push(`cold load ${url} · ${profile} · trace ${tag}`);
lines.push(`wall ${wallEnd - wall} ms · navigationStart ${nav ? 'found' : 'NOT FOUND'} · frames ${frames.length}`);
lines.push(`stage ready at ${ready.readyAt} ms, opening done at ${ready.doneAt} ms (page clock)`);
lines.push('');
lines.push(`frame gaps > 60 ms (${gaps.length}; > 100 ms: ${gaps100.length}):`);
for (const g of gaps) lines.push(`  ${String(g.at).padStart(6)} ms  gap ${String(g.gap).padStart(5)} ms  counter ${g.before} -> ${g.after}  phase ${g.phase}${g.visible ? '  [counter visible]' : ''}`);
lines.push(`while the counter was visible: ${vis.length} gaps > 60 ms (${vis100.length} over 100 ms), ${sum(vis)} ms total, longest ${vis.reduce((m, g) => Math.max(m, g.gap), 0)} ms`);
lines.push('');
lines.push(`main-thread tasks over 50 ms (${tasks.length}):`);
for (const t of tasks) {
  lines.push(`  ${String(Math.round(t.at)).padStart(6)} ms  ${String(t.ms).padStart(8)} ms  ${t.name}`);
  for (const k of t.kids) lines.push(`      ${String(k.ms).padStart(8)} ms  ${k.name}  ${k.detail}`);
}
lines.push('');
lines.push('long events off the page main thread (over 50 ms):');
for (const r of elsewhere) lines.push(`  ${String(Math.round(r.at)).padStart(6)} ms  ${String(r.ms).padStart(8)} ms  ${r.thread}  ${r.name}  ${r.detail}`);
lines.push('');
lines.push('resources (js/css, start ms, duration ms, transfer bytes):');
for (const r of res.sort((a, b) => a.start - b.start)) lines.push(`  ${String(r.start).padStart(6)} ms  ${String(r.dur).padStart(5)} ms  ${String(r.bytes).padStart(8)} B  ${r.name}`);
lines.push('');
lines.push(`console errors/warnings (${logs.length}):`);
for (const l of logs.slice(0, 20)) lines.push(`  ${l}`);
const report = lines.join('\n');
console.log(report);

fs.writeFileSync(path.join(OUT, `trace-${tag}-report.txt`), report);
fs.writeFileSync(path.join(OUT, `trace-${tag}-frames.json`), JSON.stringify(frames));
fs.writeFileSync(path.join(OUT, `trace-${tag}-tasks.json`), JSON.stringify({ url, profile, ready, navAt: t0, tasks, elsewhere }, null, 1));
fs.writeFileSync(path.join(OUT, `trace-${tag}.json.gz`), zlib.gzipSync(JSON.stringify(events)));
console.log(`\nwrote ${path.join(OUT, `trace-${tag}.json.gz`)} (${(fs.statSync(path.join(OUT, `trace-${tag}.json.gz`)).size / 1e6).toFixed(1)} MB gz)`);
