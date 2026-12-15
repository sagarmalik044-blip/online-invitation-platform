// HYGIENE-1 evidence — read-only DOM snapshot for the "no behaviour change" proof of P-20.
// Captures the rendered copy, every aria-label/alt/title attribute, the document title/meta
// and the 1440 section heights so the before/after builds can be compared exactly.
// Usage: node scripts/hygiene1-snapshot.mjs <tag> [url]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'snap';
const base = (process.argv[3] || 'http://localhost:5300').replace(/\/$/, '');
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/hygiene1-evidence';
fs.mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const consoleMsgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push({ type: m.type(), text: m.text().slice(0, 300) }); });
page.on('pageerror', (e) => consoleMsgs.push({ type: 'pageerror', text: String(e).slice(0, 300) }));
await page.goto(base + '/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(450);

const snap = await page.evaluate(() => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const attrs = [];
  for (const el of document.querySelectorAll('[aria-label],[alt],[title],[aria-labelledby],[aria-describedby]')) {
    const row = { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 60) };
    for (const a of ['aria-label', 'alt', 'title', 'aria-labelledby', 'aria-describedby']) {
      if (el.hasAttribute(a)) row[a] = el.getAttribute(a);
    }
    attrs.push(row);
  }
  const q = (sel) => document.querySelector(sel);
  const SECS = ['header.site-header', '#hero', '#templates', '#inside', '#languages', '#shagun', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
  const secs = {};
  for (const sel of SECS) {
    const el = q(sel);
    if (!el) { secs[sel] = null; continue; }
    const r = el.getBoundingClientRect();
    secs[sel] = { top: Math.round(r.top + window.scrollY), height: Math.round(r.height * 100) / 100 };
  }
  return {
    title: document.title,
    lang: document.documentElement.getAttribute('lang'),
    metaDescription: q('meta[name="description"]')?.getAttribute('content') ?? null,
    themeColor: q('meta[name="theme-color"]')?.getAttribute('content') ?? null,
    noscript: norm(q('noscript')?.textContent),
    text: document.body.innerText,
    attrCount: attrs.length,
    attrs,
    secs,
    docHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    demoHits: (document.body.innerText + '\n' + document.documentElement.outerHTML).match(/demo|prototype|sample/gi) ?? [],
  };
});

// raw HTML head as served (title/meta/noscript without JS changes)
const html = await (await fetch(base + '/')).text();
const out = { tag, base, when: new Date().toISOString(), servedHtmlHead: (html.match(/<head>[\s\S]*?<\/head>/) || [''])[0], servedHtmlLen: html.length, consoleMsgs, snap };
fs.writeFileSync(path.join(outDir, `snapshot-${tag}.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ tag, title: snap.title, metaDescription: snap.metaDescription, noscript: snap.noscript, attrCount: snap.attrCount, textLen: snap.text.length, docHeight: snap.docHeight, secs: snap.secs, console: consoleMsgs.length, demoHits: snap.demoHits.length }, null, 1));
await browser.close();
