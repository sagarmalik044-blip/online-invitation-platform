import { serve } from '@hono/node-server';
import { createHarnessApp } from './app.ts';

// Test-harness server for Playwright, Lighthouse CI and k6. Runs the P5-03 skeleton app
// plus the in-memory journey fixture routes (see app.ts). Never deployed.
const port = Number(process.env['PORT'] ?? 4310);

serve({ fetch: createHarnessApp().fetch, port, hostname: '127.0.0.1' }, (info) => {
  console.log(`harness app listening on http://127.0.0.1:${info.port}`);
});
