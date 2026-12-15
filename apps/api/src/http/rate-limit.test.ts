import { FixedClock } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { createNullLogger } from './logger.ts';
import {
  createAuthRateLimit,
  rulesFor,
  type RateLimitStore,
  type RateLimitSubject,
} from './rate-limit.ts';

/**
 * API_CONVENTIONS §7, measured. The numbers in these tests come from the table in the doc:
 * `auth` = 5 / 15 min per account and 20 / 15 min per IP; `signup` = 5 / h per IP.
 */

const clock = new FixedClock(new Date('2026-12-10T00:00:00Z'));

function fakeStore(): RateLimitStore & { readonly hits: Map<string, number> } {
  const hits = new Map<string, number>();
  return {
    hits,
    async hit(key) {
      const next = (hits.get(key) ?? 0) + 1;
      hits.set(key, next);
      return next;
    },
  };
}

function appWithLimiter(store: RateLimitStore, authStatus = 200) {
  return createApp({
    clock,
    logger: createNullLogger(),
    auth: {
      handler: async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: authStatus,
          headers: { 'content-type': 'application/json' },
        }),
      getSession: async () => null,
    },
    authRateLimit: createAuthRateLimit({ store, clock }),
  });
}

function signIn(app: ReturnType<typeof createApp>, email: string, ip = '203.0.113.10') {
  return app.request('/v1/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify({ email, password: 'x'.repeat(10) }),
  });
}

describe('rulesFor (API_CONVENTIONS §7 class table)', () => {
  it('sign-up is the signup class: 5 / h per IP', () => {
    const rules = rulesFor({ method: 'POST', path: '/auth/sign-up/email', ip: '198.51.100.7' });
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ limitClass: 'signup', max: 5, windowSeconds: 3_600 });
    expect(rules[0]?.key).toContain('198.51.100.7');
  });

  it('sign-in is the auth class: 20 / 15 min per IP and 5 / 15 min per account', () => {
    const rules = rulesFor({
      method: 'POST',
      path: '/auth/sign-in/email',
      ip: '198.51.100.7',
      email: 'Host@Example.com',
    });
    expect(rules.map((rule) => [rule.limitClass, rule.max, rule.windowSeconds])).toEqual([
      ['auth', 20, 900],
      ['auth', 5, 900],
    ]);
    // The account key is normalised, so changing the case does not reset an attacker's count.
    expect(rules[1]?.key).toContain('host@example.com');
  });

  it('the magic-link request and its verification are both the auth class', () => {
    expect(
      rulesFor({
        method: 'POST',
        path: '/auth/sign-in/magic-link',
        ip: '198.51.100.7',
        email: 'a@example.com',
      }),
    ).toHaveLength(2);
    expect(
      rulesFor({ method: 'GET', path: '/auth/magic-link/verify', ip: '198.51.100.7' }),
    ).toEqual([
      {
        key: 'rl:auth:ip:198.51.100.7',
        windowSeconds: 900,
        max: 20,
        limitClass: 'auth',
      },
    ]);
  });

  it('leaves routes without a documented class alone', () => {
    expect(rulesFor({ method: 'GET', path: '/auth/session', ip: '1.2.3.4' })).toEqual([]);
    expect(rulesFor({ method: 'POST', path: '/auth/sign-out', ip: '1.2.3.4' })).toEqual([]);
    expect(rulesFor({ method: 'GET', path: '/auth/methods', ip: '1.2.3.4' })).toEqual([]);
  });
});

describe('the auth rate-limit middleware', () => {
  it('allows the documented count and rejects the next one with 429 + Retry-After', async () => {
    const store = fakeStore();
    const app = appWithLimiter(store);
    const email = 'rate-test@example.invalid';

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await signIn(app, email);
      expect(res.status, `attempt ${attempt}`).toBe(200);
      expect(res.headers.get('ratelimit-limit')).toBe('5');
      expect(res.headers.get('ratelimit-remaining')).toBe(String(5 - attempt));
    }

    const blocked = await signIn(app, email);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('900');
    const body = (await blocked.json()) as { error: { code: string } };
    expect(body.error.code).toBe('RATE_LIMITED');
  });

  it('counts the IP limit separately from the account limit (20 / 15 min)', async () => {
    const store = fakeStore();
    const app = appWithLimiter(store);

    // A different account for every attempt: the account rule never fires, the IP rule does.
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const res = await signIn(app, `ip-limit-${attempt}@example.invalid`);
      expect(res.status, `attempt ${attempt}`).toBe(200);
    }
    const blocked = await signIn(app, 'ip-limit-21@example.invalid');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('ratelimit-limit')).toBe('20');
  });

  it('sign-up uses the signup class: the sixth sign-up in the hour is 429', async () => {
    const store = fakeStore();
    const app = appWithLimiter(store, 202);
    const post = () =>
      app.request('/v1/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.99' },
        body: JSON.stringify({
          email: 'signup@example.invalid',
          password: 'x'.repeat(10),
          name: 'Sign Up',
        }),
      });

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      expect((await post()).status, `attempt ${attempt}`).toBe(202);
    }
    const blocked = await post();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('3600');
  });

  it('fails closed when the store is unavailable (API_CONVENTIONS §7)', async () => {
    const failing: RateLimitStore = {
      async hit() {
        throw new Error('valkey is down');
      },
    };
    const app = appWithLimiter(failing);
    const res = await signIn(app, 'fail-closed@example.invalid');

    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('2');
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });

  it('does not count when the path has no documented class', async () => {
    const store = fakeStore();
    const app = appWithLimiter(store);
    const res = await app.request('/v1/auth/session');
    expect(res.status).toBe(401);
    expect(store.hits.size).toBe(0);
  });
});

describe('the limit decisions are the doc\u2019s numbers, not the test\u2019s', () => {
  it('exposes evaluate() with the same rule objects the middleware uses', async () => {
    const store = fakeStore();
    const limiter = createAuthRateLimit({ store, clock });
    const rules: RateLimitSubject[] = rulesFor({
      method: 'POST',
      path: '/auth/sign-in/email',
      ip: '192.0.2.1',
      email: 'eval@example.invalid',
    });
    const decision = await limiter.evaluate(rules, 'req:test-1');
    expect(decision).not.toBeNull();
    expect(decision?.allowed).toBe(true);
    expect(decision?.remaining).toBe(4);
  });
});
