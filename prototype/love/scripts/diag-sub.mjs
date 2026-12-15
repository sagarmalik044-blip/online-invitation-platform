// Diagnostic: footer / reviews / comparison / plans sub-element metrics, ours (localhost:5300) vs live ref at 1440.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, args: ['--headless=new', '--force-device-scale-factor=1', '--hide-scrollbars'] });

async function measure(url, kind) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const res = await page.evaluate((kind) => {
    const m = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        h: Math.round(r.height), w: Math.round(r.width),
        pt: cs.paddingTop, pb: cs.paddingBottom, pl: cs.paddingLeft, pr: cs.paddingRight,
        mt: cs.marginTop, mb: cs.marginBottom,
        rowGap: cs.rowGap, colGap: cs.columnGap,
        display: cs.display, cols: cs.gridTemplateColumns,
        fs: cs.fontSize, lh: cs.lineHeight, minH: cs.minHeight,
      };
    };
    const q = (s) => document.querySelector(s);
    const qa = (s) => [...document.querySelectorAll(s)];
    if (kind === 'ours') {
      return {
        footer: m(q('footer.site-footer')),
        top: m(q('.footer-top')),
        brand: m(q('.footer-brand')),
        mark: m(q('.footer-mark')),
        desc: m(q('.footer-brand > p')),
        labels: qa('.footer-contact-label').map(m),
        contact: m(q('.footer-contact')),
        channels: m(q('.footer-channels')),
        channel: m(q('.footer-channel')),
        chNote: m(q('.footer-channels-note')),
        cols: m(q('.footer-cols')),
        col: m(q('.footer-col')),
        colTitle: m(q('.footer-title')),
        colLink: m(q('.footer-col a')),
        small: m(q('.footer-small')),
        reviews: { sec: m(q('#reviews')), head: m(q('.reviews-head')), left: m(q('.reviews-left')), h2: m(q('#reviews-title')), wall: m(q('.review-wall')), card: m(q('.review-card')) },
        comparison: { sec: m(q('#comparison')), head: m(q('.comparison-head')), table: m(q('.compare-table')), row: m(q('.compare-row')), cell: m(q('.compare-row [role=cell]')), occ: m(q('.occasions')), occHead: m(q('.occasions h2')), occGrid: m(q('.occasion-grid')), occCard: m(q('.occasion-card')) },
        plans: { sec: m(q('#plans')), head: m(q('.plans-head')), h3: m(q('#plans-title')), eyebrow: m(q('.plans-head .eyebrow-pill')), grid: m(q('.plans-grid')), card: m(q('.plan')), flag: m(q('.plan-flag')), name: m(q('.plan-name')), price: m(q('.plan-price')), body: m(q('.plan-body')), ctas: m(q('.plan-ctas')), cta: m(q('.plan-cta')), ul: m(q('.plan-features')), li: m(q('.plan-features li')), note: m(q('.plans-note')) },
      };
    }
    // reference
    return {
      footer: m(q('footer.t5-foot') || q('footer')),
      top: m(q('.t5-foot-top')),
      brand: m(q('.t5-footer-brand')),
      mark: m(q('.t5-logo')),
      desc: m(q('.t5-footer-brand > p.t5-small')),
      follow: m(q('.t5-foot-follow')),
      social: m(q('.t5-foot-social')),
      socialA: m(q('.t5-foot-social a')),
      contact: m(q('.t5-foot-contact')),
      contactA: m(q('.t5-foot-contact a')),
      cols: m(q('.t5-foot-cols')),
      col: m(q('.t5-fcol')),
      colH: m(q('.t5-fcol-h')),
      colLinks: m(q('.t5-fcol-links')),
      colLink: m(q('.t5-fcol-links a')),
      bot: m(q('.t5-foot-bot')),
      reviews: { sec: m(q('#reviews')), head: m(q('#reviews .text-center, #reviews-header, #reviews .reviews-head')), wall: m(q('#reviews .lri-reviews-grid, #reviews .grid, #reviews [class*=grid]')) },
      comparison: { sec: m(q('#comparison')), table: m(q('#comparison table')), row: m(q('#comparison tbody tr')), occ: m(q('#comparison [class*=occasions]')), occGrid: m(q('#comparison .grid:last-of-type')), occCard: m(q('#comparison [class*=occasion]')) },
      plans: { sec: m(q('#plans')), head: m(q('#plans .text-center')), h3: m(q('#plans h3.font-cormorant')), eyebrow: m(q('#plans span.inline-block')), grid: m(q('.lri-plans-grid')), card: m(q('.lri-plan-card')), flag: m(q('.lri-plan-flag')), ul: m(q('.lri-plan-card ul')), li: m(q('.lri-plan-card ul li')) },
    };
  }, kind);
  await page.close();
  return res;
}
const out = { ours: await measure('http://localhost:5300/', 'ours'), ref: await measure('https://loveinvite.in/', 'ref') };
await browser.close();
console.log(JSON.stringify(out, null, 1));
