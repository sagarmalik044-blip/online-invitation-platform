// Palette research (MASTER_PROMPT section 5.1): captures the first screen of luxury and award-winning
// home pages and extracts their colour structure with k-means in CIELAB. Captures stay in the out folder
// (third-party pages, outside the repository); only colour statistics go to qa/palette/research.json.
// Cookie banners are hidden in the capture with CSS (nothing is clicked or accepted). Sites that block
// automated browsers are skipped and listed; no bot protection is bypassed.
//   node scripts/palette/research.mjs --out <dir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { launch, newPage, outDir, parseArgs, sleep } from '../harness/lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = parseArgs();
const dir = path.join(outDir(args), 'palette');
fs.mkdirSync(dir, { recursive: true });

const SITES = [
  ['jewellery', 'Cartier', 'https://www.cartier.com/'],
  ['jewellery', 'Tiffany', 'https://www.tiffany.com/'],
  ['jewellery', 'Van Cleef & Arpels', 'https://www.vancleefarpels.com/'],
  ['jewellery', 'Bulgari', 'https://www.bulgari.com/'],
  ['jewellery', 'Graff', 'https://www.graff.com/'],
  ['watches', 'Patek Philippe', 'https://www.patek.com/'],
  ['watches', 'Rolex', 'https://www.rolex.com/'],
  ['couture', 'Dior', 'https://www.dior.com/'],
  ['couture', 'Chanel', 'https://www.chanel.com/'],
  ['couture', 'Valentino', 'https://www.valentino.com/'],
  ['couture', 'Elie Saab', 'https://www.eliesaab.com/'],
  ['bridal', 'Sabyasachi', 'https://sabyasachi.com/'],
  ['bridal', 'Manish Malhotra', 'https://www.manishmalhotra.in/'],
  ['bridal', 'Vera Wang', 'https://www.verawang.com/'],
  ['perfume', 'Byredo', 'https://www.byredo.com/'],
  ['perfume', 'Diptyque', 'https://www.diptyqueparis.com/'],
  ['perfume', 'Maison Francis Kurkdjian', 'https://www.franciskurkdjian.com/'],
  ['hospitality', 'Aman', 'https://www.aman.com/'],
  ['hospitality', 'The Leela', 'https://www.theleela.com/'],
  ['hospitality', 'Oberoi', 'https://www.oberoihotels.com/'],
  ['hospitality', 'Four Seasons', 'https://www.fourseasons.com/'],
  ['reference', 'Reference site', 'https://lusion.co/'],
];

// sRGB -> CIELAB (D65)
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
function lab(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

function kmeans(px, k = 8, iters = 14) {
  // px: [[L,a,b,r,g,b], ...]; deterministic init spread over lightness
  const sorted = px.slice().sort((p, q) => p[0] - q[0]);
  let C = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)].slice());
  let assign = new Array(px.length).fill(0);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < px.length; i++) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) { const d = (px[i][0] - C[j][0]) ** 2 + (px[i][1] - C[j][1]) ** 2 + (px[i][2] - C[j][2]) ** 2; if (d < bd) { bd = d; best = j; } }
      assign[i] = best;
    }
    const S = Array.from({ length: k }, () => [0, 0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < px.length; i++) { const s = S[assign[i]]; for (let d = 0; d < 6; d++) s[d] += px[i][d]; s[6]++; }
    C = S.map((s, j) => (s[6] ? s.slice(0, 6).map((v) => v / s[6]) : C[j]));
  }
  const counts = new Array(k).fill(0);
  for (const a of assign) counts[a]++;
  return C.map((c, j) => ({ L: c[0], a: c[1], b: c[2], C: Math.hypot(c[1], c[2]), hex: hex(c[3], c[4], c[5]), share: counts[j] / px.length })).filter((c) => c.share > 0.004).sort((p, q) => q.share - p.share);
}

function analyse(png) {
  const px = [];
  const step = 6;
  let dark = 0, light = 0, mid = 0, chromatic = 0, n = 0;
  for (let y = 0; y < png.height; y += step) for (let x = 0; x < png.width; x += step) {
    const i = (y * png.width + x) * 4;
    const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
    const L = lab(r, g, b);
    px.push([...L, r, g, b]);
    n++; if (L[0] < 20) dark++; else if (L[0] > 85) light++; else mid++;
    if (Math.hypot(L[1], L[2]) > 25) chromatic++;
  }
  const clusters = kmeans(px, 8);
  const accent = clusters.filter((c) => c.C > 25 && c.share > 0.01).sort((p, q) => q.C - p.C)[0] || null;
  return { dark: dark / n, mid: mid / n, light: light / n, chromatic: chromatic / n, ground: clusters[0], clusters, accent };
}

const HIDE = `[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],#onetrust-banner-sdk,#onetrust-consent-sdk,.onetrust-pc-dark-filter,[id*="didomi" i],[class*="didomi" i],[id*="usercentrics" i],[aria-label*="cookie" i],[class*="newsletter-popup" i],[class*="modal-backdrop" i]{display:none!important}`;

const browser = await launch();
const out = [];
for (const [cat, name, url] of SITES) {
  const { page, context } = await newPage(browser, 'desk-1x');
  const rec = { cat, name, url };
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    rec.status = resp ? resp.status() : 0;
    await sleep(6000);
    await page.addStyleTag({ content: HIDE }).catch(() => {});
    await sleep(600);
    const title = await page.title();
    const blocked = rec.status >= 400 || /access denied|forbidden|captcha|verify you are human|just a moment|attention required|robot/i.test(title + ' ' + (await page.evaluate(() => document.body?.innerText?.slice(0, 400) || '')));
    if (blocked) { rec.skipped = `blocked or error (HTTP ${rec.status})`; console.log(`skip ${name}: ${rec.skipped}`); out.push(rec); await context.close(); continue; }
    const file = path.join(dir, `${name.replace(/[^a-z0-9]+/gi, '_')}.png`);
    const buf = await page.screenshot({ path: file });
    const a = analyse(PNG.sync.read(buf));
    Object.assign(rec, { capture: path.basename(file), ...a });
    console.log(`${name.padEnd(26)} ground ${a.ground.hex} (L${a.ground.L.toFixed(0)}, ${(a.ground.share * 100).toFixed(0)}%) dark ${(a.dark * 100).toFixed(0)}% light ${(a.light * 100).toFixed(0)}% chromatic ${(a.chromatic * 100).toFixed(0)}% accent ${a.accent ? a.accent.hex + ' C' + a.accent.C.toFixed(0) : 'none'} | ${a.clusters.slice(0, 6).map((c) => c.hex + ' ' + (c.share * 100).toFixed(0) + '%').join(' ')}`);
  } catch (e) {
    rec.skipped = 'load failed: ' + e.message.split('\n')[0].slice(0, 80);
    console.log(`skip ${name}: ${rec.skipped}`);
  }
  out.push(rec);
  await context.close();
}
await browser.close();
const strip = (r) => ({ ...r, clusters: r.clusters?.map((c) => ({ hex: c.hex, share: +c.share.toFixed(3), L: +c.L.toFixed(1), C: +c.C.toFixed(1) })), ground: r.ground && { hex: r.ground.hex, L: +r.ground.L.toFixed(1), share: +r.ground.share.toFixed(3) }, accent: r.accent && { hex: r.accent.hex, C: +r.accent.C.toFixed(1), share: +r.accent.share.toFixed(3) } });
fs.mkdirSync(path.join(ROOT, 'qa/palette'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa/palette/research.json'), JSON.stringify({ generated: new Date().toISOString(), viewport: '1280x800', method: 'k-means (k=8) in CIELAB on every 6th pixel of the first screen; captures kept outside the repository', sites: out.map(strip) }, null, 1));
console.log('wrote qa/palette/research.json');
