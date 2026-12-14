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
 * The allowlist is permissive licences plus the two weak/conditional ones the current
 * stack already carries. Both are build-time-only and recorded in tooling/DOWNLOADS.md:
 *   EPL-2.0              elkjs 0.11.1           (via @lhci/cli -> lighthouse)
 *   FSL-1.1-Apache-2.0   sentry 0.50.0          (via @lhci/cli -> lighthouse -> plugins)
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
