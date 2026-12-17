// TPL-COPY-2 integrity check (no dependencies, run: node scripts/assets/check-copies2.mjs [--evidence <dir>])
// Verifies the copied-template packages under templates/: asset hashes, manifest rights rows,
// no reference brand / demo names in any text file of the clone, local-only URLs, proof freshness
// (captured-from hashes must equal the delivered files), geometry parity and the sound-button probe.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const errors = [];
const ok = (cond, msg) => {
  if (!cond) errors.push(msg);
};
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const sameHashes = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Evidence dir: CLI `--evidence <dir>` (or positional) else repo-relative ../ih-worktrees/tpl-copy-2-evidence (R-1).
const args = process.argv.slice(2);
let evidenceArg = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--evidence') evidenceArg = args[i + 1];
  else if (args[i].startsWith('--evidence=')) evidenceArg = args[i].slice('--evidence='.length);
  else if (!args[i].startsWith('--') && evidenceArg === null) evidenceArg = args[i];
}
const EV = evidenceArg
  ? path.resolve(evidenceArg)
  : path.resolve(ROOT, '../ih-worktrees/tpl-copy-2-evidence');
const PROOF_ROOT = path.join(EV, 'proof');

const DESIGNS = [
  {
    n: 48,
    slug: 'loveinvite-leela-gates',
    files: 29,
    // reference demo names + brand tokens that must not remain in the clone (case-insensitive)
    banned: ['loveinvite', 'love invite', 'rita', 'nitin', 'sharma', 'verma'],
    host: '48.loveinvite.in',
    pixelMaxMad: 5,
    pixelMaxBigPct: 5,
    soundIdRules: true,
    revealThreshold: 0,
    assetBase: true,
    carousel: {
      transforms: ['none', 'translateX(-50%)'],
      dots: [
        [1, 0],
        [0, 1],
      ],
    },
    ics: {
      default: {
        filename: 'riya-naren-wedding-2031.ics',
        UID: 'riya-naren-wedding-2031@invitationhub.local',
        DTSTART: '20310912T133000Z',
        DTEND: '20310912T183000Z',
        SUMMARY: 'Riya & Naren - Wedding Celebration',
        DESCRIPTION:
          'Join us in celebrating the wedding ceremony of Riya Kapoor & Naren Mehta at The Royal Gardens, The Leela, New Delhi.',
        LOCATION: 'The Royal Gardens, The Leela, Chanakyapuri, New Delhi, India',
      },
      edited: {
        filename: 'ananya-vihaan-wedding-2031.ics',
        UID: 'ananya-vihaan-wedding-2031@invitationhub.local',
        DTSTART: '20311120T133000Z',
        DTEND: '20311120T183000Z',
        SUMMARY: 'Ananya & Vihaan - Wedding Celebration',
        DESCRIPTION:
          'Join us in celebrating the wedding ceremony of Ananya Iyer & Vihaan Rao at The Royal Gardens, The Leela, New Delhi.',
        mustNotContain: ['Riya', 'Naren'],
      },
    },
  },
  {
    n: 49,
    slug: 'loveinvite-ganesh-palace',
    files: 31,
    banned: [
      'loveinvite',
      'love invite',
      'sanaya',
      'soham',
      'sharma',
      'patel',
      'hemant',
      'kavita',
      'rajesh',
      'sunita',
    ],
    host: '49.loveinvite.in',
    pixelMaxMad: 5,
    pixelMaxBigPct: 5,
    soundIdRules: true,
    revealThreshold: 0,
    assetBase: true,
    carousel: {
      transforms: ['none', 'translateX(-33.3333%)', 'translateX(-66.6667%)'],
      dots: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    },
    proofMarkers: {
      editedName: 'Meera',
      editedColor: '#b0455a',
      editedSections: 7,
      eventCardClass: 'rounded-t-[140px] rounded-b-3xl',
    },
  },
  {
    n: 50,
    slug: 'loveinvite-starry-serenade',
    files: 6,
    banned: ['loveinvite', 'love invite', 'ethan', 'lily', 'miller', 'chen'],
    host: '50.loveinvite.in',
    pixelMaxMad: 5,
    pixelMaxBigPct: 5,
    soundIdRules: false,
    proofMarkers: {
      editedName: 'Vivaan',
      editedColor: '#b0455a',
      editedSections: 7,
      eventCardClass: 'event-item reveal-on-scroll',
    },
  },
];
const dl = JSON.parse(readFileSync(path.join(ROOT, 'templates/tpl-copy-2-downloads.json'), 'utf8'));
const manifest = readFileSync(path.join(ROOT, 'templates/ASSET-MANIFEST.md'), 'utf8');

ok(existsSync(EV), `evidence dir missing: ${EV}`);
ok(existsSync(PROOF_ROOT), `evidence proof dir missing: ${PROOF_ROOT}`);

for (const d of DESIGNS) {
  const design = dl.designs.find((x) => x.design === d.n);
  ok(!!design, `design ${d.n}: downloads json row missing`);
  if (!design) continue;
  ok(
    design.files.length === d.files,
    `design ${d.n}: expected ${d.files} files, got ${design.files.length}`,
  );
  let bytes = 0;
  for (const f of design.files) {
    const p = path.join(ROOT, 'templates', d.slug, 'assets', f.file);
    ok(existsSync(p), `design ${d.n}: missing asset ${f.file}`);
    if (!existsSync(p)) continue;
    const buf = readFileSync(p);
    ok(sha(p) === f.sha256, `design ${d.n}: sha256 mismatch ${f.file}`);
    ok(buf.length === f.bytes, `design ${d.n}: bytes mismatch ${f.file}`);
    bytes += buf.length;
    ok(
      manifest.includes(f.sha256.slice(0, 16)),
      `design ${d.n}: manifest row missing for ${f.file}`,
    );
  }
  ok(
    manifest.includes('third-party · owner-authorised (OD-35) · not licence-clean'),
    'manifest rights phrase missing',
  );
  ok(
    bytes === design.totalBytes,
    `design ${d.n}: totalBytes mismatch ${bytes} vs ${design.totalBytes}`,
  );
  if (d.n === 48) {
    ok(
      existsSync(path.join(ROOT, 'templates', d.slug, 'assets/scratch-surface.png')),
      `design ${d.n}: scratch-surface.png missing`,
    );
  }

  // ---- site page: static checks
  const site = path.join(ROOT, 'templates', d.slug, 'site');
  const htmlPath = path.join(site, 'index.html');
  const cssPath = path.join(site, 'clone.css');
  const jsPath = path.join(site, 'ih-clone.js');
  ok(existsSync(htmlPath), `design ${d.n}: site/index.html missing`);
  ok(existsSync(cssPath), `design ${d.n}: site/clone.css missing`);
  ok(existsSync(jsPath), `design ${d.n}: site/ih-clone.js missing`);
  if (!existsSync(htmlPath) || !existsSync(cssPath) || !existsSync(jsPath)) continue;
  const html = readFileSync(htmlPath, 'utf8');
  const css = readFileSync(cssPath, 'utf8');
  const js = readFileSync(jsPath, 'utf8');
  // TPLC2-03: case-insensitive token scan over EVERY text file in site/
  const textFiles = readdirSync(site).filter((f) => /\.(html|js|css|json|txt)$/i.test(f));
  ok(
    textFiles.includes('index.html') &&
      textFiles.includes('clone.css') &&
      textFiles.includes('ih-clone.js'),
    `design ${d.n}: site/ text files not found as expected (${textFiles.join(', ')})`,
  );
  for (const tf of textFiles) {
    const body = readFileSync(path.join(site, tf), 'utf8').toLowerCase();
    for (const bad of d.banned)
      ok(!body.includes(bad), `design ${d.n}: leftover reference token "${bad}" in site/${tf}`);
    ok(!body.includes(d.host), `design ${d.n}: external reference URL ${d.host} in site/${tf}`);
  }
  ok(
    html.toLowerCase().includes('../assets/'),
    `design ${d.n}: local asset paths not rewritten in index.html`,
  );
  ok(
    statSync(jsPath).size > 2000,
    `design ${d.n}: ih-clone.js suspiciously small (${statSync(jsPath).size} B)`,
  );
  const fonts = readdirSync(path.join(site, 'fonts')).filter((f) => f.endsWith('.woff2'));
  ok(fonts.length >= 8, `design ${d.n}: expected self-hosted fonts, got ${fonts.length}`);
  ok(!css.includes('fonts.gstatic.com'), `design ${d.n}: clone.css still points at gstatic fonts`);
  // TPLC2-01 static guard: the reference stylesheet's hide rule must exempt OUR sound-button id
  ok(
    !css.includes('#loveinvite-sound-btn'),
    `design ${d.n}: reference #loveinvite-sound-btn selector left in clone.css`,
  );
  // TPLC2-05 static guard: the reveal observer must use the live-measured threshold 0 (reveal at first visible pixels)
  if (d.revealThreshold === 0) {
    ok(/threshold:\s*0\b/.test(js), `design ${d.n}: reveal observer threshold is not 0 (TPLC2-05)`);
    ok(
      !/threshold:\s*0\.\d/.test(js),
      `design ${d.n}: reveal observer threshold is non-zero (TPLC2-05)`,
    );
  }
  // TPLC2-06 static guard: the clone JS resolves its asset base via window.__IH_ASSET_BASE (proof pages set 'assets/')
  if (d.assetBase) {
    ok(
      js.includes('window.__IH_ASSET_BASE'),
      `design ${d.n}: ih-clone.js does not read window.__IH_ASSET_BASE (TPLC2-06)`,
    );
    const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    ok(
      jsCode.includes("window.__IH_ASSET_BASE || '../assets/'") &&
        (jsCode.match(/'\.\.\/assets\//g) || []).length === 1,
      `design ${d.n}: ih-clone.js still hard-codes ../assets/ paths outside the default base (TPLC2-06)`,
    );
  }
  if (d.soundIdRules !== false) {
    ok(
      css.includes(':not(#ih-sound-btn)'),
      `design ${d.n}: sound-button exemption :not(#ih-sound-btn) missing in clone.css`,
    );
    ok(
      css.includes('#ih-sound-btn.is-visible'),
      `design ${d.n}: #ih-sound-btn.is-visible rule missing in clone.css`,
    );
  } else {
    // class-driven sound button (design 50): the clone must keep the button + its CSS controller
    ok(
      html.includes('id="ih-sound-btn"') && html.includes('id="ih-sound-root"'),
      `design ${d.n}: sound button markup missing in index.html`,
    );
    ok(
      css.includes('.lri-sound-btn') && css.includes('.lri-sound-root'),
      `design ${d.n}: sound controller CSS missing in clone.css`,
    );
  }

  // ---- proof pages: fail, never skip (TPLC2-04)
  const PROOF = path.join(PROOF_ROOT, d.slug);
  ok(existsSync(PROOF), `design ${d.n}: proof dir missing: ${PROOF}`);
  if (!existsSync(PROOF)) continue;
  const pg = (f) => readFileSync(path.join(PROOF, f), 'utf8');
  const pageNames = [
    '01-default-en',
    '02-edited',
    '03-hi',
    '04-guest-ceremony-only',
    '05-guest-zero',
  ];
  for (const pn of pageNames)
    ok(existsSync(path.join(PROOF, pn + '.html')), `design ${d.n}: proof page missing: ${pn}.html`);
  if (pageNames.some((pn) => !existsSync(path.join(PROOF, pn + '.html')))) continue;
  const p1 = pg('01-default-en.html');
  const p2 = pg('02-edited.html');
  const p3 = pg('03-hi.html');
  const p4 = pg('04-guest-ceremony-only.html');
  const p5 = pg('05-guest-zero.html');
  // TPLC2-06: every proof page sets the proof asset base and carries no raw ../assets/ path left from the site HTML
  if (d.assetBase) {
    for (const [pn, body] of [
      ['01-default-en', p1],
      ['02-edited', p2],
      ['03-hi', p3],
      ['04-guest-ceremony-only', p4],
      ['05-guest-zero', p5],
    ]) {
      ok(
        body.includes("window.__IH_ASSET_BASE='assets/'"),
        `design ${d.n}: proof page ${pn} missing window.__IH_ASSET_BASE='assets/' injection (TPLC2-06)`,
      );
      ok(
        !body.includes('../assets/'),
        `design ${d.n}: proof page ${pn} still contains a raw ../assets/ path (TPLC2-06)`,
      );
    }
  }
  const marker = d.proofMarkers || {};
  ok(
    p2.includes(marker.editedName || 'Ananya') && p2.includes(marker.editedColor || '#b0455a'),
    `design ${d.n}: 02-edited: edited names/colour missing`,
  );
  const editedSections = marker.editedSections ?? 7;
  ok(
    (p2.match(/<section\b/g) || []).length === editedSections,
    `design ${d.n}: 02-edited: expected ${editedSections} <section> tags, got ${(p2.match(/<section\b/g) || []).length}`,
  );
  ok(
    p3.includes('lang="hi"') && /[\u0900-\u097F]{3,}/.test(p3),
    `design ${d.n}: 03-hi: hindi language/strings missing`,
  );
  const cardClass = marker.eventCardClass || 'min-h-[560px]';
  const cardCount = (s) => s.split(cardClass).length - 1;
  ok(
    cardCount(p4) === 1,
    `design ${d.n}: 04-guest-ceremony-only: expected exactly 1 event card, got ${cardCount(p4)}`,
  );
  ok(
    cardCount(p5) === 0 && p5.includes(marker.zeroLine || 'No events are listed for you yet.'),
    `design ${d.n}: 05-guest-zero: expected 0 event cards + neutral line`,
  );
  ok(p1.length > 50000, `design ${d.n}: 01-default-en: page looks empty (${p1.length} B)`);

  // ---- freshness: recorded captured-from hashes must equal the current delivered files (TPLC2-02)
  const curSite = {
    'index.html': sha(htmlPath),
    'clone.css': sha(cssPath),
    'ih-clone.js': sha(jsPath),
  };
  const curPages = Object.fromEntries(
    pageNames.map((pn) => [pn + '.html', sha(path.join(PROOF, pn + '.html'))]),
  );
  ok(
    existsSync(path.join(PROOF, 'clone.css')) &&
      sha(path.join(PROOF, 'clone.css')) === curSite['clone.css'],
    `design ${d.n}: proof/clone.css is not the current site clone.css`,
  );
  ok(
    existsSync(path.join(PROOF, 'ih-clone.js')) &&
      sha(path.join(PROOF, 'ih-clone.js')) === curSite['ih-clone.js'],
    `design ${d.n}: proof/ih-clone.js is not the current site ih-clone.js`,
  );

  const OURS = path.join(PROOF, 'ours');
  const oursCfPath = path.join(OURS, 'captured-from.json');
  ok(
    existsSync(oursCfPath),
    `design ${d.n}: ours/captured-from.json missing (side-by-side captures not recorded)`,
  );
  if (existsSync(oursCfPath)) {
    const cf = JSON.parse(readFileSync(oursCfPath, 'utf8'));
    ok(
      sameHashes(cf.site, curSite),
      `design ${d.n}: side-by-side captures are STALE — ours/captured-from.json site hashes differ from delivered files`,
    );
  }
  // geometry parity against the reference captures
  for (const tag of ['390', '1440']) {
    const rp = path.join(EV, 'ref', `li${d.n}`, `geometry-${tag}.json`);
    const op = path.join(OURS, `geometry-${tag}.json`);
    ok(
      existsSync(rp),
      `design ${d.n}: reference geometry missing ref/li${d.n}/geometry-${tag}.json`,
    );
    ok(
      existsSync(op),
      `design ${d.n}: our geometry missing proof/${d.slug}/ours/geometry-${tag}.json`,
    );
    if (!existsSync(rp) || !existsSync(op)) continue;
    const refG = JSON.parse(readFileSync(rp, 'utf8'));
    const ourG = JSON.parse(readFileSync(op, 'utf8'));
    ok(
      refG.scrollH === ourG.scrollH,
      `design ${d.n} ${tag}: scrollHeight ${ourG.scrollH} != ref ${refG.scrollH}`,
    );
    const rs = refG.secs || refG.sections || [];
    ok(
      rs.length === ourG.secs.length,
      `design ${d.n} ${tag}: block count ${ourG.secs.length} != ref ${rs.length}`,
    );
    for (let i = 0; i < Math.min(rs.length, ourG.secs.length); i++) {
      for (const k of ['y', 'h']) {
        ok(
          rs[i][k] === ourG.secs[i][k],
          `design ${d.n} ${tag}: block ${i} ${k} delta ${ourG.secs[i][k] - rs[i][k]} px (ours ${ourG.secs[i][k]} vs ref ${rs[i][k]})`,
        );
      }
    }
  }
  // pixel compare rows
  const pcPath = path.join(OURS, 'pixel-compare.json');
  ok(existsSync(pcPath), `design ${d.n}: ours/pixel-compare.json missing`);
  if (existsSync(pcPath)) {
    const rows = JSON.parse(readFileSync(pcPath, 'utf8'));
    const pairs = Array.isArray(rows) ? rows : rows.rows || [];
    ok(
      pairs.length === 22,
      `design ${d.n}: expected 22 pixel-compare rows (cover+hero+9 sections × 2 viewports), got ${pairs.length}`,
    );
    ok(
      new Set(pairs.map((r) => r.name)).size === 11,
      `design ${d.n}: pixel-compare rows do not cover 11 screens (cover, hero, sec00..08)`,
    );
    for (const r of pairs) {
      ok(
        typeof r.mad === 'number' && Number.isFinite(r.mad),
        `design ${d.n}: pixel row ${r.tag}/${r.name} mad not numeric`,
      );
      if (typeof r.mad === 'number')
        ok(
          r.mad <= d.pixelMaxMad,
          `design ${d.n} ${r.tag}/${r.name}: MAD ${r.mad} > ${d.pixelMaxMad}`,
        );
      if (typeof r.bigPct === 'number')
        ok(
          r.bigPct <= d.pixelMaxBigPct,
          `design ${d.n} ${r.tag}/${r.name}: >24 px ${r.bigPct}% > ${d.pixelMaxBigPct}%`,
        );
    }
  }
  // TPLC2-01 runtime probe: sound button visible after unlock at 390 + 1440, from the same site hashes
  const spPath = path.join(OURS, 'sound-probe.json');
  ok(existsSync(spPath), `design ${d.n}: ours/sound-probe.json missing`);
  if (existsSync(spPath)) {
    const sp = JSON.parse(readFileSync(spPath, 'utf8'));
    ok(
      sameHashes(sp.capturedFrom, curSite),
      `design ${d.n}: sound-probe.json is STALE (capturedFrom hashes differ)`,
    );
    for (const tag of ['390', '1440']) {
      const s = sp.results && sp.results[tag];
      ok(!!s && !s.missing, `design ${d.n} ${tag}: sound button probe missing`);
      if (!s || s.missing) continue;
      ok(
        s.display === 'flex',
        `design ${d.n} ${tag}: sound button display ${s.display} (expected flex)`,
      );
      ok(
        String(s.opacity) === '1',
        `design ${d.n} ${tag}: sound button opacity ${s.opacity} (expected 1)`,
      );
      ok(
        s.visibility === 'visible',
        `design ${d.n} ${tag}: sound button visibility ${s.visibility}`,
      );
      ok(
        s.rect && s.rect.w > 0 && s.rect.h > 0,
        `design ${d.n} ${tag}: sound button rect ${JSON.stringify(s.rect)}`,
      );
    }
  }
  // TPLC2-07 runtime probe: carousel load state, off-screen auto-advance (~5.0 s, measured live), Next/Prev wrap, timer restart
  if (d.carousel) {
    const cpPath = path.join(OURS, 'carousel-probe.json');
    ok(existsSync(cpPath), `design ${d.n}: ours/carousel-probe.json missing`);
    if (existsSync(cpPath)) {
      const cp = JSON.parse(readFileSync(cpPath, 'utf8'));
      ok(
        sameHashes(cp.capturedFrom, curSite),
        `design ${d.n}: carousel-probe.json is STALE (capturedFrom hashes differ)`,
      );
      const allowed = d.carousel.transforms;
      const valid = (s) =>
        !!s &&
        allowed.includes(s.transform) &&
        Array.isArray(s.dots) &&
        d.carousel.dots[allowed.indexOf(s.transform)].every((v, i) => v === s.dots[i]);
      ok(
        cp.loadState && cp.loadState.transform === 'none' && valid(cp.loadState),
        `design ${d.n}: carousel load state ${JSON.stringify(cp.loadState)} is not slide 1 / transform none`,
      );
      const ch = cp.offscreenChanges || [];
      ok(
        ch.length >= 3,
        `design ${d.n}: carousel did not auto-advance off-screen (changes: ${ch.length})`,
      );
      for (let i = 0; i < ch.length; i++) {
        ok(
          valid(ch[i]),
          `design ${d.n}: carousel off-screen state ${i} invalid: ${JSON.stringify(ch[i])}`,
        );
        if (i > 0) {
          const gap = ch[i].at - ch[i - 1].at;
          ok(
            gap >= 4500 && gap <= 5600,
            `design ${d.n}: carousel auto-advance gap ${gap} ms outside 5000 ± 600 (measured live 5.04 s)`,
          );
          ok(
            ch[i].transform !== ch[i - 1].transform,
            `design ${d.n}: carousel change ${i} did not move`,
          );
        }
      }
      const c = cp.clicks || {};
      ok(
        valid(c.before) && valid(c.afterNext1) && valid(c.afterNext2) && valid(c.afterPrev),
        `design ${d.n}: carousel click states invalid: ${JSON.stringify(c)}`,
      );
      if (valid(c.before) && valid(c.afterNext1) && valid(c.afterNext2) && valid(c.afterPrev)) {
        ok(
          c.afterNext1.transform !== c.before.transform,
          `design ${d.n}: carousel Next did not move`,
        );
        ok(
          c.afterNext2.transform !== c.afterNext1.transform,
          `design ${d.n}: carousel second Next did not move`,
        );
        ok(
          c.afterPrev.transform === c.afterNext1.transform,
          `design ${d.n}: carousel Prev did not return to the previous slide`,
        );
        ok(
          cp.afterPrevWait6s &&
            valid(cp.afterPrevWait6s) &&
            cp.afterPrevWait6s.transform !== c.afterPrev.transform,
          `design ${d.n}: carousel did not auto-advance within 6 s after a click (timer restart)`,
        );
      }
    }
  }
  // BUG-4 (TPL-FUNC-1): 48 .ics must follow host edits (names/date/UID/SUMMARY/filename) while the default stays unchanged
  if (d.ics) {
    const ipPath = path.join(OURS, 'ics-probe.json');
    ok(existsSync(ipPath), `design ${d.n}: ours/ics-probe.json missing`);
    if (existsSync(ipPath)) {
      const ip = JSON.parse(readFileSync(ipPath, 'utf8'));
      ok(
        sameHashes(ip.capturedFrom, curSite),
        `design ${d.n}: ics-probe.json is STALE (capturedFrom hashes differ)`,
      );
      const byLabel = Object.fromEntries((ip.runs || []).map((r) => [r.label, r]));
      for (const label of ['site', 'proof-01-default-en']) {
        const r = byLabel[label];
        ok(!!r, `design ${d.n}: ics-probe run missing: ${label}`);
        if (!r) continue;
        const ex = d.ics.default;
        ok(
          r.filename === ex.filename,
          `design ${d.n} ${label}: ics filename ${r.filename} != ${ex.filename}`,
        );
        for (const k of ['UID', 'DTSTART', 'DTEND', 'SUMMARY', 'DESCRIPTION', 'LOCATION'])
          ok(
            r.lines && r.lines[k] === ex[k],
            `design ${d.n} ${label}: ics ${k} = ${JSON.stringify(r.lines && r.lines[k])} != ${JSON.stringify(ex[k])}`,
          );
        ok(
          r.lines && r.lines.PRODID === '-//InvitationHub//Wedding Invitation//EN',
          `design ${d.n} ${label}: ics PRODID wrong`,
        );
        ok(
          r.crlf === true && r.errors && r.errors.length === 0,
          `design ${d.n} ${label}: ics crlf/errors`,
        );
      }
      const ed = byLabel['proof-02-edited'];
      ok(!!ed, `design ${d.n}: ics-probe run missing: proof-02-edited`);
      if (ed) {
        const ex = d.ics.edited;
        ok(
          ed.filename === ex.filename,
          `design ${d.n} 02-edited: ics filename ${ed.filename} != ${ex.filename}`,
        );
        for (const k of ['UID', 'DTSTART', 'DTEND', 'SUMMARY', 'DESCRIPTION'])
          ok(
            ed.lines && ed.lines[k] === ex[k],
            `design ${d.n} 02-edited: ics ${k} = ${JSON.stringify(ed.lines && ed.lines[k])} != ${JSON.stringify(ex[k])}`,
          );
        const blob = [ed.filename, ...Object.values(ed.lines || {})].join('\n');
        for (const bad of ex.mustNotContain || [])
          ok(
            !blob.includes(bad),
            `design ${d.n} 02-edited: ics still carries host-edit-stale token ${bad}`,
          );
        ok(
          ed.lines && ed.lines.LOCATION === d.ics.default.LOCATION,
          `design ${d.n} 02-edited: ics LOCATION ${JSON.stringify(ed.lines && ed.lines.LOCATION)}`,
        );
        ok(
          ed.crlf === true && ed.errors && ed.errors.length === 0,
          `design ${d.n} 02-edited: ics crlf/errors`,
        );
      }
    }
  }
  // proof report: captured-from + rows of the 5 pages × 2 viewports, 0 errors, shots newer than their pages
  const prPath = path.join(PROOF, 'proof-report.json');
  ok(existsSync(prPath), `design ${d.n}: proof/proof-report.json missing`);
  if (existsSync(prPath)) {
    const pr = JSON.parse(readFileSync(prPath, 'utf8'));
    const rows = Array.isArray(pr) ? pr : pr.rows || [];
    ok(
      rows.length === 10,
      `design ${d.n}: proof-report expected 10 rows (5 pages × 2 viewports), got ${rows.length}`,
    );
    for (const r of rows) {
      ok(
        r.errors && r.errors.length === 0,
        `design ${d.n}: proof page ${r.page} ${r.tag} has page errors: ${JSON.stringify(r.errors)}`,
      );
      // TPLC2-06: failed requests / console errors / broken images are recorded and must be zero
      ok(
        Array.isArray(r.requestfailed),
        `design ${d.n}: proof-report row ${r.page} ${r.tag} has no requestfailed field (TPLC2-06)`,
      );
      if (Array.isArray(r.requestfailed))
        ok(
          r.requestfailed.length === 0,
          `design ${d.n}: proof page ${r.page} ${r.tag} failed requests: ${JSON.stringify(r.requestfailed)}`,
        );
      ok(
        Array.isArray(r.consoleErrors),
        `design ${d.n}: proof-report row ${r.page} ${r.tag} has no consoleErrors field (TPLC2-06)`,
      );
      if (Array.isArray(r.consoleErrors))
        ok(
          r.consoleErrors.length === 0,
          `design ${d.n}: proof page ${r.page} ${r.tag} console errors: ${JSON.stringify(r.consoleErrors)}`,
        );
      ok(
        Array.isArray(r.brokenImages),
        `design ${d.n}: proof-report row ${r.page} ${r.tag} has no brokenImages field (TPLC2-06)`,
      );
      if (Array.isArray(r.brokenImages))
        ok(
          r.brokenImages.length === 0,
          `design ${d.n}: proof page ${r.page} ${r.tag} broken images: ${JSON.stringify(r.brokenImages)}`,
        );
    }
    if (!Array.isArray(pr)) {
      ok(
        sameHashes(pr.capturedFrom && pr.capturedFrom.site, curSite),
        `design ${d.n}: proof-report capturedFrom.site is STALE`,
      );
      ok(
        sameHashes(pr.capturedFrom && pr.capturedFrom.pages, curPages),
        `design ${d.n}: proof-report capturedFrom.pages is STALE (pages changed after capture)`,
      );
      for (const r of rows) {
        if (!r.shot) continue;
        const sp = path.join(PROOF, r.shot);
        ok(existsSync(sp), `design ${d.n}: proof shot missing ${r.shot}`);
        if (!existsSync(sp)) continue;
        const pm = pr.pageMtimes && pr.pageMtimes[r.page + '.html'];
        ok(
          typeof pm === 'number' && statSync(sp).mtimeMs >= pm,
          `design ${d.n}: proof shot ${r.shot} (${Math.round(statSync(sp).mtimeMs)}) is OLDER than page ${r.page}.html (${pm})`,
        );
      }
      const cfPath = path.join(PROOF, 'captured-from.json');
      ok(existsSync(cfPath), `design ${d.n}: proof/captured-from.json missing`);
      if (existsSync(cfPath)) {
        const cf = JSON.parse(readFileSync(cfPath, 'utf8'));
        ok(
          sameHashes(cf.site, curSite),
          `design ${d.n}: proof/captured-from.json site hashes differ from delivered files`,
        );
        ok(
          sameHashes(cf.pages, curPages),
          `design ${d.n}: proof/captured-from.json page hashes differ from proof pages`,
        );
      }
    }
  }
}

if (errors.length) {
  console.error('FAIL (' + errors.length + ')');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log(
  'PASS — TPL-COPY-2 check: ' +
    DESIGNS.length +
    ' design(s), all asset hashes, manifest rows, brand/URL checks (case-insensitive, all site text files), geometry parity, proof freshness + markers, sound-button probe OK. evidence: ' +
    EV,
);
