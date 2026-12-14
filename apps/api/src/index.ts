import { parseEnv } from '@inv/config';
import { SystemClock } from '@inv/core';
import { createApp, TURNSTILE_TEST_SITE_KEY } from './app.ts';

/**
 * `@inv/api` entry module. `serve.ts` is the process; this module is the app a test or the
 * harness imports. No connection is opened here: without injected dependencies the readiness
 * endpoints report every dependency down, which is the correct answer for a process that has
 * no database URL.
 */
export const env = parseEnv(process.env);

export { createApp } from './app.ts';
export type { CreateAppOptions } from './app.ts';

export const app = createApp({
  clock: new SystemClock(),
  commit: env.GIT_COMMIT,
  turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? TURNSTILE_TEST_SITE_KEY,
  readyTimeoutMs: env.READY_TIMEOUT_MS,
});
