// B11 check: the partners' portal prototype (WIREFRAMES §13, §14, §20, §21; OD-11, L-12, L-14; FR-INF-01, 04 to 06,
// 09; BR-20 to BR-24, BR-30) and the /start funnel's hand-over to the studio (ADR-018 §5). In fresh browsers:
//  - sign-up: the checks, then the code, the link and a QR that reads back to the link, at once;
//  - a visitor comes through the partner's link, signs up as a host and buys: the dashboard counts the click, the
//    visitor, the sign-up and the purchase, pending until the refund window passes; the earnings table lists it;
//  - the partner buying through their own link earns nothing (BR-24);
//  - the payout tab shows no amount, the request waits for the minimum, and the verification step checks its fields
//    (only empty and malformed values are typed: no PAN, account or IFSC that could be real);
//  - log out, log in (a wrong email is refused), the tabs by keyboard, Hindi;
//  - the funnel's names and date fill a new invitation in the studio, the event is kept with the purchase.
// Test values only (example.test addresses).   node scripts/qa/portal-check.mjs <outDir>   (preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const require = createRequire(path.join(WEB, 'package.json'));
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/portal-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const PC = read('src/portal/config.json');
const W = { en: read('src/portal/content/en.json'), hi: read('src/portal/content/hi.json') };
const SW = read('src/studio/content/en.json');
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const browser = await launch();
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
  p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(`${p.url()}: ${m.text().slice(0, 160)}`));
};
const tile = (page, label) => page.evaluate((l) => [...document.querySelectorAll('.pt-tiles li')].find((li) => li.querySelector('.pt-tile-l')?.textContent.trim() === l)?.querySelector('.pt-tile-v')?.textContent.trim(), label);
async function signup(page, name, email) {
  await page.goto(`${B}/portal/?signup=1`, { waitUntil: 'networkidle' });
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', 'prototype-pass');
  await page.fill('input[name=name]', name);
  await page.check('input[name=agree]');
  await page.click('button[type=submit]');
  await page.waitForSelector('#pt-welcome');
  return page.$eval('.pt-code', (e) => e.textContent.trim());
}
async function openSite(page, url) {
  await page.goto(`${B}${url}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(800);
}

// ---------------------------------------------------------------- sign-up
{
  const { context, page } = await newPage(browser, 'desk-1x');
  watch(page);
  await page.goto(`${B}/portal/?signup=1`, { waitUntil: 'networkidle' });
  await page.click('button[type=submit]');
  await sleep(300);
  const e1 = await page.evaluate(() => ({ alerts: [...document.querySelectorAll('[role=alert]')].map((e) => e.textContent.trim()), focus: document.activeElement?.getAttribute('name') }));
  const want = [W.en.errEmail, fill(W.en.errPassword, { n: PC.passwordMin }), W.en.errName, W.en.errAgree];
  ok('sign-up: email, password, name and the terms are checked; focus goes to the first', want.every((x) => e1.alerts.includes(x)) && e1.focus === 'email', JSON.stringify(e1));
  await page.fill('input[name=email]', 'partner@example.test');
  await page.check('text=' + W.en.useLink);
  await page.fill('input[name=name]', 'Priya Sharma');
  await page.fill('input[type=url]', 'instagram.com/x');
  await page.check('input[name=agree]');
  await page.click('button[type=submit]');
  await sleep(300);
  const e2 = await page.$$eval('[role=alert]', (l) => l.map((e) => e.textContent.trim()));
  ok('sign-up: a sign-in link needs no password; another link must be a full https address', e2.length === 1 && e2[0] === W.en.errLink, e2.join(' | '));
  await page.fill('input[type=url]', 'https://example.test/priya');
  await page.click('button[type=submit]');
  await page.waitForSelector('#pt-welcome');
  await page.waitForSelector('.pt-qr[data-qr="ready"]');
  const w = await page.evaluate(() => ({ head: document.activeElement?.id, code: document.querySelector('.pt-code')?.textContent.trim(), link: document.querySelector('.pt-link')?.textContent.trim(), tryHref: [...document.querySelectorAll('a')].find((a) => a.getAttribute('href')?.startsWith('/r/'))?.getAttribute('href'), stored: localStorage.getItem('ihp.partner') }));
  const qrBox = await page.$('.pt-qr');
  const png = await qrBox.screenshot();
  const img = PNG.sync.read(png);
  const decoded = jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data ?? '';
  ok('sign-up: at once the code (first name and random characters), the link and a QR that reads back to the link', /^PRIYA[2-9A-Z]{2}$/.test(w.code) && w.link === fill(PC.linkBase, { code: w.code }) && decoded === w.link && w.head === 'pt-welcome', `${w.code} ${w.link} qr:${decoded}`);
  ok('sign-up: no password is kept, the terms version is', !!w.stored && !w.stored.includes('prototype-pass') && JSON.parse(w.stored).agreement.version === PC.agreementVersion && JSON.parse(w.stored).signIn === 'link', w.stored.slice(0, 120));
  ok('the welcome: try-link on this prototype', w.tryHref === fill(PC.tryBase, { code: w.code }), w.tryHref);
  await page.screenshot({ path: path.join(out, 'welcome.png'), fullPage: true });

  // ---------------------------------------------------------------- a referred host signs up and buys
  const visitor = await context.newPage();
  watch(visitor);
  await openSite(visitor, `${fill(PC.tryBase, { code: w.code })}?to=${encodeURIComponent('/templates/wedding-rajmahal')}`);
  await sleep(800);
  const landed = await visitor.evaluate(() => location.pathname);
  ok('the partner link records the visit and opens its page', landed === '/templates/wedding-rajmahal', landed);
  await openSite(visitor, `/r/${w.code}?to=${encodeURIComponent('//evil.example')}`);
  ok('the partner link never leaves the site (a ?to= outside it opens the homepage)', (await visitor.evaluate(() => location.pathname + location.host)) === '/localhost:5174', await visitor.evaluate(() => location.href));
  await visitor.goto(`${B}/studio/?buy=wedding-rajmahal`, { waitUntil: 'networkidle' });
  await visitor.fill('input[name="name"]', 'Test Host');
  await visitor.fill('input[name="email"]', 'host@example.test');
  await visitor.getByRole('button', { name: 'Continue' }).click();
  await visitor.getByRole('button', { name: 'Pay (test)' }).click();
  await visitor.locator('h1').filter({ hasText: /The template is yours/ }).waitFor({ timeout: 10000 });
  await page.reload({ waitUntil: 'networkidle' });
  if (await page.$('#pt-welcome')) await page.click(`text=${W.en.toDash}`);
  await page.waitForSelector('.pt-tiles');
  const t = {};
  for (const k of ['clicks', 'visitors', 'signups', 'purchases', 'pending', 'approved', 'none']) t[k] = await tile(page, W.en.tiles[k]);
  ok('dashboard: the clicks, one visitor, the sign-up and the purchase, pending in the refund window', t.clicks === '2' && t.visitors === '1' && t.signups === '1' && t.purchases === '1' && t.pending === '1' && t.approved === '0' && t.none === '0', JSON.stringify(t));
  await page.click('#pt-tab-earnings');
  const row = await page.$eval('.st-table tbody tr', (r) => [...r.cells].map((c) => c.textContent.trim()));
  ok('earnings: the purchase with no invented amount, the rate from the agreement, pending', row[1] === 'Template: Rajmahal' && row[2] === '—' && row[4] === '—' && row[5] === W.en.status.pending && row[3].includes(PC.agreementVersion), row.join(' | '));
  // keyboard: the tabs move with the arrow keys and keep one tab stop
  await page.focus('#pt-tab-earnings');
  await page.keyboard.press('ArrowRight');
  const kb = await page.evaluate(() => ({ focus: document.activeElement?.id, sel: document.querySelector('[role=tab][aria-selected=true]')?.id, stops: [...document.querySelectorAll('[role=tab]')].filter((e) => e.tabIndex === 0).length }));
  ok('dashboard tabs: arrow keys move between them, one tab stop', kb.focus === 'pt-tab-payouts' && kb.sel === 'pt-tab-payouts' && kb.stops === 1, JSON.stringify(kb));
  // payouts and the verification step
  const pay = await page.evaluate(() => ({ req: document.querySelector('.pt-pay .st-btn--primary')?.disabled, dd: [...document.querySelectorAll('.pt-pay dd')].map((d) => d.textContent.trim()) }));
  ok('payouts: no amount shown, the request waits for the minimum', pay.req === true && pay.dd.every((d) => !/\d/.test(d)), JSON.stringify(pay));
  await page.click(`text=${W.en.verifyOpen}`);
  await page.click(`text=${W.en.verify}`);
  await sleep(200);
  const v1 = await page.$$eval('.pt-verify [role=alert]', (l) => l.map((e) => e.textContent.trim()));
  await page.fill('.pt-verify input[name=pan]', '12');
  await page.fill('.pt-verify input[name=upi]', 'not-an-id');
  await page.click(`text=${W.en.verify}`);
  await sleep(200);
  const v2 = await page.$$eval('.pt-verify [role=alert]', (l) => l.map((e) => e.textContent.trim()));
  await page.check(`.pt-verify input[value=bank]`);
  await page.click(`text=${W.en.verify}`);
  await sleep(200);
  const v3 = await page.$$eval('.pt-verify [role=alert]', (l) => l.map((e) => e.textContent.trim()));
  const states = await page.$$eval('.pt-states li', (l) => l.length);
  ok('verification: PAN, UPI ID, account and IFSC are checked; the three results are explained', v1.join() === [W.en.errPan, W.en.errUpi].join() && v2.join() === [W.en.errPan, W.en.errUpi].join() && v3.join() === [W.en.errPan, W.en.errAcct, W.en.errIfsc].join() && states === 3, `${v1.join(' / ')} | ${v3.join(' / ')}`);
  await page.screenshot({ path: path.join(out, 'payouts.png'), fullPage: true });
  // log out and in
  await page.click(`text=${W.en.logout}`);
  await page.fill('input[name=email]', 'someone@example.test');
  await page.click(`button:has-text("${W.en.login}")`);
  const refused = await page.$eval('[role=alert]', (e) => e.textContent.trim());
  await page.fill('input[name=email]', 'partner@example.test');
  await page.click(`button:has-text("${W.en.login}")`);
  await page.waitForSelector('.pt-tiles');
  ok('log in: another email is refused, the partner\'s own opens the dashboard', refused === W.en.noPartner, refused);
  // Hindi
  await page.click(`button:has-text("${W.en.uiSwitch}")`);
  const hi = await page.evaluate(() => ({ lang: document.documentElement.lang, tab: document.querySelector('#pt-tab-overview')?.textContent.trim() }));
  ok('Hindi: the portal switches language', hi.lang === 'hi' && hi.tab === W.hi.tabs.overview, JSON.stringify(hi));
  await page.screenshot({ path: path.join(out, 'dash-hi.png'), fullPage: true });
  await context.close();
}

// ---------------------------------------------------------------- self-referral earns nothing (BR-24)
{
  const { context, page } = await newPage(browser, 'desk-1x');
  watch(page);
  const code = await signup(page, 'Meera Rao', 'meera@example.test');
  const site = await context.newPage();
  watch(site);
  await openSite(site, fill(PC.tryBase, { code }));
  await site.goto(`${B}/studio/?buy=wedding-rajmahal`, { waitUntil: 'networkidle' });
  await site.fill('input[name="name"]', 'Meera Rao');
  await site.fill('input[name="email"]', 'meera@example.test');
  await site.getByRole('button', { name: 'Continue' }).click();
  await site.getByRole('button', { name: 'Pay (test)' }).click();
  await site.locator('h1').filter({ hasText: /The template is yours/ }).waitFor({ timeout: 10000 });
  await page.goto(`${B}/portal/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.pt-tiles');
  const t = { purchases: await tile(page, W.en.tiles.purchases), none: await tile(page, W.en.tiles.none), pending: await tile(page, W.en.tiles.pending) };
  ok('self-referral: a purchase through one\'s own link earns no commission (BR-24)', t.purchases === '0' && t.none === '1' && t.pending === '0', JSON.stringify(t));
  await context.close();
}

// ---------------------------------------------------------------- the funnel's hand-over to the studio
{
  const { context, page } = await newPage(browser, 'desk-1x');
  watch(page);
  await page.goto(`${B}/studio/?buy=wedding-rajmahal&a=Aditi&b=Rohan&date=2027-11-20&ref=sample`, { waitUntil: 'networkidle' });
  await page.fill('input[name="name"]', 'Test Host');
  await page.fill('input[name="email"]', 'host2@example.test');
  await page.getByRole('button', { name: 'Continue' }).click();
  const co = await page.evaluate(() => ({ dl: document.querySelector('.st-checkout')?.textContent ?? '', from: document.querySelector('.st-from')?.textContent.trim() ?? '' }));
  ok('checkout from the funnel: the names and date, and the invitation it came from', co.dl.includes('Aditi & Rohan') && co.dl.includes('20 November 2027') && co.from === SW.coFrom, JSON.stringify(co).slice(0, 200));
  await page.getByRole('button', { name: 'Pay (test)' }).click();
  await page.locator('h1').filter({ hasText: /The template is yours/ }).waitFor({ timeout: 10000 });
  const done = await page.evaluate(() => ({ note: document.querySelector('[role=status]')?.textContent.trim() ?? '', ent: JSON.parse(localStorage.getItem('ih.entitlements') ?? '[]'), draft: JSON.parse(localStorage.getItem('ih.studio.draft') ?? 'null') }));
  const main = done.draft?.events?.find((e) => e.id === done.draft.main);
  const firstDay = done.draft?.events?.[0]?.start?.slice(0, 10);
  ok('after the purchase: the invitation has the names and its main function on the date; the others moved with it', done.note === SW.prefillDone && done.draft?.groom?.name === 'Aditi' && done.draft?.bride?.name === 'Rohan' && done.draft?.initials === 'A R' && main?.start.startsWith('2027-11-20') && firstDay === '2027-11-18', `${done.note} | ${done.draft?.groom?.name} & ${done.draft?.bride?.name} ${main?.start} first ${firstDay}`);
  ok('the purchase keeps the event it came from (credited to it)', done.ent.some((e) => e.from === 'sample'), JSON.stringify(done.ent.map((e) => e.from)));
  // a second funnel purchase with an invitation in progress leaves it as it is
  await page.goto(`${B}/studio/?buy=wedding-rajmahal&a=Zoya`, { waitUntil: 'networkidle' });
  const again = await page.locator('h1').first().textContent();
  ok('an owned template is not bought twice from the funnel either', again?.trim() === SW.alreadyOwn, again);
  await context.close();
}

console.log('errors', JSON.stringify(errors.slice(0, 10)));
ok('no script errors or warnings', errors.length === 0, errors.length);
fs.writeFileSync(path.join(out, 'portal-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
await browser.close();

function fill(s, v) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}
