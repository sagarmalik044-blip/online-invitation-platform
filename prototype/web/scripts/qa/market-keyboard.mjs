// E02 keyboard check: Tab through the templates page and a template page on desktop; every stop must be a visible
// control, scrolled into view and drawn with a focus indicator, and focus must never fall back to the page body.
// On the phone, the filter sheet opens from its button, keeps focus inside and closes with Escape, returning focus.
// A finished template's live demo is a frame of the real invitation: a stop inside it is measured on the element
// focused inside the frame (its ring with the frame's own styles; in view when the frame is in view and the element
// inside the frame's own view).
//   node scripts/qa/market-keyboard.mjs   (from prototype/web, preview on 5174)
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, newPage, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const browser = await launch();
const problems = [];
const ready = async (page, url) => {
  await page.goto(`http://localhost:5174${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
};
const stop = (page) =>
  page.evaluate(() => {
    let e = document.activeElement;
    if (!e || e === document.body) return { body: true };
    let r = e.getBoundingClientRect();
    let inFrame = '';
    if (e.tagName === 'IFRAME' && e.contentDocument) {
      const doc = e.contentDocument;
      const inner = doc.activeElement;
      const fr = r;
      const fw = e.contentWindow;
      if (inner && inner !== doc.body) {
        const ir = inner.getBoundingClientRect();
        const frameInView = fr.bottom > 0 && fr.top < innerHeight && fr.right > 0 && fr.left < innerWidth;
        const innerInView = ir.bottom > 0 && ir.top < fw.innerHeight && ir.right > 0 && ir.left < fw.innerWidth;
        // keep the frame's rectangle for "in view" unless the element inside is out of the frame's view
        r = frameInView && innerInView ? fr : { bottom: -1, top: -1, right: -1, left: -1, width: ir.width, height: ir.height };
        inFrame = 'iframe>';
        e = inner;
      }
    }
    const cs = (e.ownerDocument.defaultView || window).getComputedStyle(e);
    const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
    // custom option pills draw the ring on the span after the hidden input
    const sib = e.nextElementSibling ? (e.ownerDocument.defaultView || window).getComputedStyle(e.nextElementSibling) : null;
    const sibRing = !!sib && sib.outlineStyle !== 'none' && parseFloat(sib.outlineWidth) > 0;
    const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return {
      tag: `${inFrame}${e.tagName.toLowerCase()}${e.type ? `[${e.type}]` : ''}.${String(e.className).split(' ')[0]}`,
      name,
      inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      size: r.width > 0 && r.height > 0,
      ring: ring || sibRing,
      inMain: !!e.closest('main'),
    };
  });

for (const url of ['/templates', '/templates/wedding-ivory-vows', '/templates/wedding-rajmahal']) {
  const { context, page } = await newPage(browser, 'desk-1x');
  await ready(page, url);
  const seen = [];
  for (let i = 0; i < 90; i++) {
    await page.keyboard.press('Tab');
    await sleep(180);
    const s = await stop(page);
    // past the last control focus leaves the page (the browser's own controls; the body in a headless page): the
    // cycle is complete. Body anywhere else would be a lost focus, which the order check below would show
    if (s.body) break;
    seen.push(`${s.tag} "${s.name}"`);
    if (!s.size) problems.push(`${url} stop ${i + 1}: ${s.tag} "${s.name}" has no size`);
    else if (!s.inView) problems.push(`${url} stop ${i + 1}: ${s.tag} "${s.name}" focused out of view`);
    if (!s.ring) problems.push(`${url} stop ${i + 1}: ${s.tag} "${s.name}" shows no focus ring (outline or shadow)`);
  }
  // the cycle must reach the footer (no control traps focus on the way)
  const last = await page.evaluate(() => { const all = [...document.querySelectorAll('.site-footer a, .site-footer button')].filter((e) => e.getBoundingClientRect().width > 0); return all.length; });
  if (last && !seen.some((s) => /u-link|ft-/.test(s))) problems.push(`${url}: the Tab cycle never reached the footer (${seen.length} stops)`);
  console.log(`${url}: ${seen.length} stops in one cycle; ${seen.join(' | ').slice(0, 900)}`);
  await context.close();
}

{
  const { context, page } = await newPage(browser, 'touch');
  await ready(page, '/templates');
  await page.focus('.mk-filter-btn');
  await page.keyboard.press('Enter');
  await sleep(700);
  const open = await page.evaluate(() => { const d = document.querySelector('.mk-sheet'); return !!d && d.open && d.contains(document.activeElement); });
  if (!open) problems.push('phone: the filter sheet did not open with focus inside');
  let escaped = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    await sleep(80);
    // a modal dialog passes focus to the browser's own controls after its last item (the body here), never to the page
    // behind it; an element of the page outside the sheet would be a leak
    if (await page.evaluate(() => { const a = document.activeElement; return !!a && a !== document.body && !document.querySelector('.mk-sheet').contains(a); })) escaped = true;
  }
  if (escaped) problems.push('phone: Tab left the open filter sheet');
  await page.keyboard.press('Escape');
  await sleep(600);
  const back = await page.evaluate(() => ({ closed: !document.querySelector('.mk-sheet').open, onBtn: document.activeElement === document.querySelector('.mk-filter-btn') }));
  if (!back.closed) problems.push('phone: Escape did not close the sheet');
  if (!back.onBtn) problems.push('phone: focus did not return to the filter button');
  console.log(`phone sheet: opened ${open}, focus kept ${!escaped}, closed ${back.closed}, focus back ${back.onBtn}`);
  await context.close();
}
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
await browser.close();
