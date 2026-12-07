// Buying a template (UJ-01, FR-MKT-07 to 09), in a fresh browser: the marketplace's call to action leads to the
// purchase; before it the studio can be tried with a watermark on the preview and cannot publish; signing in checks
// the name and email; the checkout shows what one purchase covers, the price line from admin and a clearly marked
// test payment; the template then shows in "My templates" with its version, is not charged twice, and the studio
// publishes without the watermark. Test values only.
//   node scripts/qa/buy-check.mjs <outDir>   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, newPage, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/buy-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const b = await launch();
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => void d.accept());
};

// the marketplace: the live template's call to action
{
  const { context, page } = await newPage(b, 'desk-1x');
  watch(page);
  await page.goto(`${B}/templates/wedding-rajmahal`, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 90000 });
  await sleep(1000);
  const cta = await page.evaluate(() => ({ href: document.querySelector('.td-cta a.pill')?.getAttribute('href'), note: document.querySelector('#td-cta-note')?.textContent ?? '' }));
  ok("the live template's call to action starts the purchase", cta.href === '/studio/?buy=wedding-rajmahal' && cta.note.includes('test payment'), JSON.stringify(cta));
  await context.close();
}

const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-GB' });
const s = await ctx.newPage();
watch(s);
await s.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
await s.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k)));
await s.reload({ waitUntil: 'networkidle' });
await sleep(1500);

// before the purchase: the studio can be tried, with a watermark, and cannot publish
const trying = await s.evaluate(() => ({ note: document.querySelector('.st-trying')?.textContent ?? '', buy: document.querySelector('.st-trying a')?.getAttribute('href'), src: document.querySelector('.st-device iframe')?.getAttribute('src') ?? '' }));
const wm = await s.frameLocator('.st-device iframe').locator('.ic-watermark').textContent({ timeout: 8000 }).catch(() => '');
ok('before buying: a note with the buy link, and the preview carries a watermark', trying.note.includes('You are trying Rajmahal') && trying.buy === '/studio/?buy=wedding-rajmahal' && trying.src.includes('wm=1') && wm === 'Preview', `${trying.src} | ${wm}`);
await s.screenshot({ path: path.join(out, 'buy-1-trying.png') });
await s.getByRole('button', { name: 'Publish', exact: true }).click();
const pubDlg = await s.locator('dialog[open]').innerText();
const canPublish = await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).count();
const buyLink = await s.locator('dialog[open]').getByRole('link', { name: 'Buy the template' }).getAttribute('href');
ok('before buying: publishing waits for the purchase', canPublish === 0 && buyLink === '/studio/?buy=wedding-rajmahal' && pubDlg.includes('Buy the template first'), pubDlg.replace(/\s+/g, ' ').slice(-120));
await s.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click();

// an unknown template
await s.goto(`${B}/studio/?buy=no-such-template`, { waitUntil: 'networkidle' });
ok('an unknown template says so, with the way back', (await s.textContent('h1')).includes('not here') && (await s.getAttribute('main a.st-btn', 'href')) === '/templates', await s.textContent('h1'));

// signing in: the name and the email are checked
await s.goto(`${B}/studio/?buy=wedding-rajmahal`, { waitUntil: 'networkidle' });
await s.getByRole('button', { name: 'Continue' }).click();
const e1 = await s.textContent('[role="alert"]');
await s.fill('input[name="name"]', 'Asha Verma');
await s.fill('input[name="email"]', 'asha@example');
await s.getByRole('button', { name: 'Continue' }).click();
const e2 = await s.textContent('[role="alert"]');
ok('signing in asks for a name and a valid email', e1.includes('name') && e2.includes('valid email'), `${e1} | ${e2}`);
await s.fill('input[name="email"]', 'asha@example.test');
await s.getByRole('button', { name: 'Continue' }).click();
await sleep(300);

// the checkout
const co = await s.locator('main').innerText();
ok('the checkout: the template, what one purchase covers, the price from admin, GST, a test payment', co.includes('Rajmahal') && co.includes('One event with all its functions') && co.includes('Set by InvitationHub') && co.includes('GST') && /Test payment: this prototype takes no money/.test(co) && !/₹/.test(co) && co.includes('Signed in as Asha Verma'), co.replace(/\s+/g, ' ').slice(0, 160));
await s.screenshot({ path: path.join(out, 'buy-2-checkout.png') });
await s.getByRole('button', { name: 'Pay (test)' }).click();
await sleep(300);
const done = await s.locator('main').innerText();
ok('after the test payment the template is the host\'s, with a reference', done.includes('The template is yours') && /Reference TP-[A-Z0-9]{6} \(test payment\)/.test(done), done.replace(/\s+/g, ' ').slice(0, 120));

// not charged twice
await s.goto(`${B}/studio/?buy=wedding-rajmahal`, { waitUntil: 'networkidle' });
const again = await s.textContent('h1');
const count = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.entitlements')).length);
ok('buying again says it is already owned and charges nothing', again.includes('already own') && count === 1 && !(await s.getByRole('button', { name: 'Pay (test)' }).count()), `${again} · ${count} purchase`);

// My templates
await s.goto(`${B}/studio/?home=1`, { waitUntil: 'networkidle' });
const home = await s.locator('.st-owned').innerText();
ok('"My templates" lists it with its version and what it covers', home.includes('Rajmahal') && home.includes('Version 1') && home.includes('one event with all its functions') && /TP-[A-Z0-9]{6}/.test(home), home.replace(/\s+/g, ' ').slice(0, 140));
await s.screenshot({ path: path.join(out, 'buy-3-home.png') });
// the interface language is a list of the studio's languages (B7)
await s.getByRole('combobox', { name: 'Interface language' }).selectOption('hi');
await sleep(400);
const hiTitle = await s.textContent('h1');
ok('"My templates" in Hindi', hiTitle === 'मेरे टेम्पलेट', hiTitle);
await s.getByRole('combobox', { name: 'इंटरफ़ेस की भाषा' }).selectOption('en');
await sleep(300);

// the studio after buying: no note, no watermark, publishing works
await s.getByRole('link', { name: 'Customise now' }).click();
await s.waitForLoadState('networkidle');
await sleep(1200);
const after = await s.evaluate(() => ({ note: !!document.querySelector('.st-trying'), src: document.querySelector('.st-device iframe')?.getAttribute('src') ?? '' }));
await s.getByRole('button', { name: 'Publish', exact: true }).click();
await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).click();
await sleep(400);
const version = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.published') ?? 'null')?.version);
ok('after buying: no note, no watermark, and the invitation publishes', !after.note && !after.src.includes('wm=') && version === 1, `${after.src} · version ${version}`);

// signing out
await s.goto(`${B}/studio/?home=1`, { waitUntil: 'networkidle' });
await s.getByRole('button', { name: 'Sign out' }).click();
ok('signing out goes back to signing in', (await s.textContent('h1')) === 'Sign in to buy', await s.textContent('h1'));
await b.close();
ok('no script errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
fs.writeFileSync(path.join(out, 'buy-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`${R.filter((r) => r.pass).length} of ${R.length}`);
