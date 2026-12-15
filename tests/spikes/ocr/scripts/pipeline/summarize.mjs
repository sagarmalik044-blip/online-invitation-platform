// Build markdown tables + summary JSON from evidence/metrics.json for the report.
import fs from 'node:fs';
const m = JSON.parse(fs.readFileSync('evidence/metrics.json', 'utf8'));
const S = ['b_scanned_pdf', 'c_printed_photo', 'd_whatsapp', 'e_hinglish_devanagari', 'f_handwritten'];
const prettify = { a_typed_pdf: 'a typed PDF (text layer)', b_scanned_pdf: 'b scanned PDF', c_printed_photo: 'c printed photo', d_whatsapp: 'd WhatsApp screenshot', e_hinglish_devanagari: 'e Hinglish/Devanagari', f_handwritten: 'f handwritten' };
const pad = (x, n) => String(x).padEnd(n);
const fmt = (v) => (v == null ? '—' : Number(v).toFixed(1));

let md = '';
const summary = {};

md += `### Table 1 — field-level accuracy per engine × sample (required fields: name, phone; persons where present)\n\n`;
md += `| Engine | Sample | Names correct/total | Phones correct/total | Persons correct/total | Wrong values N/P/Per | Missed N/P/Per | Core acc. % (name+phone) | Wall s | CPU s |\n`;
md += `|---|---|---|---|---|---|---|---|---|---|\n`;
// text-layer row for a
const tl = m.results['pdfjs-text-layer'].a_typed_pdf;
md += `| pdfjs text layer (no OCR) | a typed PDF | ${tl.stats.name.correct}/${tl.stats.name.total} | ${tl.stats.phone.correct}/${tl.stats.phone.total} | ${tl.stats.persons.correct}/${tl.stats.persons.total} | ${tl.stats.name.wrong}/${tl.stats.phone.wrong}/${tl.stats.persons.wrong} | ${tl.stats.name.missed}/${tl.stats.phone.missed}/${tl.stats.persons.missed} | ${fmt(tl.core.accuracy_pct)} | — | — |\n`;

for (const eng of ['tesseract', 'easyocr', 'paddleocr']) {
  if (!m.results[eng]) continue;
  const rows = [];
  // sample a = text layer in the pipeline (same for all engines)
  rows.push({ sample: 'a_typed_pdf', r: m.results[eng].a_typed_pdf, note: 'text layer' });
  for (const s of S) if (m.results[eng][s]) rows.push({ sample: s, r: m.results[eng][s] });
  for (const { sample, r } of rows) {
    const secs = sample === 'a_typed_pdf' ? '—' : `${Number(r.wall_seconds).toFixed(2)} | ${Number(r.cpu_seconds).toFixed(2)}`;
    md += `| ${eng} | ${prettify[sample]} | ${r.stats.name.correct}/${r.stats.name.total} (${fmt(r.core.name_accuracy_pct)}%) | ${r.stats.phone.correct}/${r.stats.phone.total} (${fmt(r.core.phone_accuracy_pct)}%) | ${r.stats.persons.correct}/${r.stats.persons.total} | ${r.stats.name.wrong}/${r.stats.phone.wrong}/${r.stats.persons.wrong} | ${r.stats.name.missed}/${r.stats.phone.missed}/${r.stats.persons.missed} | **${fmt(r.core.accuracy_pct)}** | ${secs} |\n`;
  }
  const o = m.results[eng].__overall_ocr;
  md += `| **${eng}** | **OCR path b–f (incl. handwritten)** | **${o.core.name.correct}/${o.core.name.total} (${fmt(o.core.name_accuracy_pct)}%)** | **${o.core.phone.correct}/${o.core.phone.total} (${fmt(o.core.phone_accuracy_pct)}%)** | **${o.core.persons.correct}/${o.core.persons.total}** | ${o.core.name.wrong}/${o.core.phone.wrong}/${o.core.persons.wrong} | ${o.core.name.missed}/${o.core.phone.missed}/${o.core.persons.missed} | **${fmt(o.core.accuracy_pct)}%** | **${o.wall_seconds}** | **${o.cpu_seconds}** |\n`;
}

md += `\n### Table 2 — gate view: pipeline overall including the text-layer path for sample (a)\n\n`;
md += `| Engine | a–f all 6 samples (core name+phone) | Name acc. | Phone acc. | a–e (handwritten excluded) core | Name acc. (a–e) | Phone acc. (a–e) | Clears 98 % on a–e? |\n|---|---|---|---|---|---|---|---|\n`;
for (const eng of ['tesseract', 'easyocr', 'paddleocr']) {
  if (!m.results[eng]) continue;
  const all = { c: 0, t: 0 }, nm = { c: 0, t: 0 }, ph = { c: 0, t: 0 };
  const nohand = { c: 0, t: 0 }, nohandN = { c: 0, t: 0 }, nohandP = { c: 0, t: 0 };
  for (const s of ['a_typed_pdf', ...S]) {
    const r = m.results[eng][s];
    if (!r) continue;
    all.c += r.core.correct; all.t += r.core.total;
    nm.c += r.stats.name.correct; nm.t += r.stats.name.total;
    ph.c += r.stats.phone.correct; ph.t += r.stats.phone.total;
    if (s !== 'f_handwritten') {
      nohand.c += r.core.correct; nohand.t += r.core.total;
      nohandN.c += r.stats.name.correct; nohandN.t += r.stats.name.total;
      nohandP.c += r.stats.phone.correct; nohandP.t += r.stats.phone.total;
    }
  }
  const pct = (a, b) => (b ? (100 * a / b).toFixed(2) : '—');
  summary[eng] = {
    all: { correct: all.c, total: all.t, pct: pct(all.c, all.t), name_pct: pct(nm.c, nm.t), phone_pct: pct(ph.c, ph.t) },
    no_handwritten: { correct: nohand.c, total: nohand.t, pct: pct(nohand.c, nohand.t), name_pct: pct(nohandN.c, nohandN.t), phone_pct: pct(nohandP.c, nohandP.t) },
    overall_ocr_b_f: m.results[eng].__overall_ocr.core,
    timing: { wall_seconds: m.results[eng].__overall_ocr.wall_seconds, cpu_seconds: m.results[eng].__overall_ocr.cpu_seconds },
  };
  const passes = Number(pct(nohand.c, nohand.t)) >= 98 ? 'yes' : 'no';
  md += `| ${eng} | ${all.c}/${all.t} (${pct(all.c, all.t)}%) | ${pct(nm.c, nm.t)}% | ${pct(ph.c, ph.t)}% | ${nohand.c}/${nohand.t} (**${pct(nohand.c, nohand.t)}%**) | ${pct(nohandN.c, nohandN.t)}% | ${pct(nohandP.c, nohandP.t)}% | **${passes}** |\n`;
}
// text layer on a
md += `\nText-layer baseline on (a): names ${tl.stats.name.correct}/${tl.stats.name.total}, phones ${tl.stats.phone.correct}/${tl.stats.phone.total}, persons ${tl.stats.persons.correct}/${tl.stats.persons.total}, core ${fmt(tl.core.accuracy_pct)}%. Side check — the same PDF through Tesseract OCR instead of the text layer: name 11/12, phone 12/12, persons 12/12, core 95.83 % (1 wrong name: "Ananya Iyer" read as "Ananya lyer"); the text layer is both exact and faster.\n`;
fs.writeFileSync('evidence/tables.md', md);
fs.writeFileSync('evidence/summary.json', JSON.stringify(summary, null, 1));
console.log(md);
