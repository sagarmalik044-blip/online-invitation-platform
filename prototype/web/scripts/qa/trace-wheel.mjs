// Chrome trace of a wheel run (desk-1x), to attribute a long frame to style, layout, paint, raster or GPU work: prints
// the 40 longest trace events (name, thread, duration, time). Used for P2-01, P2-10, P2-13 and P2-20.
//   pnpm build && pnpm preview   (port 5174), then from prototype/web:
//   node scripts/qa/trace-wheel.mjs <fromY> <notches of 100 px> [extra css]
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const [fromY = '880', notches = '8', css = ''] = process.argv.slice(2);
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
await page.goto('http://localhost:5174/', { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 60000 });
await sleep(2500);
if (css) await page.addStyleTag({ content: css });
await page.evaluate((y) => window.__ihMeasure.goto(y), Number(fromY));
await sleep(1500);
await page.mouse.move(640, 400);
const cdp = await context.newCDPSession(page);
const events = [];
cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) events.push(e); });
const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,cc,gpu,blink,v8.execute,toplevel', transferMode: 'ReportEvents' });
for (let i = 0; i < Number(notches); i++) { await page.mouse.wheel(0, 100); await sleep(100); }
await sleep(1200);
await cdp.send('Tracing.end');
await done;
const tn = new Map();
for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') tn.set(`${e.pid}:${e.tid}`, e.args.name);
const t0 = events.reduce((m, e) => (e.ts > 0 && e.ts < m ? e.ts : m), Infinity);
const rows = events
  .filter((e) => e.ph === 'X' && e.dur > 8000)
  .map((e) => ({ name: e.name, thread: tn.get(`${e.pid}:${e.tid}`) || `${e.pid}:${e.tid}`, ms: e.dur / 1000, at: (e.ts - t0) / 1000, args: JSON.stringify(e.args?.data || e.args || {}).slice(0, 140) }))
  .filter((r) => !/^(RunTask|ThreadControllerImpl::RunTask|MessageLoop::RunTask|TaskGraphRunner::RunTask|ProxyMain::BeginMainFrame::commit|Scheduler::BeginFrame|PipelineReporter)$/.test(r.name))
  .sort((a, b) => b.ms - a.ms)
  .slice(0, 40);
for (const r of rows) console.log(`${r.ms.toFixed(1).padStart(7)} ms  @${r.at.toFixed(0).padStart(5)}  ${r.thread.padEnd(26)} ${r.name}  ${r.args}`);
await context.close();
await browser.close();
