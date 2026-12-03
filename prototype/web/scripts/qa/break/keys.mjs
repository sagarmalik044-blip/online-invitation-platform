// Keyboard-only use of every Home control (F02): skip link, focus visibility at every Tab stop, menu (open, trap,
// Escape), language switcher, pause, occasion radios, swatches, collections arrows and groups, FAQ, hero-4 carousel,
// back-to-top, and keep scrolling into the next page by keyboard (B11 parity).
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, watchErrors, openAndWait, log } from './lib.mjs';

const dir = capDir('keys');
const LOG = path.join(dir, 'keys.jsonl');
const browser = await launch();
const { page, context } = await newPage(browser, 'desk-1x');
const errors = watchErrors(page);
await openAndWait(page, `${BASE}/`);
await sleep(1200);
const active = () => page.evaluate(() => { const e = document.activeElement; return e ? `${e.tagName.toLowerCase()}#${e.id}.${String(e.className).split(' ')[0]} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)}"` : null; });

const FROM7 = process.argv[2] === 'from7';
const centre = async (sel) => { const y = await page.evaluate((s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return r.top + scrollY + Math.max(0, (r.height - innerHeight) / 2); }, sel); await page.evaluate((yy) => window.__ihMeasure.goto(yy), Math.round(y)); await sleep(1300); };
if (!FROM7) {
// 1. skip link
await page.keyboard.press('Tab');
await sleep(300);
const first = await active();
const skipVisible = await page.evaluate(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 2 && getComputedStyle(e).opacity !== '0'; });
await page.screenshot({ path: path.join(dir, '01-skip-link.png') });
await page.keyboard.press('Enter');
await sleep(1500);
log(LOG, { step: 'skip link', first, skipVisible, afterEnter: await active(), hash: await page.evaluate(() => location.hash), y: await page.evaluate(() => Math.round(scrollY)) });

// 2. focus indicator at every Tab stop (outline or box-shadow or a visible change of the element)
await page.goto(`${BASE}/`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure?.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1200);
const noRing = [], seen = [];
for (let i = 0; i < 140; i++) {
  await page.keyboard.press('Tab');
  await sleep(700);
  const f = await page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return null;
    const cs = getComputedStyle(e);
    const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
    // a focus ring drawn by a pseudo-element or a child
    const pseudo = ['::before', '::after'].some((p) => { const s = getComputedStyle(e, p); return s.content !== 'none' && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none')); });
    const sec = e.closest('section, footer, header, nav, [role="dialog"]');
    return { id: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20)}"`, where: sec ? sec.id || String(sec.className).split(' ')[0] : '-', ring: ring || pseudo, focusVisible: e.matches(':focus-visible') };
  });
  if (!f) continue;
  seen.push(f.where);
  if (!f.ring) noRing.push(`${f.where}: ${f.id}`);
  if (f.where === 'site-footer' && seen.filter((s) => s === 'site-footer').length > 12) break;
}
const per = {}; seen.forEach((s) => { per[s] = (per[s] || 0) + 1; });
log(LOG, { step: 'focus ring at each stop', stops: seen.length, perSection: per, withoutRing: [...new Set(noRing)].slice(0, 20), withoutRingCount: noRing.length });

// 3. menu by keyboard
await page.evaluate(() => window.__ihMeasure.goto(0));
await sleep(600);
await page.focus('.menu-btn');
await page.keyboard.press('Enter');
await sleep(1200);
const inMenu = await active();
const trap = [];
for (let i = 0; i < 16; i++) { await page.keyboard.press('Tab'); await sleep(120); trap.push(await page.evaluate(() => !!document.activeElement.closest('#site-menu, .menu-btn'))); }
await page.screenshot({ path: path.join(dir, '03-menu-keyboard.png') });
await page.keyboard.press('Escape');
await sleep(1000);
log(LOG, { step: 'menu', focusAfterOpen: inMenu, focusStayedInsideOver16Tabs: trap.every(Boolean), afterEscape: await active(), expanded: await page.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded')) });

// 4. language switcher
const ls = await page.$('.lang-btn, [aria-controls^="lang"], .lang-switch button');
if (ls) {
  await ls.focus();
  await page.keyboard.press('Enter');
  await sleep(600);
  const opened = await active();
  await page.screenshot({ path: path.join(dir, '04-language-open.png') });
  await page.keyboard.press('ArrowDown'); await sleep(150);
  const afterDown = await active();
  await page.keyboard.press('Escape'); await sleep(400);
  log(LOG, { step: 'language switcher', opened, afterDown, afterEscape: await active() });
} else log(LOG, { step: 'language switcher', error: 'button not found' });

// 5. pause control
const pz = await page.$('button[aria-pressed]');
if (pz) {
  await pz.focus(); await page.keyboard.press('Space'); await sleep(500);
  const pressed = await pz.getAttribute('aria-pressed');
  const moving = await page.evaluate(async () => { const a = document.querySelector('.stage-canvas'); return a ? a.dataset.mode : null; });
  await page.keyboard.press('Space'); await sleep(300);
  log(LOG, { step: 'pause control', pressedAfterSpace: pressed, back: await pz.getAttribute('aria-pressed'), canvasMode: moving });
}

// 6. capabilities: occasion radios with arrows
await centre('#capabilities');
await page.focus('#capabilities input[name="caps-occ"]:checked');
await page.keyboard.press('ArrowRight'); await sleep(400);
const occ = await page.evaluate(() => document.querySelector('#capabilities input[name="caps-occ"]:checked')?.value);
await page.screenshot({ path: path.join(dir, '06-capabilities-focus.png') });
log(LOG, { step: 'occasion radios', checkedAfterArrowRight: occ, focus: await active() });

}
// 7. collections: group radios and arrows
await centre('#collections');
const before = await page.evaluate(() => document.querySelector('#collections .coll-track').scrollLeft);
await page.focus('#collections .coll-btn:not(.coll-btn--prev)');
await page.keyboard.press('Enter'); await sleep(900);
const after = await page.evaluate(() => document.querySelector('#collections .coll-track').scrollLeft);
const hasGroups = await page.evaluate(() => document.querySelectorAll('#collections input[name="coll-group"]').length);
let grp = 'no group radios rendered';
if (hasGroups) { await page.focus('#collections input[name="coll-group"]:checked').catch(() => {}); await page.keyboard.press('ArrowRight'); await sleep(500); grp = await page.evaluate(() => document.querySelector('#collections input[name="coll-group"]:checked')?.value); }
// can a keyboard user reach the cards inside the row?
const cardLinks = await page.evaluate(() => document.querySelectorAll('#collections .coll-track a, #collections .coll-track button, #collections .coll-track [tabindex="0"]').length);
await page.screenshot({ path: path.join(dir, '07-collections-focus.png') });
log(LOG, { step: 'collections', arrowMoved: after - before, groupAfterArrow: grp, focusableInsideTrack: cardLinks });

// 8. swatches
await centre('#customise');
await page.focus('#customise input[name="cz-colour"]:checked');
const sw0 = await page.evaluate(() => getComputedStyle(document.querySelector('#customise .cz-paper')).backgroundColor);
await page.keyboard.press('ArrowRight'); await sleep(700);
const sw1 = await page.evaluate(() => getComputedStyle(document.querySelector('#customise .cz-paper')).backgroundColor);
log(LOG, { step: 'swatches', before: sw0, after: sw1 });

// 9. FAQ
await centre('#faq');
await page.focus('#faq-q-0');
await page.keyboard.press('Enter'); await sleep(600);
const e0 = await page.getAttribute('#faq-q-0', 'aria-expanded');
await page.keyboard.press('Space'); await sleep(600);
const e1 = await page.getAttribute('#faq-q-0', 'aria-expanded');
log(LOG, { step: 'faq', afterEnter: e0, afterSpace: e1 });

// 10. hero four carousel with arrows
await page.evaluate(() => window.__ihMeasure.goto(window.__ihMeasure.hero(3)));
await sleep(2000);
const occBtn = await page.$('.occ-btn');
if (occBtn) {
  await occBtn.focus();
  const o0 = await page.evaluate(() => window.__ihMeasure.journey().occ);
  await page.keyboard.press('ArrowRight'); await sleep(900);
  const o1 = await page.evaluate(() => window.__ihMeasure.journey().occ);
  await page.keyboard.press('Enter'); await sleep(900);
  const o2 = await page.evaluate(() => window.__ihMeasure.journey().occ);
  await page.screenshot({ path: path.join(dir, '10-hero4-carousel.png') });
  log(LOG, { step: 'hero 4 carousel', occStart: o0, afterArrowRight: o1, afterEnterOnButton: o2 });
}

// 11. keep scrolling by keyboard: at the end, Arrow Down until the next page
await page.evaluate(() => window.__ihMeasure.goto(document.documentElement.scrollHeight));
await sleep(1500);
await page.focus('body').catch(() => {});
await page.evaluate(() => document.activeElement && document.activeElement.blur());
let presses = 0, pathNow = '/';
for (; presses < 80; presses++) {
  await page.keyboard.press('ArrowDown');
  await sleep(60);
  pathNow = await page.evaluate(() => location.pathname);
  if (pathNow !== '/') break;
}
await sleep(2500);
log(LOG, { step: 'keep scrolling by keyboard (ArrowDown)', presses: presses + 1, path: pathNow });
// Page Down
await page.goto(`${BASE}/`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__ihMeasure?.opening().phase === 'done', null, { timeout: 90000 });
await sleep(1000);
await page.evaluate(() => window.__ihMeasure.goto(document.documentElement.scrollHeight));
await sleep(1500);
let pd = 0; pathNow = '/';
for (; pd < 30; pd++) { await page.keyboard.press('PageDown'); await sleep(120); pathNow = await page.evaluate(() => location.pathname); if (pathNow !== '/') break; }
log(LOG, { step: 'keep scrolling by keyboard (PageDown)', presses: pd + 1, path: pathNow });
log(LOG, { errors: errors.slice(0, 6) });
await context.close();
await browser.close();
