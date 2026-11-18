/**
 * WCAG 2.x contrast check of every text/background pair in src/config/themes.json.
 * Body text 4.5:1, large text and UI boundaries 3:1 (DESIGN_SYSTEM §2). Exit code 1 on any failure.
 * Run: node scripts/check-contrast.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(resolve(here, '../src/config/themes.json'), 'utf8'));

const lin = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

let fails = 0;
const rows = [];
const check = (theme, label, fg, bg, min) => {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) fails++;
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${theme.padEnd(8)} ${label.padEnd(40)} ${fg} on ${bg}  ${r.toFixed(2)}:1 (min ${min})`);
};

for (const [id, t] of Object.entries(data.themes)) {
  for (const [sid, s] of Object.entries(t.surfaces)) {
    for (const bgKey of ['bg', 'raised']) {
      check(id, `${sid}.fg on ${bgKey}`, s.fg, s[bgKey], 4.5);
      check(id, `${sid}.fgSoft on ${bgKey}`, s.fgSoft, s[bgKey], 4.5);
      check(id, `${sid}.fgMuted on ${bgKey}`, s.fgMuted, s[bgKey], 4.5);
      check(id, `${sid}.accent on ${bgKey}`, s.accent, s[bgKey], 4.5);
    }
    check(id, `${sid}.button label`, s.buttonFg, s.buttonBg, 4.5);
    check(id, `${sid}.focus ring on bg`, s.focus, s.bg, 3);
    check(id, `${sid}.lineStrong (control boundary)`, s.lineStrong, s.bg, 3);
  }
  for (const [wid, w] of Object.entries(t.worlds)) {
    const s = t.surfaces[w.surface];
    check(id, `world ${wid}: fg on centre`, s.fg, w.center, 4.5);
    check(id, `world ${wid}: fgSoft on centre`, s.fgSoft, w.center, 4.5);
    check(id, `world ${wid}: fg on edge`, s.fg, w.edge, 4.5);
    check(id, `world ${wid}: accent on centre (large)`, w.surface === 'light' ? s.accent : w.accent, w.center, 3);
    // a theme built in pairs (L-34a): the hero's own words, lines and button on its world
    const x = w.text;
    if (x) {
      for (const bg of ['center', 'edge']) {
        check(id, `world ${wid}: pair fg on ${bg}`, x.fg, w[bg], 4.5);
        check(id, `world ${wid}: pair fgSoft on ${bg}`, x.fgSoft, w[bg], 4.5);
        check(id, `world ${wid}: pair fgMuted on ${bg}`, x.fgMuted, w[bg], 4.5);
        check(id, `world ${wid}: pair accent (small text) on ${bg}`, w.accent, w[bg], 4.5);
      }
      check(id, `world ${wid}: pair button label`, x.buttonFg, x.buttonBg, 4.5);
      check(id, `world ${wid}: pair focus ring on centre`, x.focus, w.center, 3);
      check(id, `world ${wid}: pair lineStrong (control boundary)`, x.lineStrong, w.center, 3);
    }
  }
}
console.log(rows.join('\n'));
console.log(fails ? `\n${fails} pair(s) fail` : '\nall pairs pass');
process.exit(fails ? 1 : 0);
