import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { evidenceDir, harnessPort, repoRoot } from '../harness/paths.ts';

// Lighthouse CI on one route: the harness guest-invitation page (the product guest route
// does not exist yet — P5-06). Budgets are the documented guest-invitation mobile row of
// docs/testing/PERFORMANCE_AND_LOAD_TESTS.md §6: LCP ≤ 2.5 s, TBT ≤ 200 ms, CLS ≤ 0.1,
// JS (gz) ≤ 150 KB, total transfer ≤ 600 KB. Nothing here re-tunes a budget.

const port = harnessPort('lighthouse');
const base = `http://127.0.0.1:${port}`;
const out = path.join(evidenceDir, 'lighthouse');
const runLog = path.join(out, 'run.log');
const lhciConfigPath = path.join(out, 'lighthouserc.json');
const chromePath =
  process.env['CHROME_PATH'] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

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

  const created = await fetch(`${base}/v1/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'P5-12 Lighthouse route' }),
  });
  if (!created.ok) throw new Error(`create event failed: HTTP ${created.status}`);
  const event = await created.json();
  const url = `${base}${event.guestPath}`;

  const config = {
    ci: {
      collect: {
        url: [url],
        numberOfRuns: 1,
        settings: { chromeFlags: '--headless=new --no-sandbox' },
      },
      assert: {
        assertions: {
          'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
          'total-blocking-time': ['error', { maxNumericValue: 200 }],
          'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
          'total-byte-weight': ['error', { maxNumericValue: 600_000 }],
          'resource-summary:script:size': ['error', { maxNumericValue: 153_600 }],
        },
      },
      upload: { target: 'filesystem', outputDir: out },
    },
  };
  writeFileSync(lhciConfigPath, JSON.stringify(config, null, 2));

  log(`route: ${url}`);
  log(
    `budget: PERFORMANCE_AND_LOAD_TESTS.md §6 guest invitation (mobile): LCP ≤2500 ms, TBT ≤200 ms, CLS ≤0.1, JS ≤150 KB, transfer ≤600 KB`,
  );

  const exitCode = await run(
    process.execPath,
    [
      path.join(repoRoot, 'node_modules/@lhci/cli/src/cli.js'),
      'autorun',
      `--config=${lhciConfigPath}`,
    ],
    {
      cwd: out,
      env: { ...process.env, CHROME_PATH: chromePath },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  const lhrFiles = readdirSync(out)
    .filter((name) => name.endsWith('.report.json'))
    .map((name) => path.join(out, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  let summary = null;
  if (lhrFiles.length > 0) {
    const lhr = JSON.parse(readFileSync(lhrFiles[0], 'utf8'));
    summary = {
      route: url,
      lighthouseVersion: lhr.lighthouseVersion,
      fetchTime: lhr.fetchTime,
      scores: Object.fromEntries(
        Object.entries(lhr.categories ?? {}).map(([key, value]) => [key, value.score]),
      ),
      metrics: {
        lcp_ms: lhr.audits['largest-contentful-paint']?.numericValue ?? null,
        tbt_ms: lhr.audits['total-blocking-time']?.numericValue ?? null,
        cls: lhr.audits['cumulative-layout-shift']?.numericValue ?? null,
        total_byte_weight: lhr.audits['total-byte-weight']?.numericValue ?? null,
        script_transfer_bytes:
          lhr.audits['resource-summary']?.details?.items?.find(
            (item) => item.resourceType === 'script',
          )?.transferSize ?? null,
      },
      lhr: lhrFiles[0],
      exitCode,
    };
    writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
    log(
      `lighthouse scores: performance=${summary.scores.performance} accessibility=${summary.scores.accessibility} ` +
        `best-practices=${summary.scores['best-practices']} seo=${summary.scores.seo}`,
    );
    log(
      `metrics: LCP=${summary.metrics.lcp_ms} ms, TBT=${summary.metrics.tbt_ms} ms, CLS=${summary.metrics.cls}, ` +
        `total transfer=${summary.metrics.total_byte_weight} B, script transfer=${summary.metrics.script_transfer_bytes} B`,
    );
  } else {
    log('no LHR JSON was written; LHCI output above is the record');
  }
  log(`lhci exit=${exitCode}`);
  writeFileSync(runLog, `${logLines.join('\n')}\n`);
  process.exitCode = exitCode;
} catch (error) {
  log(`FAILED: ${error instanceof Error ? error.message : String(error)}`);
  writeFileSync(runLog, `${logLines.join('\n')}\n`);
  process.exitCode = 1;
} finally {
  server.kill();
}
