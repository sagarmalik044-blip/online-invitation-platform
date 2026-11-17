/**
 * Builds src/scenes/wordmark/glyphs.json: outlines of the Latin letters of the headline font
 * (Bricolage Grotesque, SIL Open Font License 1.1, from @fontsource-variable/bricolage-grotesque),
 * instanced at the same optical size and weight the DOM headlines use, plus kerning between letters.
 *
 * The OFL allows embedding and converting the font's outlines in a product; the font name is
 * not used for the generated data. Run: node scripts/build-wordmark-glyphs.mjs
 * (dev only; fontkit is a dev dependency and is not shipped to the browser).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fontkit = require('fontkit');

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const src = resolve(root, 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2');
const out = resolve(root, 'src/scenes/wordmark/glyphs.json');

const AXES = { opsz: 96, wght: 660 };
// fontkit cannot instance variations straight from WOFF2, so decode to TrueType first (wawoff2, MIT)
const wawoff2 = require('wawoff2');
const ttf = Buffer.from(await wawoff2.decompress(readFileSync(src)));
const base = fontkit.create(ttf);
const font = base.getVariation(AXES);

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const r = (n) => Math.round(n * 10) / 10;

function pathString(glyph) {
  const parts = [];
  for (const c of glyph.path.commands) {
    const a = c.args.map(r);
    if (c.command === 'moveTo') parts.push(`M${a[0]} ${a[1]}`);
    else if (c.command === 'lineTo') parts.push(`L${a[0]} ${a[1]}`);
    else if (c.command === 'quadraticCurveTo') parts.push(`Q${a[0]} ${a[1]} ${a[2]} ${a[3]}`);
    else if (c.command === 'bezierCurveTo') parts.push(`C${a[0]} ${a[1]} ${a[2]} ${a[3]} ${a[4]} ${a[5]}`);
    else if (c.command === 'closePath') parts.push('Z');
  }
  return parts.join('');
}

const glyphs = {};
for (const ch of letters) {
  const run = font.layout(ch);
  const g = run.glyphs[0];
  glyphs[ch] = { adv: r(run.positions[0].xAdvance), d: pathString(g) };
}

// kerning: difference between the pair's laid-out advance and the plain advances
const kern = {};
for (const a of letters) {
  for (const b of letters) {
    const run = font.layout(a + b);
    const diff = r(run.positions[0].xAdvance - glyphs[a].adv);
    if (Math.abs(diff) >= 1) kern[a + b] = diff;
  }
}

const data = {
  _source: 'Bricolage Grotesque (variable), SIL Open Font License 1.1; outlines instanced at opsz 96, wght 660 by scripts/build-wordmark-glyphs.mjs',
  upm: base.unitsPerEm,
  ascent: base.ascent,
  descent: base.descent,
  capHeight: base.capHeight,
  xHeight: base.xHeight,
  space: r(font.layout(' ').positions[0].xAdvance),
  glyphs,
  kern,
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data));
console.log(`wrote ${out}: ${Object.keys(glyphs).length} glyphs, ${Object.keys(kern).length} kerning pairs, ${JSON.stringify(data).length} bytes`);
