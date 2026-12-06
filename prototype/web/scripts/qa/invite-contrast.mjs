// Invitation website (L-38): contrast of every piece of text against what is really behind it (the painted art
// included). Same method as contrast-rendered.mjs: the page is rendered with all text made transparent, the pixels
// under each text box are read, and the text colour is compared with the median and the worst tenth of them
// (WCAG AA: 4.5:1, or 3:1 for large text, 24px or 18.66px bold). A box passes when its median meets AA; a worst
// tenth below AA is listed as a warning. The falling petals are hidden while measuring.
//   node scripts/qa/invite-contrast.mjs [query, default "?g=k7x2qa"] [WxH, default 390x844]
//   (from prototype/web, preview on 5174; in Git Bash prefix MSYS_NO_PATHCONV=1)
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const { PNG } = createRequire(path.join(process.cwd(), 'package.json'))('pngjs');
const query = process.argv[2] ?? '?g=k7x2qa';
const [w, h] = (process.argv[3] ?? '390x844').split('x').map(Number);
const browser = await launch();
const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700, locale: 'en-GB' });
const page = await context.newPage();
await page.goto(`http://localhost:5174/invite/${query}`, { waitUntil: 'networkidle' });
await sleep(800);
// a page without the gateway (after the event, a link page) is measured as it opens; the FAQ answers are opened
if (await page.$('.ic-open')) {
  await page.click('.ic-open');
  await sleep(3200);
} else {
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
}
// one slow pass, so every reveal and lazy picture has come in
for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 400) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await sleep(200);
}
await sleep(1200);
const items = await page.evaluate(() => {
  const out = [];
  const all = document.querySelectorAll('main *, .ic-bar *');
  for (const el of all) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (el.closest('[aria-hidden="true"]') && !el.closest('.ic-gal-item.is-on')) continue; // turned-away gallery photos
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fixed = !!el.closest('.ic-bar');
    out.push({
      tag: el.tagName.toLowerCase(),
      cls: (el.className && typeof el.className === 'string' ? el.className : '').split(' ').filter(Boolean).slice(0, 2).join('.'),
      text: el.textContent.trim().slice(0, 28),
      color: cs.color,
      size: parseFloat(cs.fontSize),
      weight: +cs.fontWeight || 400,
      top: r.top + (fixed ? 0 : scrollY),
      left: r.left,
      w: r.width,
      h: r.height,
      fixed,
    });
  }
  return out;
});
await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}.ic-petals{display:none!important}' });
const parse = (c) => {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  const s = c.match(/color\(srgb ([^)]+)\)/);
  if (s) {
    const p = s[1].split(/[ /]+/).filter(Boolean).map(Number);
    return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
  }
  return [0, 0, 0, 1];
};
const lin = (v) => {
  v /= 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rows = [];
for (const it of items) {
  let y = it.top;
  if (!it.fixed) {
    const sy = Math.max(0, it.top - 120);
    await page.evaluate((v) => window.scrollTo(0, v), sy);
    await sleep(120);
    y = it.top - (await page.evaluate(() => scrollY));
  }
  const clip = { x: Math.max(0, it.left), y: Math.max(0, y), width: Math.min(w - Math.max(0, it.left), it.w), height: Math.min(h - Math.max(0, y), it.h) };
  if (clip.width < 2 || clip.height < 2) continue;
  const png = PNG.sync.read(await page.screenshot({ clip }));
  const [tr, tg, tb, ta] = parse(it.color);
  const rs = [];
  for (let i = 0; i < png.data.length; i += 4) {
    const br = png.data[i], bg = png.data[i + 1], bb = png.data[i + 2];
    // the text colour as it lands on this pixel (alpha blended), against the pixel
    const fr = tr * ta + br * (1 - ta), fg = tg * ta + bg * (1 - ta), fb = tb * ta + bb * (1 - ta);
    rs.push(ratio(L(fr, fg, fb), L(br, bg, bb)));
  }
  rs.sort((a, b) => a - b);
  const median = rs[Math.floor(rs.length / 2)];
  const worst = rs[Math.floor(rs.length / 10)];
  const large = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700);
  const need = large ? 3 : 4.5;
  // pass: the median meets AA; a worst tenth below AA is a warning (busy painted backgrounds), to judge on screenshots
  rows.push({ ...it, median: +median.toFixed(2), worstTenth: +worst.toFixed(2), need, pass: median >= need, warn: median >= need && worst < need });
}
await browser.close();
const fails = rows.filter((r) => !r.pass);
for (const r of fails) console.log(`FAIL ${r.tag}.${r.cls} "${r.text}" ${r.size}px median ${r.median} worst tenth ${r.worstTenth} (needs ${r.need})`);
for (const r of rows.filter((x) => x.warn)) console.log(`WARN ${r.tag}.${r.cls} "${r.text}" ${r.size}px median ${r.median} worst tenth ${r.worstTenth} (needs ${r.need})`);
const low = [...rows].sort((a, b) => a.median / a.need - b.median / b.need).slice(0, 6);
console.log('lowest margins:');
for (const r of low) console.log(`  ${r.tag}.${r.cls} "${r.text}" median ${r.median} worst tenth ${r.worstTenth} (needs ${r.need})`);
console.log(`${rows.length - fails.length} of ${rows.length} text boxes pass`);
