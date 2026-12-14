import { errorEnvelopeSchema } from '@inv/contracts';
import { AppError } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { Logger } from './logger.ts';

function collectingLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  const push = (level: string) => (message: string, fields?: Record<string, unknown>) => {
    lines.push(JSON.stringify({ level, message, ...fields }));
  };
  return { lines, info: push('info'), warn: push('warn'), error: push('error') };
}

function appWithThrowingRoute(error: unknown) {
  const logger = collectingLogger();
  const app = createApp({ logger, newRequestId: () => 'generated-request-id' });
  app.get('/boom', () => {
    throw error;
  });
  return { app, logger };
}

describe('the one error body (Bible §9)', () => {
  it('maps an AppError to its registry status, code and the request id', async () => {
    const { app } = appWithThrowingRoute(new AppError('FORBIDDEN', { message: 'You may not.' }));
    const res = await app.request('/boom', {
      headers: { 'x-request-id': '018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f70' },
    });

    expect(res.status).toBe(403);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'You may not.',
        requestId: '018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f70',
      },
    });
    expect(res.headers.get('x-request-id')).toBe('018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f70');
  });

  it('turns an unexpected exception into INTERNAL without leaking it', async () => {
    const secret = 'password=hunter2 at /srv/app/secret.ts:42';
    const { app, logger } = appWithThrowingRoute(new RangeError(secret));
    const res = await app.request('/boom');

    expect(res.status).toBe(500);
    const text = await res.clone().text();
    const body = errorEnvelopeSchema.parse(JSON.parse(text) as unknown);

    expect(body.error.code).toBe('INTERNAL');
    expect(body.error.message).toBe('An unexpected error occurred.');
    expect(body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
    for (const leak of ['hunter2', 'secret.ts', 'RangeError', 'stack']) {
      expect(text).not.toContain(leak);
    }
    // The server-side log keeps the cause; the response never does.
    expect(logger.lines.join('\n')).toContain('hunter2');
  });

  it('answers an unknown route with the 404 envelope', async () => {
    const { app } = appWithThrowingRoute(new Error('unused'));
    const res = await app.request('/v1/does-not-exist');

    expect(res.status).toBe(404);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('NOT_FOUND');
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });

  it('adds Retry-After for a retryable error', async () => {
    const { app } = appWithThrowingRoute(
      new AppError('DEPENDENCY_UNAVAILABLE', { retryAfterSeconds: 3 }),
    );
    const res = await app.request('/boom');
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('3');
  });
});
