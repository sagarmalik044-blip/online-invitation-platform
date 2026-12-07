// B7 check: the five further launch languages (Marathi, Gujarati, Bengali, Tamil, Telugu; OD-10, FR-EXP-05) in the
// invitation and the studio. In a fresh browser, as a host who bought the template:
//  - the event's languages are ticked in the studio (the main one cannot be unticked); the "writing in" switch offers
//    each, and a Tamil override of the groom's name is kept apart from the English;
//  - a guest added with Tamil, the invitation published; the guest's link opens in Tamil: the page language, the
//    words from ta.json, the Indic type rules, the template's Tamil face; the doors open; the Tamil name shows;
//  - the language list (more than two languages) offers the six others by their own names; one tap opens Telugu, and
//    only then the Telugu font file downloads; an English page downloads no Indic face;
//  - Marathi, Gujarati and Bengali open the same way;
//  - the studio's interface in each language (its words), back to English;
//  - an imported file's language cells (a code, an English name, a language's own name) become the right languages;
//  - axe on the Tamil invitation and the Tamil studio; no script error.
// Test values only.   node scripts/qa/lang-check.mjs <outDir>   (preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const { buyTemplate } = await import(pathToFileURL(path.join(WEB, 'scripts/qa/lib/host.mjs')).href);
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/qa/lang-check.mjs <outDir>');
fs.mkdirSync(out, { recursive: true });
const B = 'http://localhost:5174';
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const LANGS = read('src/config/languages.json').languages;
const NEW = ['mr', 'gu', 'bn', 'ta', 'te'];
const IW = Object.fromEntries(['en', ...NEW].map((l) => [l, read(`src/invite/content/${l}.json`)]));
const SW = Object.fromEntries(['en', ...NEW].map((l) => [l, read(`src/studio/content/${l}.json`)]));
const endo = (l) => LANGS.find((x) => x.code === l).endonym;
const AXE = path.join(WEB, 'node_modules/axe-core/axe.min.js');
const R = [];
const ok = (name, pass, value) => {
  R.push({ name, pass, value });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${String(value).slice(0, 260)}`);
};
const browser = await launch();
const errors = [];
const { context, page } = await newPage(browser, 'desk-1x');
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
page.on('dialog', (d) => void d.accept());
const fonts = [];
page.on('request', (r) => /noto-sans-(gujarati|bengali|tamil|telugu)|tiro-devanagari-marathi/.test(r.url()) && fonts.push(r.url()));
const axe = async (label) => {
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} (${x.nodes.length}) ${x.nodes[0]?.target?.join(' ') ?? ''}`));
  ok(`axe on ${label}: no serious or critical violation`, v.length === 0, v.slice(0, 3).join(' | ') || 'clean');
};

// ---------------------------------------------------------------- the studio: the event's languages
await buyTemplate(page, B);
await page.getByText(SW.en.gSettings, { exact: true }).click();
const mainBox = page.getByLabel(endo('en'), { exact: false }).first();
for (const l of NEW) await page.getByLabel(endo(l), { exact: false }).first().check();
await sleep(900);
const langs = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft') ?? '{}').langs);
ok('the event offers the seven languages, English first; the main language cannot be unticked', JSON.stringify(langs) === JSON.stringify(['en', 'hi', ...NEW]) && (await mainBox.isDisabled()), JSON.stringify(langs));
const seg = await page.locator('.st-writing button').allTextContents();
ok('"Writing in" offers every language of the event by its own name', seg.length === 7 && NEW.every((l) => seg.includes(endo(l))), seg.join(' · '));
await page.locator('.st-writing').getByRole('button', { name: endo('ta'), exact: true }).click();
const help = await page.locator('.st-fields .st-note').first().textContent();
await page.getByLabel(SW.en.groomName).fill('ஆரவ்');
await page.locator('.st-writing').getByRole('button', { name: 'English', exact: true }).click();
await sleep(900);
const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.draft') ?? '{}'));
ok('a Tamil override is kept apart from the English', draft.i18n?.ta?.groom?.name === 'ஆரவ்' && draft.groom.name !== 'ஆரவ்' && help.includes(endo('ta')), `${draft.i18n?.ta?.groom?.name} / ${draft.groom.name}; ${help.slice(0, 60)}`);

// a guest who reads Tamil, then publish
await page.getByRole('tab', { name: SW.en.tabGuests }).click();
await page.getByRole('button', { name: SW.en.addGuest }).click();
const g = page.locator('dialog[open]');
await g.getByLabel(SW.en.gName, { exact: true }).fill('Tamil Guest');
await g.getByLabel(SW.en.gPhone).fill('90000 11111');
const opts = await g.getByLabel(SW.en.gLang).locator('option').allTextContents();
await g.getByLabel(SW.en.gLang).selectOption('ta');
await g.getByRole('button', { name: SW.en.save }).click();
await sleep(300);
const cell = await page.locator('.st-table--guests tbody tr').filter({ hasText: 'Tamil Guest' }).locator(`td[data-label="${SW.en.colLang}"]`).textContent();
ok('the guest form offers the event\'s languages; the list shows the guest\'s language by its own name', opts.length === 7 && cell.trim() === endo('ta'), `${opts.join(', ')} | ${cell}`);
await page.getByRole('button', { name: SW.en.publish, exact: true }).click();
await page.locator('dialog[open]').getByRole('button', { name: SW.en.publishNow }).click();
await sleep(500);
const token = await page.evaluate(() => JSON.parse(localStorage.getItem('ih.studio.guests') ?? '[]').find((x) => x.name === 'Tamil Guest')?.token);

// ---------------------------------------------------------------- the invitation in Tamil
const openInvite = async (q) => {
  await page.goto(`${B}/invite/?g=${token}${q}`, { waitUntil: 'networkidle' });
  await sleep(400);
  return page.evaluate(() => {
    const root = document.querySelector('.ic');
    return { lang: document.documentElement.lang, title: document.title, indic: !!root?.classList.contains('is-indic'), face: root ? getComputedStyle(root).getPropertyValue('--f-display') : '', tap: document.querySelector('.ic-open')?.textContent?.trim() ?? '' };
  });
};
fonts.length = 0;
const ta = await openInvite('');
ok('the Tamil guest\'s link opens in Tamil: page language, words, Indic type rules, the template\'s Tamil face', ta.lang === 'ta' && ta.title.includes(IW.ta.wedding) && ta.indic && ta.face.includes('Noto Sans Tamil') && ta.tap.includes(IW.ta.tapToOpen), JSON.stringify(ta));
await page.click('.ic-open');
await sleep(3200);
const names = await page.locator('.ic-hero-names').innerText();
ok('the doors open; the host\'s Tamil name shows', names.includes('ஆரவ்'), names.replace(/\s+/g, ' '));
await page.screenshot({ path: path.join(out, 'ta-invite.png') });
ok('the Tamil face downloaded for the Tamil page', fonts.some((u) => /noto-sans-tamil/.test(u)), `${fonts.length} Indic font files`);
await page.click('.ic-langs summary');
const list = await page.locator('.ic-langs ul a').allTextContents();
ok('more than two languages: a list of the six others by their own names', list.length === 6 && !list.includes(endo('ta')) && list.includes('English') && list.includes(endo('te')), list.join(' · '));
await axe('the Tamil invitation');
fonts.length = 0;
await Promise.all([page.waitForLoadState('networkidle'), page.locator('.ic-langs ul a', { hasText: endo('te') }).click()]);
await sleep(600);
const te = await page.evaluate(() => ({ lang: document.documentElement.lang, title: document.title }));
await page.click('.ic-open').catch(() => {});
await sleep(3200);
ok('one tap opens Telugu, and only then its font downloads', te.lang === 'te' && te.title.includes(IW.te.wedding) && fonts.some((u) => /noto-sans-telugu/.test(u)) && !fonts.some((u) => /noto-sans-tamil/.test(u)), `${JSON.stringify(te)} | ${fonts.map((u) => u.split('/').pop()).slice(0, 3).join(', ')}`);
for (const l of ['mr', 'gu', 'bn']) {
  const v = await openInvite(`&lang=${l}`);
  const face = { mr: 'Tiro Devanagari Marathi', gu: 'Noto Sans Gujarati', bn: 'Noto Sans Bengali' }[l];
  ok(`${endo(l)}: the page language, its words, its face`, v.lang === l && v.title.includes(IW[l].wedding) && v.indic && v.face.includes(face) && v.tap.includes(IW[l].tapToOpen), JSON.stringify(v));
}
fonts.length = 0;
const en = await openInvite('&lang=en');
await page.click('.ic-open');
await sleep(3200);
ok('English: no Indic face is downloaded', en.lang === 'en' && !en.indic && fonts.length === 0, `${fonts.length} files`);

// ---------------------------------------------------------------- the studio's interface in each language
await page.goto(`${B}/studio/`, { waitUntil: 'networkidle' });
for (const l of NEW) {
  await page.locator('.st-uilang select').selectOption(l);
  await page.waitForFunction((x) => document.documentElement.lang === x, l, { timeout: 5000 });
  const tab = (await page.locator('#st-tab-design').textContent())?.trim();
  ok(`the studio in ${endo(l)}`, tab === SW[l].tabDesign, tab);
  if (l === 'ta') {
    await page.screenshot({ path: path.join(out, 'ta-studio.png') });
    await axe('the Tamil studio');
  }
}
await page.locator('.st-uilang select').selectOption('en');
await page.waitForFunction(() => document.documentElement.lang === 'en');

// ---------------------------------------------------------------- an imported file's language cells
await page.getByRole('tab', { name: SW.en.tabGuests }).click();
const csv = path.join(out, 'lang-import.csv');
fs.writeFileSync(csv, `Name,Mobile,Group,Language\nGuest Ta,90000 22222,Friends,ta\nGuest Gu,90000 33333,Friends,Gujarati\nGuest Bn,90000 44444,Friends,${endo('bn')}\nGuest Te,90000 55555,Friends,telugu\nGuest Mr,90000 66666,Friends,Marathi\n`, 'utf8');
await page.getByRole('button', { name: SW.en.importCsv }).click();
await page.locator('dialog[open] input[type="file"]').setInputFiles(csv);
await page.getByRole('button', { name: SW.en.impCheck }).click();
await page.getByLabel(SW.en.attest).check();
await page.locator('dialog[open]').getByRole('button', { name: /^Add \d+ guests$/ }).click();
await sleep(400);
const got = await page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('ih.studio.guests') ?? '[]').filter((x) => x.name.startsWith('Guest ')).map((x) => [x.name, x.lang])));
ok('an imported file\'s language cells: a code, an English name, a language\'s own name', got['Guest Ta'] === 'ta' && got['Guest Gu'] === 'gu' && got['Guest Bn'] === 'bn' && got['Guest Te'] === 'te' && got['Guest Mr'] === 'mr', JSON.stringify(got));

ok('no script errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 0);
await context.close();
await browser.close();
fs.writeFileSync(path.join(out, 'lang-check.json'), JSON.stringify({ R, errors }, null, 1));
console.log(`passed ${R.filter((r) => r.pass).length} of ${R.length}`);
