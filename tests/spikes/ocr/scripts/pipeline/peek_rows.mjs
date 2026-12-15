import fs from 'node:fs';
const ex = JSON.parse(fs.readFileSync('evidence/extracted-rows.json', 'utf8'));
for (const eng of Object.keys(ex)) {
  for (const s of ['d_whatsapp', 'e_hinglish_devanagari', 'f_handwritten']) {
    if (!ex[eng][s]) continue;
    console.log('==', eng, s);
    for (const r of ex[eng][s].rows.slice(0, 15)) {
      console.log('  ', JSON.stringify({ n: r.name, p: r.phone_e164 || r.phone_raw, c: r.persons, line: r.raw_line.slice(0, 90) }));
    }
  }
}
