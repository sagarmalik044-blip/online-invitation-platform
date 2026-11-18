/**
 * Pair text colours (L-34a): for every world of the given themes, derive the hero's words, lines, button and focus
 * colours from the world's own pair (centre = the deep colour, accent = the bright colour, light = its tint) and
 * write them into src/config/themes.json as `worlds.<id>.text`. The app applies them through `heroPairVars`
 * (src/theme/theme.ts); scripts/check-contrast.mjs checks every value. Run it again after changing a pair, or edit
 * the `text` block by hand (the contrast check still applies). Keeps the file's line endings.
 * Usage (prototype folder): node scripts/palette/pair-text.mjs fan [more theme ids]
 *
 * Rules: on a dark world the words are the pair's light tint, softer and muted steps move toward the centre (18 %
 * and 38 % at most) while keeping 7:1 and 5:1 on the centre and the edge; on a light world the ink is the accent
 * darkened by half, with steps of 20 % and 40 %; the strong line is the first step from the centre that reaches
 * 3.2:1; the button is the accent labelled in the deep colour (or the edge, or the light tint on a light world,
 * whichever reaches 4.5:1).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/config/themes.json');
const themeIds = process.argv.slice(2);
if (!themeIds.length) {
  console.error('usage: node scripts/palette/pair-text.mjs <theme id> [more]');
  process.exit(1);
}
const raw = readFileSync(file, 'utf8');
const data = JSON.parse(raw);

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
const mix = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1).toUpperCase()}`;
};
/** a step from `a` toward `b` of at most `cap` that still keeps `min` contrast on every background */
const towardMax = (a, b, min, bgs, cap = 1) => {
  let best = a;
  for (let i = 1; i <= Math.round(cap * 100); i++) {
    const c = mix(a, b, i / 100);
    if (bgs.every((g) => ratio(c, g) >= min)) best = c;
    else break;
  }
  return best;
};
/** the smallest step from `a` toward `b` that reaches `min` contrast against `a` */
const towardMin = (a, b, min) => {
  for (let i = 1; i <= 100; i++) {
    const c = mix(a, b, i / 100);
    if (ratio(c, a) >= min) return c;
  }
  return b;
};

const report = [];
for (const id of themeIds) {
  const t = data.themes[id];
  if (!t) throw new Error(`no theme ${id}`);
  for (const [wid, w] of Object.entries(t.worlds)) {
    const bgs = [w.center, w.edge];
    let text;
    if (w.surface === 'light') {
      const fg = mix(w.accent, '#000000', 0.5);
      text = {
        fg,
        fgSoft: towardMax(fg, w.center, 7, bgs, 0.2),
        fgMuted: towardMax(fg, w.center, 5, bgs, 0.4),
        line: mix(w.center, fg, 0.16),
        lineStrong: towardMin(w.center, fg, 3.2),
        raised: mix(w.center, '#FFFFFF', 0.35),
        glow: mix(w.center, '#FFFFFF', 0.45),
        glowHover: mix(w.center, w.accent, 0.08),
        buttonBg: w.accent,
        buttonFg: ratio(w.light, w.accent) >= 4.5 ? w.light : w.center,
        focus: w.accent,
      };
    } else {
      text = {
        fg: w.light,
        fgSoft: towardMax(w.light, w.center, 7, bgs, 0.18),
        fgMuted: towardMax(w.light, w.center, 5, bgs, 0.38),
        line: mix(w.center, w.light, 0.16),
        lineStrong: towardMin(w.center, w.light, 3.2),
        raised: mix(w.center, w.light, 0.07),
        glow: mix(w.center, w.light, 0.05),
        glowHover: mix(w.center, w.light, 0.1),
        buttonBg: w.accent,
        buttonFg: ratio(w.center, w.accent) >= 4.5 ? w.center : w.edge,
        focus: w.accent,
      };
    }
    w.text = text;
    const r = (a, b) => ratio(a, b).toFixed(2);
    report.push(
      `${id}.${wid.padEnd(13)} fg ${r(text.fg, w.center)}  soft ${r(text.fgSoft, w.center)}  muted ${r(text.fgMuted, w.center)}  accent ${r(w.accent, w.center)}  button ${r(text.buttonFg, text.buttonBg)}  lineStrong ${r(text.lineStrong, w.center)}`,
    );
  }
}
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
writeFileSync(file, JSON.stringify(data, null, 2).replace(/\n/g, eol) + eol);
console.log(report.join('\n'));
console.log('\nwrote', file, '- run node scripts/check-contrast.mjs next');
