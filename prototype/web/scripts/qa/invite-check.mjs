// Invitation website (L-38) behaviour: the doors open from the keyboard, the page is locked until then, the scratch
// card's button reveals the date, the gallery turns, the reply is sent and its blessing joins the wall, the guest sees
// only their functions. Run from prototype/web with the preview on 5174.
//   node scripts/qa/invite-check.mjs
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const browser = await launch();
const R = [];
const ok = (name, pass, value) => {
  R.push(pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-GB' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:5174/invite/?g=k7x2qa', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await sleep(500);
ok('page locked under the closed doors', await page.evaluate(() => getComputedStyle(document.documentElement).overflow === 'hidden'), await page.evaluate(() => getComputedStyle(document.documentElement).overflow));
await page.keyboard.press('Tab');
const focused = await page.evaluate(() => document.activeElement?.className ?? '');
await page.keyboard.press('Enter');
await sleep(3200);
ok('the doors open from the keyboard (first Tab stop is the open button)', await page.evaluate(() => !document.querySelector('.ic-cover')), `focused ${focused}`);
ok('page scrolls after opening', await page.evaluate(() => getComputedStyle(document.documentElement).overflow !== 'hidden'), 'unlocked');
const fns = await page.$$eval('.ic-cer-name', (l) => l.map((e) => e.textContent));
ok("only the guest's functions", JSON.stringify(fns) === JSON.stringify(['Mehndi', 'Wedding', 'Reception']), fns.join(', '));
await page.click('.ic-scratch-sec .ic-btn');
await sleep(300);
const date = await page.evaluate(() => (!document.querySelector('.ic-scratch-foil') ? document.querySelector('.ic-scratch-date')?.textContent : null));
ok('the reveal button clears the gold', !!date, date ?? 'foil still there');
await page.click('.ic-gal-ctl .ic-round:last-child');
await sleep(700);
ok('the gallery turns', (await page.textContent('.ic-gal-n'))?.includes('2'), await page.textContent('.ic-gal-n'));
// the reply asks for an answer per function (FR-RSVP-03, 2026-12-06): attending for each
for (const r of await page.$$('.ic-each-row')) await r.$eval('label', (l) => l.click());
await page.fill('.ic-form textarea[name="blessing"]', 'Bahut bahut badhai!');
await page.click('.ic-form button[type="submit"]');
await sleep(500);
const thanks = await page.textContent('.ic-rsvp-done p').catch(() => null);
ok('the reply is sent', !!thanks && thanks.includes('Riya'), thanks ?? 'no thanks');
const wall = await page.$$eval('.ic-bless-text', (l) => l.map((e) => e.textContent));
ok('the blessing joins the wall', wall[0] === 'Bahut bahut badhai!', wall[0] ?? '');
await page.reload({ waitUntil: 'networkidle' });
await sleep(400);
// since 2026-12-06 the sections are built at the tap that opens the gateway (NFR-PF-05), so open it again first
await page.click('.ic-open');
await sleep(3200);
ok('the reply is remembered on this device', !!(await page.$('.ic-rsvp-done')), 'after reload');
const shagun = await page.getAttribute('.ic-shagun a', 'href');
ok('shagun opens a UPI app with the hosts\' UPI ID', !!shagun && shagun.startsWith('upi://pay?pa='), shagun ?? '');
const wa = await page.getAttribute('.ic-contact .ic-btn--ghost', 'href');
ok('WhatsApp link per contact', !!wa && wa.startsWith('https://wa.me/'), wa ?? '');
ok('no script errors', errors.length === 0, errors.join(' | ') || 'none');
console.log(`${R.filter(Boolean).length} of ${R.length}`);
await browser.close();
