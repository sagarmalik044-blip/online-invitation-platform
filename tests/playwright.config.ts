import { defineConfig, devices } from '@playwright/test';
import { evidenceDir, harnessPort, repoRoot } from './harness/paths.ts';

// One browser run at a time (TEST-PLAN §4.1). Workers stay at 1 and both projects share
// the same harness server so E2E, axe and the visual diff never run concurrently with each
// other or with anything on the prototype's preview port.
const port = harnessPort('e2e');
const channel = process.env['PW_CHANNEL'] ?? 'chrome';

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: `${evidenceDir}/e2e/artifacts`,
  reporter: [
    ['list'],
    ['json', { outputFile: `${evidenceDir}/e2e/report.json` }],
    ['html', { outputFolder: `${evidenceDir}/e2e/html`, open: 'never' }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: 'node tests/harness/serve.ts',
    url: `http://127.0.0.1:${port}/healthz`,
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port) },
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [
    {
      name: 'e2e',
      testDir: './e2e',
      use: { ...devices['Desktop Chrome'], channel },
    },
    {
      name: 'visual',
      testDir: './visual',
      use: {
        ...devices['Desktop Chrome'],
        channel,
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      },
    },
  ],
});
