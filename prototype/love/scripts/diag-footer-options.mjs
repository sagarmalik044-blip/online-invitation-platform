// Diagnostic only (no file edits): what the reference's own footer CSS would do to our footer at 1440.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto('http://localhost:5300/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const h = () => page.evaluate(() => {
  const f = document.querySelector('footer.site-footer');
  const r = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : null; };
  return { footer: Math.round(f.getBoundingClientRect().height), brand: r('.footer-brand'), desc: r('.footer-brand > p'), cols: r('.footer-cols'), small: r('.footer-small') };
});
const out = { current: await h() };
// S1: reference footer brand typography (inline style on the reference's brand description)
await page.addStyleTag({ content: `.footer-brand > p:first-of-type { max-width: 340px; font-size: 13.5px; line-height: 1.55; margin-top: 4px; }` });
await page.waitForTimeout(100);
out.S1_brandDescRef = await h();
// S2: + reference's link rows (13.5px, 5px vertical padding), heading 11px with 16px bottom margin, block layout
await page.addStyleTag({ content: `
  .footer-col { display: block; }
  .footer-title { font-size: 11px; margin-bottom: 16px; }
  .footer-col a { font-size: 13.5px; line-height: 1.5; padding: 5px 0; }
`});
await page.waitForTimeout(100);
out.S2_plusRefCols = await h();
// S3: + reference's footer grid track ratio 1.3fr/2fr
await page.addStyleTag({ content: `.footer-top { grid-template-columns: minmax(0, 1.3fr) minmax(0, 2fr); }` });
await page.waitForTimeout(100);
out.S3_plusRefGrid = await h();
await browser.close();
console.log(JSON.stringify(out, null, 1));
