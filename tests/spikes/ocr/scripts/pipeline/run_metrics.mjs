// Evaluate the rules pipeline per engine x sample against ground truth (OD-34 fields: name, phone, persons).
// Run: node scripts/pipeline/run_metrics.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { itemsToLines, rowsFromLines, evaluate, round2 } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPIKE = path.resolve(HERE, '..', '..');
const SAMPLES = path.join(SPIKE, 'samples');
const RAW = path.join(SPIKE, 'evidence', 'raw');

const SAMPLE_KEYS = ['a_typed_pdf', 'b_scanned_pdf', 'c_printed_photo', 'd_whatsapp', 'e_hinglish_devanagari', 'f_handwritten'];
const ENGINES = ['tesseract', 'easyocr', 'paddleocr'];

const gt = {};
for (const k of SAMPLE_KEYS) gt[k] = JSON.parse(fs.readFileSync(path.join(SAMPLES, k + '.gt.json'), 'utf8'));

const pdfjsA = JSON.parse(fs.readFileSync(path.join(RAW, 'pdfjs_text_layer.json'), 'utf8'));
const pdfjsALines = itemsToLines(pdfjsA.pages[0].items, { source: 'text_layer' });
const pdfjsB = JSON.parse(fs.readFileSync(path.join(RAW, 'pdfjs_text_layer_b.json'), 'utf8'));

const meta = {
  generated_at: new Date().toISOString(),
  pdfjs: { version: pdfjsA.version, sample_a_text_chars: pdfjsA.total_chars, sample_b_text_chars: pdfjsB.total_chars },
  engines: {},
};
const results = {}; // results[engine][sample]
const rawDetails = {};

// Text-layer baseline on sample (a)
const tlRows = rowsFromLines(pdfjsALines);
const tlEval = evaluate(tlRows, gt.a_typed_pdf, gt.a_typed_pdf.rows);
results['pdfjs-text-layer'] = { a_typed_pdf: { ...tlEval, source: 'pdf_text_layer', lines: pdfjsALines, rows: tlRows } };

for (const eng of ENGINES) {
  const p = path.join(RAW, eng + '.json');
  if (!fs.existsSync(p)) continue;
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  meta.engines[eng] = {
    version: raw.version || raw.versions || null,
    config: raw.config || null,
    init: raw.init || null,
    timings: {},
  };
  results[eng] = {};
  for (const k of SAMPLE_KEYS) {
    if (k === 'a_typed_pdf') {
      // pipeline path: PDF text layer first (no OCR call for the typed PDF)
      results[eng][k] = {
        ...tlEval,
        source: 'pdf_text_layer (engine not invoked)',
        lines: pdfjsALines,
        rows: tlRows,
      };
      continue;
    }
    const run = raw.runs.find((r) => r.sample === k);
    if (!run) continue;
    const lines = itemsToLines(run.items, { source: 'image' });
    const rows = rowsFromLines(lines);
    const ev = evaluate(rows, gt[k], gt[k].rows);
    results[eng][k] = {
      ...ev,
      source: 'ocr',
      lines,
      rows,
      wall_seconds: run.wall_seconds,
      cpu_seconds: run.cpu_seconds,
      lang: run.langs || run.lang || run.paddle_lang,
    };
    meta.engines[eng].timings[k] = { wall_seconds: run.wall_seconds, cpu_seconds: run.cpu_seconds };
  }
  // Overall (OCR-required samples b-f)
  const agg = { total: 0, attempts: 0, correct: 0, wrong: 0, missed: 0 };
  const aggBy = { name: { total: 0, correct: 0, wrong: 0, missed: 0 }, phone: { total: 0, correct: 0, wrong: 0, missed: 0 }, persons: { total: 0, correct: 0, wrong: 0, missed: 0 } };
  let wall = 0, cpu = 0;
  for (const k of SAMPLE_KEYS.slice(1)) {
    const r = results[eng][k];
    if (!r) continue;
    for (const f of ['name', 'phone', 'persons']) {
      aggBy[f].total += r.stats[f].total;
      aggBy[f].correct += r.stats[f].correct;
      aggBy[f].wrong += r.stats[f].wrong;
      aggBy[f].missed += r.stats[f].missed;
    }
    agg.total += r.core.total; agg.attempts += r.core.attempts;
    agg.correct += r.core.correct; agg.wrong += r.core.wrong; agg.missed += r.core.missed;
    wall += r.wall_seconds || 0; cpu += r.cpu_seconds || 0;
  }
  results[eng].__overall_ocr = {
    samples: SAMPLE_KEYS.slice(1),
    core: {
      ...agg,
      total_fields: agg.total,
      name_accuracy_pct: aggBy.name.total ? round2(100 * aggBy.name.correct / aggBy.name.total) : null,
      phone_accuracy_pct: aggBy.phone.total ? round2(100 * aggBy.phone.correct / aggBy.phone.total) : null,
      accuracy_pct: agg.total ? round2(100 * agg.correct / agg.total) : null,
      persons_accuracy_pct: aggBy.persons.total ? round2(100 * aggBy.persons.correct / aggBy.persons.total) : null,
      persons: aggBy.persons,
      name: aggBy.name,
      phone: aggBy.phone,
    },
    wall_seconds: round2(wall),
    cpu_seconds: round2(cpu),
  };
}

// Write JSON output (strip bulky line/row arrays into a separate file; metrics.json stays compact)
const compact = { meta, results: {} };
for (const eng of Object.keys(results)) {
  compact.results[eng] = {};
  for (const k of Object.keys(results[eng])) {
    const r = results[eng][k];
    const { lines, rows, ...rest } = r;
    compact.results[eng][k] = rest;
  }
}
fs.writeFileSync(path.join(SPIKE, 'evidence', 'metrics.json'), JSON.stringify(compact, null, 1));

// Keep extracted rows for inspection
const extracted = {};
for (const eng of Object.keys(results)) {
  extracted[eng] = {};
  for (const k of Object.keys(results[eng])) {
    if (results[eng][k].rows) extracted[eng][k] = { lines: results[eng][k].lines, rows: results[eng][k].rows };
  }
}
fs.writeFileSync(path.join(SPIKE, 'evidence', 'extracted-rows.json'), JSON.stringify(extracted, null, 1));

// Print summary table
const pad = (s, n) => String(s).padEnd(n);
const pct = (x) => (x == null ? '  -  ' : x.toFixed(2).padStart(6) + '%');
console.log('TEXT-LAYER (pdfjs) on a_typed_pdf:',
  `name ${tlEval.stats.name.correct}/${tlEval.stats.name.total}`, `phone ${tlEval.stats.phone.correct}/${tlEval.stats.phone.total}`,
  `core ${pct(tlEval.core.accuracy_pct)}`, `persons ${tlEval.stats.persons.correct}/${tlEval.stats.persons.total}`);
for (const eng of ENGINES) {
  if (!results[eng]) { console.log('\n[missing engine raw]', eng); continue; }
  console.log('\n==', eng, JSON.stringify(meta.engines[eng].version));
  for (const k of SAMPLE_KEYS.slice(1)) {
    const r = results[eng][k];
    if (!r) continue;
    console.log(`${pad(k, 22)} names ${r.stats.name.correct}/${r.stats.name.total} phones ${r.stats.phone.correct}/${r.stats.phone.total} persons ${r.stats.persons.correct}/${r.stats.persons.total} | core ${pct(r.core.accuracy_pct)} | wrong N/P ${r.stats.name.wrong}/${r.stats.phone.wrong} missed N/P ${r.stats.name.missed}/${r.stats.phone.missed} extra ${r.extra_rows.length} | ${r.wall_seconds}s wall ${r.cpu_seconds}s cpu`);
  }
  const o = results[eng].__overall_ocr.core;
  console.log(`${pad('OVERALL b-f', 22)} names ${o.name.correct}/${o.name.total} (${pct(o.name_accuracy_pct)}) phones ${o.phone.correct}/${o.phone.total} (${pct(o.phone_accuracy_pct)}) combined ${o.correct}/${o.total} (${pct(o.accuracy_pct)}) persons ${o.persons.correct}/${o.persons.total} | wall ${results[eng].__overall_ocr.wall_seconds}s cpu ${results[eng].__overall_ocr.cpu_seconds}s`);
}
