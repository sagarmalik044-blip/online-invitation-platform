import { errorEnvelopeSchema } from '@inv/contracts';
import { AppError } from '@inv/core';
import { HTTPException } from 'hono/http-exception';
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

  it('maps a Hono HTTPException from the request-body parsers to the registry code, not 500', async () => {
    // What @hono/zod-validator throws on unparseable JSON (`HTTPException(400, { message:
    // 'Malformed JSON in request body' })`) and what @hono/zod-openapi's media-type gate
    // throws for a non-JSON / untyped body (`HTTPException(415)`).
    const malformed = appWithThrowingRoute(
      new HTTPException(400, { message: 'Malformed JSON in request body' }),
    );
    const res400 = await malformed.app.request('/boom', {
      headers: { 'x-request-id': '018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f71' },
    });
    expect(res400.status).toBe(400);
    const body400 = errorEnvelopeSchema.parse(await res400.json());
    expect(body400.error.code).toBe('VALIDATION_FAILED');
    expect(body400.error.requestId).toBe('018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f71');
    // The library's own message is not copied into the envelope; it stays the cause for logs.
    expect(body400.error.message).toBe('The request failed validation.');

    const unsupported = appWithThrowingRoute(
      new HTTPException(415, { message: 'Unsupported Media Type' }),
    );
    const res415 = await unsupported.app.request('/boom');
    expect(res415.status).toBe(415);
    expect(errorEnvelopeSchema.parse(await res415.json()).error.code).toBe(
      'UNSUPPORTED_MEDIA_TYPE',
    );

    const tooLarge = appWithThrowingRoute(new HTTPException(413, { message: 'Payload Too Large' }));
    const res413 = await tooLarge.app.request('/boom');
    expect(res413.status).toBe(413);
    expect(errorEnvelopeSchema.parse(await res413.json()).error.code).toBe('PAYLOAD_TOO_LARGE');

    // An HTTPException with any other status is not guessed at: it stays INTERNAL.
    const other = appWithThrowingRoute(new HTTPException(418, { message: 'teapot' }));
    const res418 = await other.app.request('/boom');
    expect(res418.status).toBe(500);
    expect(errorEnvelopeSchema.parse(await res418.json()).error.code).toBe('INTERNAL');
  });
});
