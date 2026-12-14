import { describe, expect, it } from 'vitest';
import { redactPath, resolveRequestId } from './request-id.ts';

const UUID = '018f5b3c-9c1b-7a3e-8c1a-2b3c4d5e6f70';
const ULID = '01J2ZK3M4N5P6Q7R8S9T0V1W2X';

describe('X-Request-Id (API_CONVENTIONS §3)', () => {
  it('honours a valid UUID', () => {
    expect(resolveRequestId(UUID)).toEqual({ requestId: UUID, source: 'header' });
  });

  it('honours a valid ULID', () => {
    expect(resolveRequestId(ULID)).toEqual({ requestId: ULID, source: 'header' });
  });

  it('generates a UUIDv7 when the header is absent, empty or invalid', () => {
    for (const value of [
      undefined,
      '',
      '   ',
      'not-a-uuid',
      'DROP TABLE guests',
      `${UUID}-extra`,
    ]) {
      const resolved = resolveRequestId(value);
      expect(resolved.source).toBe('generated');
      expect(resolved.requestId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });

  it('never returns the same generated id twice', () => {
    const ids = new Set(Array.from({ length: 200 }, () => resolveRequestId(undefined).requestId));
    expect(ids.size).toBe(200);
  });
});

describe('log paths never carry a token (Bible §21, ADR-002)', () => {
  it('redacts a 22-char base62 link token', () => {
    expect(redactPath('/i/7fK2mQ9xT4bL1nR8sV3pZa')).toBe('/i/:id');
  });

  it('redacts UUIDs and ULIDs', () => {
    expect(redactPath(`/v1/events/${UUID}/guests`)).toBe('/v1/events/:id/guests');
    expect(redactPath(`/v1/links/${ULID}`)).toBe('/v1/links/:id');
  });

  it('leaves ordinary routes alone', () => {
    expect(redactPath('/v1/auth/methods')).toBe('/v1/auth/methods');
    expect(redactPath('/health/ready')).toBe('/health/ready');
  });
});
