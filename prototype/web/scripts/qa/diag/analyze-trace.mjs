// Reads a trace written by trace-cold.mjs and lists the main thread's work, biggest first and in time order,
// with the script URL and line the trace recorded for each JS function. Diagnostic only (no result files).
//   node scripts/qa/diag/analyze-trace.mjs <trace.json.gz> [minMs=15] [topN=80]
import fs from 'node:fs';
import zlib from 'node:zlib';

const [file, minMsArg = '15', topArg = '80'] = process.argv.slice(2);
const minMs = Number(minMsArg);
const topN = Number(topArg);
const events = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
const threadName = new Map();
for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args?.name);
const nav = events.find((e) => e.name === 'navigationStart');
const mainKey = nav ? `${nav.pid}:${nav.tid}` : null;
const t0 = nav ? nav.ts : Math.min(...events.filter((e) => e.ts > 0).map((e) => e.ts));
const rel = (ts) => Math.round((ts - t0) / 100) / 10;

const det = (e) => {
  const a = e.args?.data ?? e.args ?? {};
  const keep = {};
  for (const k of ['functionName', 'url', 'lineNumber', 'columnNumber', 'timerId', 'microtask_count', 'element', 'preFCP', 'nodeName']) if (a[k] !== undefined) keep[k] = a[k];
  let s = JSON.stringify(keep);
  if (s === '{}') s = JSON.stringify(a).slice(0, 100);
  return s.replace(/http:\/\/localhost:\d+/g, '');
};

const rows = events
  .filter((e) => e.ph === 'X' && mainKey && `${e.pid}:${e.tid}` === mainKey && e.dur >= minMs * 1000)
  .map((e) => ({ at: rel(e.ts), ms: Math.round(e.dur) / 1000, name: e.name, det: det(e) }))
  .filter((r) => r.name !== 'RunTask' && r.name !== 'ThreadControllerImpl::RunTask');

console.log(`main thread, events >= ${minMs} ms: ${rows.length}`);
console.log('\n-- by time');
for (const r of rows) console.log(`  ${String(Math.round(r.at)).padStart(6)} ms  ${String(r.ms).padStart(8)} ms  ${r.name}  ${r.det}`);
const agg = new Map();
for (const r of rows) {
  const key = `${r.name} ${r.det}`;
  const a = agg.get(key) ?? { n: 0, ms: 0 };
  a.n++;
  a.ms += r.ms;
  agg.set(key, a);
}
console.log('\n-- by total (name + source)');
for (const [k, a] of [...agg.entries()].sort((x, y) => y[1].ms - x[1].ms).slice(0, topN)) console.log(`  ${String(Math.round(a.ms)).padStart(7)} ms  x${String(a.n).padStart(3)}  ${k}`);
