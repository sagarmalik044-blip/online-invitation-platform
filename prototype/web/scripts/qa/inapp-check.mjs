// B13 (T-033): in-app browsers without a phone. Each app's browser is emulated by its user-agent string on a phone-sized
// touch screen (the signatures the apps send: WhatsApp, Instagram and Facebook on Android and iPhone, Messenger,
// Telegram and a plain Android web view). For each one:
//  - the marketing site opens on the 2d tier (no WebGL scene in an app's web view), with no sideways scroll and no
//    script error;
//  - the invitation: the doors open with a tap; the "open in your browser" hint shows exactly where config
//    `inAppPattern` says (FR-INV-12); the music button mutes and unmutes; the shagun UPI link starts upi://pay and its
//    QR code reads back to the same link (FR-GIFT-02); one tap changes the language (FR-EXP-07).
// Emulation is not the real app: the real-phone tests are in DEVICE-TEST-SCRIPT.md for the owner.
//   node scripts/qa/inapp-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const require = createRequire(path.join(WEB, 'package.json'));
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/inapp-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const IC = JSON.parse(fs.readFileSync(path.join(WEB, 'src/invite/config.json'), 'utf8'));
const inApp = new RegExp(IC.inAppPattern);
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko)';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const APPS = [
  ['WhatsApp (Android)', `${AND} Chrome/126.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.13`],
  ['Instagram (Android)', `${AND} Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Instagram 334.0.0.42.95 Android`],
  ['Instagram (iPhone)', `${IOS} Mobile/15E148 Instagram 334.0.0.30.102 (iPhone15,2; iOS 17_5; en_IN)`],
  ['Facebook (Android)', `${AND} Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.43.108;]`],
  ['Facebook (iPhone)', `${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.108;FBBV/600000000;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.5]`],
  ['Messenger (Android)', `${AND} Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/460.0.0.48.109;]`],
  ['Telegram (Android web view)', `Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 Telegram-Android/11.0.0`],
];
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${String(value).slice(0, 260)}`);
};
const browser = await launch();
for (const [app, ua] of APPS) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ua, locale: 'en-IN' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('dialog', (d) => void d.accept());
  // the marketing site
  await page.goto(`${B}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(800);
  const site = await page.evaluate(() => ({ tier: document.documentElement.dataset.tier, sideways: document.documentElement.scrollWidth > innerWidth + 1, canvas: !!document.querySelector('canvas.stage, .stage-canvas canvas, canvas[data-stage]') }));
  ok(`${app}: the marketing site opens on the 2d tier, no sideways scroll`, site.tier === '2d' && !site.sideways, JSON.stringify(site));
  // the invitation
  await page.goto(`${B}/invite/?g=k7x2qa`, { waitUntil: 'networkidle' });
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
  await page.reload({ waitUntil: 'networkidle' });
  await sleep(500);
  await page.tap('.ic-open');
  await sleep(3200);
  const opened = await page.evaluate(() => !document.querySelector('.ic-cover'));
  const hint = await page.locator('.ic-inapp').count();
  const want = inApp.test(ua);
  ok(`${app}: the doors open with a tap; the open-in-browser hint ${want ? 'shows' : 'stays away'}`, opened && hint === (want ? 1 : 0), `opened ${opened}; hint ${hint}`);
  const mute = page.locator('.ic-mute');
  let muteOk = 'no track';
  if (await mute.count()) {
    const a = await mute.getAttribute('aria-label');
    await mute.tap();
    const b = await mute.getAttribute('aria-label');
    await mute.tap();
    const c = await mute.getAttribute('aria-label');
    muteOk = a !== b && a === c ? 'ok' : `${a} | ${b} | ${c}`;
  }
  ok(`${app}: the music button mutes and unmutes`, muteOk === 'ok', muteOk);
  // shagun: the UPI link and its QR
  await page.evaluate(() => document.querySelector('.ic-shagun')?.scrollIntoView());
  await sleep(400);
  await page.locator('.ic-amounts label').first().tap();
  const upi = await page.getAttribute('.ic-shagun a.ic-btn', 'href');
  await page.tap('.ic-qr-toggle');
  await page.waitForSelector('.ic-petals', { state: 'detached', timeout: 25000 }).catch(() => {});
  await page.evaluate(() => document.querySelector('.ic-qr-code')?.scrollIntoView({ block: 'center' }));
  await page.locator('.ic-qr-code[data-qr="ready"]').waitFor({ timeout: 10000 });
  await sleep(300);
  const png = PNG.sync.read(await page.locator('.ic-qr-code').screenshot());
  const read = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
  ok(`${app}: the shagun UPI link, and its QR code reads back to it`, !!upi && upi.startsWith('upi://pay?') && read === upi, `${(upi ?? '').slice(0, 60)} | read ${read === upi}`);
  // one tap changes the language
  await page.evaluate(() => scrollTo(0, 0));
  await Promise.all([page.waitForLoadState('networkidle'), page.tap('.ic-bar-btn')]);
  await sleep(800);
  const lang = await page.evaluate(() => document.documentElement.lang);
  ok(`${app}: one tap changes the language`, lang === 'hi', lang);
  ok(`${app}: no script error`, errors.length === 0, errors.slice(0, 2).join(' | ') || 0);
  if (app.startsWith('Instagram (Android)')) await page.screenshot({ path: path.join(out, 'inapp-instagram.png') });
  await context.close();
}
await browser.close();
fs.writeFileSync(path.join(out, 'inapp-check.json'), JSON.stringify({ R }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
