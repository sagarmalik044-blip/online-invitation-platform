// Reference versus ours: every comparable metric against the tolerance of MASTER_PROMPT section 4.4.
// Reads qa/metrics/ref-<profile>.json and qa/metrics/ours-<profile>.json (from analyze.mjs --write),
// writes qa/compare-<profile>.md and qa/results/compare-<profile>.json for the scorecard.
// Tolerances are never loosened to make a row pass; a change here goes to the owner in the gate report.
//   node scripts/harness/compare.mjs --profile desk-1x
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rmse } from './lib/fit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = (process.argv.find((a, i) => process.argv[i - 1] === '--profile')) || 'desk-1x';
const load = (s) => { const f = path.join(ROOT, `qa/metrics/${s}-${profile}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const ref = load('ref'), ours = load('ours');
if (!ref || !ours) { console.log(`missing qa/metrics/ref-${profile}.json or ours-${profile}.json`); process.exit(1); }

const P = (pct) => ({ type: 'pct', v: pct });
const A = (abs, unit = '') => ({ type: 'abs', v: abs, unit });
const RM = (v = 0.06) => ({ type: 'rmse', v });
const EQ = { type: 'eq' };
// [requirement, metric key, label, tolerance]  (the same key is read on both sites)
const DESK = [
  ['B01', 'S1.disp', 'S1 one wheel notch (deltaY 100): displacement', P(10)],
  ['B01', 'S1.t90', 'S1 one notch: time to 90 percent', P(10)],
  ['B01', 'S1.t99', 'S1 one notch: time to 99 percent', P(10)],
  ['B01', 'S1.up.disp', 'S1 one notch up: displacement', P(10)],
  ['B01', 'S2.lambda', 'S2 sustained wheel run: decay rate after the last input', P(10)],
  ['B01', 'S2.lagAtStop', 'S2 distance still to travel when the input stops', P(10)],
  ['B01', 'S2.settleAfterStop', 'S2 still (within 2 px) after the last input', P(10)],
  ['B01', 'S3.ArrowDown.disp', 'S3 Arrow Down: displacement', P(10)],
  ['B01', 'S3.ArrowDown.t90', 'S3 Arrow Down: time to 90 percent', P(10)],
  ['B01', 'S3.PageDown.disp', 'S3 Page Down: displacement', P(10)],
  ['B01', 'S3.PageDown.t90', 'S3 Page Down: time to 90 percent', P(10)],
  ['B01', 'S3.Space.disp', 'S3 Space: displacement', A(10, 'px')],
  ['B01', 'S3.ArrowUp.disp', 'S3 Arrow Up: displacement', P(10)],
  ['B14', 'S1.delta40.disp', 'S1 small wheel event (deltaY 40): displacement', P(10)],
  ['B14', 'S1.delta240.disp', 'S1 large wheel event (deltaY 240): displacement (cap)', P(10)],
  ['B14', 'S1.delta600.disp', 'S1 very large wheel event (deltaY 600): displacement (cap)', P(10)],
  ['B14', 'S1.settle2', 'S1 settle time (within 2 px)', P(10)],
  ['B02', 'B02.warm.rollDur', 'Counter: odometer roll of one digit', P(10)],
  ['B02', 'B02.warm.last3pct', 'Counter: time spent on the last 3 percent', P(10)],
  ['B02', 'curve:B02.warm.counter', 'Counter: progress curve shape (normalised)', RM(0.06)],
  ['B02', 'B02.u.revealDur', 'Loader cover opening (pixels, uniformity method)', P(10)],
  ['B02', 'T0.heroWords.ty.t90', 'Entrance: hero title pieces rise, time to 90 percent', P(10)],
  ['B02', 'T0.heroWords.ty.stagger', 'Entrance: hero title stagger', P(15)],
  ['B02', 'T0.heroWords.ty.delay', 'Entrance: first piece after the cover is gone', A(50, 'ms')],
  ['B06', 'curve:T0.heroWords.ty', 'T1 hero title rise: easing curve', RM(0.06)],
  ['B06', 'T0.heroWords.ty.from', 'T1 hero title rise: travel', P(10)],
  ['B06', 'T0.heroWords.rz.from', 'T1 hero title: start rotation', A(2, 'deg')],
  ['B06', 'T.chars.ty.t90', 'T2 letter reveal: time to 90 percent', P(10)],
  ['B06', 'T.chars.ty.stagger', 'T2 letter reveal: stagger', P(15)],
  ['B06', 'curve:T.chars.ty', 'T2 letter reveal: easing curve', RM(0.06)],
  ['B06', 'T.lines.ty.t90', 'T3 line reveal: time to 90 percent', P(10)],
  ['B06', 'T.lines.ty.stagger', 'T3 line reveal: stagger', P(15)],
  ['B03', 'C.title.travelRatio', 'C1 hero title travel with the page (1 = scrolls away, 0 = pinned)', P(8)],
  ['B03', 'C.frame.travelRatio', 'C2 hero frame travel with the page', P(8)],
  ['B03', 'C.frame.left', 'C3 hero frame side inset at rest', EQ],
  ['B04', 'U.customCursor', 'U1 custom cursor present', EQ],
  ['B04', 'U.targetCursor', 'U2 cursor over a button', EQ],
  ['B04', 'U.magnetShift', 'U3 magnetic pull on a button', A(2, 'px')],
  ['B04', 'U.hoverIn.complete', 'U4 button hover: micro-interaction complete (slowest part or fill)', P(15)],
  ['B04', 'U.hoverIn.partsFirstDelay', 'U4 button hover: first part starts', A(30, 'ms')],
  ['B04', 'U.hoverOut.complete', 'U4 button leave: micro-interaction complete', P(15)],
  ['B04', 'U.scene.t63', 'U5 3D scene response to a pointer move (screenshots, about 100 ms resolution)', P(15)],
  ['B07', 'L.enter.icon.tx.dur', 'L1 list hover: arrow slide-in time', P(15)],
  ['B07', 'L.enter.icon.tx.delay', 'L1 list hover: arrow delay', A(30, 'ms')],
  ['B07', 'L.enter.icon.tx.travel', 'L1 list hover: arrow travel', P(15)],
  ['B07', 'L.enter.letters.tx.dur', 'L2 list hover: letter shift time', P(15)],
  ['B07', 'L.enter.letters.tx.travel', 'L2 list hover: letter shift distance', P(15)],
  ['B07', 'L.enter.letters.tx.spread50', 'L2 list hover: letter lead (last letter half way minus first)', A(10, 'ms')],
  ['B07', 'L.leave.icon.tx.dur', 'L3 list leave: arrow time', P(15)],
  ['B07', 'L.leave.letters.tx.dur', 'L3 list leave: letters time', P(15)],
  ['B08', 'B08.open.cards.ty.dur', 'Menu open: card rise time', P(10)],
  ['B08', 'B08.open.cards.ty.from', 'Menu open: card rise distance', P(10)],
  ['B08', 'B08.open.cards.ty.stagger', 'Menu open: card stagger', P(15)],
  ['B08', 'B08.open.cards.rz.from', 'Menu open: card tilt', A(1, 'deg')],
  ['B08', 'B08.open.wash.op.dur', 'Menu open: background wash', P(10)],
  ['B08', 'B08.close.cards.ty.dur', 'Menu close: card time', P(10)],
  ['B09', 'B09.u.coverStart', 'Page transition: click to the cover starting (an open menu folds first)', P(10)],
  ['B09', 'B09.u.coverClose', 'Page transition: cover closing time (pixels)', P(10)],
  ['B09', 'B09.u.reveal', 'Page transition: cover opening time (pixels)', P(10)],
  ['B09', 'B09.canvasAlways', 'Page transition: main 3D canvas kept', EQ],
  ['B10', 'B10.headerShift', 'Header movement while scrolling down', A(4, 'px')],
  ['B11', 'B11.inputsToTrigger', 'Keep scrolling: wheel notches until the next page', P(15)],
  ['B11', 'B11.fillAfter16', 'Keep scrolling: bar fill after 16 notches', A(0.1)],
  ['B11', 'B11.fillAfterPause', 'Keep scrolling: fill after 1.8 s without input (decay)', A(0.1)],
  ['B12', 'B12.indicatorIn', 'Scroll indicator: fade in after the first input', P(15)],
  ['B12', 'B12.indicatorOutAfterStop', 'Scroll indicator: fade out after the last input', P(15)],
  ['B15', 'B15.p90', 'Frame time p90 across all recordings (ours; budget one 60 Hz frame + 5 %)', { type: 'max', v: 17.5, unit: 'ms' }],
  ['B15', 'B15.late', 'Frames later than 25 ms (ours; spec: at least 95 % on time)', { type: 'max', v: 5, unit: '%' }],
  ['B15', 'B15.stalls', 'Stalls over 100 ms (ours)', { type: 'max', v: 0, unit: '' }],
];
// Differences the owner has decided (recorded decisions); they do not count as failures.
const INTENTIONAL = {
  'B02.u.revealDur': 'L-31 rule 4: the opening is the 3D name, not the reference loader mark',
  'S3.Space.disp': 'L-37: Space keeps scrolling by one screen for keyboard users; the reference ignores it',
};
const TOUCH = [
  ['C02', 'M.flick.followRatio', 'M2 finger follow ratio during a flick', P(10)],
  ['C02', 'M.slow.followRatio', 'M2 finger follow ratio during a slow drag', P(10)],
  ['C02', 'M.slow.glide', 'M3 momentum glide at a slow release (distance / release speed; release speeds match on both sites)', P(15)],
  ['C02', 'M.flickUp.glide', 'M3 momentum glide at a medium release', P(15)],
  ['C02', 'M.fast.momentum', 'M3 maximum glide distance (very fast flick, above any cap)', P(15)],
  ['C02', 'M.flick.lambda', 'M3 momentum decay rate', P(15)],
  ['C02', 'M.flick.settle', 'M3 release to still', P(15)],
  ['C02', 'M.menu.open.cards.ty.dur', 'M5 menu under touch: card time', P(10)],
  ['C02', 'M.tap.feedback', 'M1 tap feedback on the menu button', EQ],
];
const rows = profile === 'touch' ? TOUCH : DESK;

const get = (m, key) => {
  if (key.startsWith('curve:')) return m.curves?.[key.slice(6)];
  const x = m.metrics?.[key];
  return x ? x.v : undefined;
};
const results = [];
const L = [`# Reference versus ours (${profile})`, '', `Generated by \`scripts/harness/compare.mjs\` from \`qa/metrics/ref-${profile}.json\` (recorded ${ref.recorded}) and \`qa/metrics/ours-${profile}.json\` (recorded ${ours.recorded}). Tolerances from MASTER_PROMPT section 4.4. Do not edit by hand.`, '', '| Req | Behaviour | Reference | Ours | Error | Tolerance | Result |', '|---|---|---|---|---|---|---|'];
for (const [req, key, label, tol] of rows) {
  const a = get(ref, key), b = get(ours, key);
  let status, err = '', tolTxt = '';
  const fmt = (v) => (Array.isArray(v) ? `curve(${v.length})` : v === undefined ? 'not measured' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v));
  if (tol.type === 'max' || tol.type === 'min') {
    tolTxt = `${tol.type === 'max' ? '≤' : '≥'} ${tol.v}${tol.unit ? ' ' + tol.unit : ''}`;
    if (b === undefined) { status = 'FAIL'; err = 'ours missing'; } else { status = (tol.type === 'max' ? b <= tol.v : b >= tol.v) ? 'PASS' : 'FAIL'; err = 'absolute budget'; }
  }
  else if (INTENTIONAL[key] && b !== undefined && a !== undefined && String(a) !== String(b)) { status = 'INTENTIONAL'; err = INTENTIONAL[key]; tolTxt = 'owner decision'; }
  else if (a === undefined) { status = 'BLOCKED'; err = 'reference not measured'; }
  else if (b === undefined) { status = 'FAIL'; err = 'not measured on ours (behaviour absent, or the probe cannot reach it)'; }
  else if (tol.type === 'pct') { const e = Math.abs(b - a) / Math.max(1e-9, Math.abs(a)) * 100; err = `${e.toFixed(1)} %`; tolTxt = `≤ ${tol.v} %`; status = (a === 0 ? Math.abs(b) < 1e-6 : e <= tol.v) ? 'PASS' : 'FAIL'; }
  else if (tol.type === 'abs') { const e = Math.abs(b - a); err = `${e.toFixed(2)}${tol.unit ? ' ' + tol.unit : ''}`; tolTxt = `≤ ${tol.v}${tol.unit ? ' ' + tol.unit : ''}`; status = e <= tol.v ? 'PASS' : 'FAIL'; }
  else if (tol.type === 'rmse') { const e = rmse(a, b); err = `RMSE ${Number.isFinite(e) ? e.toFixed(3) : 'n/a'}`; tolTxt = `RMSE ≤ ${tol.v}`; status = e <= tol.v ? 'PASS' : 'FAIL'; }
  else { status = String(a) === String(b) ? 'PASS' : 'FAIL'; tolTxt = 'same'; }
  if (!tolTxt) tolTxt = tol.type === 'pct' ? `≤ ${tol.v} %` : tol.type === 'abs' ? `≤ ${tol.v}` : tol.type === 'rmse' ? `RMSE ≤ ${tol.v}` : 'same';
  L.push(`| ${req} | ${label} | ${fmt(a)} | ${fmt(b)} | ${err} | ${tolTxt} | **${status}** |`);
  results.push({ id: req, check: `${label} [${key}]`, ref: fmt(a), value: fmt(b), tolerance: tolTxt, status, source: 'harness', evidence: `qa/compare-${profile}.md`, note: status === 'PASS' ? '' : `${label}: reference ${fmt(a)}, ours ${fmt(b)}` });
}
const pass = results.filter((r) => r.status === 'PASS').length;
const intent = results.filter((r) => r.status === 'INTENTIONAL').length;
L.splice(3, 0, `Result: **${pass} of ${results.length - intent}** comparisons inside tolerance${intent ? `; ${intent} intentional difference(s) decided by the owner` : ''}.`, '');
fs.writeFileSync(path.join(ROOT, `qa/compare-${profile}.md`), L.join('\n') + '\n');
fs.mkdirSync(path.join(ROOT, 'qa/results'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `qa/results/compare-${profile}.json`), JSON.stringify({ generated: new Date().toISOString(), results }, null, 1));
console.log(`${pass}/${results.length} inside tolerance; wrote qa/compare-${profile}.md`);
