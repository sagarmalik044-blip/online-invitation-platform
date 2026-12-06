// QR codes (FR-GIFT-02, FR-INV-07, wireframe §7): every code is read back with a decoder (jsqr, a dev dependency)
// and must say exactly what it should: the shagun UPI link with the chosen amount, and each guest's own link; the QR
// library is not loaded before the guest asks for the code; the studio's QR sheet has a code for every guest and
// prints alone.
//   node scripts/qa/qr-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const require = createRequire(path.join(WEB, 'package.json'));
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/qr-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
/** the text of the QR code drawn in an element */
const read = async (loc) => {
  await loc.locator('xpath=self::*[@data-qr="ready"]').waitFor({ timeout: 10000 });
  const png = PNG.sync.read(await loc.screenshot());
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
};
const b = await launch();
const { buyTemplate } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/lib/host.mjs')).href);
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => void d.accept());
};

// the invitation: the shagun QR
const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await phone.newPage();
watch(p);
const qrRequests = [];
p.on('request', (r) => /\/qrcode-[\w-]+\.js$/.test(r.url()) && qrRequests.push(r.url()));
await p.goto(`${B}/invite/?g=k7x2qa`, { waitUntil: 'networkidle' });
await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await p.reload({ waitUntil: 'networkidle' });
await sleep(500);
await p.click('.ic-open');
await sleep(3000);
await p.evaluate(() => document.querySelector('.ic-shagun').scrollIntoView());
await sleep(500);
const before = qrRequests.length;
await p.click('.ic-amounts label:has-text("2,100")');
const upi = await p.getAttribute('.ic-shagun a.ic-btn', 'href');
await p.click('.ic-qr-toggle');
// the petals fall for at most about 16 s after the doors open, then leave; the code is read with nothing over it
await p.waitForSelector('.ic-petals', { state: 'detached', timeout: 25000 });
await p.evaluate(() => document.querySelector('.ic-qr-code').scrollIntoView({ block: 'center' }));
await sleep(300);
const shagunText = await read(p.locator('.ic-qr-code'));
ok('the QR library is not loaded before the guest asks for the code', before === 0 && qrRequests.length === 1, `before ${before}, after ${qrRequests.length}`);
ok('the shagun QR reads as the UPI link with the chosen amount', shagunText === upi && upi.includes('am=2100.00'), shagunText);
ok('the shagun QR has a name for screen readers and a note', (await p.getAttribute('.ic-qr-code', 'aria-label')).includes('UPI QR code') && (await p.textContent('.ic-qr figcaption')).includes('another phone'), await p.getAttribute('.ic-qr-code', 'aria-label'));
await p.locator('.ic-qr').scrollIntoViewIfNeeded();
await p.screenshot({ path: path.join(out, 'qr-1-shagun.png') });
await phone.close();

// the studio: a guest's QR and the sheet
const lap = await b.newContext({ viewport: { width: 1366, height: 800 } });
const s = await lap.newPage();
watch(s);
await s.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
await s.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await s.reload({ waitUntil: 'networkidle' });
await buyTemplate(s, B);
await sleep(1200);
await s.getByRole('button', { name: 'Publish', exact: true }).click();
await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).click();
await sleep(300);
await s.getByRole('tab', { name: 'Guests' }).click();
for (const name of ['Priya Sharma', 'Aman Verma', 'Neha Gupta']) {
  await s.getByRole('button', { name: 'Add a guest' }).click();
  await s.locator('dialog[open]').getByLabel('Name', { exact: true }).fill(name);
  await s.locator('dialog[open]').getByRole('button', { name: 'Save' }).click();
  await sleep(250);
}
const guests = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests')).map((g) => ({ name: g.name, token: g.token })));
await s.getByRole('tab', { name: 'Send' }).click();
await sleep(400);
await s.getByRole('button', { name: `QR code for ${guests[0].name}` }).click();
const one = await read(s.locator('dialog[open] .st-qr-code'));
ok("a guest's QR reads as that guest's own link", one === `${B}/invite/?g=${guests[0].token}`, one);
await s.screenshot({ path: path.join(out, 'qr-2-guest.png') });
await s.locator('dialog[open]').getByRole('button', { name: 'Close' }).click();
await s.getByRole('button', { name: 'QR sheet (print or PDF)' }).click();
await sleep(300);
const cards = s.locator('.st-qr-grid li');
const texts = [];
for (let i = 0; i < (await cards.count()); i++) texts.push(await read(cards.nth(i).locator('.st-qr-code')));
ok('the QR sheet has every guest, each code reading as their own link', texts.length === guests.length && guests.every((g, i) => texts[i] === `${B}/invite/?g=${g.token}`), `${texts.length} codes`);
const sheetBg = await s.evaluate(() => getComputedStyle(document.querySelector('.st-qr-sheet')).backgroundColor);
ok('the sheet covers the studio in the studio colours (it lives outside the studio root)', sheetBg === 'rgb(255, 253, 248)', sheetBg);
await s.screenshot({ path: path.join(out, 'qr-3-sheet.png') });
await s.emulateMedia({ media: 'print' });
const print = await s.evaluate(() => ({
  others: [...document.body.children].filter((e) => !e.classList.contains('st-qr-sheet') && getComputedStyle(e).display !== 'none').map((e) => e.tagName),
  bar: getComputedStyle(document.querySelector('.st-qr-sheet-bar')).display,
}));
ok('printing shows the sheet alone, without its buttons', print.others.length === 0 && print.bar === 'none', JSON.stringify(print));
await s.emulateMedia({ media: 'screen' });
await s.keyboard.press('Escape');
await sleep(200);
ok('Escape closes the sheet and the studio is back', !(await s.$('.st-qr-sheet')) && !(await s.evaluate(() => document.body.classList.contains('st-printing-sheet'))), 'closed');
await b.close();
ok('no script errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
fs.writeFileSync(path.join(out, 'qr-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`${R.filter((r) => r.pass).length} of ${R.length}`);
