// L-31 and R-1 on RENDERED pages: every text node (visible or not), alt, aria-label, title and placeholder text on
// Home, Templates and About in English and Hindi, scanned for single-religion symbols and words, and for prices,
// counts, discounts, testimonials, superlatives and non-release-1 promises. Also lists every number shown.
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, sleep, BASE, capDir, openAndWait, log } from './lib.mjs';

const dir = capDir('scan');
const LOG = path.join(dir, 'scan.jsonl');
fs.writeFileSync(path.join(dir, 'scan.jsonl'), '');
const faith = [
  /\bdiyas?\b/i, /\bdeepak\b/i, /\bkalash(a)?\b/i, /\bmarigolds?\b/i, /\bswastik(a)?\b/i, /\baum\b/i, /\bom\b/i, /\blotus(es)?\b/i, /\bcross(es)?\b/i,
  /\bcrescent\b/i, /\bstar of david\b/i, /\bkhanda\b/i, /\btrishul\b/i, /\bganesh(a)?\b/i, /\btemple\b/i, /\bchurch\b/i, /\bmosque\b/i, /\bgurdwara\b/i,
  /\bmandir\b/i, /\bmasjid\b/i, /\bpuja\b|\bpooja\b/i, /\baarti\b/i, /\bhindu\b/i, /\bmuslim\b/i, /\bislam/i, /\bchristian\b/i, /\bsikh\b/i, /\bjain\b/i, /\bbuddh/i,
  /\bdiwali\b/i, /\beid\b/i, /\bchristmas\b/i, /\bnikah\b/i, /\bblessed\b/i, /\bgod\b/i, /\bprayer/i, /\bholy\b/i, /\bsacred\b/i, /\bshubh\b/i, /\bmangal\b/i,
  /ॐ|卐|卍|☪|✝|✞|✟|✡|☬|🕉|🪔|☸|🛕|⛪|🕌|🕍|☦|🙏|📿/u,
  /दीया|दीपक|कलश|गेंदा|स्वस्तिक|कमल|त्रिशूल|ओम|मंदिर|मस्जिद|गुरुद्वारा|चर्च|पूजा|आरती|भगवान|ईश्वर|अल्लाह|शुभ|मंगल|हिंदू|मुस्लिम|ईसाई|सिख|दिवाली|ईद|क्रिसमस|निकाह|आशीर्वाद|प्रार्थना/u,
];
const claims = [
  /[₹$€£]|\b(rs\.?|inr)\s?\d/i, /\bprice[sd]?\b|\bpricing\b|\bcost\b|\bdiscount\b|\boffer\b|\bsale\b|\b\d+\s?% off\b/i, /\bfree\b/i,
  /\b\d+(?:[.,]\d+)?\s?(%|k\b|lakh|crore|million|thousand|\+)/i, /\b(best|#1|no\.? ?1|number one|guarantee[d]?|trusted by|award|leading|world'?s|fastest|unlimited|most popular|loved by)\b/i,
  /\bvideo\b/i, /\b(testimonial|review|rating|stars?)s?\b/i, /\b(customers?|users|families|couples) (love|trust)/i, /\binstant(ly)?\b/i,
  /मुफ़्त|मुफ्त|छूट|कीमत|दाम|सबसे अच्छा|सर्वश्रेष्ठ|लाख|करोड़|हज़ार|गारंटी|वीडियो/u,
];
const browser = await launch();
for (const lang of ['en', 'hi']) for (const route of ['/', '/templates', '/about']) {
  const url = `${BASE}${lang === 'hi' ? '/hi' : ''}${route === '/' && lang === 'hi' ? '/' : route}`;
  const { page, context } = await newPage(browser, 'desk-1x');
  await openAndWait(page, url);
  await sleep(1200);
  // scroll through so lazily mounted parts exist
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 700) { await page.evaluate((yy) => window.__ihMeasure.goto(yy), y); await sleep(60); }
  const texts = await page.evaluate(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t && !n.parentElement.closest('script, style')) out.push(['text', n.parentElement.className?.toString().split(' ')[0] || n.parentElement.tagName, t]); }
    for (const e of document.querySelectorAll('[alt], [aria-label], [title], [placeholder]')) for (const a of ['alt', 'aria-label', 'title', 'placeholder']) { const v = e.getAttribute(a); if (v) out.push([a, e.tagName.toLowerCase(), v]); }
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) out.push(['ld+json', 'script', s.textContent.slice(0, 4000)]);
    out.push(['title', 'document', document.title]);
    const md = document.querySelector('meta[name="description"]'); if (md) out.push(['meta', 'description', md.content]);
    return out;
  });
  const fHits = [], cHits = [], numbers = new Set();
  for (const [kind, where, t] of texts) {
    for (const re of faith) { const m = re.exec(t); if (m) fHits.push(`${kind}@${where}: "${t.slice(Math.max(0, m.index - 30), m.index + 40)}"`); }
    for (const re of claims) { const m = re.exec(t); if (m) cHits.push(`${kind}@${where}: "${t.slice(Math.max(0, m.index - 40), m.index + 50)}"`); }
    for (const m of t.matchAll(/[0-9०-९]+(?:[.,:][0-9]+)?/g)) numbers.add(`${t.slice(Math.max(0, m.index - 18), m.index + m[0].length + 14)}`);
  }
  const fullText = texts.map((x) => x.join(' | ')).join('\n');
  fs.writeFileSync(path.join(dir, `text-${lang}${route.replace(/\//g, '_') || '_'}.txt`), fullText);
  log(LOG, { lang, route, url, strings: texts.length, faithHits: [...new Set(fHits)].slice(0, 30), claimHits: [...new Set(cHits)].slice(0, 40), numbers: [...numbers].slice(0, 80) });
  await context.close();
}
await browser.close();
