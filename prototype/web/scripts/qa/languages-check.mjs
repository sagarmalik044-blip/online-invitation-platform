// E08: "English and Hindi complete; five more launch languages scaffolded; Hindi flagged for native review" (the
// language test). Writes qa/results/languages.json.
//  - every English word file has its Hindi file with the same keys, no empty line where English has words, the same
//    placeholders (the marketing site's three files, the invitation, the studio, the partners' portal, the console);
//  - the five further launch languages (Marathi, Gujarati, Bengali, Tamil, Telugu) are on the marketing site's list by
//    their own names, shown in the switcher as not yet available; in the invitation and the studio they are complete
//    (B7) with the same check as Hindi;
//  - every Hindi and further-language word file says that a native speaker's review is still to come, and the language
//    list marks them for review.
//   node scripts/qa/languages-check.mjs   (from prototype/web, preview on 5174)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = process.cwd();
const { launch, newPage, sleep } = await import(pathToFileURL(path.join(WEB, 'scripts/harness/lib/browser.mjs')).href);
const read = (f) => JSON.parse(fs.readFileSync(path.join(WEB, f), 'utf8'));
const at = new Date().toISOString();
const results = [];
const add = (check, pass, value, tolerance) => {
  results.push({ source: 'script', at, id: 'E08', check, value: String(value), tolerance, status: pass ? 'PASS' : 'FAIL', evidence: 'scripts/qa/languages-check.mjs', note: '' });
  console.log(`${pass ? 'PASS' : 'FAIL'}  E08 ${check}: ${String(value).slice(0, 300)}`);
};
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (k.startsWith('_') ? [] : v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const ph = (s) => (String(s).match(/\{\w+\}/g) ?? []).sort().join('');
/** a translation against English: keys, empty lines, placeholders */
function compare(enFile, otherFile) {
  const E = new Map(flat(read(enFile)));
  const O = new Map(flat(read(otherFile)));
  const missing = [...E.keys()].filter((k) => !O.has(k));
  const extra = [...O.keys()].filter((k) => !E.has(k));
  const empty = [...E.keys()].filter((k) => typeof E.get(k) === 'string' && E.get(k).trim() && O.has(k) && !String(O.get(k)).trim());
  const placeholders = [...E.keys()].filter((k) => O.has(k) && ph(E.get(k)) !== ph(O.get(k)));
  return { n: E.size, missing, extra, empty, placeholders, bad: missing.length + extra.length + empty.length + placeholders.length };
}
const SETS = [
  ['the marketing site (Home)', 'src/content'],
  ['the marketing site (further pages)', 'src/content/site'],
  ['the marketplace', 'src/content/market'],
  ['the invitation', 'src/invite/content'],
  ['the studio', 'src/studio/content'],
  ['the partners\' portal', 'src/portal/content'],
  ['the staff console', 'src/portal/admin/content'],
];
// English and Hindi complete
{
  const found = [];
  let keys = 0;
  for (const [label, dir] of SETS) {
    const r = compare(`${dir}/en.json`, `${dir}/hi.json`);
    keys += r.n;
    if (r.bad) found.push(`${label}: ${r.missing.length} missing, ${r.extra.length} extra, ${r.empty.length} empty, ${r.placeholders.length} placeholders differ (${[...r.missing, ...r.empty, ...r.placeholders].slice(0, 3).join(', ')})`);
  }
  add('English and Hindi complete in every word file (same keys, no empty line, same placeholders)', found.length === 0, found.join(' | ') || `${SETS.length} file pairs, ${keys} English lines, all in Hindi`, 'no key missing or extra, no empty line, no placeholder different');
}
// the five further languages
const FIVE = ['mr', 'gu', 'bn', 'ta', 'te'];
const LANGS = read('src/config/languages.json').languages;
const site = read('src/config/site.config.json').languages;
{
  const listed = FIVE.map((c) => site.find((l) => l.code === c));
  const ok = listed.every((l, i) => l && l.endonym === LANGS.find((x) => x.code === FIVE[i]).endonym && l.available === false);
  // the switcher: their own names, not yet available, never a dead link
  const browser = await launch();
  const { context, page } = await newPage(browser, 'desk-1x');
  await page.goto('http://localhost:5174/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 120000 });
  await sleep(800);
  await page.locator('.lang .lang-btn').first().click();
  await sleep(400);
  const items = await page.evaluate(() => [...document.querySelectorAll('.lang-list .lang-item')].map((e) => ({ lang: e.querySelector('[lang]')?.getAttribute('lang') ?? e.getAttribute('lang'), text: e.textContent.trim(), disabled: e.getAttribute('aria-disabled') === 'true', link: e.tagName === 'A' })));
  await context.close();
  await browser.close();
  const off = items.filter((i) => FIVE.includes(i.lang));
  const sw = off.length === 5 && off.every((i) => i.disabled && !i.link && i.text.includes(LANGS.find((x) => x.code === i.lang).endonym));
  add('the five further launch languages scaffolded on the marketing site: listed by their own names, shown as not yet available', ok && sw, `${off.map((i) => `${i.text}${i.disabled ? ' (not yet)' : ''}`).join(' · ')}`, 'all five, each by its endonym, disabled with its note, no dead link');
}
{
  const found = [];
  for (const [label, dir] of [['the invitation', 'src/invite/content'], ['the studio', 'src/studio/content']]) {
    for (const l of FIVE) {
      const r = compare(`${dir}/en.json`, `${dir}/${l}.json`);
      if (r.bad) found.push(`${label} ${l}: ${r.bad} problems (${[...r.missing, ...r.empty, ...r.placeholders].slice(0, 2).join(', ')})`);
    }
  }
  const offered = FIVE.every((c) => LANGS.find((x) => x.code === c)?.invite && LANGS.find((x) => x.code === c)?.studio);
  add('the five further languages complete in the invitation and the studio (B7)', found.length === 0 && offered, found.join(' | ') || '10 word files, same keys and placeholders as English, no empty line; offered in both', 'no key missing, no empty line, no placeholder different');
}
// flagged for native review
{
  const files = ['src/content/hi.json', 'src/content/site/hi.json', 'src/content/market/hi.json', 'src/invite/content/hi.json', 'src/studio/content/hi.json', ...FIVE.flatMap((l) => [`src/invite/content/${l}.json`, `src/studio/content/${l}.json`])];
  const missing = files.filter((f) => !/native/i.test(String(read(f)._note ?? '')));
  const marked = ['hi', ...FIVE].every((c) => LANGS.find((x) => x.code === c)?.review === 'native');
  add('Hindi (and the five further languages) flagged for a native speaker\'s review', missing.length === 0 && marked, missing.length ? `no review note in: ${missing.join(', ')}` : `${files.length} word files say so; the language list marks hi, mr, gu, bn, ta, te for review`, 'every such word file and the language list');
}
fs.mkdirSync(path.join(WEB, 'qa/results'), { recursive: true });
fs.writeFileSync(path.join(WEB, 'qa/results/languages.json'), JSON.stringify({ generated: at, results }, null, 1) + '\n');
