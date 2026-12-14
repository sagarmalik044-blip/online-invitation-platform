#!/usr/bin/env node
/**
 * `pnpm contracts:check` — the contract gate for `/v1` (Bible §9; API_CONVENTIONS §1, §9;
 * CI_CD.md §2 "contract": generate OpenAPI from zod + diff against main).
 *
 * What it does:
 *   1. resolves the PUBLISHED baseline:
 *      - `--baseline <file>`      → that file, verbatim (audit / manual escape hatch);
 *      - `--baseline-ref <ref>`   → `git cat-file blob <ref>:docs/api/openapi.v1.json`;
 *      - otherwise                → the committed copy from `main`, then `origin/main`, then
 *        `HEAD`, and only when no committed copy exists anywhere the uncommitted
 *        working-tree `docs/api/openapi.v1.json` (printed with a loud warning — see below).
 *      The working-tree file the build just rewrote is never silently its own baseline: the
 *      AUD1-01 finding was that a breaking change committed together with its regenerated
 *      document passed because the gate diffed the rebuilt file against itself.
 *   2. regenerates the candidate from the code (`apps/api/scripts/emit-openapi.ts`) into a
 *      temporary file, so a hand-edited `docs/api/openapi.v1.json` can never make the gate
 *      pass (the build's own output goes to the candidate path only — `--candidate` /
 *      `EMIT_OPENAPI_TARGET`);
 *   3. diffs baseline → candidate with `oasdiff breaking --fail-on ERR`;
 *   4. exits 1 when anything inside `/v1` breaks: a removed path or field, a narrowed type,
 *      a new required request field.
 *
 * Additive changes (a new path, a new optional field, a new response field) pass — that is
 * the only kind of change `/v1` allows.
 *
 * The output always names the baseline source (git ref + commit + blob, or the working-tree
 * fallback) together with the sha256 of the bytes actually compared, so "doc matches code"
 * can never be mistaken for "additive vs published".
 *
 * Why oasdiff and not `openapi-diff`: PHASE5-READINESS §2 pins `openapi-diff 0.24.1`, but that
 * tool refuses OpenAPI **3.1** ("Swagger Parser only supports versions 3.0.0 …"), and 3.1 is
 * the decided output (ADR-001). oasdiff reads 3.1 and classifies breaking changes with named
 * rules. The substitution, both runs and the licence row are recorded in tooling/DOWNLOADS.md.
 *
 * Usage:
 *   node tooling/contract-diff/check.mjs                     # committed main baseline vs regenerated document
 *   node tooling/contract-diff/check.mjs --baseline a.json --candidate b.json
 *   node tooling/contract-diff/check.mjs --baseline-ref origin/main
 *   OASDIFF_BIN=/path/to/oasdiff node tooling/contract-diff/check.mjs
 *
 * Exit codes: 0 = no breaking change, 1 = breaking change, 2 = the check could not run.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..', '..');
const publishedRelPath = 'docs/api/openapi.v1.json';
const publishedAbsPath = join(repoRoot, publishedRelPath);

const args = process.argv.slice(2);
function flagValue(name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith('--')) {
    console.error(`${name} needs a value`);
    process.exit(2);
  }
  return resolve(process.cwd(), value);
}

/** Like flagValue but without path resolution — for values that are not filesystem paths. */
function rawFlagValue(name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith('--')) {
    console.error(`${name} needs a value`);
    process.exit(2);
  }
  return value;
}

const explicitBaseline = flagValue('--baseline');
const baselineRef = rawFlagValue('--baseline-ref');
const explicitCandidate = flagValue('--candidate');

function fail(message) {
  console.error(`contracts:check FAILED TO RUN — ${message}`);
  process.exit(2);
}

const oasdiffBin = process.env.OASDIFF_BIN ?? 'oasdiff';

function oasdiffAvailable() {
  try {
    execFileSync(oasdiffBin, ['--version'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

if (!oasdiffAvailable()) {
  fail(
    `cannot run \`${oasdiffBin}\`. Install oasdiff (tooling/DOWNLOADS.md row) and put it on PATH, ` +
      'or set OASDIFF_BIN to the binary.',
  );
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const short = (hash) => hash.slice(0, 12);

function gitText(...gitArgs) {
  return execFileSync('git', ['-C', repoRoot, ...gitArgs], {
    encoding: 'utf8',
    stdio: 'pipe',
  }).trim();
}

function gitBytes(...gitArgs) {
  return execFileSync('git', ['-C', repoRoot, ...gitArgs], { stdio: 'pipe' });
}

/** Resolve the committed baseline from a git ref, or return null when it has no committed copy. */
function baselineFromRef(ref) {
  try {
    const commit = gitText('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
    if (commit === '') return null;
    const blob = gitText('rev-parse', '--verify', '--quiet', `${ref}:${publishedRelPath}`);
    if (blob === '') return null;
    const bytes = gitBytes('cat-file', 'blob', blob);
    return { ref, commit, blob, bytes };
  } catch {
    // The ref does not exist (or has no committed copy of the document) → try the next one.
    return null;
  }
}

const workDir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'ih-contract-'));
let candidatePath = explicitCandidate;

try {
  // ---------------------------------------------------------------------------
  // 1. Baseline: published (git) first; the working tree is only a labelled last resort.
  // ---------------------------------------------------------------------------
  let baselinePath;
  let baselineLabel;
  let fromRef = null;

  if (explicitBaseline !== undefined) {
    if (!existsSync(explicitBaseline)) {
      fail(`baseline document ${explicitBaseline} does not exist`);
    }
    baselinePath = explicitBaseline;
    baselineLabel = `file ${explicitBaseline.replace(repoRoot, '.')}`;
  } else if (baselineRef !== undefined) {
    fromRef = baselineFromRef(baselineRef);
    if (fromRef === null) {
      fail(
        `--baseline-ref ${baselineRef}: no committed ${publishedRelPath} there ` +
          '(ref missing or the file is not committed on it)',
      );
    }
  } else {
    for (const ref of ['main', 'origin/main', 'HEAD']) {
      fromRef = baselineFromRef(ref);
      if (fromRef !== null) break;
    }
    if (fromRef === null) {
      if (existsSync(publishedAbsPath)) {
        baselinePath = publishedAbsPath;
        baselineLabel = `${publishedRelPath} (WORKING TREE — no committed baseline on main/origin/main/HEAD)`;
      } else {
        fail(
          `no published baseline: ${publishedRelPath} is committed nowhere ` +
            '(main, origin/main, HEAD) and the working tree has no copy — run `pnpm contracts:build` ' +
            'and commit it first',
        );
      }
    }
  }

  if (fromRef !== null) {
    baselinePath = join(workDir, 'openapi.baseline.json');
    writeFileSync(baselinePath, fromRef.bytes);
    baselineLabel =
      `${fromRef.ref} @ ${short(fromRef.commit)} ` +
      `(${publishedRelPath}, blob ${short(fromRef.blob)})`;
  }

  const baselineBytes = readFileSync(baselinePath);
  const baselineHash = sha256(baselineBytes);

  // ---------------------------------------------------------------------------
  // 2. Candidate: regenerated from the code, never the file on disk.
  // ---------------------------------------------------------------------------
  let candidateLabel;
  if (candidatePath === undefined) {
    candidatePath = join(workDir, 'openapi.candidate.json');
    try {
      execFileSync(
        process.execPath,
        [join(repoRoot, 'apps', 'api', 'scripts', 'emit-openapi.ts')],
        {
          cwd: repoRoot,
          stdio: 'pipe',
          env: { ...process.env, EMIT_OPENAPI_TARGET: candidatePath },
        },
      );
    } catch (error) {
      fail(`the OpenAPI generator failed: ${error.stderr?.toString() ?? error.message}`);
    }
    if (!existsSync(candidatePath)) fail('the generator did not write a candidate document');
    candidateLabel = `regenerated from the code → ${candidatePath.replace(repoRoot, '.')}`;
  } else {
    if (!existsSync(candidatePath)) fail(`candidate document ${candidatePath} does not exist`);
    candidateLabel = `file ${candidatePath.replace(repoRoot, '.')}`;
  }

  console.log('contracts:check — /v1 additive-only gate (oasdiff breaking --fail-on ERR)');
  console.log(`  baseline : ${baselineLabel}`);
  console.log(`  baseline sha256: ${baselineHash}`);
  console.log(`  candidate: ${candidateLabel}`);
  if (fromRef === null && explicitBaseline === undefined) {
    console.warn(
      '\n  !!! baseline is the UNCOMMITTED working-tree copy — this run checks that the ' +
        'regenerated doc matches the tree, NOT that the change is additive vs the published ' +
        `baseline. Commit ${publishedRelPath} (the Phase 5 tree) to publish a baseline.`,
    );
  }

  // ---------------------------------------------------------------------------
  // 3. The diff: strictness is unchanged — oasdiff breaking --fail-on ERR.
  // ---------------------------------------------------------------------------
  let breakingOutput = '';
  let exitCode = 0;
  try {
    breakingOutput = execFileSync(
      oasdiffBin,
      ['breaking', '--fail-on', 'ERR', baselinePath, candidatePath],
      { encoding: 'utf8', stdio: 'pipe' },
    );
  } catch (error) {
    exitCode = error.status ?? 1;
    breakingOutput = `${error.stdout ?? ''}${error.stderr ?? ''}`;
  }

  console.log(breakingOutput.trimEnd());

  if (exitCode === 0) {
    console.log('\nPASS: no breaking change inside /v1');
    process.exit(0);
  }

  console.error('\nFAIL: breaking change detected inside /v1 — a breaking change is a contract');
  console.error('failure, not a new route. Ship it as /v2 with the deprecation window of');
  console.error('API_CONVENTIONS §1, or make the change additive.');
  process.exit(1);
} finally {
  if (explicitCandidate === undefined) {
    try {
      rmSync(workDir, { recursive: true, force: true });
    } catch {
      // A leftover temp directory is harmless; never mask the gate's own result.
    }
  }
}
