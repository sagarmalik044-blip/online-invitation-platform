import { ERROR_CODES, ERROR_REGISTRY, errorEnvelopeSchema } from '@inv/contracts';
import { describe, expect, it } from 'vitest';
import {
  AppError,
  andThen,
  appError,
  err,
  isAppError,
  mapErr,
  ok,
  runAsResult,
  toAppError,
  unwrapOrThrow,
} from './result.ts';

const REQUEST_ID = '01hzzzzzzzzzzzzzzzzzzzzzzz';

describe('error registry (packages/contracts/src/errors.ts)', () => {
  it('has one stable code per entry, unique, with a 4xx/5xx status', () => {
    expect(ERROR_CODES.length).toBeGreaterThan(30);
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    for (const code of ERROR_CODES) {
      expect(code).toMatch(/^[A-Z][A-Z0-9_]*$/);
      const definition = ERROR_REGISTRY[code];
      expect(definition.code).toBe(code);
      expect(definition.httpStatus).toBeGreaterThanOrEqual(400);
      expect(definition.httpStatus).toBeLessThanOrEqual(599);
      expect(definition.i18nKey).toBe(`errors.${code}`);
      expect(definition.defaultMessage.length).toBeGreaterThan(0);
    }
  });

  it('carries the statuses API_CONVENTIONS §5 names', () => {
    expect(ERROR_REGISTRY.VALIDATION_FAILED.httpStatus).toBe(400);
    expect(ERROR_REGISTRY.UNAUTHENTICATED.httpStatus).toBe(401);
    expect(ERROR_REGISTRY.FORBIDDEN.httpStatus).toBe(403);
    expect(ERROR_REGISTRY.NOT_FOUND.httpStatus).toBe(404);
    expect(ERROR_REGISTRY.STATE_TRANSITION_INVALID.httpStatus).toBe(409);
    expect(ERROR_REGISTRY.IDEMPOTENCY_KEY_REUSED.httpStatus).toBe(409);
    expect(ERROR_REGISTRY.IDEMPOTENCY_IN_PROGRESS.httpStatus).toBe(409);
    expect(ERROR_REGISTRY.LINK_EXPIRED.httpStatus).toBe(410);
    expect(ERROR_REGISTRY.VERSION_MISMATCH.httpStatus).toBe(412);
    expect(ERROR_REGISTRY.PAYLOAD_TOO_LARGE.httpStatus).toBe(413);
    expect(ERROR_REGISTRY.UNSUPPORTED_MEDIA_TYPE.httpStatus).toBe(415);
    expect(ERROR_REGISTRY.RSVP_DEADLINE_PASSED.httpStatus).toBe(422);
    expect(ERROR_REGISTRY.RATE_LIMITED.httpStatus).toBe(429);
    expect(ERROR_REGISTRY.INTERNAL.httpStatus).toBe(500);
    expect(ERROR_REGISTRY.DEPENDENCY_UNAVAILABLE.httpStatus).toBe(503);
    expect(ERROR_REGISTRY.DEPENDENCY_UNAVAILABLE.alternateHttpStatuses).toEqual([502, 504]);
  });
});

describe('AppError', () => {
  it('reads status, retry flag and message from the registry', () => {
    const error = appError('NOT_FOUND');
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.httpStatus).toBe(404);
    expect(error.retryable).toBe(false);
    expect(error.message).toBe(ERROR_REGISTRY.NOT_FOUND.defaultMessage);
    expect(isAppError(error)).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
  });

  it('marks retryable codes', () => {
    expect(appError('DEPENDENCY_UNAVAILABLE').retryable).toBe(true);
    expect(appError('RATE_LIMITED').retryable).toBe(true);
    expect(appError('IDEMPOTENCY_IN_PROGRESS').retryable).toBe(true);
    expect(appError('VALIDATION_FAILED').retryable).toBe(false);
  });

  it('allows an alternate status only where the registry says so', () => {
    expect(appError('DEPENDENCY_UNAVAILABLE', { httpStatus: 504 }).httpStatus).toBe(504);
    expect(() => appError('NOT_FOUND', { httpStatus: 418 })).toThrow(TypeError);
  });

  it('builds the Bible §9 envelope and validates against the contract', () => {
    const error = appError('RSVP_DEADLINE_PASSED', {
      message: 'RSVP closed on 10 Dec.',
      details: { deadline: '2026-12-10T18:29:59Z' },
    });
    const envelope = error.toEnvelope(REQUEST_ID);

    expect(envelope).toEqual({
      error: {
        code: 'RSVP_DEADLINE_PASSED',
        message: 'RSVP closed on 10 Dec.',
        details: { deadline: '2026-12-10T18:29:59Z' },
        requestId: REQUEST_ID,
      },
    });
    expect(errorEnvelopeSchema.parse(envelope)).toEqual(envelope);
  });

  it('never leaks details, message or cause for INTERNAL', () => {
    const error = appError('INTERNAL', {
      message: 'database password rejected for user app_api',
      details: { stack: 'at ...' },
      cause: new Error('boom'),
    });
    const envelope = error.toEnvelope(REQUEST_ID);

    expect(envelope).toEqual({
      error: { code: 'INTERNAL', message: 'An unexpected error occurred.', requestId: REQUEST_ID },
    });
    expect(JSON.stringify(envelope)).not.toContain('password');
  });

  it('normalises unknown throws to INTERNAL and keeps the cause for logs', () => {
    const original = new Error('connection reset');
    const error = toAppError(original);
    expect(error.code).toBe('INTERNAL');
    expect(error.cause).toBe(original);
    expect(error.message).toBe('connection reset');
    expect(toAppError(error)).toBe(error);
  });
});

describe('Result helpers', () => {
  it('ok / err / andThen / mapErr / unwrapOrThrow / runAsResult', async () => {
    expect(ok(2)).toEqual({ ok: true, value: 2 });
    expect(err('FORBIDDEN')).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });

    const chained = andThen(ok(2), (value) => ok(value * 3));
    expect(chained).toEqual({ ok: true, value: 6 });

    const skipped = andThen(err('NOT_FOUND'), () => ok(1));
    expect(skipped.ok).toBe(false);

    const mapped = mapErr(err('NOT_FOUND'), (error) => error.httpStatus);
    expect(mapped).toEqual({ ok: false, error: 404 });

    expect(unwrapOrThrow(ok('value'))).toBe('value');
    expect(() => unwrapOrThrow(err('CONFLICT'))).toThrow(AppError);

    await expect(runAsResult(async () => 'fine')).resolves.toEqual({ ok: true, value: 'fine' });
    const failed = await runAsResult(async () => {
      throw new Error('down');
    });
    expect(failed).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
  });
});
