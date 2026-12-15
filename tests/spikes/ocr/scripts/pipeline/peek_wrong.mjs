import fs from 'node:fs';
const m = JSON.parse(fs.readFileSync('evidence/metrics.json', 'utf8'));
for (const eng of Object.keys(m.results)) {
  if (eng === 'pdfjs-text-layer') continue;
  for (const s of Object.keys(m.results[eng])) {
    if (s.startsWith('__')) continue;
    const r = m.results[eng][s];
    const wv = [];
    for (const f of ['name', 'phone', 'persons']) {
      for (const w of r.stats[f].wrong_values) wv.push(`${f}: ${JSON.stringify(w)}`);
    }
    const extras = r.extra_rows.map(e => JSON.stringify({ n: e.name, p: e.phone, c: e.persons }));
    if (wv.length || extras.length) {
      console.log(`\n== ${eng} / ${s}  core=${r.core.accuracy_pct}%  wrong N/P/Persons=${r.stats.name.wrong}/${r.stats.phone.wrong}/${r.stats.persons.wrong} missed=${r.stats.name.missed}/${r.stats.phone.missed}/${r.stats.persons.missed}`);
      for (const x of wv) console.log('   ', x);
      for (const x of extras) console.log('    extra row:', x);
    }
  }
}
