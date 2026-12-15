// Shared rules-only pipeline for OCR-SPIKE-1: word boxes -> lines -> rows -> fields -> metrics.
// No LLM, no product imports. Deterministic rules only (OD-34).
import { parsePhoneNumberFromString } from 'libphonenumber-js';

// ---------- text normalisation ----------
export function normalizeName(s) {
  if (s == null) return '';
  return String(s)
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?|/\\\-–—]+/, '')
    .replace(/[\s.,;:!?|/\\\-–—]+$/, '')
    .toLowerCase()
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

export function nameSimilarity(a, b) {
  const x = normalizeName(a), y = normalizeName(b);
  if (!x || !y) return 0;
  const d = levenshtein(x, y);
  return 1 - d / Math.max(x.length, y.length);
}

// ---------- phone rules (India, libphonenumber-js) ----------
// Accepts: +91 90000 00001, +91-90000-00001, 9000000001, 090000 00001, 90000 00001.
export const PHONE_RE = /(?<!\d)(?:\+?91[\s.\-]?)?0?[6-9](?:[\s.\-]?\d){9}(?!\d)/g;

export function toE164(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  let candidate = null;
  if (digits.length === 12 && digits.startsWith('91')) candidate = '+' + digits;
  else if (digits.length === 11 && digits.startsWith('0')) candidate = '+91' + digits.slice(1);
  else if (digits.length === 10) candidate = '+91' + digits;
  if (!candidate) return null;
  try {
    const p = parsePhoneNumberFromString(candidate, 'IN');
    if (p && p.isValid()) return p.number; // E.164
    return null;
  } catch {
    return null;
  }
}

// ---------- word boxes -> lines (skew-aware row clustering) ----------
function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function estimateSkew(items, height) {
  // Estimate the row slope k (dy/dx) from horizontally adjacent items.
  // For every item, pair it with the next item to its right; keep pairs whose vertical
  // offset is consistent with a small rotation (<= ~7.5 deg) and take the median slope.
  // A screenshot with right-hand timestamps cannot fool this: aligned rows give slope 0.
  const byX = [...items].sort((a, b) => a.x0 - b.x0);
  const slopes = [];
  for (let i = 0; i < byX.length; i++) {
    const a = byX[i];
    const axc = (a.x0 + a.x1) / 2, ayc = (a.y0 + a.y1) / 2;
    let best = null; // nearest item to the right whose vertical offset fits a small rotation
    for (let j = 0; j < byX.length; j++) {
      if (j === i) continue;
      const b = byX[j];
      if (b.x0 < a.x1 - 4) continue; // must start to the right of a
      const dx = (b.x0 + b.x1) / 2 - axc;
      if (dx < height * 1.0) continue;
      const dy = (b.y0 + b.y1) / 2 - ayc;
      if (Math.abs(dy) > 0.13 * dx + height * 0.35) continue;
      const gap = b.x0 - a.x1;
      if (!best || gap < best.gap) best = { gap, slope: dy / dx };
    }
    if (best) slopes.push(best.slope);
  }
  if (slopes.length < 5) return 0;
  slopes.sort((x, y) => x - y);
  const med = slopes[Math.floor(slopes.length / 2)];
  return Math.abs(med) < 0.012 ? 0 : Math.max(-0.13, Math.min(0.13, med));
}

export function itemsToLines(items, { source = 'image' } = {}) {
  const clean = (items || [])
    .filter((it) => it && typeof it.text === 'string' && it.text.trim())
    .map((it) => ({
      text: it.text.trim(),
      x0: Number(it.x0), y0: Number(it.y0), x1: Number(it.x1), y1: Number(it.y1),
      conf: it.conf == null ? 1 : Number(it.conf),
    }))
    .filter((it) => [it.x0, it.y0, it.x1, it.y1].every(Number.isFinite) && it.x1 > it.x0 && it.y1 > it.y0);
  if (!clean.length) return [];
  const height = median(clean.map((it) => it.y1 - it.y0)) || 20;
  const k = source === 'text_layer' ? 0 : estimateSkew(clean, height);
  const tol = height * 0.55;
  const pts = clean.map((it) => {
    const xc = (it.x0 + it.x1) / 2, yc = (it.y0 + it.y1) / 2;
    return { it, xc, yp: yc - k * xc, h: it.y1 - it.y0 };
  });
  pts.sort((a, b) => a.yp - b.yp);
  const clusters = [];
  for (const p of pts) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(p.yp - last.sum / last.n) <= tol * 0.75) {
      last.items.push(p.it); last.sum += p.yp; last.n += 1;
    } else {
      clusters.push({ sum: p.yp, n: 1, items: [p.it] });
    }
  }
  const lines = clusters.map((c) => {
    const parts = c.items.sort((a, b) => a.x0 - b.x0);
    return {
      text: parts.map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim(),
      x0: Math.min(...parts.map((p) => p.x0)), y0: Math.min(...parts.map((p) => p.y0)),
      x1: Math.max(...parts.map((p) => p.x1)), y1: Math.max(...parts.map((p) => p.y1)),
      conf: parts.reduce((s, p) => s + p.conf, 0) / parts.length,
    };
  });
  // lines are sorted top-to-bottom in image coordinates (yp increases downward = already ascending)
  return lines;
}

// ---------- line text -> fields (rules) ----------
const HEADER_WORDS = new Set(['name', 'phone', 'persons', 'person', 'mobile', 'number', 'count', 'नाम', 'फोन', 'फ़ोन', 'नम्बर', 'नंबर']);

function cleanNamePart(prefix) {
  let s = prefix.replace(/\s+/g, ' ').trim();
  // leading serial / bullet / numbering
  for (let i = 0; i < 3; i++) {
    const before = s;
    s = s.replace(/^[\s•·*\-–—]+/, '');
    s = s.replace(/^\(?\d{1,3}\)?[.):\-–—]\s*/, '');
    s = s.replace(/^\d{1,3}\s+(?=\p{L})/u, '');
    if (s === before) break;
  }
  // trailing separators between name and phone
  s = s.replace(/[\s\-–—:|,;/]+$/, '');
  // quotes / stray punctuation at both ends
  s = s.replace(/^[\s"'`“”‘’]+|[\s"'`“”‘’]+$/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.length > 64) return null;
  if (/\d/.test(s)) return null;
  if (!/\p{L}/u.test(s)) return null;
  if (HEADER_WORDS.has(s.toLowerCase())) return null;
  return s;
}

function parsePersons(suffix) {
  if (!suffix) return null;
  const s = suffix.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  // Chat screenshots may append a timestamp after "(4)"; prefer a parenthesised count.
  const paren = s.match(/\((\d{1,2})\)/);
  if (paren) {
    const n = Number(paren[1]);
    return Number.isInteger(n) && n >= 1 && n <= 99 ? n : null;
  }
  // allow "4", "- 4", "| 4", ": 4" and nothing else after it
  const m = s.match(/^(?:[|:\-–—,.]|\()?\s*(\d{1,2})\s*\)?\s*[.)]?$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  return n;
}

export function parseLine(text) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const re = new RegExp(PHONE_RE.source, 'g');
  let m = re.exec(s);
  let rawPhone = null, start = -1, end = -1;
  if (m) {
    rawPhone = m[0];
    start = m.index;
    end = m.index + m[0].length;
  } else {
    // fallback: a garbled phone still makes the line a candidate guest row if it has
    // a digit-run of >= 8 digits and at least one letter before it.
    const fb = s.match(/\d[\d\s\-–—]{6,}\d/);
    if (!fb) return null;
    const digits = fb[0].replace(/\D/g, '');
    if (digits.length < 8) return null;
    rawPhone = fb[0];
    start = fb.index;
    end = fb.index + fb[0].length;
  }
  const prefix = s.slice(0, start);
  const suffix = s.slice(end);
  const name = cleanNamePart(prefix);
  const phone_e164 = toE164(rawPhone);
  const persons = parsePersons(suffix);
  return {
    name,
    phone_raw: rawPhone,
    phone_e164,
    persons,
    raw_line: s,
    confidence: null,
  };
}

export function rowsFromLines(lines) {
  const rows = [];
  const seen = new Set();
  for (const line of lines) {
    const f = parseLine(line.text);
    if (!f) continue;
    if (!f.name && !f.phone_raw) continue;
    const dedupeKey = f.phone_e164 || f.phone_raw;
    if (dedupeKey && seen.has(dedupeKey)) continue;
    if (dedupeKey) seen.add(dedupeKey);
    rows.push({ ...f, line_conf: line.conf });
  }
  return rows;
}

// ---------- evaluation vs ground truth ----------
export function evaluate(extracted, gt, gtRows) {
  const rows = gtRows || gt.rows;
  const fields = ['name', 'phone', 'persons'];
  const stats = {};
  for (const f of fields) stats[f] = { total: 0, attempts: 0, correct: 0, wrong: 0, missed: 0, wrong_values: [] };
  const pairs = [];
  const scorePair = (gi, ej) => {
    const g = rows[gi], e = extracted[ej];
    let sc = 0;
    const gPhone = g.phone_e164, ePhone = e.phone_e164;
    if (ePhone && gPhone && ePhone === gPhone) sc += 100;
    if (normalizeName(e.name) && normalizeName(e.name) === normalizeName(g.name)) sc += 60;
    const sim = nameSimilarity(e.name, g.name);
    if (sim >= 0.5) sc += sim * 30;
    if (g.persons != null && e.persons === g.persons) sc += 5;
    sc += Math.max(0, 3 - Math.abs(gi - ej) * 0.5);
    return sc;
  };
  for (let gi = 0; gi < rows.length; gi++) {
    for (let ej = 0; ej < extracted.length; ej++) {
      pairs.push({ gi, ej, sc: scorePair(gi, ej) });
    }
  }
  pairs.sort((a, b) => b.sc - a.sc || a.gi - b.gi || a.ej - b.ej);
  const usedG = new Set(), usedE = new Set(), match = new Map();
  for (const p of pairs) {
    if (p.sc < 12) continue;
    if (usedG.has(p.gi) || usedE.has(p.ej)) continue;
    usedG.add(p.gi); usedE.add(p.ej); match.set(p.gi, p.ej);
  }
  const extra = [];
  for (let ej = 0; ej < extracted.length; ej++) if (!usedE.has(ej)) extra.push(extracted[ej]);

  for (let gi = 0; gi < rows.length; gi++) {
    const g = rows[gi];
    const ej = match.get(gi);
    const e = ej != null ? extracted[ej] : null;
    // name
    stats.name.total += 1;
    if (!e || !e.name) { stats.name.missed += 1; }
    else {
      stats.name.attempts += 1;
      if (normalizeName(e.name) === normalizeName(g.name)) stats.name.correct += 1;
      else { stats.name.wrong += 1; stats.name.wrong_values.push({ gt: g.name, got: e.name }); }
    }
    // phone
    const gPhone = g.phone_e164;
    if (gPhone) {
      stats.phone.total += 1;
      if (!e || (!e.phone_e164 && !e.phone_raw)) { stats.phone.missed += 1; }
      else {
        stats.phone.attempts += 1;
        if (e.phone_e164 === gPhone) stats.phone.correct += 1;
        else { stats.phone.wrong += 1; stats.phone.wrong_values.push({ gt: gPhone, got: e.phone_e164 || e.phone_raw }); }
      }
    }
    // persons (only where GT has it)
    if (g.persons != null) {
      stats.persons.total += 1;
      if (!e || e.persons == null) { stats.persons.missed += 1; }
      else {
        stats.persons.attempts += 1;
        if (e.persons === g.persons) stats.persons.correct += 1;
        else { stats.persons.wrong += 1; stats.persons.wrong_values.push({ gt: g.persons, got: e.persons }); }
      }
    }
  }
  const core = {
    total: stats.name.total + stats.phone.total,
    attempts: stats.name.attempts + stats.phone.attempts,
    correct: stats.name.correct + stats.phone.correct,
    wrong: stats.name.wrong + stats.phone.wrong,
    missed: stats.name.missed + stats.phone.missed,
    accuracy_pct: rows.length ? round2(100 * (stats.name.correct + stats.phone.correct) / (stats.name.total + stats.phone.total)) : 0,
    name_accuracy_pct: stats.name.total ? round2(100 * stats.name.correct / stats.name.total) : null,
    phone_accuracy_pct: stats.phone.total ? round2(100 * stats.phone.correct / stats.phone.total) : null,
  };
  return { stats, core, extra_rows: extra.map((e) => ({ name: e.name, phone: e.phone_e164 || e.phone_raw, persons: e.persons, line: e.raw_line })), extracted_count: extracted.length, gt_count: rows.length };
}

export function round2(x) { return Math.round(x * 100) / 100; }
