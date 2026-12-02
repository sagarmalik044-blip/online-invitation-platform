// Home QA sweep (E01 and P2-16..P2-20, 2026-12-02): walks Home in steps of 0.75 of a screen checking horizontal
// overflow (and a phone's zoom-out), records console errors, audits the DOM (alt text, named buttons and links,
// labelled fields, duplicate ids, labelled sections) and saves one screenshot per new section.
//   pnpm build && pnpm preview   (port 5174), then from prototype/web:
//   node scripts/qa/home-sweep.mjs [profile=desk-1x|touch] [route=en|hi] [query, e.g. ?tier=2d] [outDir]
// Screenshots go to outDir (default: the system temp folder), never into the repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, newPage, sleep } from '../harness/lib/browser.mjs';

const [profile = 'desk-1x', lang = 'en', query = '', outArg] = process.argv.slice(2);
const route = lang === 'hi' ? '/hi/' : '/';
const out = outArg || path.join(os.tmpdir(), 'ih-qa');
fs.mkdirSync(out, { recursive: true });
const tag = `${profile}-${lang}${query.replace(/[^a-z0-9]+/gi, '-')}`;

const browser = await launch();
const { page, context } = await newPage(browser, profile);
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message.slice(0, 200)}`));
await page.goto(`http://localhost:5174${route}${query}`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
await sleep(800);
const base = await page.evaluate(() => ({ iw: innerWidth, ih: innerHeight, tier: document.documentElement.className, lang: document.documentElement.lang }));
const H = await page.evaluate(() => document.documentElement.scrollHeight);
const issues = [];
for (let y = 0; y < H; y += Math.round(base.ih * 0.75)) {
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
  await sleep(240);
  const st = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight }));
  if (st.sw > st.iw + 1 || st.iw !== base.iw || st.ih !== base.ih) issues.push(`overflow at y=${y}: scrollWidth ${st.sw}, viewport ${st.iw}x${st.ih}`);
}
const audit = await page.evaluate(() => {
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim() || (e.getAttribute('aria-labelledby') ? 'labelledby' : '') || (e.title || '');
  const bad = [];
  document.querySelectorAll('main img').forEach((i) => { if (!i.hasAttribute('alt')) bad.push(`img without alt: ${i.src.slice(-40)}`); });
  document.querySelectorAll('main button, main a[href]').forEach((b) => { if (!b.closest('[aria-hidden="true"]') && !name(b)) bad.push(`unnamed ${b.tagName.toLowerCase()} ${b.className}`); });
  document.querySelectorAll('main input').forEach((i) => {
    if (i.type === 'radio') { if (!i.closest('label') || !i.closest('label').textContent.trim()) bad.push(`radio without label ${i.name}`); return; }
    const lab = (i.id && document.querySelector(`label[for="${i.id}"]`)) || i.closest('label') || i.getAttribute('aria-label');
    if (!lab) bad.push(`input without label ${i.className}`);
  });
  const ids = {};
  document.querySelectorAll('[id]').forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
  Object.entries(ids).forEach(([k, n]) => { if (n > 1) bad.push(`duplicate id ${k} x${n}`); });
  // a section is named by aria-labelledby (its heading) or aria-label (the journey)
  document.querySelectorAll('main section').forEach((s) => {
    const by = s.getAttribute('aria-labelledby');
    if (!(by && document.getElementById(by)) && !s.getAttribute('aria-label')) bad.push(`section without a name: ${s.id || s.className}`);
  });
  return { bad, h1: document.querySelectorAll('main h1').length };
});
const ids = ['capabilities', 'collections', 'how', 'customise', 'assistant', 'personalise', 'gifts', 'gallery', 'families', 'faq', 'celebrate', 'start'];
for (const id of ids) {
  const b = await page.evaluate((i) => { const e = document.getElementById(i); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; }, id);
  if (!b) { issues.push(`missing section #${id}`); continue; }
  const y = id === 'how' || id === 'celebrate' ? b.top + (b.h - base.ih) * 0.95 : b.top + Math.max(0, (b.h - base.ih) / 2);
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.round(y));
  await sleep(1700);
  await page.screenshot({ path: path.join(out, `${tag}-${id}.png`) });
}
console.log(JSON.stringify({ base, pageHeight: H, issues: issues.slice(0, 12), audit, logs: logs.slice(0, 12), screenshots: out }, null, 1));
await context.close();
await browser.close();
