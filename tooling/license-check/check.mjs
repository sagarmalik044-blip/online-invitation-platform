#!/usr/bin/env node
/**
 * `node tooling/license-check/check.mjs` — licence gate for the CI security stage
 * (docs/devops/CI_CD.md §2: "Semgrep (SAST), OSV-Scanner (SCA), licence check").
 *
 * Input: `pnpm licenses list --json` (default), or `--input <file.json>` with the same
 * shape (used by fixture tests). Policy: **fail closed** — every licence expression found
 * in the workspace must be on the allowlist below. A dependency with a new licence makes
 * the build red until a human adds it here with a stated reason; nothing is auto-allowed.
 *
 * The allowlist is permissive licences plus the weak/conditional ones the current stack
 * carries; every one is build-time or install-time only. EPL-2.0 and FSL-1.1-Apache-2.0 are
 * recorded in tooling/DOWNLOADS.md:
 *   EPL-2.0              elkjs 0.11.1           (via @lhci/cli -> lighthouse)
 *   FSL-1.1-Apache-2.0   sentry 0.50.0          (via @lhci/cli -> lighthouse -> plugins)
 * CI-3 (2026-12-15) reviewed and added the three below; each entry carries its reason + path:
 *   rc 1.2.8                   (BSD-2-Clause OR MIT OR Apache-2.0)
 *   expand-template 2.0.3      (MIT OR WTFPL)
 *   caniuse-lite 1.0.30001832  CC-BY-4.0
 *
 * Exit codes: 0 = PASS, 1 = licence outside the allowlist, 2 = input unavailable.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';

const ALLOWED = new Map([
  ['MIT', 'permissive'],
  ['ISC', 'permissive'],
  ['APACHE-2.0', 'permissive'],
  ['BSD-2-CLAUSE', 'permissive'],
  ['BSD-3-CLAUSE', 'permissive'],
  ['0BSD', 'permissive'],
  ['BLUEOAK-1.0.0', 'permissive (modern Blue Oak)'],
  ['UNLICENSE', 'public domain'],
  ['CC0-1.0', 'public domain'],
  ['MPL-2.0', 'weak copyleft, file-level (axe-core, lightningcss)'],
  ['PSF-2.0', 'permissive (argparse)'],
  // P5-06: `argparse@2.0.1` (Python-2.0) via openapi-typescript → @redocly/openapi-core →
  // js-yaml 4.3.3. Python-2.0 is the permissive OSI licence PSF-2.0 succeeded; the same
  // library is already allowed above as PSF-2.0 (argparse@3.0.4, @lhci/cli path). Build-time
  // codegen only — it never ships in a deployable.
  ['PYTHON-2.0', 'permissive, PSF-2.0-compatible (argparse 2.0.1, build-time codegen)'],
  ['EPL-2.0', 'weak copyleft; build-time only (elkjs via Lighthouse)'],
  ['FSL-1.1-APACHE-2.0', 'source-available; build-time only (sentry via Lighthouse)'],
  ['(MIT OR CC0-1.0)', 'combined expression, both allowed'],
  ['MIT AND ISC', 'combined expression, both allowed'],
  // CI-3: install-time only — better-sqlite3@12.11.1 (optional peer of prisma@7.10.1, via
  // @prisma/client in @inv/db and @inv/api) -> prebuild-install@7.1.3 -> rc@1.2.8. It runs in
  // better-sqlite3's `install` script, never in app code. The expression is a disjunction of
  // three licences already on the allowlist; MIT is the branch chosen (LICENSE.MIT ships).
  [
    '(BSD-2-CLAUSE OR MIT OR APACHE-2.0)',
    'OR expression, choose MIT (all three allowed); install-time only (rc via prebuild-install)',
  ],
  // CI-3: same install-time path — prebuild-install@7.1.3 -> expand-template@2.0.3. Expression
  // is MIT OR WTFPL; MIT is the branch chosen (WTFPL is public-domain-style permissive).
  [
    '(MIT OR WTFPL)',
    'OR expression, choose MIT (WTFPL is public-domain-style permissive); install-time only (expand-template via prebuild-install)',
  ],
  // CI-3: dev/build-time only — @inv/api devDependency @better-auth/cli@1.5.0-beta.13 ->
  // @babel/core@7.29.17 -> @babel/helper-compilation-targets@7.29.17 -> browserslist@4.29.6 ->
  // caniuse-lite@1.0.30001832. CC-BY-4.0 is an attribution licence (browser-support data by
  // Ben Briggs / caniuse.com); the package is not redistributed in any deployable and its
  // LICENSE is retained in node_modules. No other workspace or production dependency path.
  [
    'CC-BY-4.0',
    'attribution licence (caniuse-lite data), dev/build-time only via browserslist under @better-auth/cli; not shipped',
  ],
]);

function normalise(expression) {
  return String(expression)
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/\s+AND\s+/g, ' AND ')
    .replace(/\s+OR\s+/g, ' OR ')
    .trim();
}

function loadJson(argv) {
  const inputFlag = argv.indexOf('--input');
  if (inputFlag !== -1) {
    const file = argv[inputFlag + 1];
    if (!file) throw new Error('--input needs a file path');
    return { source: file, data: JSON.parse(readFileSync(file, 'utf8')) };
  }
  const raw = execSync('pnpm licenses list --json', {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return { source: 'pnpm licenses list --json', data: JSON.parse(raw) };
}

let input;
try {
  input = loadJson(process.argv.slice(2));
} catch (error) {
  console.error(`license-check cannot read the licence inventory: ${error.message}`);
  process.exit(2);
}

const groups = Object.keys(input.data);
if (groups.length === 0) {
  console.error(`license-check: ${input.source} returned no licences — refusing to pass blind`);
  process.exit(2);
}

let packages = 0;
let failures = 0;
console.log(`license-check — source: ${input.source}`);
for (const expression of groups.sort()) {
  const entries = input.data[expression];
  const count = entries.length;
  packages += count;
  const verdict = ALLOWED.get(normalise(expression));
  if (verdict) {
    console.log(`  ALLOW  ${expression} — ${count} package${count === 1 ? '' : 's'} (${verdict})`);
  } else {
    failures += 1;
    const names = entries.map((entry) => `${entry.name}@${entry.versions.join(',')}`).join(', ');
    console.error(`  DENY   ${expression} — ${count} package${count === 1 ? '' : 's'}: ${names}`);
  }
}

if (failures > 0) {
  console.error(
    `\nFAIL: ${failures} licence expression${failures === 1 ? '' : 's'} outside the allowlist ` +
      `(${packages} packages scanned). Add it to tooling/license-check/check.mjs with a reason after review.`,
  );
  process.exit(1);
}

console.log(
  `\nPASS: every licence is on the allowlist (${groups.length} expressions, ${packages} packages)`,
);
