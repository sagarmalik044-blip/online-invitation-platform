// The host's studio (L-38) end to end, in a fresh browser profile: edit with the live preview, autosave, undo and
// redo, the Hindi words, publish with its checks, add a guest (phone in E.164), import a CSV with problem rows,
// send from the queue (the WhatsApp link with the guest's personal link), the guest's own invitation and reply per
// function, the replies and blessing approval, a new link (the old one shows "no longer valid"), the phone layout,
// and no script errors. Captures go to <out>. Run from prototype/web with the preview on 5174.
//   node scripts/qa/studio-check.mjs <out>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const { buyTemplate } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/lib/host.mjs')).href);
const R = [];
const ok = (name, pass, value) => {
  R.push(!!pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const context = await browser.newContext({ viewport: { width: 1366, height: 800 }, deviceScaleFactor: 1, locale: 'en-GB' });
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(`${p.url().slice(-30)} ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${p.url().slice(-30)} ${m.text()}`));
  p.on('dialog', (d) => void d.accept());
};
const page = await context.newPage();
watch(page);
const base = 'http://localhost:5174';
await page.goto(`${base}/studio/`, { waitUntil: 'networkidle' });
await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await page.reload({ waitUntil: 'networkidle' });
// the host buys the template first: publishing waits for the purchase (FR-MKT-07)
await buyTemplate(page, base);
await sleep(1500);
const frame = page.frameLocator('.st-device iframe');

// 1. live preview follows the fields (FR-CUST-02)
ok('preview shows the draft', (await frame.locator('.ic-hero-names').innerText()).includes('Kabir'), await frame.locator('.ic-hero-names').innerText());
await page.getByLabel("Groom's first name").fill('Aarav');
const t0 = Date.now();
await frame.locator('.ic-hero-names', { hasText: 'Aarav' }).waitFor({ timeout: 3000 });
ok('preview follows a change within 300 ms after the pause (FR-CUST-02)', Date.now() - t0 < 900, `${Date.now() - t0} ms from typing to the name in the preview`);

// 2. undo and redo
await sleep(900);
await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
const afterUndo = await page.getByLabel("Groom's first name").inputValue();
await page.getByRole('button', { name: 'Redo', exact: true }).first().click();
const afterRedo = await page.getByLabel("Groom's first name").inputValue();
ok('undo and redo', afterUndo === 'Kabir' && afterRedo === 'Aarav', `${afterUndo} / ${afterRedo}`);

// 3. Hindi words: an override, the English as its placeholder
await page.locator('.st-writing').getByRole('button', { name: 'हिन्दी', exact: true }).click();
const ph = await page.getByLabel("Groom's first name").getAttribute('placeholder');
await page.getByLabel("Groom's first name").fill('आरव');
await page.locator('.st-writing').getByRole('button', { name: 'English', exact: true }).click();
await sleep(900);
const hiSaved = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft') ?? '{}').i18n?.hi?.groom?.name);
ok('Hindi words kept apart from the English (placeholder shows the English)', ph === 'Aarav' && hiSaved === 'आरव', `placeholder ${ph}, Hindi ${hiSaved}`);

// 4. a new function with its date and venue
await page.getByRole('button', { name: 'Add a function' }).click();
const card = page.locator('.st-card').filter({ has: page.locator('input[type="datetime-local"]') }).last();
await card.getByLabel('Name of the function').fill('Tilak');
await card.getByLabel('Date and time (India time)').fill('2027-02-11T11:30');
await sleep(900);
const fns = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft') ?? '{}').events?.map((e) => `${e.name}@${e.start}`));
ok('a function is added with its date in the event time zone', fns.some((f) => f === 'Tilak@2027-02-11T11:30:00+05:30'), fns.join(', '));
await page.screenshot({ path: path.join(out, 'studio-1-design.png') });

// 5. autosave survives a reload (FR-CUST-03)
await page.reload({ waitUntil: 'networkidle' });
await sleep(800);
ok('autosave: the draft is there after a reload', (await page.getByLabel("Groom's first name").inputValue()) === 'Aarav', await page.getByLabel("Groom's first name").inputValue());

// 6. publish with the checks (FR-CUST-05)
await page.getByRole('button', { name: 'Publish', exact: true }).click();
const dlg = page.locator('dialog[open]');
const checks = await dlg.innerText();
await dlg.getByRole('button', { name: 'Publish now' }).click();
await sleep(400);
const pub = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.published') ?? 'null')?.version);
ok('publish: checks pass, version 1 kept', checks.includes('Everything needed is filled in') && pub === 1, `version ${pub}`);

// 7. a guest by hand: phone in E.164 (FR-GST-06), functions ticked (FR-GST-09)
await page.getByRole('tab', { name: 'Guests' }).click();
await page.getByRole('button', { name: 'Add a guest' }).click();
const g = page.locator('dialog[open]');
await g.getByLabel('Name', { exact: true }).fill('Rohan Mehta');
await g.getByLabel('Phone (WhatsApp)').fill('98765 43210');
await g.getByLabel('Group', { exact: true }).fill('Friends');
await g.getByLabel('Haldi').uncheck();
await g.getByRole('button', { name: 'Save' }).click();
await sleep(300);
const row = await page.locator('.st-table--guests tbody tr').first().innerText();
ok('a guest added by hand, phone normalised', row.includes('+919876543210') && !row.includes('Haldi'), row.replace(/\s+/g, ' ').slice(0, 120));

// 8. import a CSV with problem rows (FR-GST-02, FR-GST-05..07)
const csv = path.join(out, 'guests-test.csv');
fs.writeFileSync(csv, 'Name,Mobile,Group,Language,People,Functions\nPriya Sharma,+91 91234 56789,Family,hi,3,Mehndi; Wedding\nSame Phone,9876543210,Friends,en,1,all\nBad Phone,12345,Office,en,1,all\n,9811111111,Office,en,1,all\nAnil Kumar,09812345678,Office,en,2,\n');
await page.getByRole('button', { name: 'Import a file (CSV or Excel)' }).click();
await page.locator('dialog[open] input[type="file"]').setInputFiles(csv);
await page.getByRole('button', { name: 'Check before adding' }).click();
const sum = await page.locator('.st-import-sum').innerText();
await page.getByLabel('I know these people').check();
await page.locator('dialog[open]').getByRole('button', { name: /^Add \d+ guests$/ }).click();
await sleep(300);
const names = await page.$$eval('.st-table--guests tbody tr td:nth-child(2) strong', (l) => l.map((e) => e.textContent));
ok('import: 2 ready, 1 duplicate to look at, 2 blocked; only the ready rows added', sum.includes('2 ready') && sum.includes('1 need a look') && sum.includes('2 cannot be added') && names.length === 3, `${sum.replace(/\s+/g, ' ')} → ${names.join(', ')}`);
await page.screenshot({ path: path.join(out, 'studio-2-guests.png') });

// 9. send from the queue: WhatsApp click-to-chat with the personal link (ADR-006, FR-INV-07)
await page.getByRole('tab', { name: 'Send' }).click();
const msg = await page.locator('.st-queue-msg').innerText();
// read the link the button opens without opening it (the check never contacts WhatsApp)
await page.evaluate(() => {
  window.__opened = [];
  window.open = (u) => {
    window.__opened.push(String(u));
    return null;
  };
});
await page.getByRole('button', { name: /^Send to Rohan Mehta/ }).click();
await sleep(300);
const waUrl = await page.evaluate(() => window.__opened[0] ?? '');
const token = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests'))[0].token);
ok('WhatsApp opens with the guest number and the personal link', waUrl.startsWith('https://wa.me/919876543210?text=') && decodeURIComponent(waUrl).includes(`?g=${token}`) && msg.includes('Aarav & Sara'), waUrl.slice(0, 90));
const next = await page.locator('.st-queue-who strong').innerText().catch(() => '');
ok('the queue moves to the next guest and marks the first as sent', next && next !== 'Rohan Mehta' && (await page.evaluate(() => !!JSON.parse(localStorage.getItem('ih.studio.guests'))[0].shared)), `next ${next}`);
await page.screenshot({ path: path.join(out, 'studio-3-send.png') });

// 10. the guest's own link: their name, only their functions; a reply per function (FR-RSVP-03)
const guest = await context.newPage();
watch(guest);
await guest.goto(`${base}/invite/?g=${token}`, { waitUntil: 'networkidle' });
await sleep(500);
await guest.click('.ic-open');
await sleep(3000);
const dear = await guest.textContent('.ic-dear');
const gf = await guest.$$eval('.ic-cer-name', (l) => l.map((e) => e.textContent));
ok("the guest's link: their name and only their functions (the new one included)", dear.includes('Rohan Mehta') && !gf.includes('Haldi') && gf.includes('Tilak') && gf.includes('Wedding'), `${dear} | ${gf.join(', ')}`);
await guest.locator('.ic-form').scrollIntoViewIfNeeded();
await guest.click('.ic-form button[type="submit"]');
const need = await guest.textContent('.ic-form-err').catch(() => '');
const rows = await guest.$$('.ic-each-row');
for (let i = 0; i < rows.length; i++) await rows[i].$$eval('label', (l, k) => l[k === 1 ? 2 : 0].click(), i);
await guest.fill('.ic-form textarea[name="blessing"]', 'Shubh aashirvaad!');
await guest.click('.ic-form button[type="submit"]');
await sleep(500);
const done = await guest.textContent('.ic-rsvp-done').catch(() => '');
const pending = await guest.textContent('.ic-bless-wait').catch(() => '');
ok('reply: an answer is needed for every function, then kept; own blessing waits for approval', need.includes('every function') && done.includes("Can't come") && pending.includes('approve'), `${need} | ${done.replace(/\s+/g, ' ').slice(0, 90)}`);

// 11. the replies in the studio (FR-EVT-07) and approving the blessing (BR-90)
await page.getByRole('tab', { name: 'Replies' }).click();
await sleep(300);
const kpi = await page.locator('.st-kpis').innerText();
const perFn = await page.locator('.st-table--nums').innerText();
await page.getByRole('button', { name: 'Show on the invitation' }).click();
await page.screenshot({ path: path.join(out, 'studio-4-replies.png'), fullPage: true });
ok('replies: one reply, one person coming, every function listed', /Replied\s*1/.test(kpi) && /People coming\s*1/.test(kpi) && perFn.includes('Tilak') && perFn.includes('Reception'), kpi.replace(/\s+/g, ' '));
const other = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests'))[1].token);
const p2 = await context.newPage();
watch(p2);
await p2.goto(`${base}/invite/?g=${other}`, { waitUntil: 'networkidle' });
// the sections are built at the tap that opens the gateway (NFR-PF-05)
await p2.click('.ic-open');
await sleep(3000);
const wall = await p2.$$eval('.ic-bless-text', (l) => l.map((e) => e.textContent));
ok('an approved blessing shows on another guest\'s invitation', wall.includes('Shubh aashirvaad!'), wall.join(' | ') || 'empty');
await p2.close();

// 12. a new link: the old one shows "no longer valid" (FR-INV-03, FR-INV-04)
await page.getByRole('tab', { name: 'Send' }).click();
await page.locator('.st-table tbody tr', { hasText: 'Rohan Mehta' }).getByRole('button', { name: 'New link' }).click();
await sleep(300);
await guest.goto(`${base}/invite/?g=${token}`, { waitUntil: 'networkidle' });
ok('the old link shows a friendly "no longer valid" page', (await guest.textContent('h1')).includes('no longer valid'), await guest.textContent('h1'));
await guest.close();

// 13. phone layout: no sideways scrolling, the design's three panels as tabs
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB' });
const m = await phone.newPage();
watch(m);
await m.goto(`${base}/studio/`, { waitUntil: 'networkidle' });
await sleep(800);
const over = async () => m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const o1 = await over();
await m.screenshot({ path: path.join(out, 'studio-5-phone-fields.png') });
await m.getByRole('tab', { name: 'Preview' }).click();
await sleep(1500);
await m.screenshot({ path: path.join(out, 'studio-6-phone-preview.png') });
const o2 = await over();
await m.getByRole('tab', { name: 'Guests' }).click();
await sleep(300);
const o3 = await over();
await m.screenshot({ path: path.join(out, 'studio-7-phone-guests.png') });
ok('phone: no sideways scrolling on design, preview, guests', o1 <= 0 && o2 <= 0 && o3 <= 0, `${o1}, ${o2}, ${o3} px`);
await phone.close();

ok('no script errors', errors.length === 0, errors.join(' | ') || 'none');
console.log(`${R.filter(Boolean).length} of ${R.length}`);
await browser.close();
