// Prints the shape of the profile events in a trace (diagnostic for analyze-profile.mjs).
//   node scripts/qa/diag/trace-shape.mjs <trace.json.gz>
import fs from 'node:fs';
import zlib from 'node:zlib';

const events = JSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[2])).toString('utf8'));
const nav = events.find((e) => e.name === 'navigationStart');
const t0 = nav ? nav.ts : 0;
const prof = events.filter((e) => e.name === 'Profile');
const chunks = events.filter((e) => e.name === 'ProfileChunk');
console.log('Profile events', prof.length, prof.slice(0, 2).map((e) => ({ pid: e.pid, tid: e.tid, ts: e.ts - t0, args: e.args })));
console.log('ProfileChunk events', chunks.length);
for (const e of chunks.slice(0, 3)) {
  const d = e.args?.data ?? {};
  console.log('chunk', { pid: e.pid, tid: e.tid, ts: e.ts - t0, keys: Object.keys(d), cpuKeys: Object.keys(d.cpuProfile ?? {}) });
  const cpu = d.cpuProfile ?? {};
  console.log('  samples', (cpu.samples ?? []).length, 'deltas', (cpu.timeDeltas ?? []).length, 'first deltas', (cpu.timeDeltas ?? []).slice(0, 5));
  console.log('  node0', JSON.stringify((cpu.nodes ?? [])[0]));
}
const all = chunks.flatMap((e) => e.args?.data?.cpuProfile?.timeDeltas ?? []);
console.log('total deltas', all.length, 'sum', all.reduce((a, b) => a + b, 0) / 1000, 'ms');
