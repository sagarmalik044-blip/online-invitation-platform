// LOVE-10 language sweep (read-only): heights @1440 and overflow @1440/1280/1024/390 for all 7 languages + hero captures.
import path from 'node:path';
import { chromium } from 'playwright-core';
const base = (process.argv[2] || 'http://localhost:5312').replace(/\/$/, '');
const out = 'C:/Users/sagar/Downloads/ih-worktrees/love-10-evidence';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const SECS = ['header.site-header', '#hero', '#templates', '#inside', '#languages', '#shagun', '#how-it-works', '#plans', '#atelier', '#reviews', '#comparison', '#faq', 'footer.site-footer'];
const LANGS = ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te'];
const res = {};
for (const w of [1440, 1280, 1024, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 120)); });
  page.on('pageerror', (e) => logs.push('pageerror ' + String(e).slice(0, 120)));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  for (const code of LANGS) {
    await page.evaluate((c) => { try { localStorage.setItem('ih.lang', c); } catch {} }, code);
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    const m = await page.evaluate(({ sels, w }) => {
      const de = document.documentElement;
      const wide = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') continue;
          let a = el.parentElement, clipped = false;
          while (a && a !== document.body) { const c2 = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(c2.overflowX)) { clipped = true; break; } a = a.parentElement; }
          if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)}:${Math.round(r.left)}-${Math.round(r.right)}`);
        }
      }
      const headerEls = [...document.querySelectorAll('.header-inner > *, .header-end > *')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => { const r = e.getBoundingClientRect(); return { c: String(e.className).split(' ')[0], x: Math.round(r.x), r: Math.round(r.right), y: Math.round(r.y), h: Math.round(r.height) }; });
      const heights = {};
      if (w === 1440) for (const s of sels) heights[s] = +((document.querySelector(s)?.getBoundingClientRect().height ?? -1).toFixed(1));
      return { sw: de.scrollWidth, cw: de.clientWidth, doc: de.scrollHeight, wide: wide.slice(0, 4), headerEls, heights };
    }, { sels: SECS, w });
    res[`${w}-${code}`] = m;
    if (w === 1440) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(out, `sweep-1440-${code}-hero.png`), clip: { x: 0, y: 0, width: 1440, height: 900 } });
    }
  }
  if (logs.length) console.log('console', w, logs.slice(0, 5));
  await ctx.close();
}
await browser.close();
for (const w of [1440, 1280, 1024, 390]) {
  for (const code of LANGS) {
    const m = res[`${w}-${code}`];
    console.log(`${w} ${code}: sw=${m.sw}/${m.cw} doc=${m.doc} wide=${m.wide.length ? m.wide.join(',') : '0'} header=${JSON.stringify(m.headerEls)}`);
  }
}
for (const code of LANGS) {
  const h = res[`1440-${code}`].heights;
  console.log('H1440', code, JSON.stringify(h));
}
