// Turns raw recordings into metrics (numbers only). Usage:
//   node scripts/harness/analyze.mjs --site ref|ours --profile desk-1x --out <raw dir> [--write qa/metrics]
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { parseArgs } from './lib/browser.mjs';
import { series, count, eventTimes, stepResponse, motion, nearestEase, median, mean, r, velocity, decayRate, interp } from './lib/fit.mjs';

const args = parseArgs();
const site = args.site;
const profile = args.profile || 'desk-1x';
const raw = JSON.parse(fs.readFileSync(path.join(args.out, `raw-${site}-${profile}.json`), 'utf8'));
const M = {};
const put = (id, v, unit, note) => {
  if (v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v))) return;
  M[id] = { v: typeof v === 'number' ? r(v, 3) : v, unit };
  if (note) M[id].note = note;
};
const CURVES = {};

// ------------------------------------------------------------------ helpers
const offsetSeries = (rec) => {
  const ty = rec.data.off ? series(rec, 'off', 0, 0, 1) : [];
  const viaTy = ty.map((v) => -v);
  const viaWin = rec.win.map((w) => w[1]);
  const span = (a) => Math.max(...a.filter(Number.isFinite)) - Math.min(...a.filter(Number.isFinite));
  return ty.length && span(viaTy) > span(viaWin) ? viaTy : viaWin;
};
const anchorDisp = (rec) => {
  const n = count(rec, 'anchor');
  const tops = Array.from({ length: n }, (_, i) => series(rec, 'anchor', i, 0, 0));
  return rec.t.map((_, f) => median(tops.map((s) => s[0] - s[f])));
};
const rgbSum = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return NaN; const p = m[1].split(',').map(Number); return p[0] + p[1] + p[2] + (p.length > 3 ? (1 - p[3]) * -1000 : 0); };
const lastEvent = (rec, type) => { const e = eventTimes(rec, type); return e[e.length - 1]; };
const firstEvent = (rec, type) => eventTimes(rec, type)[0];
const kOf = (rec, pid, ei, fi) => { for (const row of rec.data[pid] || []) if (row && row[ei]) return row[ei][fi]; return '?'; };

// motion summary for one element: which channels moved, when, how
function moves(rec, pid, ei, fields, t0, win) {
  const out = {};
  for (const [name, fi, si] of fields) {
    let v = series(rec, pid, ei, fi, si);
    if (name === 'bg' || name === 'col') v = (rec.data[pid] || []).map((row) => rgbSum(row?.[ei]?.[fi]));
    const m = motion(rec.t, v, { minTravel: name === 'op' ? 0.05 : name.startsWith('r') ? 1 : name === 'sx' || name === 'sy' ? 0.01 : 0.75, win });
    if (m) out[name] = { delay: r(m.start - t0, 0), dur: r(m.dur, 0), t50: r(m.t50, 0), t90: r(m.t90, 0), from: r(m.from, 2), to: r(m.to, 2), over: r(m.over, 3), ease: nearestEase(m.curve), curve: m.curve.map((x) => r(x, 3)) };
  }
  return out;
}
// exponential-follow rate of a normalised curve sampled over [0, t99]
function curveLambda(curve, t99) {
  const tt = curve.map((_, k) => (t99 * k) / 20), rem = curve.map((x) => 1 - x);
  return decayRate(tt, rem, 0.05, 0.9);
}
const TF = [['tx', 2, 0], ['ty', 2, 1], ['sx', 2, 3], ['sy', 2, 4], ['rz', 2, 5], ['rx', 2, 6], ['op', 1]];

// group of pieces (words, chars, lines, cards): durations, stagger, travel, ease
function group(rec, pid, fieldsIdx, t0, label, win) {
  const n = count(rec, pid);
  const items = [];
  for (let i = 0; i < n; i++) items.push(moves(rec, pid, i, fieldsIdx, t0, win));
  const ch = (c) => items.map((it) => it[c]).filter(Boolean);
  const res = { n };
  for (const c of ['ty', 'tx', 'rz', 'rx', 'op', 'sx', 'sy']) {
    const list = ch(c);
    if (!list.length) continue;
    const starts = list.map((x) => x.delay);
    const diffs = starts.slice(1).map((s, i) => s - starts[i]).filter((d) => d > 0.5);
    const curve = list[0].curve.map((_, k) => median(list.map((x) => x.curve[k])));
    const dur = median(list.map((x) => x.dur));
    // signed stagger in DOM order from the moment each piece is half way (negative: later pieces lead)
    const half = list.map((x) => x.delay + x.t50);
    const sd = half.slice(1).map((h, i) => h - half[i]);
    res[c] = {
      moved: list.length,
      firstDelay: Math.min(...starts),
      dur,
      t90: median(list.map((x) => x.t90)),
      stagger: diffs.length ? median(diffs) : 0,
      from: median(list.map((x) => x.from)),
      to: median(list.map((x) => x.to)),
      travel: median(list.map((x) => x.to - x.from)),
      stagger50: sd.length ? median(sd) : 0,
      spread50: half.length > 1 ? half[half.length - 1] - half[0] : 0,
      over: median(list.map((x) => x.over)),
      ease: nearestEase(curve),
      lambda: curveLambda(curve, dur),
    };
    CURVES[`${label}.${c}`] = curve.map((x) => r(x, 3));
  }
  return res;
}
function putGroup(prefix, g, what = 'piece') {
  if (!g) return;
  put(`${prefix}.n`, g.n, 'count');
  for (const c of ['ty', 'tx', 'rz', 'rx', 'op', 'sx', 'sy']) {
    const x = g[c];
    if (!x) continue;
    put(`${prefix}.${c}.dur`, x.dur, 'ms', `${what} ${c}: time to 99 percent (median)`);
    put(`${prefix}.${c}.t90`, x.t90, 'ms', `${what} ${c}: time to 90 percent (median)`);
    put(`${prefix}.${c}.lambda`, x.lambda, '1/s', 'exponential-follow rate fitted to the median curve');
    put(`${prefix}.${c}.delay`, x.firstDelay, 'ms', 'first start after the trigger');
    put(`${prefix}.${c}.stagger`, x.stagger, 'ms');
    put(`${prefix}.${c}.from`, x.from, c === 'op' ? '' : c.startsWith('r') ? 'deg' : c.startsWith('s') ? '' : 'px');
    put(`${prefix}.${c}.to`, x.to, '');
    put(`${prefix}.${c}.travel`, x.travel, '', 'end minus start (median)');
    put(`${prefix}.${c}.stagger50`, x.stagger50, 'ms', 'signed stagger at half way, DOM order (negative: later pieces lead)');
    put(`${prefix}.${c}.spread50`, x.spread50, 'ms', 'last piece half way minus first piece half way');
    put(`${prefix}.${c}.over`, x.over, 'ratio', 'overshoot past the end value');
    if (x.ease) put(`${prefix}.${c}.ease`, `${x.ease.name} (rmse ${x.ease.rmse})`, '');
  }
}

// ------------------------------------------------------------------ load (B02, T entrance)
function counterValues(rec) {
  const n = count(rec, 'digits');
  if (!n) return null;
  const els = Array.from({ length: n }, (_, i) => ({ top: series(rec, 'digits', i, 0, 0), left: series(rec, 'digits', i, 0, 1), h: series(rec, 'digits', i, 0, 3), txt: (rec.data.digits || []).map((row) => row?.[i]?.[1] ?? ''), ty: series(rec, 'digits', i, 2, 1) }));
  const lefts = [...new Set(els.map((e) => Math.round(median(e.left) / 4)))].sort((a, b) => a - b);
  const cols = lefts.map((L) => els.filter((e) => Math.round(median(e.left) / 4) === L));
  const strip = cols.every((c) => c.length === 1 && median(c[0].txt.map((s) => s.length)) > 2);
  const slot = cols.map((c) => {
    if (strip) return null;
    const hist = new Map();
    for (const e of c) for (const v of e.top) if (Number.isFinite(v)) { const k = Math.round(v); hist.set(k, (hist.get(k) || 0) + 1); }
    return [...hist.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  });
  return rec.t.map((_, f) => {
    let v = 0;
    cols.forEach((c, ci) => {
      let d = 0;
      if (strip) {
        const e = c[0];
        const s = e.txt[f] || '';
        const dh = e.h[f] / Math.max(1, s.length);
        const idx = Math.max(0, Math.min(s.length - 1, Math.round(-e.ty[f] / dh)));
        d = Number(s[idx] || 0);
      } else {
        let best = null;
        for (const e of c) { const dist = Math.abs(e.top[f] - slot[ci]); if (Number.isFinite(dist) && (!best || dist < best[0])) best = [dist, Number(e.txt[f] || 0)]; }
        d = best ? best[1] : 0;
      }
      v = v * 10 + d;
    });
    return v;
  });
}
function analyzeLoad(L) {
  for (const phase of ['cold', 'warm']) {
    const rec = L[phase];
    if (!rec) continue;
    const P = `B02.${phase}`;
    put(`${P}.coverGone`, rec.goneAt, 'ms', 'navigation start to the loader cover gone');
    put(`${P}.coverSeen`, rec.seenAt, 'ms', 'navigation start to the loader cover first visible');
    const V = counterValues(rec);
    if (V) {
      const t = rec.t;
      const at = (x) => { const i = V.findIndex((v) => v >= x); return i >= 0 ? t[i] : NaN; };
      const t1 = at(1), t100 = at(100);
      put(`${P}.count1`, t1, 'ms'); put(`${P}.count50`, at(50), 'ms'); put(`${P}.count70`, at(70), 'ms'); put(`${P}.count97`, at(97), 'ms'); put(`${P}.count100`, t100, 'ms');
      put(`${P}.last3pct`, t100 - at(97), 'ms', 'time spent on the last 3 percent');
      put(`${P}.countSpan`, t100 - t1, 'ms');
      put(`${P}.after100ToGone`, rec.goneAt - t100, 'ms', 'counter at 100 until the cover is gone (assembly and hold)');
      if (Number.isFinite(t1) && Number.isFinite(t100)) CURVES[`${P}.counter`] = Array.from({ length: 21 }, (_, k) => r(interp(t, V, t1 + ((t100 - t1) * k) / 20) / 100, 3));
      // odometer roll: frames where a digit element moves
      const n = count(rec, 'digits');
      const rolls = [];
      for (let i = 0; i < n; i++) {
        const top = series(rec, 'digits', i, 0, 0);
        const ty = series(rec, 'digits', i, 2, 1);
        const pos = top.map((v, f) => v + (Number.isFinite(ty[f]) ? 0 : 0));
        let s = -1;
        for (let f = 1; f < pos.length; f++) {
          const mv = Math.abs(pos[f] - pos[f - 1]) > 0.3;
          if (mv && s < 0) s = f - 1;
          if (!mv && s >= 0) { if (f - 1 - s >= 2) rolls.push(t[f - 1] - t[s]); s = -1; }
        }
      }
      put(`${P}.rollDur`, median(rolls), 'ms', `odometer roll of one digit (median of ${rolls.length})`);
    }
    // loader parts: what moves, rotates, fills
    const n = count(rec, 'pre');
    const parts = [];
    for (let i = 0; i < n; i++) {
      const mv = moves(rec, 'pre', i, [['tx', 3, 0], ['ty', 3, 1], ['sx', 3, 3], ['sy', 3, 4], ['rz', 3, 5], ['op', 2], ['w', 1, 2]], rec.goneAt || 0, [0, (rec.goneAt || Infinity) - 20]);
      if (Object.keys(mv).length) parts.push([kOf(rec, 'pre', i, 0), mv]);
    }
    put(`${P}.loaderParts`, parts.map(([k, mv]) => `${k}: ` + Object.entries(mv).map(([c, x]) => `${c} ${x.from}->${x.to} in ${x.dur}ms at ${x.delay}ms (${x.ease?.name})`).join('; ')).join(' | ').slice(0, 1600), '', 'delays relative to the cover gone');
    const cov = moves(rec, 'cover', 0, [['op', 1], ['h', 0, 3]], rec.goneAt || 0);
    if (cov.op) put(`${P}.coverFade`, cov.op.dur, 'ms', 'cover opacity change before it is gone');
    if (phase === 'warm') {
      putGroup(`T0.heroWords`, group(rec, 'words', TF.map(([a, b, c]) => [a, b, c]), rec.goneAt || 0, 'T0.heroWords'), 'hero title piece');
      putGroup(`B02.header`, group(rec, 'head', [['tx', 3, 0], ['ty', 3, 1], ['op', 2]], rec.goneAt || 0, 'B02.header'), 'header item');
      putGroup(`B02.hint`, group(rec, 'hint', TF, rec.goneAt || 0, 'B02.hint'), 'scroll hint piece');
      putGroup(`B02.cross`, group(rec, 'cross', [['rz', 0, 5]], rec.goneAt || 0, 'B02.cross'), 'corner cross');
    }
    put(`${P}.htmlClass`, rec.htmlClass, '');
  }
  put('meta.gpu', L.gpu, '');
}

// ------------------------------------------------------------------ scroll (S1-S4, B10, B14)
function analyzeScroll(sc) {
  const s1 = sc.s1.map((rec) => stepResponse(rec.t, offsetSeries(rec), firstEvent(rec, 'wh')));
  const a1 = sc.s1.map((rec) => stepResponse(rec.t, anchorDisp(rec), firstEvent(rec, 'wh')));
  for (const k of ['disp', 'latency', 't50', 't90', 't99', 'settle2', 'lambda', 'lambdaEarly', 'lambdaLate']) put(`S1.${k}`, median(s1.map((x) => x[k])), k === 'disp' ? 'px' : k.startsWith('lambda') ? '1/s' : 'ms', k === 'disp' ? 'one wheel notch, deltaY 100' : undefined);
  put('S1.anchorDisp', median(a1.map((x) => x.disp)), 'px', 'cross-check from text anchors');
  const up = stepResponse(sc.s1up.t, offsetSeries(sc.s1up), firstEvent(sc.s1up, 'wh'));
  put('S1.up.disp', up.disp, 'px'); put('S1.up.t90', up.t90, 'ms');
  for (const d of Object.keys(sc.s1b || {})) {
    const rec = sc.s1b[d];
    const x = stepResponse(rec.t, offsetSeries(rec), firstEvent(rec, 'wh'));
    put(`S1.delta${d}.disp`, x.disp, 'px'); put(`S1.delta${d}.t90`, x.t90, 'ms');
  }
  // S2 sustained run
  const rec = sc.s2, t = rec.t, y = offsetSeries(rec), wh = eventTimes(rec, 'wh');
  const tF = wh[0], tL = wh[wh.length - 1];
  const yEnd = median(y.slice(-8));
  const iF = Math.max(0, t.findIndex((x) => x >= tF) - 1), iL = t.findIndex((x) => x >= tL);
  const v = velocity(t, y);
  put('S2.inputs', wh.length, 'count'); put('S2.inputInterval', median(wh.slice(1).map((x, i) => x - wh[i])), 'ms');
  put('S2.total', yEnd - y[iF], 'px', `${wh.length} notches`);
  put('S2.peakV', Math.max(...v.slice(iF, iL + 30).filter(Number.isFinite)), 'px/s');
  put('S2.lagAtStop', yEnd - y[iL], 'px', 'distance still to travel when the input stops');
  const remL = yEnd - y[iL];
  const tt = t.slice(iL).map((x) => x - tL), rem = y.slice(iL).map((yy) => (yEnd - yy) / remL);
  put('S2.lambda', decayRate(tt, rem, 0.05, 0.9), '1/s', 'decay after the last input');
  let st = NaN; for (let i = t.length - 1; i >= iL; i--) if (Math.abs(y[i] - yEnd) > 2) { st = t[Math.min(t.length - 1, i + 1)] - tL; break; }
  put('S2.settleAfterStop', st, 'ms');
  // S3 keyboard
  for (const k of Object.keys(sc.s3 || {})) {
    const kr = sc.s3[k];
    const x = stepResponse(kr.t, offsetSeries(kr), firstEvent(kr, 'kd'));
    put(`S3.${k}.disp`, x.disp, 'px'); put(`S3.${k}.t90`, x.t90, 'ms');
  }
  // header and indicator during the sustained run (B10, B12)
  const top = series(rec, 'header', 0, 0, 0), op = series(rec, 'header', 0, 1), ty = series(rec, 'header', 0, 2, 1);
  put('B10.headerShift', Math.max(...top.map((x) => Math.abs(x - top[0])).filter(Number.isFinite)), 'px', 'header movement while scrolling down');
  put('B10.headerMinOpacity', Math.min(...op.filter(Number.isFinite)), '');
  put('B10.logoColours', [...new Set((rec.data.logo || []).map((row) => row?.[0]?.[0]))].join(' '), '');
  const ind = series(rec, 'ind', 0, 0);
  if (ind.some(Number.isFinite)) {
    const mx = Math.max(...ind.filter(Number.isFinite));
    const tin = t[ind.findIndex((x) => x >= mx * 0.9)];
    put('B12.indicatorMax', mx, '');
    put('B12.indicatorIn', tin - tF, 'ms', 'first input to 90 percent visible');
    const after = ind.map((x, i) => (t[i] > tL && x <= mx * 0.1 ? t[i] : NaN)).find(Number.isFinite);
    put('B12.indicatorOutAfterStop', after - tL, 'ms', 'last input to 10 percent');
  }
}

// ------------------------------------------------------------------ hero choreography (C1-C4, B03, B13)
function analyzeHero(H) {
  const rec = H.slow, t = rec.t, y = offsetSeries(rec);
  put('C.slow.span', Math.max(...y) - Math.min(...y), 'px', 'scroll covered by the slow pass');
  for (const pid of Object.keys(rec.data)) {
    if (pid === 'off') continue;
    const top = series(rec, pid, 0, 0, 0), h = series(rec, pid, 0, 0, 3), w = series(rec, pid, 0, 0, 2), left = series(rec, pid, 0, 0, 1);
    const vh = rec.win[0][3];
    const pts = [];
    for (let f = 0; f < t.length; f++) if (Number.isFinite(top[f]) && top[f] < vh && top[f] + h[f] > 0) pts.push([y[f], top[f]]);
    if (pts.length > 5 && Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])) > 50) {
      const n = pts.length, sx = pts.reduce((s, p) => s + p[0], 0), sy = pts.reduce((s, p) => s + p[1], 0), sxx = pts.reduce((s, p) => s + p[0] ** 2, 0), sxy = pts.reduce((s, p) => s + p[0] * p[1], 0);
      put(`C.${pid}.travelRatio`, -(n * sxy - sx * sy) / (n * sxx - sx * sx), 'ratio', '1 = moves with the page, 0 = pinned');
    }
    const fin = (a) => a.filter(Number.isFinite);
    if (fin(w).length) { put(`C.${pid}.w`, `${r(Math.min(...fin(w)), 0)}..${r(Math.max(...fin(w)), 0)}`, 'px'); put(`C.${pid}.h`, `${r(Math.min(...fin(h)), 0)}..${r(Math.max(...fin(h)), 0)}`, 'px'); put(`C.${pid}.left`, `${r(Math.min(...fin(left)), 0)}..${r(Math.max(...fin(left)), 0)}`, 'px'); }
    const row0 = (rec.data[pid] || []).find((x) => x && x[0]);
    if (row0) {
      const fields = rec.spec.probes.find((p) => p.id === pid).what;
      fields.forEach((wName, fi) => {
        if (wName === 'o') { const o = fin(series(rec, pid, 0, fi)); if (o.length) put(`C.${pid}.opacity`, `${r(Math.min(...o), 2)}..${r(Math.max(...o), 2)}`, ''); }
        if (wName.startsWith('s:') || wName === 'clip') { const vals = [...new Set((rec.data[pid] || []).map((x) => x?.[0]?.[fi]))]; put(`C.${pid}.${wName.replace('s:', '')}`, vals.slice(0, 4).join(' | ') + (vals.length > 4 ? ` (+${vals.length - 4})` : ''), ''); }
        if (wName === 'm') { const sx = fin(series(rec, pid, 0, fi, 3)); const ty = fin(series(rec, pid, 0, fi, 1)); if (sx.length) put(`C.${pid}.scale`, `${r(Math.min(...sx), 3)}..${r(Math.max(...sx), 3)}`, ''); if (ty.length) put(`C.${pid}.ownTy`, `${r(Math.min(...ty), 1)}..${r(Math.max(...ty), 1)}`, 'px'); }
      });
    }
  }
  // velocity-driven shape (B13): does anything bend or scale with speed in the fast pass?
  const fr = H.fast;
  if (fr) {
    const yy = offsetSeries(fr), vv = velocity(fr.t, yy);
    put('B13.fast.peakV', Math.max(...vv.filter(Number.isFinite).map(Math.abs)), 'px/s');
    for (const pid of Object.keys(fr.data)) {
      const fields = fr.spec.probes.find((p) => p.id === pid)?.what || [];
      fields.forEach((wName, fi) => {
        if (wName === 'clip' || wName === 's:border-radius') { const vals = new Set((fr.data[pid] || []).map((x) => x?.[0]?.[fi])); if (vals.size > 1) put(`B13.${pid}.${wName.replace('s:', '')}Variants`, vals.size, 'count', 'distinct values during the fast pass'); }
        if (wName === 'm') { const sy = series(fr, pid, 0, fi, 4).filter(Number.isFinite); if (sy.length && Math.max(...sy) - Math.min(...sy) > 0.01) put(`B13.${pid}.scaleYRange`, `${r(Math.min(...sy), 3)}..${r(Math.max(...sy), 3)}`, ''); }
      });
    }
  }
}

// ------------------------------------------------------------------ pointer (U1-U5, B04)
function analyzePointer(P) {
  put('U.bodyCursor', P.info?.bodyCursor, ''); put('U.targetCursor', P.info?.targetCursor, '');
  put('U.customCursor', P.info?.follower ? P.info.follower.every(Boolean) : false, 'bool');
  for (const ph of ['hoverIn', 'hoverOut']) {
    const rec = P[ph];
    if (!rec) continue;
    const tE = lastEvent(rec, 'pm');
    const n = count(rec, 'parts');
    const desc = [];
    for (let i = 0; i < n; i++) {
      const mv = moves(rec, 'parts', i, [['tx', 3, 0], ['ty', 3, 1], ['sx', 3, 3], ['op', 2], ['bg', 4]], tE);
      if (Object.keys(mv).length) desc.push(`${kOf(rec, 'parts', i, 0)}: ` + Object.entries(mv).map(([c, x]) => `${c} ${x.from}->${x.to} ${x.dur}ms+${x.delay} ${x.ease?.name}`).join(', '));
      for (const [c, x] of Object.entries(mv)) { const id = `U.${ph}.p${i}.${c}`; put(`${id}.dur`, x.dur, 'ms'); put(`${id}.delay`, x.delay, 'ms'); CURVES[id] = x.curve; }
    }
    // site-neutral summary of the hover micro-interaction: the slowest and the earliest part
    const partMoves = [];
    for (let i = 0; i < n; i++) for (const x of Object.values(moves(rec, 'parts', i, [['tx', 3, 0], ['ty', 3, 1], ['sx', 3, 3], ['op', 2], ['bg', 4]], tE))) partMoves.push(x);
    if (partMoves.length) {
      put(`U.${ph}.partsMaxDur`, Math.max(...partMoves.map((x) => x.dur)), 'ms', 'slowest part of the hover micro-interaction (time to 99 percent)');
      put(`U.${ph}.partsMaxT90`, Math.max(...partMoves.map((x) => x.t90)), 'ms');
      put(`U.${ph}.partsFirstDelay`, Math.min(...partMoves.map((x) => x.delay)), 'ms');
      put(`U.${ph}.partsMoving`, partMoves.length, 'count');
    }
    const bmv = moves(rec, 'btn', 0, [['bg', 1], ['sx', 2, 3]], tE);
    if (bmv.bg) { put(`U.${ph}.btnBg.dur`, bmv.bg.dur, 'ms'); put(`U.${ph}.btnBg.delay`, bmv.bg.delay, 'ms'); }
    const allDur = [...partMoves.map((x) => x.dur), ...(bmv.bg ? [bmv.bg.dur] : [])];
    if (allDur.length) put(`U.${ph}.complete`, Math.max(...allDur), 'ms', 'hover micro-interaction complete: slowest of the parts and the button fill');
    if (bmv.sx) put(`U.${ph}.btnScale`, `${bmv.sx.from}->${bmv.sx.to} in ${bmv.sx.dur}ms`, '');
    put(`U.${ph}.parts`, desc.join(' | ').slice(0, 1400), '');
  }
  if (P.magnet) {
    const rec = P.magnet;
    const cx = series(rec, 'btn', 0, 0, 1).map((l, f) => l + series(rec, 'btn', 0, 0, 2)[f] / 2);
    const fin = cx.filter(Number.isFinite);
    put('U.magnetShift', fin.length ? Math.max(...fin) - Math.min(...fin) : NaN, 'px', 'button movement while the pointer approaches');
  }
  if (P.follow && count(P.follow, 'ring')) {
    const rec = P.follow;
    const pm = (rec.events || []).filter((e) => e[1] === 'pm');
    const jump = pm[pm.length - 1];
    for (const pid of ['ring', 'dot']) {
      const cxs = series(rec, pid, 0, 0, 1).map((l, f) => l + series(rec, pid, 0, 0, 2)[f] / 2);
      const cys = series(rec, pid, 0, 0, 0).map((tp, f) => tp + series(rec, pid, 0, 0, 3)[f] / 2);
      const i0 = Math.max(0, rec.t.findIndex((x) => x >= jump[0]) - 1);
      const p0 = [cxs[i0], cys[i0]], P1 = [jump[2], jump[3]];
      const D = Math.hypot(P1[0] - p0[0], P1[1] - p0[1]);
      const frac = rec.t.map((_, f) => Math.hypot(cxs[f] - p0[0], cys[f] - p0[1]) / D);
      const tAt = (q) => { for (let f = i0; f < frac.length; f++) if (frac[f] >= q) return rec.t[f] - jump[0]; return NaN; };
      put(`U.follow.${pid}.t63`, tAt(0.632), 'ms', 'time to cover 63 percent of a pointer jump'); put(`U.follow.${pid}.t90`, tAt(0.9), 'ms');
    }
  }
  if (P.scene) {
    const s = P.scene.series;
    const fin = median(s.slice(-3).map((x) => x[1]));
    const thr = P.scene.noise + 0.632 * (fin - P.scene.noise);
    const hit = s.find((x) => x[1] >= thr);
    put('U.scene.change', fin, 'level', 'mean pixel change of the 3D area after a pointer move (0-255)');
    put('U.scene.noise', P.scene.noise, 'level');
    put('U.scene.t63', hit ? hit[0] : NaN, 'ms', 'screenshot-based, about 100 ms resolution');
  }
}

// ------------------------------------------------------------------ menu (B08)
function analyzeMenu(Mn, prefix = 'B08') {
  for (const ph of ['open', 'close']) {
    const rec = Mn[ph];
    if (!rec) continue;
    const tC = firstEvent(rec, 'ck') ?? firstEvent(rec, 'pd');
    putGroup(`${prefix}.${ph}.cards`, group(rec, 'cards', TF, tC, `${prefix}.${ph}.cards`), 'menu card');
    putGroup(`${prefix}.${ph}.links`, group(rec, 'links', TF, tC, `${prefix}.${ph}.links`), 'menu link');
    putGroup(`${prefix}.${ph}.btn`, group(rec, 'btnparts', [['ty', 1, 1], ['rz', 1, 5]], tC, `${prefix}.${ph}.btn`), 'button part');
    const wfields = rec.spec.probes.find((p) => p.id === 'wash').what;
    const oi = wfields.indexOf('o'), ci = wfields.indexOf('clip');
    const wm = moves(rec, 'wash', 0, [['op', oi]], tC);
    if (wm.op) { put(`${prefix}.${ph}.wash.op.dur`, wm.op.dur, 'ms'); put(`${prefix}.${ph}.wash.op.delay`, wm.op.delay, 'ms'); put(`${prefix}.${ph}.wash.op.to`, wm.op.to, ''); }
    if (ci >= 0) {
      const rad = (rec.data.wash || []).map((row) => { const m = /circle\(([\d.]+)px/.exec(row?.[0]?.[ci] || ''); return m ? Number(m[1]) : NaN; });
      const mm = motion(rec.t, rad, { minTravel: 5 });
      if (mm) { put(`${prefix}.${ph}.wipe.dur`, mm.dur, 'ms', 'circular wipe radius'); put(`${prefix}.${ph}.wipe.delay`, mm.start - tC, 'ms'); put(`${prefix}.${ph}.wipe.ease`, nearestEase(mm.curve)?.name, ''); }
    }
  }
}

// ------------------------------------------------------------------ list hover (L1-L3, B07)
function analyzeList(Ls) {
  for (const ph of ['enter', 'leave']) {
    const rec = Ls[ph];
    if (!rec) continue;
    const tE = lastEvent(rec, 'pm');
    const icon = moves(rec, 'icon', 0, [['tx', 1, 0], ['ty', 1, 1], ['op', 2]], tE);
    for (const [c, x] of Object.entries(icon)) { put(`L.${ph}.icon.${c}.dur`, x.dur, 'ms'); put(`L.${ph}.icon.${c}.delay`, x.delay, 'ms'); put(`L.${ph}.icon.${c}.travel`, x.to - x.from, ''); put(`L.${ph}.icon.${c}.ease`, x.ease?.name, ''); CURVES[`L.${ph}.icon.${c}`] = x.curve; }
    // letters by their box (CSS translate and transforms both move the box; the same on both sites)
    putGroup(`L.${ph}.letters`, group(rec, 'letters', [['tx', 0, 1], ['ty', 0, 0]], tE, `L.${ph}.letters`), 'letter');
    const fields = rec.spec.probes.find((p) => p.id === 'image').what;
    const img = moves(rec, 'image', 0, [['sx', fields.indexOf('m'), 3], ['tx', fields.indexOf('m'), 0], ['ty', fields.indexOf('m'), 1], ...(fields.includes('o') ? [['op', fields.indexOf('o')]] : [])], tE);
    for (const [c, x] of Object.entries(img)) { put(`L.${ph}.image.${c}.dur`, x.dur, 'ms'); put(`L.${ph}.image.${c}.delay`, x.delay, 'ms'); put(`L.${ph}.image.${c}.range`, `${x.from}->${x.to}`, ''); }
    const l1 = moves(rec, 'line1', 0, [['tx', 2, 0], ['ty', 2, 1], ['op', 1]], tE);
    for (const [c, x] of Object.entries(l1)) { put(`L.${ph}.line.${c}.dur`, x.dur, 'ms'); put(`L.${ph}.line.${c}.range`, `${x.from}->${x.to}`, ''); }
  }
}

// ------------------------------------------------------------------ text reveals (T1-T3)
function analyzeReveal(Rv) {
  for (const at of Object.keys(Rv)) {
    const rec = Rv[at];
    if (!rec?.t) continue;
    const tW = firstEvent(rec, 'wh');
    const y = offsetSeries(rec);
    let settle = NaN;
    for (let f = y.length - 1; f > 0; f--) if (Math.abs(y[f] - y[f - 1]) > 0.5) { settle = rec.t[f]; break; }
    for (const [keyName] of rec.names || []) {
      const g = group(rec, keyName, TF.map(([a, , c]) => [a, 2, c]).map((x, i) => (TF[i][0] === 'op' ? ['op', 1] : x)), tW, `T.${keyName}`);
      putGroup(`T.${keyName}`, g, 'text piece');
      const ends = [];
      for (let i = 0; i < count(rec, keyName); i++) { const mv = moves(rec, keyName, i, [['ty', 2, 1], ['op', 1]], tW); for (const x of Object.values(mv)) ends.push(x.delay + x.dur); }
      put(`T.${keyName}.endAfterScrollStill`, median(ends) - (settle - tW), 'ms', 'positive: keeps animating after the scroll is still (time-based reveal)');
    }
  }
}

// ------------------------------------------------------------------ route (B09)
function analyzeRoute(Rt) {
  const rec = Rt.rec;
  if (!rec) return;
  const tC = firstEvent(rec, 'ck');
  const url = (rec.data.url || []).map((row) => row?.[0]?.[0]);
  const iU = url.findIndex((u) => u && u !== url[0]);
  put('B09.to', Rt.to, '');
  put('B09.urlChange', iU >= 0 ? rec.t[iU] - tC : NaN, 'ms', 'click to the address change');
  const oh = series(rec, 'overlay', 0, 0, 3), oo = series(rec, 'overlay', 0, 1);
  const vis = oh.map((h, f) => h > 0 && oo[f] > 0.01);
  const iOn = vis.indexOf(true);
  let iOff = -1; for (let f = vis.length - 1; f >= 0; f--) if (vis[f]) { iOff = f + 1 < vis.length ? f + 1 : -1; break; }
  put('B09.coverOn', iOn >= 0 ? rec.t[iOn] - tC : NaN, 'ms', 'click to the transition layer visible');
  put('B09.coverOff', iOff > 0 ? rec.t[iOff] - tC : NaN, 'ms', 'click to the transition layer gone (total)');
  const clipVals = new Set((rec.data.overlay || []).map((row) => row?.[0]?.[2]));
  put('B09.overlayClipVariants', clipVals.size, 'count');
  const ch = series(rec, 'canvas', 0, 0, 3);
  put('B09.canvasAlways', ch.every((h) => h > 0), 'bool', 'the main 3D canvas stays mounted');
  putGroup('B09.title', group(rec, 'title', TF, tC, 'B09.title'), 'new page title piece');
}

// ------------------------------------------------------------------ end of page (B11, S4)
function analyzeEnd(E) {
  const rec = E.rec;
  if (!rec) return;
  const wh = eventTimes(rec, 'wh');
  const w = series(rec, 'bar', 0, 0, 2), sx = series(rec, 'bar', 0, 1, 3);
  const fill = sx.some((x) => Number.isFinite(x) && Math.abs(x - 1) > 0.01) ? sx : w.map((x) => x / Math.max(...w.filter(Number.isFinite)));
  put('B11.to', E.to, '');
  const url = (rec.data.url || []).map((row) => row?.[0]?.[0]);
  const iU = url.findIndex((u) => u && u !== url[0]);
  const tF = wh[0];
  put('B11.triggerAfterFirstInput', iU >= 0 ? rec.t[iU] - tF : NaN, 'ms');
  put('B11.inputsToTrigger', iU >= 0 ? wh.filter((x) => x < rec.t[iU]).length : NaN, 'count', 'wheel notches at the end of the page until the next page opens');
  const f16 = wh[15] ? interp(rec.t, fill, wh[15] + 100) : NaN;
  put('B11.fillAfter16', f16, 'ratio', 'bar fill after 16 notches');
  const pauseStart = wh[15] ? wh[15] + 200 : NaN, pauseEnd = wh[16] || NaN;
  if (Number.isFinite(pauseStart) && Number.isFinite(pauseEnd)) put('B11.fillAfterPause', interp(rec.t, fill, pauseEnd - 20), 'ratio', 'fill after 1.8 s without input (decay)');
  const a = anchorDisp(rec);
  put('S4.overscrollMove', Math.max(...a.filter(Number.isFinite)) - Math.min(...a.filter(Number.isFinite)), 'px', 'content movement while at the end');
}

// ------------------------------------------------------------------ touch (C01-C02, M1-M6)
function analyzeTouch(T) {
  put('M.info', JSON.stringify(T.info), '');
  for (const ph of ['slow', 'flick', 'flickUp', 'fast']) {
    const rec = T[ph];
    if (!rec) continue;
    const y = offsetSeries(rec), t = rec.t;
    const ts = (rec.events || []).filter((e) => e[1] === 'ts'), te = (rec.events || []).filter((e) => e[1] === 'te');
    let tm = (rec.events || []).filter((e) => e[1] === 'tm');
    if (!tm.length) tm = (rec.events || []).filter((e) => e[1] === 'pm');
    const native = Math.max(...rec.win.map((w) => w[1])) - Math.min(...rec.win.map((w) => w[1])) > 2;
    put(`M.${ph}.native`, native, 'bool', 'the document scrolls natively');
    if (!ts.length || !te.length) continue;
    const t0 = ts[0][0], tE = te[te.length - 1][0];
    const finger = ts[0][3] - (tm.length ? tm[tm.length - 1][3] : ts[0][3]);
    const yAt = (tt) => interp(t, y, tt);
    const atEnd = yAt(tE) - yAt(t0);
    const yEnd = median(y.slice(-8));
    put(`M.${ph}.finger`, finger, 'px');
    put(`M.${ph}.followRatio`, atEnd / finger, 'ratio', 'content movement / finger movement at release');
    put(`M.${ph}.momentum`, yEnd - yAt(tE), 'px', 'travel after release');
    if (tm.length >= 3) {
      const a = tm[tm.length - 3], b = tm[tm.length - 1];
      const vRel = ((a[3] - b[3]) / Math.max(1, b[0] - a[0])) * 1000;
      put(`M.${ph}.releaseV`, vRel, 'px/s', 'finger speed over the last moves');
      put(`M.${ph}.glide`, (yEnd - yAt(tE)) / vRel, 's', 'momentum distance / release speed (1/lambda for an exponential glide)');
    }
    const iE = t.findIndex((x) => x >= tE);
    const remE = yEnd - y[iE];
    if (Math.abs(remE) > 2) put(`M.${ph}.lambda`, decayRate(t.slice(iE).map((x) => x - tE), y.slice(iE).map((v) => (yEnd - v) / remE), 0.05, 0.9), '1/s', 'momentum decay');
    let st = NaN; for (let i = t.length - 1; i >= iE; i--) if (Math.abs(y[i] - yEnd) > 2) { st = t[Math.min(t.length - 1, i + 1)] - tE; break; }
    put(`M.${ph}.settle`, st, 'ms', 'release to still');
  }
  if (T.tapMenu) {
    const rec = T.tapMenu;
    const tT = firstEvent(rec, 'ts') ?? firstEvent(rec, 'pd');
    const b = moves(rec, 'btn', 0, [['sx', 1, 3], ['bg', 2], ['op', 3]], tT);
    put('M.tap.feedback', Object.keys(b).length ? Object.entries(b).map(([c, x]) => `${c} ${x.from}->${x.to} ${x.dur}ms+${x.delay}`).join(', ') : 'none', '');
    analyzeMenu({ open: rec }, 'M.menu');
  }
}

// ------------------------------------------------------------------ frame strips (pixels): opening reveal, route cover
// screen uniformity per saved frame: share of pixels within 12 luminance levels of the frame median.
// A cover (loader, page transition) is nearly uniform whatever its colour, on light and dark sites.
function uniformity(name) {
  const fdir = path.join(args.out, `frames-${site}-${profile}`, name);
  if (!fs.existsSync(fdir)) return null;
  const out = [];
  for (const f of fs.readdirSync(fdir).filter((x) => x.endsWith('.png')).sort()) {
    const png = PNG.sync.read(fs.readFileSync(path.join(fdir, f)));
    const L = [];
    for (let i = 0; i < png.data.length; i += 28) L.push(0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]);
    const s = L.slice().sort((a, b) => a - b), med = s[s.length >> 1];
    out.push([Number(f.slice(2, 8)), L.filter((v) => Math.abs(v - med) < 12).length / L.length]);
  }
  return out;
}
function coverTimeline(u, t0) {
  const s = u.filter((x) => x[0] >= t0);
  if (s.length < 6) return {};
  const u0 = median(s.slice(0, 4).map((x) => x[1])), uEnd = median(s.slice(-4).map((x) => x[1]));
  const iClosed = s.findIndex((x) => x[1] >= 0.97 && x[1] > u0 + 0.03);
  if (iClosed < 0) return { u0, uEnd };
  let iStart = iClosed; while (iStart > 0 && s[iStart - 1][1] > u0 + 0.02) iStart--;
  let iHoldEnd = iClosed; while (iHoldEnd + 1 < s.length && s[iHoldEnd + 1][1] >= 0.97) iHoldEnd++;
  let iOpened = iHoldEnd; while (iOpened + 1 < s.length && s[iOpened][1] > uEnd + 0.03) iOpened++;
  return { u0, uEnd, closeStart: s[iStart][0] - t0, closed: s[iClosed][0] - t0, openStart: s[iHoldEnd][0] - t0, opened: s[iOpened][0] - t0 };
}

function analyzeFrames(F) {
  const ur = uniformity('route');
  if (ur) {
    const tl = coverTimeline(ur, 100);
    put('B09.u.coverStart', tl.closeStart, 'ms', 'click to the cover starting (uniformity method; includes folding an open menu)');
    put('B09.u.coverClose', tl.closed - tl.closeStart, 'ms', 'cover closing time (uniformity method)');
    put('B09.u.hold', tl.openStart - tl.closed, 'ms', 'covered while the next page loads (network dependent)');
    put('B09.u.reveal', tl.opened - tl.openStart, 'ms', 'cover opening time (uniformity method)');
    put('B09.u.total', tl.opened, 'ms');
  }
  const uo = uniformity('opening');
  if (uo) {
    const s = uo;
    let iLast = -1; for (let i = 0; i < s.length; i++) if (s[i][1] >= 0.97) iLast = i;
    const uEnd = median(s.slice(-4).map((x) => x[1]));
    if (iLast >= 0 && iLast < s.length - 1) {
      let iOpen = iLast; while (iOpen + 1 < s.length && s[iOpen][1] > uEnd + 0.03) iOpen++;
      put('B02.u.revealDur', s[iOpen][0] - s[iLast][0], 'ms', 'last uniform loader frame to the page (uniformity method)');
      put('B02.u.revealAt', s[iLast][0], 'ms', 'after navigation (warm)');
    } else put('B02.u.revealDur', 'no uniform loader frame', '', 'the opening is not a flat cover (3D name opening)');
  }
  // dark fraction over time: a cover closes when it rises past 0.9, opens when it falls below 0.1
  const timeline = (stats, t0) => {
    const s = stats.filter((x) => x[0] >= t0);
    const firstIdx = (pred, from = 0) => { for (let i = from; i < s.length; i++) if (pred(s[i])) return i; return -1; };
    const iDark = firstIdx((x) => x[2] >= 0.9);
    const out = {};
    if (iDark >= 0) {
      let iStart = iDark; while (iStart > 0 && s[iStart - 1][2] < s[iStart][2] - 0.005) iStart--;
      const iOpen = firstIdx((x) => x[2] <= 0.1, iDark);
      let iOpenStart = iOpen; while (iOpenStart > iDark && s[iOpenStart - 1][2] > s[iOpenStart][2] + 0.005) iOpenStart--;
      out.closeStart = s[iStart][0] - t0; out.closed = s[iDark][0] - t0;
      if (iOpen >= 0) { out.openStart = s[iOpenStart][0] - t0; out.opened = s[iOpen][0] - t0; }
    }
    return out;
  };
  if (F.opening) {
    const s = F.opening.stats;
    const iOpen = s.findIndex((x, i) => i > 3 && x[2] <= 0.1 && s.slice(0, i).some((y) => y[2] >= 0.9));
    let i0 = iOpen; while (i0 > 0 && s[i0 - 1][2] > s[i0][2] + 0.005) i0--;
    if (iOpen > 0) { put('B02.frames.revealDur', s[iOpen][0] - s[i0][0], 'ms', 'loader cover opening, from the first lighter frame to under 10 percent dark (screencast)'); put('B02.frames.revealAt', s[iOpen][0], 'ms', 'after navigation (warm)'); }
  }
  if (F.route) {
    const tl = timeline(F.route.stats, 100);
    put('B09.frames.coverStart', tl.closeStart, 'ms', 'click to the cover starting to close (includes folding an open menu)');
    put('B09.frames.coverClose', tl.closed - tl.closeStart, 'ms', 'cover closing time');
    put('B09.frames.hold', tl.openStart - tl.closed, 'ms', 'covered while the next page loads (network dependent)');
    put('B09.frames.reveal', tl.opened - tl.openStart, 'ms', 'cover opening time');
    put('B09.frames.total', tl.opened, 'ms', 'click to the new page revealed');
  }
}

// ------------------------------------------------------------------ frame times of every recording (B15)
function analyzeFrameTimes() {
  const deltas = [];
  const walkRec = (o, depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 4) return;
    if (Array.isArray(o.t) && o.t.length > 10 && o.spec) { for (let i = 1; i < o.t.length; i++) deltas.push(o.t[i] - o.t[i - 1]); return; }
    for (const v of Object.values(o)) walkRec(v, depth + 1);
  };
  for (const s of ['scroll', 'hero', 'menu', 'list', 'reveal', 'route', 'end']) walkRec(raw[s]);
  if (deltas.length < 50) return;
  const sorted = deltas.slice().sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  put('B15.frames', deltas.length, 'count', 'frames across all sampler recordings (the sampler adds its own work per frame)');
  put('B15.p50', q(0.5), 'ms'); put('B15.p90', q(0.9), 'ms'); put('B15.p99', q(0.99), 'ms');
  put('B15.late', (deltas.filter((d) => d > 25).length / deltas.length) * 100, '%', 'frames longer than 1.5 x 16.7 ms');
  put('B15.max', sorted[sorted.length - 1], 'ms', 'longest gap between two frames (a stall)');
  put('B15.stalls', deltas.filter((d) => d > 100).length, 'count', 'gaps over 100 ms');
}

if (raw.frames && !raw.frames.error) analyzeFrames(raw.frames);
analyzeFrameTimes();
if (raw.load && !raw.load.error) analyzeLoad(raw.load);
if (raw.scroll && !raw.scroll.error) analyzeScroll(raw.scroll);
if (raw.hero && !raw.hero.error) analyzeHero(raw.hero);
if (raw.pointer && !raw.pointer.error) analyzePointer(raw.pointer);
if (raw.menu && !raw.menu.error) analyzeMenu(raw.menu);
if (raw.list && !raw.list.error) analyzeList(raw.list);
if (raw.reveal && !raw.reveal.error) analyzeReveal(raw.reveal);
if (raw.route && !raw.route.error) analyzeRoute(raw.route);
if (raw.end && !raw.end.error) analyzeEnd(raw.end);
if (raw.touch && !raw.touch.error) analyzeTouch(raw.touch);
for (const s of ['load', 'scroll', 'hero', 'pointer', 'menu', 'list', 'reveal', 'route', 'end', 'touch']) if (raw[s]?.error) put(`error.${s}`, raw[s].error, '');

const result = { site, profile, recorded: raw.meta?.date, gpu: raw.meta?.gpu, metrics: M, curves: CURVES };
if (args.write) {
  fs.mkdirSync(args.write, { recursive: true });
  fs.writeFileSync(path.join(args.write, `${site}-${profile}.json`), JSON.stringify(result, null, 1));
}
if (args.print !== 'false') for (const [k, x] of Object.entries(M)) if (!args.filter || k.startsWith(args.filter)) console.log(`${k} = ${typeof x.v === 'string' ? x.v.slice(0, Number(args.w || 220)) : x.v} ${x.unit || ''}${x.note && args.notes ? '  // ' + x.note : ''}`);
