// Diagnostic: our build (localhost:5300) section heights at several viewports with default scrollbars.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1'] });
const sels = {
  header: 'header.site-header', hero: '#hero', templates: '#templates', inside: '#inside',
  'how-it-works': '#how-it-works', plans: '#plans', atelier: '#atelier', reviews: '#reviews',
  comparison: '#comparison', faq: '#faq', footer: 'footer.site-footer',
};
const out = {};
for (const [w, h] of [[1440, 900], [1280, 800], [762, 428], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto('http://localhost:5300/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  out[`${w}x${h}`] = await page.evaluate((sels) => {
    const res = { innerW: window.innerWidth, clientW: document.documentElement.clientWidth, docH: document.documentElement.scrollHeight, sections: {} };
    for (const [k, s] of Object.entries(sels)) {
      const el = document.querySelector(s);
      res.sections[k] = el ? Math.round(el.getBoundingClientRect().height) : null;
    }
    const r = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : null; };
    res.plansParts = { head: r('.plans-head'), grid: r('.plans-grid'), card: r('.plan'), ul: r('.plan-features'), note: r('.plans-note') };
    res.reviewParts = { head: r('.reviews-head'), wall: r('.review-wall'), card: r('.review-card') };
    res.comparisonParts = { head: r('.comparison-head'), table: r('.compare-table'), occ: r('.occasions'), occGrid: r('.occasion-grid'), occCard: r('.occasion-card') };
    res.footerParts = { top: r('.footer-top'), brand: r('.footer-brand'), desc: r('.footer-brand > p'), cols: r('.footer-cols'), small: r('.footer-small') };
    return res;
  }, sels);
  await page.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
