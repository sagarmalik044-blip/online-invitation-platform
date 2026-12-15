// Side check: what if the typed PDF (a) went through Tesseract OCR instead of the pdfjs text layer?
import fs from 'node:fs';
import { itemsToLines, rowsFromLines, evaluate } from './lib.mjs';
const raw = JSON.parse(fs.readFileSync('evidence/raw/tesseract-a-ocrcheck.json', 'utf8'));
const gt = JSON.parse(fs.readFileSync('samples/a_typed_pdf.gt.json', 'utf8'));
const run = raw.runs[0];
const lines = itemsToLines(run.items, { source: 'image' });
const rows = rowsFromLines(lines);
const ev = evaluate(rows, gt, gt.rows);
console.log(`a_typed_pdf via Tesseract OCR: name ${ev.stats.name.correct}/${ev.stats.name.total} phone ${ev.stats.phone.correct}/${ev.stats.phone.total} persons ${ev.stats.persons.correct}/${ev.stats.persons.total} core ${ev.core.accuracy_pct}% wall ${run.wall_seconds}s cpu ${run.cpu_seconds}s`);
if (ev.stats.name.wrong_values.length) console.log('wrong names:', JSON.stringify(ev.stats.name.wrong_values));
if (ev.stats.phone.wrong_values.length) console.log('wrong phones:', JSON.stringify(ev.stats.phone.wrong_values));
if (ev.extra_rows.length) console.log('extra rows:', ev.extra_rows.length);
fs.writeFileSync('evidence/a-ocrcheck.json', JSON.stringify({ run: { wall_seconds: run.wall_seconds, cpu_seconds: run.cpu_seconds, items: run.items.length }, evaluation: ev }, null, 1));
