// Aggregates the V8 CPU profile embedded in a trace written by trace-cold.mjs: self time by function (name and
// script position) between two moments of the load, so a stall can be pinned to a file and a line.
//   node scripts/qa/diag/analyze-profile.mjs <trace.json.gz> [fromMs] [toMs] [topN=40]
// Times are ms after navigationStart in the trace.
import fs from 'node:fs';
import zlib from 'node:zlib';

const [file, fromArg = '0', toArg = '100000', topArg = '40'] = process.argv.slice(2);
const from = Number(fromArg);
const to = Number(toArg);
const topN = Number(topArg);
const events = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
const nav = events.find((e) => e.name === 'navigationStart');
const t0 = nav ? nav.ts : Math.min(...events.filter((e) => e.ts > 0).map((e) => e.ts));
const rel = (ts) => Math.round((ts - t0) / 100) / 10;

const prof = events.find((e) => e.name === 'Profile');
const start = prof?.args?.data?.startTime ?? t0;

// The chunks come in order; the deltas live in args.data.timeDeltas and run on from the chunk's own start.
const nodes = new Map();
const chunks = events.filter((e) => e.name === 'ProfileChunk').sort((a, b) => a.ts - b.ts);
const samples = []; // { t (µs), d (µs until the next sample), id }
for (const e of chunks) {
  const d = e.args?.data ?? {};
  const cpu = d.cpuProfile ?? {};
  for (const n of cpu.nodes ?? []) nodes.set(n.id, n);
  const s = cpu.samples ?? [];
  const td = d.timeDeltas ?? [];
  let t = e.ts;
  for (let i = 0; i < s.length; i++) {
    t += td[i] ?? 0;
    samples.push({ t, d: td[i + 1] ?? 0, id: s[i] });
  }
}
for (let i = 0; i < samples.length - 1; i++) if (!samples[i].d) samples[i].d = samples[i + 1].t - samples[i].t;
if (samples.length) samples[samples.length - 1].d = 0;

const window = samples.filter((s) => s.t >= t0 + from * 1000 && s.t <= t0 + to * 1000);
if (!samples.length) {
  const names = new Map();
  for (const e of events) names.set(e.name, (names.get(e.name) ?? 0) + 1);
  console.log(`no profile samples in the trace: Profile ${names.get('Profile') ?? 0}, ProfileChunk ${names.get('ProfileChunk') ?? 0}, events ${events.length}`);
  console.log(`profile start ${start}, navigationStart ${t0}, chunks ${chunks.length}`);
  process.exit(0);
}
console.log(`profile ${samples.length} samples, ${rel(samples[0].t)}..${rel(samples[samples.length - 1].t)} ms after navigationStart`);
const by = new Map();
let us = 0;
for (const s of window) {
  const n = nodes.get(s.id);
  if (!n) continue;
  const f = n.callFrame ?? {};
  const key = `${f.functionName || '(anonymous)'}  ${(f.url || '(native)').replace(/http:\/\/localhost:\d+/, '')}:${(f.lineNumber ?? 0) + 1}:${f.columnNumber ?? 0}`;
  const prev = by.get(key) ?? { us: 0, n: 0 };
  prev.us += s.d;
  prev.n++;
  by.set(key, prev);
  us += s.d;
}
console.log(`profile window ${from}..${to} ms after navigationStart: ${window.length} samples, ${(us / 1000).toFixed(0)} ms of sampled work`);
const byUrl = new Map();
for (const s of window) {
  const n = nodes.get(s.id);
  const f = n?.callFrame ?? {};
  const u = (f.url || '(native)').replace(/http:\/\/localhost:\d+/, '');
  byUrl.set(u, (byUrl.get(u) ?? 0) + s.d);
}
console.log('-- by script');
for (const [k, v] of [...byUrl.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)) {
  console.log(`  ${(v / 1000).toFixed(1).padStart(8)} ms  ${k}`);
}
console.log('-- self time by function');
for (const [k, v] of [...by.entries()].sort((a, b) => b[1].us - a[1].us).slice(0, topN)) {
  console.log(`  ${(v.us / 1000).toFixed(1).padStart(8)} ms  ${String(v.n).padStart(5)} samples  ${k}`);
}
