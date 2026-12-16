#!/usr/bin/env node
/**
 * QA matrix runner (TPL-ENGINE-5): runs the deterministic in-engine QA matrix over the
 * fixture template package, measures the guest client bundle with the existing bundle gate
 * and prints the `template_qa_runs` / `template_qa_findings` shaped JSON result on stdout.
 *
 * Traceable: command -> stdout JSON (exit 0 PASSED, 1 FAILED).
 *
 *   node packages/template-runtime/scripts/qa-run.mjs --mode local_prototype --as-of 2026-12-16
 *
 * Test-only fixture data (`tests/fixtures/templates/fixture-web2d/`) — never a product
 * template (L-39). The browser pass (layout, axe, LCP, screenshots) remains CI_CD §10
 * `template-qa.yml`; `matrix.notMeasuredInEngine` lists what this engine pass does not measure.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTemplateQa } from '../src/index.ts';
import { loadFixture } from '../src/testing.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const mode = option('--mode', 'local_prototype');
if (mode !== 'local_prototype' && mode !== 'public_launch') {
  console.error(`qa:run: --mode must be local_prototype or public_launch (got '${mode}')`);
  process.exit(2);
}
const asOf = option('--as-of', new Date().toISOString().slice(0, 10));

// One source of truth for the measured guest JS gzip size: the existing NFR-PF-05 gate.
// Run it with cwd = the package root, exactly like `pnpm --dir packages/template-runtime
// bundle:check`, so the measured bytes are identical to the gate's printed value.
const pkgRoot = path.resolve(here, '..');
const bundleOutput = execFileSync(process.execPath, [path.join(here, 'bundle-size.mjs')], {
  encoding: 'utf8',
  cwd: pkgRoot,
});
const gzipMatch = /gzip (\d+) B = /.exec(bundleOutput);
if (gzipMatch === null) {
  console.error('qa:run: bundle-size.mjs did not report a gzip size');
  process.exit(2);
}
const guestJsGzipBytes = Number(gzipMatch[1]);

const { template, content } = loadFixture();
const result = runTemplateQa({
  template,
  content,
  mode,
  asOf,
  measurements: { guestJsGzipBytes },
});

console.log(JSON.stringify(result, null, 2));
console.error(
  `qa:run ${result.run.status} — template ${result.run.templateId}@${result.run.templateVersion}, ` +
    `mode ${mode}, asOf ${asOf}, ${result.run.matrix.cells.length} cells, ` +
    `${result.findings.length} findings, measured guest JS gzip ${guestJsGzipBytes} B ` +
    `(budget ${result.run.matrix.budgets.guestJsGzipKbCeiling} KB)`,
);
process.exitCode = result.run.status === 'PASSED' ? 0 : 1;
