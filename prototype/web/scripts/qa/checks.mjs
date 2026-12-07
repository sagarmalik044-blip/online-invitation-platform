// Automatic checks for the requirements register (A01, A03, A08, F03, F04). Writes
// qa/results/checks.json for scripts/scorecard.mjs. Usage (prototype folder):
//   node scripts/qa/checks.mjs [--skip build,browser] [--url http://localhost:5174/]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1]]] : a), []));
const skip = new Set((args.skip || '').split(','));
const url = args.url || 'http://localhost:5174/';
const results = [];
const add = (r) => { results.push({ source: 'script', at: new Date().toISOString(), ...r }); console.log(`${r.status.padEnd(7)} ${r.id} ${r.check}: ${r.value ?? ''}${r.note ? ' — ' + r.note : ''}`); };
const walk = (dir, out = []) => { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

// ---------------------------------------------------------------- A08 faith-neutral scan
{
  // Unambiguous symbol words and characters are searched everywhere (code, content, asset names,
  // manifest). "cross" and "om" are also ordinary English and code words ("crosses the headline",
  // "cross-section", the kerning pair O+m), so they are searched in user-facing content only: copy,
  // data, HTML, SVG, alt text, the asset manifest and file names. Generated glyph data is skipped.
  // (Refined on 2026-11-17 after the first run returned 7 hits, all reviewed as false positives.)
  const strong = [
    /\bdiyas?\b/i, /\bdeepak\b/i, /\bkalash(a)?\b/i, /\bmarigolds?\b/i, /\bswastik(a)?\b/i, /\baum\b/i, /\blotus(es)?\b/i,
    /\bcrescent\b/i, /\bstar of david\b/i, /\bkhanda\b/i, /\btrishul\b/i, /\bganesh(a)?\b/i,
    /ॐ|卐|卍|☪|✝|✡|☬|🕉|🪔|☸/u, /दीया|दीपक|कलश|गेंदा|स्वस्तिक|कमल|त्रिशूल/u,
  ];
  const contentOnly = [/\bom\b/i, /\bcross(es)?\b/i];
  const isContent = (f) => /[\\/](content|data)[\\/]|\.html$|\.svg$|ASSET-MANIFEST\.md$/.test(f) || /[\\/]public[\\/]/.test(f);
  const files = [...walk(path.join(ROOT, 'src')), path.join(ROOT, 'index.html'), ...walk(path.join(ROOT, 'public'))]
    .filter((f) => /\.(tsx?|json|css|html|svg|md)$/.test(f) || /public/.test(f))
    .filter((f) => !/scenes[\\/]wordmark[\\/]glyphs\.json$/.test(f));
  const manifest = path.join(ROOT, 'ASSET-MANIFEST.md');
  if (fs.existsSync(manifest)) files.push(manifest);
  const hits = [];
  for (const f of files) {
    const nameHit = [...strong, ...contentOnly].some((re) => re.test(path.basename(f)));
    if (nameHit) hits.push(`${rel(f)} (file name)`);
    // binary files are not read as text (their names are, above); audio joined the list with the music library
    // (2026-12-07): an MP3's bytes read as text matched "om" by chance
    if (/\.(png|jpe?g|webp|avif|ktx2|glb|hdr|exr|woff2?|mp3|ogg|m4a|wav|flac)$/i.test(f)) continue;
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    const terms = isContent(f) ? [...strong, ...contentOnly] : strong;
    // alt text and aria labels inside components are user-facing too
    const altRe = /(alt|aria-label|title)=["'{`]([^"'`}]*)/g;
    lines.forEach((line, i) => {
      if (!isContent(f)) for (const m of line.matchAll(altRe)) for (const re of contentOnly) if (re.test(m[2])) hits.push(`${rel(f)}:${i + 1} alt/aria "${m[2].slice(0, 40)}"`);
      for (const re of terms) {
        const m = re.exec(line);
        if (!m) continue;
        const before = line.slice(Math.max(0, m.index - 1), m.index);
        if (before === '.' || /cross(Origin|fade|hair|-origin)/i.test(line.slice(m.index, m.index + 14))) continue; // code: v.cross(), crossOrigin
        hits.push(`${rel(f)}:${i + 1} "${m[0]}"`);
      }
    });
  }
  add({ id: 'A08', check: 'single-religion symbol scan of source, content, alt text, asset names and manifest', value: `${hits.length} hits in ${files.length} files`, tolerance: '0 hits', status: hits.length ? 'FAIL' : 'PASS', evidence: 'scripts/qa/checks.mjs', note: hits.slice(0, 6).join('; ') });
}

// ---------------------------------------------------------------- A03 contrast
{
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/check-contrast.mjs')], { encoding: 'utf8' });
  const lines = (r.stdout || '').split('\n').filter((l) => /^(ok|FAIL)/.test(l));
  const fails = lines.filter((l) => l.startsWith('FAIL')).length;
  // the colour-blind part: the same pairs seen with protanopia, deuteranopia and tritanopia (writes its own
  // qa/results/colour-blind.json rows); the row stays partial until all three pass
  const cb = spawnSync(process.execPath, [path.join(ROOT, 'scripts/qa/colour-blind.mjs')], { encoding: 'utf8', cwd: ROOT });
  const cbLines = (cb.stdout || '').split('\n').filter((l) => /^(PASS|FAIL)/.test(l));
  const cbOk = cb.status === 0 && cbLines.length === 3 && cbLines.every((l) => l.startsWith('PASS'));
  add({ id: 'A03', check: 'WCAG AA contrast of every pair in src/config/themes.json', value: `${lines.length - fails}/${lines.length} pairs pass; colour-blind simulation ${cbOk ? 'passes' : 'does not pass'} (${cbLines.map((l) => l.split(':')[0].trim()).join(', ')})`, tolerance: '0 failures', status: fails ? 'FAIL' : 'PASS', partial: !cbOk, evidence: 'scripts/check-contrast.mjs, scripts/qa/colour-blind.mjs', note: `covers every theme in the file: surfaces, hero worlds and, for themes built in colour pairs (fan, L-34a), each hero's own words, button, focus ring and control lines${cbOk ? '; the same pairs also pass with protanopia, deuteranopia and tritanopia (Machado 2009, full severity)' : '; the colour-blind check does not pass yet'}` });
}

// ---------------------------------------------------------------- F04 claims and numbers in user-facing content
{
  const allow = fs.existsSync(path.join(ROOT, 'qa/claims-allowlist.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'qa/claims-allowlist.json'), 'utf8')).allow : [];
  const files = walk(path.join(ROOT, 'src/content')).concat(walk(path.join(ROOT, 'src/data')));
  const res = [/[₹$€£]|\b(rs\.?|inr)\s?\d/i, /\bprice[sd]?\b|\bcost\b|\bdiscount\b|\boffer\b/i, /\b\d+(?:[.,]\d+)?\s?(%|k\b|lakh|crore|million|thousand|\+)/i, /\b(best|#1|no\.? ?1|number one|guarantee[d]?|trusted by|award)\b/i, /\bvideo\b/i, /\b(testimonial|review)s?\b/i];
  const hits = [];
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    const strings = [];
    JSON.parse(txt, (k, v) => { if (typeof v === 'string') strings.push([k, v]); return v; });
    for (const [k, v] of strings) for (const re of res) if (re.test(v)) { const h = `${rel(f)} ${k}: ${v.slice(0, 70)}`; if (!allow.some((a) => h.includes(a.match))) hits.push(h); break; }
  }
  add({ id: 'F04', check: 'prices, counts, superlatives, testimonials and non-release-1 promises in content files', value: `${hits.length} unexplained hits`, tolerance: '0 unexplained hits (each allowed hit has a recorded source in qa/claims-allowlist.json)', status: hits.length ? 'FAIL' : 'PASS', evidence: 'scripts/qa/checks.mjs', note: hits.slice(0, 5).join('; ') });
}

// ---------------------------------------------------------------- F03 build and sizes
if (!skip.has('build')) {
  let ok = true, log = '';
  try { log = execSync('pnpm build', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { ok = false; log = String(e.stdout || '') + String(e.stderr || ''); }
  add({ id: 'F03', check: 'type check and production build (tsc -b, vite build)', value: ok ? 'passes' : 'fails', tolerance: 'passes', status: ok ? 'PASS' : 'FAIL', evidence: 'pnpm build', note: ok ? '' : log.split('\n').slice(-5).join(' ') });
  const dist = path.join(ROOT, 'dist');
  if (ok && fs.existsSync(dist)) {
    const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    const entry = [...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
    const gz = (p) => zlib.gzipSync(fs.readFileSync(path.join(dist, p))).length / 1024;
    const firstJs = entry.filter((p) => p.endsWith('.js')).reduce((s, p) => s + gz(p), 0);
    const all = walk(path.join(dist, 'assets'));
    const lazyJs = all.filter((f) => f.endsWith('.js') && !entry.includes(rel(f).replace(/^dist\//, ''))).reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(f)).length / 1024, 0);
    const heavy = all.filter((f) => /\.(ktx2|glb|gltf|bin|hdr|exr|webp|avif|png|jpe?g)$/i.test(f)).reduce((s, f) => s + fs.statSync(f).size / 1024, 0);
    add({ id: 'F03', check: 'homepage first-load JavaScript (gzip), FRONTEND_ARCHITECTURE §8', value: `${firstJs.toFixed(1)} KB`, tolerance: '≤ 200 KB', status: firstJs <= 200 ? 'PASS' : 'FAIL', evidence: 'dist/' });
    add({ id: 'F03', check: 'lazy 3D code plus 3D and image assets (high tier), FRONTEND_ARCHITECTURE §8', value: `${(lazyJs + heavy).toFixed(1)} KB (code ${lazyJs.toFixed(1)}, assets ${heavy.toFixed(1)})`, tolerance: '≤ 4096 KB high, ≤ 1536 KB mid', status: lazyJs + heavy <= 1536 ? 'PASS' : lazyJs + heavy <= 4096 ? 'PASS' : 'FAIL', evidence: 'dist/' });
  }
}

// ---------------------------------------------------------------- A01 fonts and F03 console (browser)
if (!skip.has('browser')) {
  const { launch, newPage, sleep } = await import('../harness/lib/browser.mjs');
  const browser = await launch();
  const fontsOf = async (page, cdp, sel) => {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    if (!nodeId) return null;
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    return fonts.map((f) => `${f.familyName}${f.isCustomFont ? '' : ' (system)'} x${f.glyphCount}`);
  };
  for (const [lang, pathName] of [['en', ''], ['hi', 'hi']]) {
    const { page, cdp } = await newPage(browser, 'desk-1x');
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 120)}`); });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 120)}`));
    await page.goto(url + pathName, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ihMeasure && window.__ihMeasure.opening().phase === 'done', null, { timeout: 60000 });
    await sleep(1500);
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    // mark one visible element per role so DOM.querySelector can reach it
    await page.evaluate(() => {
      const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const pick = (test) => Array.from(document.querySelectorAll('body *')).find((el) => vis(el) && el.childNodes.length && Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 2) && test(getComputedStyle(el)));
      const d = pick((cs) => cs.fontFamily.startsWith('"Bricolage') && parseFloat(cs.fontSize) >= 40);
      const b = pick((cs) => cs.fontFamily.startsWith('"Bricolage') && parseFloat(cs.fontSize) < 24);
      const s = pick((cs) => cs.fontFamily.startsWith('"Instrument Serif') || cs.fontFamily.startsWith('Instrument Serif'));
      if (d) d.setAttribute('data-qa-font', 'display');
      if (b) b.setAttribute('data-qa-font', 'body');
      if (s) s.setAttribute('data-qa-font', 'serif');
    });
    const got = {};
    for (const role of ['display', 'body', 'serif']) got[role] = await fontsOf(page, cdp, `[data-qa-font="${role}"]`);
    const has = (list, name) => !!list && list.some((f) => f.startsWith(name) && !f.includes('(system)'));
    if (lang === 'en') {
      const ok = has(got.display, 'Bricolage Grotesque') && has(got.body, 'Bricolage Grotesque') && has(got.serif, 'Instrument Serif');
      add({ id: 'A01', check: 'rendered fonts (CSS.getPlatformFontsForNode), English home', value: JSON.stringify(got), tolerance: 'display and body in Bricolage Grotesque, accents in Instrument Serif, no system fallback', status: ok ? 'PASS' : 'FAIL', evidence: 'scripts/qa/checks.mjs' });
    } else {
      const ok = has(got.display, 'Noto Sans Devanagari') || has(got.body, 'Noto Sans Devanagari');
      add({ id: 'A01', check: 'rendered fonts, Hindi home', value: JSON.stringify(got), tolerance: 'Devanagari text in Noto Sans Devanagari', status: ok ? 'PASS' : 'FAIL', evidence: 'scripts/qa/checks.mjs' });
    }
    // a quick scroll through the page for console messages
    await page.mouse.move(900, 450);
    for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, 200); await sleep(40); }
    await sleep(800);
    add({ id: 'F03', check: `console clean during load and a scroll (${lang})`, value: `${errors.length} errors or warnings`, tolerance: '0', status: errors.length ? 'FAIL' : 'PASS', evidence: 'scripts/qa/checks.mjs', note: errors.slice(0, 3).join('; ') });
    await page.context().close();
  }
  await browser.close();
}

fs.mkdirSync(path.join(ROOT, 'qa/results'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa/results/checks.json'), JSON.stringify({ generated: new Date().toISOString(), results }, null, 1));
console.log(`wrote qa/results/checks.json (${results.length} results)`);
