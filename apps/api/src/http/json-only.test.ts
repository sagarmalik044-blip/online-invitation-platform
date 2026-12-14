import { FixedClock } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { createNullLogger } from './logger.ts';

/**
 * ADR-014 Amendment 4 names "JSON-only request bodies" as one of the controls `apps/api`
 * keeps. A form-encoded body can be posted cross-site without a CORS preflight, so it must
 * not reach the auth library at all.
 */

const clock = new FixedClock(new Date('2026-12-10T00:00:00Z'));

function app() {
  return createApp({
    clock,
    logger: createNullLogger(),
    auth: {
      handler: async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      getSession: async () => null,
    },
  });
}

describe('JSON-only auth bodies (ADR-014 A4)', () => {
  it('rejects a form-encoded unsafe auth request with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const res = await app().request('/v1/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'email=a%40b.example&password=0123456789',
    });

    expect(res.status).toBe(415);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('rejects text/plain too (the classic preflight-less CSRF body)', async () => {
    const res = await app().request('/v1/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: '{"email":"a@b.example"}',
    });

    expect(res.status).toBe(415);
  });

  it('lets a JSON body through', async () => {
    const res = await app().request('/v1/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"a@b.example","password":"0123456789"}',
    });

    expect(res.status).toBe(200);
  });

  it('lets an empty unsafe request through (sign-out carries no body)', async () => {
    const res = await app().request('/v1/auth/sign-out', { method: 'POST' });
    // The stub handler answers 200; the P5-08b shaping turns a successful sign-out into the
    // catalogue's 204 (ENDPOINT_CATALOGUE_R1 §1), so this also proves the shaping path.
    expect(res.status).toBe(204);
  });

  it('does not apply to safe methods (the magic-link verification is a GET)', async () => {
    const res = await app().request('/v1/auth/magic-link/verify?token=abc');
    expect(res.status).toBe(200);
  });
});
