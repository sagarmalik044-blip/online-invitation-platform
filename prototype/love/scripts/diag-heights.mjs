// Diagnostic: section heights of our build (localhost:5300) and the live reference at several viewports.
// Usage: node scripts/diag-heights.mjs
import { chromium } from 'playwright-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const targets = [
  { name: 'ours', url: 'http://localhost:5300/' },
  { name: 'ref', url: 'https://loveinvite.in/' },
];
const viewports = [
  { w: 1440, h: 900 },
  { w: 762, h: 428 },
  { w: 390, h: 844 },
];
const sel = {
  header: 'header',
  hero: '#hero',
  templates: '#templates',
  inside: '#inside',
  'how-it-works': '#how-it-works',
  plans: '#plans',
  atelier: '#atelier',
  reviews: '#reviews',
  comparison: '#comparison',
  faq: '#faq',
  footer: 'footer',
};

const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const out = {};
for (const vp of viewports) {
  out[`${vp.w}x${vp.h}`] = {};
  for (const t of targets) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(t.url, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => console.log('goto', t.name, e.message));
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(500);
    const res = await page.evaluate((sel) => {
      const pick = (s) => {
        const el = document.querySelector(s);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), pt: cs.paddingTop, pb: cs.paddingBottom };
      };
      const sections = {};
      for (const [k, s] of Object.entries(sel)) sections[k] = pick(s);
      const plans = {};
      if (document.querySelector('#plans')) {
        const root = document.querySelector('#plans');
        const r = (e) => e ? Math.round(e.getBoundingClientRect().height) : null;
        plans.el = {
          inner: root.firstElementChild ? r(root.firstElementChild) : null,
          head: r(root.querySelector('[class*="plans-head"], [class*="text-center"]')),
          grid: r(root.querySelector('[class*="plans-grid"], [class*="lri-plans-grid"], [class*="grid"]')),
          cards: [...root.querySelectorAll('.plan, .lri-plan-card')].map((c) => ({ cls: c.className, h: r(c), features: c.querySelectorAll('li').length, ul: r(c.querySelector('ul')) })),
          note: r(root.querySelector('.plans-note, p:last-of-type')),
        };
      }
      return { sections, docHeight: document.documentElement.scrollHeight, plans };
    }, sel);
    out[`${vp.w}x${vp.h}`][t.name] = res;
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
