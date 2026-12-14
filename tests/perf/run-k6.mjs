import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { evidenceDir, harnessPort, repoRoot } from '../harness/paths.ts';

// One 30 s k6 run against the local harness stack. Thresholds are the documented
// near-free guest-path targets (PERFORMANCE_AND_LOAD_TESTS.md §3a NF-1): guest-view
// p95 ≤ 150 ms, error rate < 0.1%. The k6 binary is pinned to v2.4.0 (PHASE5-READINESS
// §2); resolve it from K6_BIN, then PATH, then the local tool install.

const port = harnessPort('k6');
const base = `http://127.0.0.1:${port}`;
const out = path.join(evidenceDir, 'k6');
const runLog = path.join(out, 'run.log');
const summaryPath = path.join(out, 'summary.json');

function resolveK6() {
  if (process.env['K6_BIN']) return process.env['K6_BIN'];
  const local = 'C:/Users/sagar/ih-tools/k6/v2.4.0/k6.exe';
  if (existsSync(local)) return local;
  return 'k6';
}

mkdirSync(out, { recursive: true });
const logLines = [];
function log(line) {
  logLines.push(line);
  console.log(line);
}

const server = spawn(process.execPath, ['tests/harness/serve.ts'], {
  cwd: repoRoot,
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (chunk) => logLines.push(`[server] ${chunk.toString().trimEnd()}`));
server.stderr.on('data', (chunk) => logLines.push(`[server:err] ${chunk.toString().trimEnd()}`));

async function waitForServer(timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${base}/healthz`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`harness server did not answer on ${base}/healthz within ${timeoutMs} ms`);
}

function run(command, args, options) {
  return new Promise((resolve) => {
    const child = spawn(command, args, options);
    child.stdout.on('data', (chunk) => logLines.push(chunk.toString().trimEnd()));
    child.stderr.on('data', (chunk) => logLines.push(chunk.toString().trimEnd()));
    child.on('close', (code) => resolve(code ?? 1));
  });
}

try {
  await waitForServer();
  const k6Bin = resolveK6();
  log(`k6: ${k6Bin}`);
  log(
    `target: ${base} | shape: 10 VUs, 30 s constant-vus | thresholds: guest p95 ≤150 ms, error rate <0.1%`,
  );

  const exitCode = await run(
    k6Bin,
    [
      'run',
      '-e',
      `BASE_URL=${base}`,
      '-e',
      `K6_SUMMARY_FILE=${summaryPath}`,
      'tests/load/smoke-30s.js',
    ],
    { cwd: repoRoot, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  if (existsSync(summaryPath)) {
    const data = JSON.parse(readFileSync(summaryPath, 'utf8'));
    const p95 = data.metrics?.['http_req_duration']?.values?.['p(95)'] ?? null;
    const errorRate = data.metrics?.['http_req_failed']?.values?.rate ?? null;
    const requests = data.metrics?.['http_reqs']?.values?.count ?? null;
    writeFileSync(
      path.join(out, 'result.json'),
      JSON.stringify(
        { target: base, p95_ms: p95, error_rate: errorRate, requests, exitCode },
        null,
        2,
      ),
    );
    log(`k6 result: requests=${requests} p95=${p95} ms error_rate=${errorRate}`);
  } else {
    log('no k6 summary JSON was written; k6 output above is the record');
  }
  log(`k6 exit=${exitCode}`);
  writeFileSync(runLog, `${logLines.join('\n')}\n`);
  process.exitCode = exitCode;
} catch (error) {
  log(`FAILED: ${error instanceof Error ? error.message : String(error)}`);
  writeFileSync(runLog, `${logLines.join('\n')}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
}
