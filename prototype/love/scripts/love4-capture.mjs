// LOVE-4 evidence: section heights, overflow, console and section captures at 1440×900 and 390×844,
// plus a reduced-motion sample. Read-only; no measuring method or tolerance is defined here.
// Usage: node scripts/love4-capture.mjs [tag] [url]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const tag = process.argv[2] || 'run';
const url = process.argv[3] || 'http://localhost:5300/';
const outDir = 'C:/Users/sagar/Downloads/ih-worktrees/love-4-evidence';
fs.mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const report = { url, tag, when: new Date().toISOString(), sections: {}, overflow: [], console: [], reduced: {}, shots: [] };

const SECS = ['header.site-header', '#hero', '#templates', '#inside', '#languages', '#shagun', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
const SHOT = ['#inside', '#languages', '#shagun', '#comparison', '#faq'];

async function open(width, height, reduced = 'no-preference') {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: reduced });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') report.console.push({ vp: `${width}x${height}`, type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.console.push({ vp: `${width}x${height}`, type: 'pageerror', text: String(e).slice(0, 300) }));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return page;
}

for (const [w, h] of [[1440, 900], [390, 844]]) {
  const page = await open(w, h);
  report.sections[`${w}x${h}`] = await page.evaluate((sels) => {
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (!el) { out[sel] = null; continue; }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      out[sel] = { top: Math.round(r.top + window.scrollY), height: Math.round(r.height), padTop: cs.paddingTop, padBottom: cs.paddingBottom };
    }
    return { secs: out, docHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, innerWidth: window.innerWidth };
  }, SECS);

  // overflow probe (same definition as scripts/measure.mjs)
  report.overflow.push(await page.evaluate((vp) => {
    const de = document.documentElement;
    const clipped = (el) => {
      let a = el.parentElement;
      while (a && a !== document.body) {
        const cs = getComputedStyle(a);
        if (/(hidden|clip|auto|scroll)/.test(cs.overflowX)) return true;
        a = a.parentElement;
      }
      return false;
    };
    const wide = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (clipped(el)) continue;
        wide.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    return { vp, scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, innerWidth: window.innerWidth, wide: wide.slice(0, 8) };
  }, `${w}x${h}`));

  await page.evaluate(() => { const h = document.querySelector('.site-header'); if (h) h.style.visibility = 'hidden'; });
  for (const sel of SHOT) {
    const el = await page.$(sel);
    if (!el) continue;
    const name = sel.replace(/^#/, '');
    const file = path.join(outDir, `${tag}-${w}-${name}.png`);
    await el.screenshot({ path: file });
    report.shots.push(file);
  }
  await page.evaluate(() => { const h = document.querySelector('.site-header'); if (h) h.style.visibility = ''; });

  await page.screenshot({ path: path.join(outDir, `${tag}-${w}-full.png`), fullPage: true });
  report.shots.push(path.join(outDir, `${tag}-${w}-full.png`));
  await page.close();
}

// 1280 × 900 overflow only
{
  const p = await open(1280, 900);
  report.overflow.push(await p.evaluate(() => {
    const de = document.documentElement;
    const clipped = (el) => {
      let a = el.parentElement;
      while (a && a !== document.body) {
        const cs = getComputedStyle(a);
        if (/(hidden|clip|auto|scroll)/.test(cs.overflowX)) return true;
        a = a.parentElement;
      }
      return false;
    };
    const wide = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (clipped(el)) continue;
        wide.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
      }
    }
    return { vp: '1280x900', scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, innerWidth: window.innerWidth, wide: wide.slice(0, 8) };
  }));
  await p.close();
}

// reduced motion at 1440
{
  const rm = await open(1440, 900, 'reduce');
  report.reduced = await rm.evaluate(() => {
    const cs = (sel, prop) => { const el = document.querySelector(sel); return el ? getComputedStyle(el)[prop] : null; };
    return {
      stickerAnim: cs('.sticker', 'animationName'),
      stripAnim: cs('.demo-strip-img', 'animationName'),
      langChipTransition: cs('.chip', 'transitionDuration'),
      storyVisDisplay: cs('.story-vis', 'display'),
      stepsOpen: [...document.querySelectorAll('.story-step')].map((d) => d.open),
    };
  });
  await rm.screenshot({ path: path.join(outDir, `${tag}-reduced-1440.png`), fullPage: true });
  await rm.close();
}

await browser.close();
const file = path.join(outDir, `${tag}-report.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
