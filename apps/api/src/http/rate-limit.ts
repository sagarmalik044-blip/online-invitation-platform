import { AppError, type Clock } from '@inv/core';
import type { Context, MiddlewareHandler, Next } from 'hono';
import type { Redis } from 'ioredis';
import type { ApiEnv } from './types.ts';

/**
 * The documented rate limits for the auth surface (P5-08b; API_CONVENTIONS §7).
 *
 * §7 assigns each endpoint a **class**, and the class carries the numbers. Nothing here is
 * invented: `auth` is "5 / 15 min per account; 20 / 15 min per IP" and `signup` is "5 / h per
 * IP", and §7 says `auth`, `otp`, `signup` and `money` **fail closed** when the store is
 * unavailable. The catalogue puts sign-up, sign-in, magic-link, password reset and the
 * magic-link verification in those two classes.
 *
 * The window is a Valkey sorted set per key (four commands in one MULTI): old entries are
 * dropped, the hit is added, and the set's cardinality is the count. A fixed-window counter
 * would let a caller burst 2× across a boundary; this does not.
 */

export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  /** Seconds until the oldest hit in the window expires (what `Retry-After` reports). */
  readonly resetSeconds: number;
}

export interface RateLimitStore {
  /**
   * Records one hit for `key` and returns how many hits the key holds inside the window,
   * including this one.
   */
  hit(key: string, windowSeconds: number, member: string, nowMs: number): Promise<number>;
}

/** A Valkey-backed sliding window. Any failure is thrown and the caller fails closed. */
export function createValkeyRateLimitStore(redis: Redis): RateLimitStore {
  return {
    async hit(key, windowSeconds, member, nowMs) {
      const windowMs = windowSeconds * 1_000;
      const transaction = redis.multi();
      transaction.zremrangebyscore(key, 0, nowMs - windowMs);
      transaction.zadd(key, nowMs, member);
      transaction.pexpire(key, windowMs);
      transaction.zcard(key);

      const replies = await transaction.exec();
      if (replies === null) throw new TypeError('the rate-limit transaction was aborted');
      const counted = replies[3];
      if (counted === undefined) throw new TypeError('the rate-limit transaction lost a reply');
      const [error, value] = counted;
      if (error !== null) throw error;
      return Number(value);
    },
  };
}

export interface RateLimitSubject {
  readonly key: string;
  readonly windowSeconds: number;
  readonly max: number;
  /** The class the number comes from, for the response and for the log line. */
  readonly limitClass: string;
}

const AUTH_CLASS = { windowSeconds: 15 * 60, max: 20 } as const;
const AUTH_ACCOUNT_CLASS = { windowSeconds: 15 * 60, max: 5 } as const;
const SIGNUP_CLASS = { windowSeconds: 60 * 60, max: 5 } as const;

/** Endpoints whose body carries the account being attacked (API_CONVENTIONS §7 `auth`). */
const ACCOUNT_BEARING_PATHS = new Set([
  '/auth/sign-in/email',
  '/auth/sign-in/magic-link',
  '/auth/password/forgot',
  '/auth/password/reset',
]);

/**
 * The rules for one request, or an empty list when the path is not rate-limited here.
 *
 * `path` is the path under `/v1` (`/auth/...`). Only the classes §7 assigns are listed; the
 * signed-in routes (`sign-out`, `session`) are `user-write` and need an actor the auth layer
 * has not resolved yet — their limit arrives with the session-aware middleware (P5-09).
 */
export function rulesFor(input: {
  readonly method: string;
  readonly path: string;
  readonly ip: string;
  readonly email?: string;
}): RateLimitSubject[] {
  const { method, path, ip, email } = input;
  const rules: RateLimitSubject[] = [];

  if (method === 'POST' && path === '/auth/sign-up/email') {
    rules.push({
      key: `rl:signup:ip:${ip}`,
      ...SIGNUP_CLASS,
      limitClass: 'signup',
    });
    return rules;
  }

  const isAuthPost =
    method === 'POST' &&
    (path === '/auth/sign-in/email' ||
      path === '/auth/sign-in/magic-link' ||
      path === '/auth/password/forgot' ||
      path === '/auth/password/reset');
  const isMagicLinkVerify = method === 'GET' && path === '/auth/magic-link/verify';

  if (isAuthPost || isMagicLinkVerify) {
    rules.push({
      key: `rl:auth:ip:${ip}`,
      ...AUTH_CLASS,
      limitClass: 'auth',
    });
  }
  if (isAuthPost && email !== undefined && email.length > 0) {
    rules.push({
      key: `rl:auth:account:${email.toLowerCase()}`,
      ...AUTH_ACCOUNT_CLASS,
      limitClass: 'auth',
    });
  }
  return rules;
}

export interface AuthRateLimitOptions {
  readonly store: RateLimitStore;
  readonly clock: Clock;
}

export interface AuthRateLimit {
  middleware: MiddlewareHandler<ApiEnv>;
  /** Exposed for a unit test: evaluates the rules without a Hono request. */
  evaluate(rules: readonly RateLimitSubject[], member: string): Promise<RateLimitDecision | null>;
}

function clientIp(c: Context<ApiEnv>): string {
  // API_CONVENTIONS §7 / SC-108: the client IP comes only from the CDN header. The origin is
  // reachable only through the Tunnel (SC-90), and locally the socket is loopback, so a
  // missing header is the local case, not an anonymous internet caller.
  return c.req.header('cf-connecting-ip') ?? 'loopback';
}

function isUnsafe(method: string): boolean {
  return method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
}

/**
 * The auth rate-limit middleware (P5-08b).
 *
 * Order in the app: it runs after the request id is resolved (it uses that id as the unique
 * member of the sorted set) and before the auth handler.
 */
export function createAuthRateLimit(options: AuthRateLimitOptions): AuthRateLimit {
  const { store, clock } = options;

  async function evaluate(
    rules: readonly RateLimitSubject[],
    member: string,
  ): Promise<RateLimitDecision | null> {
    const nowMs = clock.now().getTime();
    let worst: RateLimitDecision | null = null;

    for (const rule of rules) {
      let count: number;
      try {
        count = await store.hit(rule.key, rule.windowSeconds, member, nowMs);
      } catch (error) {
        // §7: `auth` and `signup` fail closed. A limiter that cannot count must not let a
        // credential attack through, and it must not look like a wrong password either.
        throw new AppError('DEPENDENCY_UNAVAILABLE', { retryAfterSeconds: 2, cause: error });
      }
      const decision: RateLimitDecision = {
        allowed: count <= rule.max,
        limit: rule.max,
        remaining: Math.max(0, rule.max - count),
        resetSeconds: rule.windowSeconds,
      };
      if (
        worst === null ||
        decision.remaining / decision.limit < worst.remaining / worst.limit ||
        (!decision.allowed && worst.allowed)
      ) {
        worst = decision;
      }
    }

    return worst;
  }

  const middleware: MiddlewareHandler<ApiEnv> = async (c: Context<ApiEnv>, next: Next) => {
    const method = c.req.method;
    const path = c.req.path.replace(/^\/v1/, '');

    let email: string | undefined;
    if (isUnsafe(method) && ACCOUNT_BEARING_PATHS.has(path)) {
      // The body is read from a clone: the original stream stays untouched for the library.
      // A body that is not JSON is the library's 4xx to report, not the limiter's.
      try {
        const parsed: unknown = await c.req.raw.clone().json();
        if (typeof parsed === 'object' && parsed !== null && 'email' in parsed) {
          const value = (parsed as { email?: unknown }).email;
          if (typeof value === 'string') email = value;
        }
      } catch {
        email = undefined;
      }
    }

    const rules = rulesFor({
      method,
      path,
      ip: clientIp(c),
      ...(email === undefined ? {} : { email }),
    });
    if (rules.length === 0) {
      await next();
      return;
    }

    const decision = await evaluate(rules, `req:${c.get('requestId')}`);
    if (decision === null) {
      await next();
      return;
    }

    const limitHeaders = {
      'RateLimit-Limit': String(decision.limit),
      'RateLimit-Remaining': String(decision.remaining),
      'RateLimit-Reset': String(decision.resetSeconds),
    } as const;
    for (const [name, value] of Object.entries(limitHeaders)) {
      c.header(name, value);
    }

    if (!decision.allowed) {
      throw new AppError('RATE_LIMITED', { retryAfterSeconds: decision.resetSeconds });
    }

    await next();

    // The auth wildcard returns the library's own `Response`, which bypasses the headers
    // `c.header()` set before `next()`. Re-apply them on the final response object so the
    // caller sees the documented RateLimit-* headers on allowed requests too.
    for (const [name, value] of Object.entries(limitHeaders)) {
      c.res.headers.set(name, value);
    }
  };

  return { middleware, evaluate };
}
