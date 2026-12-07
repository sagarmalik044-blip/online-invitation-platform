// A03's colour-blind part: every pair that scripts/check-contrast.mjs checks, seen through protanopia, deuteranopia
// and tritanopia (Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB), must still meet the
// same minimum (body text 4.5:1, large text and boundaries 3:1). Writes qa/results/colour-blind.json.
//   node scripts/qa/colour-blind.mjs   (from prototype/web)
import fs from 'node:fs';
import path from 'node:path';

const WEB = process.cwd();
const data = JSON.parse(fs.readFileSync(path.join(WEB, 'src/config/themes.json'), 'utf8'));
const M = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
const lin = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
};
const clamp = (v) => Math.min(1, Math.max(0, v));
const lumAs = (hex, m) => {
  const [r, g, b] = rgb(hex);
  const R = m ? clamp(m[0] * r + m[1] * g + m[2] * b) : r;
  const G = m ? clamp(m[3] * r + m[4] * g + m[5] * b) : g;
  const B = m ? clamp(m[6] * r + m[7] * g + m[8] * b) : b;
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
};
const ratio = (a, b, m) => {
  const [x, y] = [lumAs(a, m), lumAs(b, m)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// the same pairs as scripts/check-contrast.mjs
const pairs = [];
const add = (theme, label, fg, bg, min) => pairs.push({ theme, label, fg, bg, min });
for (const [id, t] of Object.entries(data.themes)) {
  for (const [sid, s] of Object.entries(t.surfaces)) {
    for (const bgKey of ['bg', 'raised']) {
      add(id, `${sid}.fg on ${bgKey}`, s.fg, s[bgKey], 4.5);
      add(id, `${sid}.fgSoft on ${bgKey}`, s.fgSoft, s[bgKey], 4.5);
      add(id, `${sid}.fgMuted on ${bgKey}`, s.fgMuted, s[bgKey], 4.5);
      add(id, `${sid}.accent on ${bgKey}`, s.accent, s[bgKey], 4.5);
    }
    add(id, `${sid}.button label`, s.buttonFg, s.buttonBg, 4.5);
    add(id, `${sid}.focus ring on bg`, s.focus, s.bg, 3);
    add(id, `${sid}.lineStrong (control boundary)`, s.lineStrong, s.bg, 3);
  }
  for (const [wid, w] of Object.entries(t.worlds)) {
    const s = t.surfaces[w.surface];
    add(id, `world ${wid}: fg on centre`, s.fg, w.center, 4.5);
    add(id, `world ${wid}: fgSoft on centre`, s.fgSoft, w.center, 4.5);
    add(id, `world ${wid}: fg on edge`, s.fg, w.edge, 4.5);
    add(id, `world ${wid}: accent on centre (large)`, w.surface === 'light' ? s.accent : w.accent, w.center, 3);
    const x = w.text;
    if (x) {
      for (const bg of ['center', 'edge']) {
        add(id, `world ${wid}: pair fg on ${bg}`, x.fg, w[bg], 4.5);
        add(id, `world ${wid}: pair fgSoft on ${bg}`, x.fgSoft, w[bg], 4.5);
        add(id, `world ${wid}: pair fgMuted on ${bg}`, x.fgMuted, w[bg], 4.5);
        add(id, `world ${wid}: pair accent (small text) on ${bg}`, w.accent, w[bg], 4.5);
      }
      add(id, `world ${wid}: pair button label`, x.buttonFg, x.buttonBg, 4.5);
      add(id, `world ${wid}: pair focus ring on centre`, x.focus, w.center, 3);
      add(id, `world ${wid}: pair lineStrong (control boundary)`, x.lineStrong, w.center, 3);
    }
  }
}
const at = new Date().toISOString();
const results = [];
for (const [name, m] of Object.entries(M)) {
  const fails = pairs.filter((p) => ratio(p.fg, p.bg, m) < p.min);
  const worst = pairs.map((p) => ({ p, r: ratio(p.fg, p.bg, m) / p.min })).sort((a, b) => a.r - b.r)[0];
  const value = fails.length
    ? `${fails.length} of ${pairs.length} pairs under their minimum, e.g. ${fails[0].theme} ${fails[0].label} ${ratio(fails[0].fg, fails[0].bg, m).toFixed(2)}:1 (min ${fails[0].min})`
    : `${pairs.length} pairs pass; the closest is ${worst.p.theme} ${worst.p.label} at ${(worst.r * worst.p.min).toFixed(2)}:1 (min ${worst.p.min})`;
  results.push({ source: 'script', at, id: 'A03', check: `contrast of every pair seen with ${name} (Machado 2009, full severity)`, value, tolerance: 'the same minimum as check-contrast.mjs for every pair', status: fails.length ? 'FAIL' : 'PASS', evidence: 'scripts/qa/colour-blind.mjs', note: '' });
  console.log(`${fails.length ? 'FAIL' : 'PASS'}  ${name}: ${value}`);
  for (const f of fails.slice(0, 12)) console.log(`   ${f.theme} ${f.label} ${f.fg} on ${f.bg} ${ratio(f.fg, f.bg, m).toFixed(2)} (min ${f.min})`);
}
fs.writeFileSync(path.join(WEB, 'qa/results/colour-blind.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
