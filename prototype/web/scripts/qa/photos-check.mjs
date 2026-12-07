// The host buys the guests' photo download (UJ-06, UJ-07; L-25, L-26; FR-DL-01 to 03), end to end in one fresh
// browser: the host publishes and adds two guests; one guest adds two photos and likes one (no download for guests);
// the studio's tab shows the new photos, the Replies tab locks them with the price line from admin and a notice;
// the checkout is a clearly marked test payment; after it the photos show; a photo added after the purchase is
// included and a reported one is left out; the prepared zip holds the right JPEG files (names, CRC); the download
// is logged; an expired link cannot be used and a new one can be prepared. Template art stands in for photos.
//   node scripts/qa/photos-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/photos-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const art = (f) => path.join(WEB, 'public/templates/rajmahal', f);
const b = await launch();
const { buyTemplate } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/lib/host.mjs')).href);
const errors = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, deviceScaleFactor: 1, locale: 'en-GB', acceptDownloads: true });
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => void d.accept());
};
const s = await ctx.newPage();
watch(s);
await s.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
await s.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await s.reload({ waitUntil: 'networkidle' });
await buyTemplate(s, B);
await sleep(1200);
await s.getByRole('button', { name: 'Publish', exact: true }).click();
await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).click();
await sleep(400);
await s.getByRole('tab', { name: 'Guests' }).click();
for (const [name, phone] of [['Priya Sharma', '98765 43210'], ['Aman Verma', '98765 43211']]) {
  await s.getByRole('button', { name: 'Add a guest' }).click();
  const g = s.locator('dialog[open]');
  await g.getByLabel('Name', { exact: true }).fill(name);
  await g.getByLabel('Phone (WhatsApp)').fill(phone);
  await g.getByRole('button', { name: 'Save' }).click();
  await sleep(300);
}
const tokens = await s.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('ih.studio.guests')).map((g) => [g.name, g.token])));

// a guest's own link on a phone-wide page
const openGuest = async (token) => {
  const p = await ctx.newPage();
  watch(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${B}/invite/?g=${token}`, { waitUntil: 'networkidle' });
  await sleep(500);
  await p.click('.ic-open');
  await sleep(3000);
  await p.evaluate(() => document.querySelector('.ic-memories').scrollIntoView());
  await sleep(300);
  return p;
};
const priya = await openGuest(tokens['Priya Sharma']);
for (const f of ['18-courtyard-dusk.webp', '04-hero-sunset-palace.webp']) {
  await priya.setInputFiles('.ic-memories input[type="file"]', art(f));
  await sleep(900);
}
await priya.click('.ic-memory .ic-mini >> nth=0');
await sleep(300);
ok('the guest adds photos and likes one; guests have no download', (await priya.$$('.ic-memory img')).length === 2 && !(await priya.$('.ic-memories a[download]')), `${(await priya.$$('.ic-memory img')).length} photos`);

// the studio, on the Guests tab: the Replies tab counts the new photos (the "guests added photos" notice, L-26)
await s.bringToFront();
await sleep(600);
const badge = await s.evaluate(() => document.querySelector('#st-tab-replies .st-badge')?.childNodes[0]?.textContent ?? '');
ok('the Replies tab counts the new photos', badge === '2', `badge ${badge}`);
await s.getByRole('tab', { name: 'Replies' }).click();
await sleep(700);
const locked = await s.evaluate(() => {
  const sec = document.querySelector('.st-photos-sec');
  const img = sec.querySelector('.st-locked-photos img');
  return {
    notice: sec.querySelector('.st-photos-new')?.textContent ?? '',
    imgs: sec.querySelectorAll('.st-locked-photos img').length,
    blur: img ? getComputedStyle(img).filter : '',
    price: [...sec.querySelectorAll('.st-hint')].map((e) => e.textContent).find((x) => x.startsWith('Price')) ?? '',
    buy: [...sec.querySelectorAll('button')].find((x) => x.textContent.includes('Unlock'))?.disabled,
  };
});
ok('locked: blurred, the notice, the price line from admin (no number), the buy button', locked.imgs === 2 && locked.blur.includes('blur') && locked.notice.includes('2 new photos') && /set by InvitationHub/.test(locked.price) && !/₹|\d/.test(locked.price) && locked.buy === false, `${locked.notice} | ${locked.price}`);
await s.evaluate(() => document.querySelector('.st-photos-sec').scrollIntoView());
await s.screenshot({ path: path.join(out, 'photos-1-locked.png') });

// the checkout: what is bought, the price line, the tax line, a test payment
await s.getByRole('button', { name: 'Unlock and download all' }).click();
await sleep(400);
const co = await s.locator('dialog[open]').innerText();
ok('checkout: the event, the photos (later ones included), the price from admin, GST, a test payment', co.includes('The wedding of') && co.includes('2 photos now') && co.includes('Set by InvitationHub') && co.includes('GST') && /Test payment: this prototype takes no money/.test(co) && !/₹/.test(co), co.replace(/\s+/g, ' ').slice(0, 140));
await s.screenshot({ path: path.join(out, 'photos-2-checkout.png') });
await s.locator('dialog[open]').getByRole('button', { name: 'Pay (test)' }).click();
await sleep(500);
const bought = await s.evaluate(() => {
  const sec = document.querySelector('.st-photos-sec');
  return {
    line: sec.querySelector('.st-tag--replied')?.textContent ?? '',
    imgs: sec.querySelectorAll('.st-photos img').length,
    blurred: sec.querySelectorAll('.st-locked-photos img').length,
    by: [...sec.querySelectorAll('.st-photo-by')].map((e) => e.textContent),
    likes: [...sec.querySelectorAll('.st-photos li .st-small')].map((e) => e.textContent),
    toast: document.querySelector('.st-toast')?.textContent ?? '',
  };
});
ok('after the test payment the photos show, with the reference and the likes', bought.imgs === 2 && bought.blurred === 0 && /reference PD-[A-Z0-9]{6} \(test payment\)/.test(bought.line) && bought.by.every((x) => x === 'By Priya Sharma') && bought.likes.includes('1 like') && bought.toast.includes('unlocked'), `${bought.line} | ${bought.likes.join(', ')}`);

// later: the host is on another tab; a second guest reports one photo and adds one of their own
await s.getByRole('tab', { name: 'Guests' }).click();
await sleep(300);
const aman = await openGuest(tokens['Aman Verma']);
await aman.locator('.ic-memory').first().getByRole('button', { name: 'Report' }).click();
await sleep(300);
await aman.setInputFiles('.ic-memories input[type="file"]', art('19-night-palace-finale.webp'));
await sleep(900);
await s.bringToFront();
await sleep(600);
const badge2 = await s.evaluate(() => document.querySelector('#st-tab-replies .st-badge')?.childNodes[0]?.textContent ?? '');
await s.getByRole('tab', { name: 'Replies' }).click();
await sleep(700);
const after = await s.evaluate(() => {
  const sec = document.querySelector('.st-photos-sec');
  return {
    notice: sec.querySelector('.st-photos-new')?.textContent ?? '',
    count: sec.querySelector('.st-muted')?.textContent ?? '',
    by: [...sec.querySelectorAll('.st-photo-by')].map((e) => e.textContent),
    left: [...sec.querySelectorAll('.st-hint')].map((e) => e.textContent).find((x) => x.includes('left out')) ?? '',
  };
});
ok('a photo added after the purchase shows with a notice; a reported one is left out', badge2 === '1' && after.notice.includes('A guest added a new photo since you last looked') && after.by.length === 2 && after.by.includes('By Aman Verma') && after.left.includes('1 reported photo is hidden'), `badge ${badge2} | ${after.notice} | ${after.count} | ${after.by.join(', ')}`);

// the download: prepared, a zip with the right JPEG files, logged
await s.getByRole('button', { name: 'Prepare the download' }).click();
await sleep(300);
const [dl] = await Promise.all([s.waitForEvent('download'), s.getByRole('button', { name: 'Download (zip)' }).first().click()]);
const zipPath = path.join(out, dl.suggestedFilename());
await dl.saveAs(zipPath);
const zip = fs.readFileSync(zipPath);
const entries = [];
for (let o = 0; o + 30 <= zip.length && zip.readUInt32LE(o) === 0x04034b50; ) {
  const size = zip.readUInt32LE(o + 18);
  const nameLen = zip.readUInt16LE(o + 26);
  const name = zip.subarray(o + 30, o + 30 + nameLen).toString('utf8');
  const data = zip.subarray(o + 30 + nameLen, o + 30 + nameLen + size);
  entries.push({ name, jpeg: data[0] === 0xff && data[1] === 0xd8, crcOk: zlib.crc32(data) === zip.readUInt32LE(o + 14), size });
  o += 30 + nameLen + size;
}
const eocd = zip.readUInt32LE(zip.length - 22) === 0x06054b50 ? zip.readUInt16LE(zip.length - 22 + 10) : -1;
ok('the zip holds the photos of that moment as JPEG files with good checksums', dl.suggestedFilename().endsWith(' photos.zip') && entries.length === 2 && eocd === 2 && entries.every((e) => e.jpeg && e.crcOk && e.size > 1000) && entries.map((e) => e.name).join('|') === '01 Priya Sharma.jpg|02 Aman Verma.jpg', `${dl.suggestedFilename()}: ${entries.map((e) => `${e.name} ${Math.round(e.size / 1024)} KB`).join(', ')}`);
await sleep(300);
const log = await s.evaluate(() => document.querySelector('.st-exports li')?.textContent ?? '');
ok('the download is logged with the link expiry', log.includes('downloaded once') && log.includes('link works until'), log.replace(/\s+/g, ' ').slice(0, 120));
await s.evaluate(() => document.querySelector('.st-exports').scrollIntoView({ block: 'center' }));
await s.screenshot({ path: path.join(out, 'photos-3-unlocked.png') });

// an expired link (its time moved back, as if two days passed) cannot be used; a new one can be prepared
await s.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('ih.studio.photoExports.'));
  const list = JSON.parse(localStorage.getItem(k));
  list[0].expires = Date.now() - 1000;
  localStorage.setItem(k, JSON.stringify(list));
});
await s.getByRole('tab', { name: 'Guests' }).click();
await s.getByRole('tab', { name: 'Replies' }).click();
await sleep(500);
const exp = await s.evaluate(() => ({ text: document.querySelector('.st-exports li')?.textContent ?? '', disabled: document.querySelector('.st-exports li button')?.disabled, again: [...document.querySelectorAll('.st-photos-sec button')].some((x) => x.textContent === 'Prepare a new download' && !x.disabled) }));
ok('an expired link cannot be used; a new download can be prepared', exp.text.includes('the link has expired') && exp.disabled === true && exp.again, exp.text.replace(/\s+/g, ' ').slice(0, 100));

// the Hindi studio words for the same view
// the interface language is a list of the studio's languages (B7)
await s.getByRole('combobox', { name: 'Interface language' }).selectOption('hi');
await sleep(600);
const hi = await s.evaluate(() => document.querySelector('.st-photos-sec h3')?.textContent + ' | ' + (document.querySelector('.st-photos-sec .st-tag--replied')?.textContent ?? ''));
ok('the same view in Hindi', /[ऀ-ॿ]/.test(hi) && hi.includes('टेस्ट भुगतान'), hi);
await s.getByRole('combobox', { name: 'इंटरफ़ेस की भाषा' }).selectOption('en').catch(() => {});

await b.close();
ok('no script errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
fs.writeFileSync(path.join(out, 'photos-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`${R.filter((r) => r.pass).length} of ${R.length}`);
