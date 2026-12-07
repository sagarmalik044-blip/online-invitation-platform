// The gap-list features of the invitation and the studio (L38-GAP-LIST.md, built 2026-12-06), in a fresh browser
// profile: love story, music button, add to calendar, report, bottom bar, shagun amounts and declaration, the reply
// deadline, the page after the event with the thank-you, the shared link (name needed) and its passcode, guest photos
// with likes, and in the studio: section order, the Hindi spelling suggestion, duplicates by name and group, the
// Instagram channel, reminders, the shagun list and the new-replies count. Nothing contacts an outside service:
// window.open is read, not followed. Run from prototype/web with the preview on 5174.
//   node scripts/qa/features-check.mjs
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { launch, sleep } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/harness/lib/browser.mjs')).href);
const B = 'http://localhost:5174';
const R = [];
const ok = (name, pass, value) => {
  R.push(!!pass);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${value}`);
};
const browser = await launch();
const { buyTemplate } = await import(pathToFileURL(path.join(process.cwd(), 'scripts/qa/lib/host.mjs')).href);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-GB', permissions: ['clipboard-read', 'clipboard-write'] });
const errors = [];
const watch = (p) => {
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('dialog', (d) => void d.accept());
};
const stubOpen = (p) =>
  p.evaluate(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(String(u));
      return null;
    };
  });
const open = async (p, url) => {
  await p.goto(url, { waitUntil: 'networkidle' });
  await sleep(500);
  if (await p.$('.ic-open')) {
    await p.click('.ic-open');
    await sleep(3200);
  }
};
const p = await ctx.newPage();
watch(p);
await p.goto(`${B}/invite/`, { waitUntil: 'networkidle' });
await p.evaluate(() => {
  Object.keys(localStorage).filter((k) => k.startsWith('ih.')).forEach((k) => localStorage.removeItem(k));
  sessionStorage.clear();
});

// the guest page (the sample event, guest Riya)
await open(p, `${B}/invite/?g=k7x2qa`);
const story = await p.$$eval('.ic-story-item', (l) => l.length);
ok('love story: the three moments', story === 3, `${story} moments`);
const mute1 = await p.getAttribute('.ic-mute', 'aria-label');
await p.click('.ic-mute');
const mute2 = await p.getAttribute('.ic-mute', 'aria-label');
ok('music: the mute button after the tap, its name follows the state', mute1 === 'Pause music' && mute2 === 'Play music', `${mute1} → ${mute2}`);
const google = await p.getAttribute('.ic-cal a', 'href');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.ic-cal button')]);
const ics = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
ok('add to calendar: a calendar file and a Google Calendar link', ics.includes('BEGIN:VEVENT') && /DTSTART:\d{8}T\d{6}Z/.test(ics) && google.startsWith('https://calendar.google.com/') && google.includes('dates='), `${dl.suggestedFilename()} · ${ics.match(/DTSTART:\S+/)?.[0]}`);
await p.click('.ic-quick-btn >> text=Reply');
await sleep(900);
const rsvpTop = await p.evaluate(() => document.querySelector('.ic-rsvp').getBoundingClientRect().top);
ok('bottom bar: Reply brings the reply section up', Math.abs(rsvpTop) < 120, `top at ${Math.round(rsvpTop)} px`);
await p.evaluate(() => document.querySelector('.ic-shagun').scrollIntoView());
await sleep(400);
await p.click('.ic-amounts label:has-text("2,100")');
const upi = await p.getAttribute('.ic-shagun a.ic-btn', 'href');
await p.click('.ic-declare-open');
await p.fill('.ic-declare input[name="amount"]', '2100');
await p.click('.ic-declare button[type="submit"]');
await sleep(300);
const declared = await p.textContent('.ic-shagun-done').catch(() => '');
ok('shagun: the amount goes into the UPI link; the declaration is noted, never called a payment', upi.includes('am=2100.00') && declared.includes('declared') && !/success|verified/i.test(declared), declared.trim());
await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await sleep(500);
await p.click('.ic-foot-report');
await p.click('.ic-sheet button[type="submit"]');
await sleep(300);
const ack = await p.textContent('.ic-sheet [role="status"]').catch(() => '');
await p.click('dialog[open] .ic-sheet-close');
const still = await p.$$eval('main section', (l) => l.length);
ok('report: a reference comes back and the invitation stays', /reference is [A-Z0-9]{6}/.test(ack) && still > 10, `${ack.match(/[A-Z0-9]{6}/)?.[0]} · ${still} sections`);
const pic = path.join(process.cwd(), 'public/templates/rajmahal/06-rose-petal.webp');
await p.evaluate(() => document.querySelector('.ic-memories').scrollIntoView());
await p.setInputFiles('.ic-memories input[type="file"]', pic);
await sleep(800);
await p.click('.ic-memory .ic-mini >> nth=0');
await sleep(300);
const liked = await p.textContent('.ic-memory-likes').catch(() => '');
ok('guest photos: added, liked, the liker named, no download button', (await p.$$('.ic-memory img')).length === 1 && liked.includes('Riya') && !(await p.$('.ic-memories a[download]')), liked);

// the reply deadline (7 February 2027 in the sample)
await open(p, `${B}/invite/?g=q9mb4t&at=2027-02-10T10:00:00%2B05:30`);
await p.evaluate(() => document.querySelector('.ic-rsvp').scrollIntoView());
const closed = await p.textContent('.ic-closed').catch(() => '');
ok('reply deadline: after it, read-only with the first contact', closed.includes('Replies closed') && closed.includes('Ishaan') && !(await p.$('.ic-form')), closed.trim());

// after the link's lifetime: the thank-you for a guest who took part (Riya sent shagun), the promo page for all
await p.goto(`${B}/invite/?g=k7x2qa&at=2027-03-01T10:00:00%2B05:30`, { waitUntil: 'networkidle' });
const thanks = await p.$('.ic-thanks');
await p.goto(`${B}/invite/?g=q9mb4t&at=2027-03-01T10:00:00%2B05:30`, { waitUntil: 'networkidle' });
const noThanks = !(await p.$('.ic-thanks')) && !!(await p.$('.ic-promo'));
ok('after the event: thank-you only for a guest who took part, then the promo page', !!thanks && noThanks, `Riya thanked: ${!!thanks}; Mr Mehta: promo only ${noThanks}`);
const promo = await p.evaluate(() => ({ design: document.querySelector('.ic-promo-design a')?.getAttribute('href') ?? '', faq: document.querySelectorAll('.ic-promo-faq details').length, offer: !!document.querySelector('.ic-promo-offer'), all: document.querySelector('.ic-promo > a.ic-btn')?.getAttribute('href') }));
// the calls to action lead into the few-step purchase funnel (ADR-018 §5), this design chosen and the event credited
ok('the promo page: this design with a link credited to the event, questions, no offer unless admin sets one', promo.design === '/start?template=wedding-rajmahal&ref=sample' && promo.faq === 3 && !promo.offer && promo.all === '/start', JSON.stringify(promo));

// the shared link: a general greeting, a name needed to reply
await open(p, `${B}/invite/?p=sample`);
await p.evaluate(() => document.querySelector('.ic-rsvp').scrollIntoView());
await p.fill('.ic-form input[name="name"]', '');
await p.click('.ic-form button[type="submit"]');
const need = await p.textContent('.ic-form-err').catch(() => '');
await p.fill('.ic-form input[name="name"]', 'Kavita Rao');
for (const r of await p.$$('.ic-each-row')) await r.$eval('label', (l) => l.click());
await p.click('.ic-form button[type="submit"]');
await sleep(300);
const pub = await p.evaluate(() => JSON.parse(localStorage.getItem('ih.public.sample') ?? '[]'));
ok('shared link: "Guest", a name is needed, the reply joins the hosts\' list', need.includes('name') && pub.length === 1 && pub[0].name === 'Kavita Rao', `${pub.length} reply`);

// the studio
const lap = await browser.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-GB', permissions: ['clipboard-read', 'clipboard-write'] });
const s = await lap.newPage();
watch(s);
// the host buys the template first: publishing waits for the purchase (FR-MKT-07)
await buyTemplate(s, B);
await sleep(1200);
const before = await s.$$eval('.st-section-row', (l) => l.map((e) => e.textContent).findIndex((t) => t.includes('Love story')));
await s.getByRole('button', { name: 'Move Love story up' }).click();
await sleep(900);
const order = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft')).order);
ok('sections move: Love story before the couple', order.indexOf('story') < order.indexOf('couple'), `row ${before} → ${order.indexOf('story')}`);
// passcode on the shared link
await s.click('text=Replies, links and thank-you');
await s.check('input[name="privacy"] >> nth=2');
await s.getByRole('textbox', { name: 'Passcode' }).fill('shaadi27');
await sleep(800);
await s.getByRole('button', { name: 'Publish', exact: true }).click();
await s.locator('dialog[open]').getByRole('button', { name: 'Publish now' }).click();
await sleep(400);
const evId = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.published')).event.id);
const q = await lap.newPage();
watch(q);
await q.goto(`${B}/invite/?p=${evId}`, { waitUntil: 'networkidle' });
await q.fill('.ic-pass input', 'wrong');
await q.click('.ic-pass button');
const wrong = await q.textContent('.ic-form-err').catch(() => '');
await q.fill('.ic-pass input', 'shaadi27');
await q.click('.ic-pass button');
await sleep(800);
ok('passcode: a wrong one refused, the right one opens the invitation', wrong.includes('not right') && !!(await q.$('.ic-open')), wrong);
await q.close();
// guests: the Hindi spelling, duplicates by name and group
await s.getByRole('tab', { name: 'Guests' }).click();
for (const [name, group, phone, handle] of [['Rohan Mehta', 'Friends', '9876543210', 'rohan.m'], ['Asha Iyer', 'Family', '9812345670', '']]) {
  await s.getByRole('button', { name: 'Add a guest' }).click();
  const d = s.locator('dialog[open]');
  await d.getByLabel('Name', { exact: true }).fill(name);
  await d.getByLabel('Phone (WhatsApp)').fill(phone);
  await d.getByLabel('Group', { exact: true }).fill(group);
  if (handle) await d.getByLabel('Instagram handle').fill(handle);
  if (name === 'Rohan Mehta') await d.getByRole('button', { name: 'Suggest the Hindi spelling' }).click();
  await d.getByRole('button', { name: 'Save' }).click();
  await sleep(200);
}
const hiName = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests'))[0].nameHi);
await s.getByRole('button', { name: 'Add a guest' }).click();
await s.locator('dialog[open]').getByLabel('Name', { exact: true }).fill('Rohan Mehta');
await s.locator('dialog[open]').getByLabel('Group', { exact: true }).fill('friends');
const dupHint = await s.locator('dialog[open]').textContent();
await s.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click();
ok('Hindi spelling suggested; a duplicate name in the same group is flagged', hiName === 'रोहन मेहता' && dupHint.includes('already on your list'), hiName);
// sending by Instagram: the message copied, the chat opened
await s.getByRole('tab', { name: 'Send' }).click();
await stubOpen(s);
await s.getByRole('button', { name: 'Instagram DM' }).click();
const note = await s.textContent('.st-note').catch(() => '');
await s.getByRole('button', { name: /^Send to Rohan Mehta/ }).click();
await sleep(300);
const ig = await s.evaluate(() => window.__opened[0] ?? '');
const clip = await s.evaluate(() => navigator.clipboard.readText());
ok('Instagram: the chat opens and the message with the link is copied; missing handles counted', ig === 'https://ig.me/m/rohan.m' && clip.includes('/invite/?g=') && note.includes('Instagram handle: 1'), `${ig} · ${note.slice(0, 40)}`);
// reminders: due three days after the last message, with no reply
await s.evaluate(() => {
  const g = JSON.parse(localStorage.getItem('ih.studio.guests'));
  g[0].shared = Date.now() - 4 * 86400000;
  g[1].shared = Date.now() - 1 * 86400000;
  localStorage.setItem('ih.studio.guests', JSON.stringify(g));
});
await s.reload({ waitUntil: 'networkidle' });
await s.getByRole('tab', { name: 'Send' }).click();
await s.getByRole('button', { name: 'Reminder: sent, no reply yet' }).click();
const who = await s.textContent('.st-queue-who strong').catch(() => '');
const pos = await s.textContent('.st-queue-pos').catch(() => '');
ok('reminders: only the guest whose last message was over three days ago', who === 'Rohan Mehta' && pos.includes('of 1'), `${who} · ${pos}`);
// a reply and a shagun from Asha's link: the new-replies count, the shagun list
const asha = await s.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests'))[1].token);
const g2 = await lap.newPage();
watch(g2);
await open(g2, `${B}/invite/?g=${asha}`);
await g2.evaluate(() => document.querySelector('.ic-rsvp').scrollIntoView());
for (const r of await g2.$$('.ic-each-row')) await r.$eval('label', (l) => l.click());
await g2.click('.ic-form button[type="submit"]');
await g2.evaluate(() => document.querySelector('.ic-shagun').scrollIntoView());
await g2.click('.ic-declare-open');
await g2.fill('.ic-declare input[name="amount"]', '1100');
await g2.click('.ic-declare button[type="submit"]');
await sleep(300);
await g2.close();
await s.bringToFront();
await s.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await sleep(400);
const badge = await s.textContent('#st-tab-replies .st-badge').catch(() => '');
await s.getByRole('tab', { name: /Replies/ }).click();
await sleep(300);
await s.getByRole('button', { name: 'Received' }).first().click();
await sleep(200);
const sums = await s.textContent('.st-import-sum:last-of-type').catch(() => '');
const all = await s.$$eval('.st-import-sum', (l) => l.map((e) => e.textContent).join(' | '));
ok('new replies counted on the tab; shagun declared and received kept apart', badge.startsWith('1') && all.includes('Declared') && all.includes('Marked received') && all.includes('1,100'), `badge ${badge.slice(0, 1)} · ${all.replace(/\s+/g, ' ').slice(0, 120)} ${sums ? '' : ''}`);

ok('no script errors', errors.length === 0, errors.join(' | ') || 'none');
console.log(`${R.filter(Boolean).length} of ${R.length}`);
await browser.close();
