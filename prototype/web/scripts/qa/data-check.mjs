// Account data and deletion (UJ-12), in a fresh browser: the host downloads their data as one file (photos listed
// without the pictures); asks for deletion (the email typed again, a grace period, cancel); after the grace period the
// data goes and only purchase records stay, without the person. A guest removes their own data from an invitation:
// reply, photos and likes go; the host is told, with the answers only as totals. Test values only.
//   node scripts/qa/data-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const { buyTemplate } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/lib/host.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/data-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const art = (f) => path.join(process.cwd(), 'public/templates/rajmahal', f);
const b = await launch();
const errors = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-GB', acceptDownloads: true });
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => void d.accept());
};
const s = await ctx.newPage();
watch(s);
await s.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
await s.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await buyTemplate(s, B);
await sleep(1200);
await s.getByRole('button', { name: 'Publish', exact: true }).click();
await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).click();
await sleep(300);
await s.getByRole('tab', { name: 'Guests' }).click();
for (const name of ['Priya Sharma', 'Aman Verma']) {
  await s.getByRole('button', { name: 'Add a guest' }).click();
  await s.locator('dialog[open]').getByLabel('Name', { exact: true }).fill(name);
  await s.locator('dialog[open]').getByRole('button', { name: 'Save' }).click();
  await sleep(250);
}
const tokens = await s.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('ih.studio.guests')).map((g) => [g.name, g.token])));
const openGuest = async (token) => {
  const p = await ctx.newPage();
  watch(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${B}/invite/?g=${token}`, { waitUntil: 'networkidle' });
  await sleep(400);
  await p.click('.ic-open');
  await sleep(3000);
  return p;
};
// Priya replies (yes to everything) with a blessing and adds a photo; Aman likes it
const priya = await openGuest(tokens['Priya Sharma']);
await priya.locator('.ic-form').scrollIntoViewIfNeeded();
for (const row of await priya.$$('.ic-each-row')) await row.$$eval('label', (l) => l[0].click());
await priya.fill('.ic-form textarea[name="blessing"]', 'Bahut badhai!');
await priya.click('.ic-form button[type="submit"]');
await sleep(400);
await priya.evaluate(() => document.querySelector('.ic-memories').scrollIntoView());
await priya.setInputFiles('.ic-memories input[type="file"]', art('18-courtyard-dusk.webp'));
await sleep(900);
const aman = await openGuest(tokens['Aman Verma']);
await aman.evaluate(() => document.querySelector('.ic-memories').scrollIntoView());
await aman.locator('.ic-memory').first().getByRole('button', { name: /Like/ }).click();
await sleep(300);

// the guest removes their own data
await priya.reload({ waitUntil: 'networkidle' });
await sleep(400);
await priya.click('.ic-open');
await sleep(3000);
await priya.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await priya.getByRole('button', { name: 'Remove my data' }).first().click();
const text = await priya.locator('dialog[open]').innerText();
await priya.locator('dialog[open]').getByRole('button', { name: 'Remove my data' }).click();
await sleep(200);
const doneMsg = await priya.locator('dialog[open] [role="status"]').textContent();
await priya.screenshot({ path: path.join(out, 'data-1-guest.png') });
const left = await s.evaluate((tk) => ({
  reply: localStorage.getItem(`ih.reply.${tk}`),
  photos: Object.keys(localStorage).filter((k) => k.startsWith('ih.memories.')).flatMap((k) => JSON.parse(localStorage.getItem(k))).length,
  removals: JSON.parse(localStorage.getItem('ih.guestRemovals') ?? '[]'),
}), tokens['Priya Sharma']);
ok('a guest removes their reply, blessing and photos; only totals stay, without a name', text.includes('only as totals') && doneMsg.includes('was removed') && left.reply === null && left.photos === 0 && left.removals.length === 1 && !JSON.stringify(left.removals).includes('Priya') && Object.values(left.removals[0].answers).every((a) => a === 'yes'), JSON.stringify(left.removals[0]));
await s.bringToFront();
await s.getByRole('tab', { name: 'Replies' }).click();
await sleep(500);
const note = await s.textContent('.st-removals').catch(() => '');
ok('the host is told, with the answers only as totals', note.includes('A guest removed their data') && note.includes('Wedding: 1 yes'), note.replace(/\s+/g, ' ').slice(0, 160));

// the host's data, downloaded as one file; the photos listed without the pictures
await aman.evaluate(() => document.querySelector('.ic-memories').scrollIntoView());
await aman.setInputFiles('.ic-memories input[type="file"]', art('04-hero-sunset-palace.webp'));
await sleep(900);
await s.goto(`${B}/studio/?home=1`, { waitUntil: 'networkidle' });
const [dl] = await Promise.all([s.waitForEvent('download'), s.getByRole('button', { name: 'Download my data' }).click()]);
const file = path.join(out, dl.suggestedFilename());
await dl.saveAs(file);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const mem = Object.entries(data.data).find(([k]) => k.startsWith('ih.memories.'))?.[1] ?? [];
ok('the data file holds the account, the purchase, the guests and the photo list without pictures', data.data['ih.account']?.email === 'host@example.test' && data.data['ih.entitlements']?.length === 1 && data.data['ih.studio.guests']?.length === 2 && mem.length === 1 && mem[0].pictureBytes > 1000 && !('data' in mem[0]), `${dl.suggestedFilename()}: ${Object.keys(data.data).length} keys, photo ${JSON.stringify(mem[0]).slice(0, 80)}`);

// deletion: the email typed again, a grace period, cancel
await s.getByRole('button', { name: 'Delete my account' }).click();
await s.locator('dialog[open] input[name="email"]').fill('someone@example.test');
await s.locator('dialog[open]').getByRole('button', { name: 'Ask to delete' }).click();
const wrong = await s.locator('dialog[open] [role="alert"]').textContent();
await s.locator('dialog[open] input[name="email"]').fill('host@example.test');
await s.locator('dialog[open]').getByRole('button', { name: 'Ask to delete' }).click();
await sleep(200);
const sched = await s.textContent('.st-yourdata .st-warn');
const due = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.account.deletion')));
ok('deletion needs the email again and waits 14 days', wrong.includes('not the email') && sched.includes('will be deleted on') && Math.round((due.dueAt - due.requestedAt) / 86400000) === 14, `${wrong} | ${sched.replace(/\s+/g, ' ').slice(0, 80)}`);
await s.screenshot({ path: path.join(out, 'data-2-scheduled.png') });
await s.getByRole('button', { name: 'Cancel the deletion' }).click();
ok('the deletion can be cancelled', !(await s.$('.st-yourdata .st-warn')) && (await s.evaluate(() => localStorage.getItem('ih.account.deletion'))) === null, 'cancelled');

// after the grace period (moved into the past here) the data goes; purchase records stay without the person
await s.getByRole('button', { name: 'Delete my account' }).click();
await s.locator('dialog[open] input[name="email"]').fill('host@example.test');
await s.locator('dialog[open]').getByRole('button', { name: 'Ask to delete' }).click();
await s.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('ih.account.deletion'));
  d.dueAt = Date.now() - 1000;
  localStorage.setItem('ih.account.deletion', JSON.stringify(d));
});
await s.reload({ waitUntil: 'networkidle' });
await sleep(300);
const gone = await s.evaluate(() => ({ keys: Object.keys(localStorage).filter((k) => k.startsWith('ih.')), retained: localStorage.getItem('ih.retained') }));
const msg = await s.textContent('.st-note[role="status"]').catch(() => '');
ok('after the grace period everything goes except the purchase record, kept without the person', msg.includes('were deleted') && gone.keys.join() === 'ih.retained' && /TP-[A-Z0-9]{6}/.test(gone.retained) && !/host@|Test Host/.test(gone.retained), `${gone.keys.join()} | ${gone.retained}`);
await b.close();
ok('no script errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
fs.writeFileSync(path.join(out, 'data-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`${R.filter((r) => r.pass).length} of ${R.length}`);
