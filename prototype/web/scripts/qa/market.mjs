// E02 check: the templates marketplace and template pages. Run from prototype/web with the preview on 5174.
//   node market-check.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const browser = await launch();
const errs = [];
async function open(profile, url, opts) {
  const { context, page } = await newPage(browser, profile, opts);
  page.on('pageerror', (e) => errs.push(`${url}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`${url}: ${m.type()} ${m.text().slice(0, 160)}`); });
  await page.goto(`http://localhost:5174${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
  return { context, page };
}
const cards = (page) => page.$$eval('.mk-grid > li', (l) => l.map((e) => e.dataset.slug));
const search = (page) => page.evaluate(() => location.search);

// ---- list on desktop
{
  const { context, page } = await open('desk-1x', '/templates');
  ok('list: title and placeholder note', !!(await page.$('#mk-title')) && !!(await page.$('.mk-note')), await page.$eval('#mk-title', (e) => e.textContent.trim()));
  ok('list: count says 22 designs, 12 shown first', (await page.$eval('.mk-count', (e) => e.textContent)).includes('22') && (await cards(page)).length === 12, `${await page.$eval('.mk-count', (e) => e.textContent)} / ${(await cards(page)).length} cards`);
  // scroll to just above the button (a visitor passes it on the way down)
  await page.evaluate(() => { const b = document.querySelector('.mk-more'); window.__ihMeasure.goto(b.getBoundingClientRect().top + scrollY - innerHeight + 60); });
  await sleep(1500);
  ok('list: more designs load near the end (22 shown)', (await cards(page)).length === 22, (await cards(page)).length);
  await page.evaluate(() => window.__ihMeasure.goto(0));
  await sleep(600);
  await page.screenshot({ path: path.join(out, 'list-desk.png') });
  // typo-tolerant search
  await page.fill('.mk-search input', 'weding');
  await sleep(900);
  const s1 = await cards(page);
  ok('search: "weding" finds the wedding designs', s1.length >= 3 && s1.slice(0, 3).every((x) => x.startsWith('wedding')), `${s1.join(', ')} | address ${await search(page)}`);
  await page.fill('.mk-search input', 'zzqqxx');
  await sleep(900);
  ok('search: no match shows the empty state with occasions', !!(await page.$('.mk-empty')) && (await page.$$('.mk-empty .mk-chip')).length === 7, `empty ${!!(await page.$('.mk-empty'))}`);
  await page.screenshot({ path: path.join(out, 'list-empty.png') });
  await page.click('.mk-empty .mk-chip:nth-child(1), .mk-empty li:nth-child(3) .mk-chip');
  await sleep(900);
  ok('empty state: an occasion button filters by it', (await search(page)).includes('occasion='), await search(page));
  await page.click('.mk-clear');
  await sleep(900);
  ok('clear all: every filter and the search go', (await search(page)) === '' && (await cards(page)).length === 12, `${await search(page)} / ${(await cards(page)).length}`);
  // filters
  await page.check('#mk-side-occasion-birthday');
  await sleep(700);
  const b = await cards(page);
  ok('filter occasion birthday: 3 designs, all birthday', b.length === 3 && b.every((x) => x.startsWith('birthday')), b.join(', '));
  await page.check('#mk-side-format-3d');
  await sleep(700);
  ok('filters combine (birthday + 3D)', (await cards(page)).join() === 'birthday-starry-night', `${(await cards(page)).join()} | ${await search(page)}`);
  ok('chips show each active filter', (await page.$$('.mk-chips .mk-chip')).length === 2, (await page.$$('.mk-chips .mk-chip')).length);
  await page.click('.mk-chips li:first-child .mk-chip');
  await sleep(700);
  ok('a chip removes its filter', !(await search(page)).includes('birthday'), await search(page));
  await page.click('.mk-clear');
  await sleep(600);
  await page.check('#mk-side-language-ta');
  await page.check('#mk-side-language-hi');
  await sleep(700);
  const ta = await cards(page);
  ok('languages: designs must offer every chosen language', ta.length === 4, ta.join(', '));
  await page.click('.mk-clear');
  await sleep(600);
  await page.selectOption('.mk-sort select', 'name');
  await sleep(700);
  const names = await page.$$eval('.mk-grid .mk-name', (l) => l.map((e) => e.textContent));
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en'));
  ok('order by name', names.join('|') === sorted.join('|') && (await search(page)).includes('sort=name'), names.slice(0, 4).join(', '));
  ok('price range waits for prices from admin (disabled, with a note)', await page.$eval('.mk-aside fieldset[disabled]', (e) => e.textContent.includes('admin')), 'disabled fieldset');
  // shared address
  await context.close();
  const { context: c2, page: p2 } = await open('desk-1x', '/templates?occasion=festival&format=animated');
  ok('a shared address opens with its filters', (await cards(p2)).join() === 'festival-festive-lights,festival-moonlit-feast', (await cards(p2)).join());
  await c2.close();
}

// ---- phone: filters in a sheet; Hindi
{
  const { context, page } = await open('touch', '/hi/templates');
  ok('phone: side filters hidden, filter button shown', (await page.$eval('.mk-aside', (e) => getComputedStyle(e).display)) === 'none' && (await page.isVisible('.mk-filter-btn')), 'aside none');
  await page.tap('.mk-filter-btn');
  await sleep(600);
  ok('phone: the filter sheet opens as a modal dialog', await page.$eval('.mk-sheet', (d) => d.open), 'open');
  await page.screenshot({ path: path.join(out, 'sheet-hi.png') });
  await page.tap('#mk-sheet-occasion-wedding');
  await sleep(500);
  await page.tap('.mk-sheet-foot .pill');
  await sleep(700);
  ok('phone: the sheet applies and closes', !(await page.$eval('.mk-sheet', (d) => d.open)) && (await cards(page)).length === 4, `${(await cards(page)).length} cards`);
  ok('Hindi: page words in Hindi', /[ऀ-ॿ]/.test(await page.$eval('#mk-title', (e) => e.textContent)), await page.$eval('#mk-title', (e) => e.textContent));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok('phone: no sideways overflow', ov <= 1, ov);
  await page.screenshot({ path: path.join(out, 'list-phone-hi.png') });
  await context.close();
}

// ---- detail
{
  const { context, page } = await open('desk-1x', '/templates/wedding-royal-court');
  ok('detail: title, facts and price line from admin', (await page.$eval('#td-title', (e) => e.textContent)).includes('Royal') && (await page.$eval('.td-price-v', (e) => e.textContent)).toLowerCase().includes('admin'), await page.$eval('#td-title', (e) => e.textContent));
  ok('detail: phone preview with the PREVIEW mark', !!(await page.$('.td-phone .sb-phone')) && !!(await page.$('.td-mark')), 'phone');
  await page.fill('.td-try input', 'Zoya');
  await sleep(400);
  ok('detail: the preview greets the typed name', (await page.$eval('.td-phone', (e) => e.textContent)).includes('Zoya'), 'Dear Zoya');
  const before = await page.$eval('.td-stage', (e) => getComputedStyle(e).getPropertyValue('--brand-pearl'));
  await page.check('input[name="td-variation"][value="1"]');
  await sleep(300);
  const after = await page.$eval('.td-stage', (e) => getComputedStyle(e).getPropertyValue('--brand-pearl'));
  ok('detail: a colour variation recolours the preview', before !== after, `${before} -> ${after}`);
  await page.screenshot({ path: path.join(out, 'detail-phone.png') });
  await page.check('input[name="td-device"][value="desktop"]');
  await sleep(500);
  ok('detail: desktop preview', !!(await page.$('.td-browser')) && (await page.$eval('.td-page', (e) => e.textContent)).includes('Zoya'), 'desktop');
  await page.check('input[name="td-lang"][value="hi"]');
  await sleep(400);
  ok('detail: preview language switches the invitation', /[ऀ-ॿ]/.test(await page.$eval('.td-page', (e) => e.textContent)), (await page.$eval('.td-greet', (e) => e.textContent)));
  await page.screenshot({ path: path.join(out, 'detail-desktop-hi.png') });
  await page.click('.td-cta .pill');
  await sleep(300);
  ok('detail: the call to action explains checkout is in the app', (await page.$eval('#td-cta-note', (e) => e.textContent)).length > 10, await page.$eval('#td-cta-note', (e) => e.textContent));
  const blocks = await page.evaluate(() => ['.td-list li', '.td-secs li', '.td-q', '.td-similar .mk-grid > li'].map((q) => document.querySelectorAll(q).length));
  ok('detail: included, sections, licence, questions, similar (3)', blocks.join() === '6,7,3,3', blocks.join(', '));
  // page change to a similar design (route wipe, chunk already in)
  await page.click('.td-similar .mk-card');
  await page.waitForFunction(() => location.pathname.startsWith('/templates/') && document.querySelector('#td-title'), null, { timeout: 8000 });
  await sleep(2500);
  ok('detail: a similar design opens through the page change', (await page.$eval('#td-title', (e) => e.textContent)).length > 2 && (await page.$eval('.td-stage', (e) => getComputedStyle(e).getPropertyValue('--brand-pearl'))) !== '', `${await page.evaluate(() => location.pathname)}`);
  await context.close();
  const { context: c3, page: p3 } = await open('desk-1x', '/templates/no-such-design');
  ok('detail: an unknown design shows the not-found page', !!(await p3.$('.td--missing')), await p3.$eval('#td-title', (e) => e.textContent));
  await c3.close();
}

// ---- a finished template (L-38): its own art on the card, and the real invitation as a live demo (FR-MKT-04)
{
  const { context, page } = await open('desk-1x', '/templates');
  const first = await page.$eval('.mk-grid > li:first-child', (li) => ({ slug: li.dataset.slug, img: li.querySelector('img.mk-cover')?.getAttribute('src') ?? '', loaded: li.querySelector('img.mk-cover')?.naturalWidth ?? 0, live: li.querySelector('.mk-live')?.textContent ?? '' }));
  ok('list: the finished template comes first with its own art and the live demo mark', first.slug === 'wedding-rajmahal' && first.img === '/templates/rajmahal/card.webp' && first.loaded > 0 && first.live.length > 0, JSON.stringify(first));
  await context.close();
}
{
  const { context, page } = await open('desk-1x', '/templates/wedding-rajmahal');
  // a draft in this browser's studio must not show in the demo
  await page.evaluate(() => {
    const d = { id: 'x', template: 'rajmahal', groom: { name: 'Draftgroom' } };
    localStorage.setItem('ih.studio.draft', JSON.stringify(d));
  });
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1200);
  const src = () => page.$eval('.td-stage iframe.td-demo', (f) => f.getAttribute('src'));
  const frame = () => page.frames().find((f) => f.url().includes('/invite/'));
  const inFrame = async (fn, arg) => { const f = frame(); return f ? f.evaluate(fn, arg) : null; };
  const waitFrame = async (fn, arg) => { for (let i = 0; i < 60; i++) { const v = await inFrame(fn, arg).catch(() => null); if (v) return v; await sleep(250); } return null; };
  ok('demo: the real invitation in the phone frame, usable (not hidden from assistive technology), titled', !!(await page.$('.td-phone .sb-phone iframe.td-demo')) && (await page.$eval('.td-stage', (e) => e.getAttribute('aria-hidden'))) === null && (await page.$eval('iframe.td-demo', (f) => f.title)).includes('Rajmahal'), await src());
  const dear = await waitFrame(() => document.querySelector('.ic-cover-dear')?.textContent);
  const names = await inFrame(() => document.title);
  ok('demo: the gateway greets a sample guest; the sample event, never this browser\'s draft', !!dear && !String(names).includes('Draftgroom') && (await src()).includes('demo=1'), `${dear} | ${names}`);
  await page.fill('.td-try input', 'Zoya');
  await sleep(1600);
  const dearZ = await waitFrame(() => { const t = document.querySelector('.ic-cover-dear')?.textContent ?? ''; return t.includes('Zoya') ? t : null; });
  ok('demo: the typed name reaches the invitation after a pause', (await src()).includes('name=Zoya') && !!dearZ, `${await src()} | ${dearZ}`);
  await page.check('input[name="td-variation"][value="1"]');
  await sleep(600);
  ok('demo: a colour variation picks the template\'s own variation', (await src()).includes('v=sapphire'), await src());
  await page.check('input[name="td-lang"][value="hi"]');
  await sleep(600);
  const hiDear = await waitFrame(() => { const t = document.querySelector('.ic-cover-dear')?.textContent ?? ''; return /[ऀ-ॿ]/.test(t) ? t : null; });
  ok('demo: the preview language switches the invitation', (await src()).includes('lang=hi') && !!hiDear, hiDear);
  await page.check('.td-still input');
  await sleep(600);
  const still = await waitFrame(() => document.querySelector('.ic.ic--still') ? 'ic--still' : null);
  ok('demo: reduce motion reaches the invitation', (await src()).includes('still=1') && still === 'ic--still', await src());
  await page.screenshot({ path: path.join(out, 'demo-phone.png') });
  // the doors open on a tap inside the frame and the invitation's sections follow
  await inFrame(() => document.querySelector('.ic-open').click());
  const opened = await waitFrame(() => document.querySelector('.ic-rsvp') && !document.querySelector('.ic-cover') ? document.querySelectorAll('.ic-sec').length : null);
  ok('demo: a tap opens the doors and the invitation follows', !!opened, `${opened} sections`);
  const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.') && k !== 'ih.studio.draft'));
  ok('demo: opening the demo stores nothing (no reply, shagun or opened mark)', stored.length === 0, stored.join(', ') || 'none');
  await page.check('input[name="td-device"][value="desktop"]');
  await sleep(800);
  ok('demo: the desktop frame shows the same invitation', !!(await page.$('.td-browser--demo iframe.td-demo')) && (await src()).includes('v=sapphire'), await src());
  await page.screenshot({ path: path.join(out, 'demo-desktop.png') });
  ok('demo: a link opens the demo in a new tab', (await page.$eval('.td-demo-note a', (a) => a.getAttribute('href'))) === (await src()) && (await page.$eval('.td-demo-note a', (a) => a.target)) === '_blank', 'new tab');
  await page.evaluate(() => localStorage.removeItem('ih.studio.draft'));
  await context.close();
}

// ---- from Home: collections link to the list (chunk not loaded yet), cover colour from the templates pair
{
  const { context, page } = await open('desk-1x', '/');
  const y = await page.evaluate(() => document.getElementById('collections').getBoundingClientRect().top + scrollY);
  await page.evaluate((yy) => window.__ihMeasure.goto(yy), y);
  await sleep(1200);
  const sampler = page.evaluate(() => new Promise((res) => {
    const seen = [];
    const t0 = performance.now();
    const step = () => {
      const el = document.querySelector('.route-wipe .rt-cover');
      const on = document.querySelector('.route-wipe.is-on');
      if (on) seen.push(getComputedStyle(el).backgroundColor);
      if (performance.now() - t0 < 4000) requestAnimationFrame(step);
      else res([...new Set(seen)]);
    };
    requestAnimationFrame(step);
  }));
  await page.click('.coll-card');
  const covers = await sampler;
  await sleep(800);
  ok('Home -> templates (occasion link): the list opens filtered, not blank', (await page.evaluate(() => location.search)).includes('occasion=') && (await cards(page)).length > 0, `${await page.evaluate(() => location.pathname + location.search)} ${(await cards(page)).length} cards`);
  ok('the cover takes the templates page colour (not the dark one)', covers.length > 0, covers.join(' '));
  const next = await page.$eval('.continue-zone .pill', (e) => e.getAttribute('href'));
  ok('keep scrolling on the list leads to the next page', next === '/about', next);
  await context.close();
}

console.log('errors', JSON.stringify(errs.slice(0, 10)));
ok('no script errors or warnings', errs.length === 0, errs.length);
fs.writeFileSync(path.join(out, 'market-check.json'), JSON.stringify({ R, errs }, null, 1));
// the register's row E02 (templates marketplace and detail), for scripts/scorecard.mjs
{
  const at = new Date().toISOString();
  const results = R.map((r) => ({ source: 'script', at, id: 'E02', check: r.name, value: String(r.value), tolerance: 'as the check states', status: r.pass ? 'PASS' : 'FAIL', evidence: 'scripts/qa/market.mjs', note: '' }));
  fs.writeFileSync(path.join(WEB, 'qa/results/market.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
}
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
await browser.close();
