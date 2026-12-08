import { parseEnv } from '@inv/config';
import type { HealthResponse } from '@inv/contracts';
import { Hono } from 'hono';

// Parsed once at startup; invalid configuration throws and the process refuses to
// start (DEVELOPMENT_STANDARDS §7). Real routes land with P5-06.
export const env = parseEnv(process.env);

export const app = new Hono();

app.get('/healthz', (c) => {
  const body: HealthResponse = { status: 'ok', commit: env.GIT_COMMIT };
  return c.json(body);
});
