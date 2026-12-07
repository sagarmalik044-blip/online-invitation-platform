// B9 check: the template formats as design prototypes (L-39; what each holds and how it is sold is L-39a, open).
//  - the printable card: one A5 page made from the template and the event data for this guest, in their language; its
//    QR code reads back to the guest's own invitation; printing gives exactly one page; axe;
//  - the 3D layer: nothing of it is downloaded before the tap; after the tap a canvas over the page that takes no input,
//    gone when its time is up; none with reduced motion; none without `&fx=3d`;
//  - the video: scripts/formats/video.mjs makes a WebM from the same page.
//   node scripts/qa/formats-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const require = createRequire(path.join(WEB, 'package.json'));
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/formats-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const W = { en: read('src/invite/content/en.json'), hi: read('src/invite/content/hi.json') };
const L3 = read('src/invite/config.json').formats.layer3d;
const AXE = path.join(WEB, 'node_modules/axe-core/axe.min.js');
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${String(value).slice(0, 260)}`);
};
const browser = await launch();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));

// ---------------------------------------------------------------- the printable card
for (const lang of ['en', 'hi']) {
  const context = await browser.newContext({ viewport: { width: 900, height: 1100 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  watch(page);
  await page.goto(`${B}/invite/?g=k7x2qa&lang=${lang}&format=card`, { waitUntil: 'networkidle' });
  await page.locator('.ic-card-qr-code[data-qr="ready"]').waitFor({ timeout: 10000 });
  await sleep(500);
  const card = await page.evaluate(() => ({
    names: document.querySelector('.ic-card-names')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    when: document.querySelector('.ic-card-when')?.textContent?.trim() ?? '',
    scan: document.querySelector('.ic-card-qr figcaption')?.textContent?.trim() ?? '',
    lang: document.documentElement.lang,
    w: document.querySelector('.ic-card')?.getBoundingClientRect().width ?? 0,
  }));
  const png = PNG.sync.read(await page.locator('.ic-card-qr-code').screenshot());
  const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? '';
  const want = `${B}/invite/?g=k7x2qa&lang=${lang}`;
  ok(`card (${lang}): the couple, the main function, the guest's words; its QR opens the guest's invitation`, card.names.includes('&') && card.when.length > 10 && card.scan === W[lang].cardScan && card.lang === lang && qr === want, `${card.names} | ${card.when} | QR ${qr}`);
  await page.screenshot({ path: path.join(out, `card-${lang}.png`), fullPage: true });
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(out, `card-${lang}.pdf`), pdf);
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString('latin1'));
  // A5 is 148 x 210 mm = 419.5 x 595.3 pt
  const a5 = box && Math.abs(Number(box[1]) - 419.5) < 2 && Math.abs(Number(box[2]) - 595.3) < 2;
  ok(`card (${lang}): printing gives one A5 page`, pages === 1 && !!a5, `${pages} page(s), ${box ? `${box[1]} x ${box[2]} pt` : 'no media box'}`);
  if (lang === 'en') {
    await page.emulateMedia({ media: 'screen' });
    await page.addScriptTag({ path: AXE });
    const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} ${x.nodes[0]?.target?.join(' ')}`));
    ok('card: axe, no serious or critical violation', v.length === 0, v.join(' | ') || 'clean');
  }
  await context.close();
}

// ---------------------------------------------------------------- the 3D layer after the tap
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
{
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  watch(page);
  const chunks = [];
  page.on('request', (r) => /\/assets\/(layer3d|three)[^/]*\.js$/.test(r.url()) && chunks.push({ url: r.url(), at: Date.now() }));
  await page.goto(`${B}/invite/?g=k7x2qa&fx=3d`, { waitUntil: 'networkidle' });
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
  await page.reload({ waitUntil: 'networkidle' });
  await sleep(500);
  const before = chunks.length;
  const tapAt = Date.now();
  await page.tap('.ic-open');
  await sleep(1500);
  const layer = await page.evaluate(() => {
    const c = document.querySelector('canvas.ic-3d');
    if (!c) return null;
    const cs = getComputedStyle(c);
    const r = c.getBoundingClientRect();
    return { pe: cs.pointerEvents, w: Math.round(r.width), h: Math.round(r.height), hidden: c.getAttribute('aria-hidden') };
  });
  ok('3D layer: nothing of it before the tap; after the tap a full-screen canvas that takes no input and is hidden from screen readers', before === 0 && chunks.some((c) => c.at >= tapAt) && layer?.pe === 'none' && layer.w === 390 && layer.h === 844 && layer.hidden === 'true', `${before} before, ${chunks.length} after; ${JSON.stringify(layer)}`);
  await page.screenshot({ path: path.join(out, 'layer3d.png') });
  const endSec = Math.max(L3.petalsSec, L3.ringsSec + L3.holdSec + L3.fadeSec) + 1.5;
  await sleep(endSec * 1000 - 1500);
  const gone = await page.evaluate(() => !document.querySelector('canvas.ic-3d'));
  ok(`3D layer: gone when its time is up (${endSec.toFixed(1)} s)`, gone, gone ? 'removed' : 'still there');
  await context.close();
}
for (const [label, opts, q] of [
  ['with reduced motion', { reducedMotion: 'reduce' }, '&fx=3d'],
  ['without &fx=3d', {}, ''],
]) {
  const context = await browser.newContext({ ...phone, ...opts });
  const page = await context.newPage();
  watch(page);
  const chunks = [];
  page.on('request', (r) => /\/assets\/(layer3d|three)[^/]*\.js$/.test(r.url()) && chunks.push(r.url()));
  await page.goto(`${B}/invite/?g=k7x2qa${q}`, { waitUntil: 'networkidle' });
  await sleep(400);
  await page.tap('.ic-open');
  await sleep(2000);
  const canvas = await page.evaluate(() => !!document.querySelector('canvas.ic-3d'));
  ok(`3D layer: none ${label}, and nothing of three.js downloaded`, !canvas && chunks.length === 0, `canvas ${canvas}; three.js chunks ${chunks.length}`);
  await context.close();
}
await browser.close();

// ---------------------------------------------------------------- the video
{
  const r = spawnSync(process.execPath, [path.join(WEB, 'scripts/formats/video.mjs'), out], { cwd: WEB, encoding: 'utf8', timeout: 180000 });
  const line = (r.stdout || '').split('\n').find((l) => /video format/.test(l)) ?? (r.stderr || '').slice(-200);
  ok('video: a WebM from the same page (9:16)', r.status === 0, line);
}

ok('no script errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 0);
fs.writeFileSync(path.join(out, 'formats-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
