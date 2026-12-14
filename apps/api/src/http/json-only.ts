import { AppError } from '@inv/core';
import type { MiddlewareHandler } from 'hono';
import type { ApiEnv } from './types.ts';

/**
 * JSON-only request bodies on the auth surface (P5-08b; ADR-014 Amendment 4).
 *
 * The ruling names "JSON-only request bodies" as one of the three controls `apps/api` keeps
 * (with the Origin allow-list and the `__Host-` cookie). The reason is concrete: a
 * `text/plain` or form-encoded body can be sent cross-site without a CORS preflight, so
 * accepting one would hand an attacker a CSRF channel the Origin check alone does not close
 * for every client. The auth library parses JSON only; this middleware makes the rule
 * explicit and gives the caller the documented 415 instead of an opaque parse error.
 *
 * An empty body is allowed: `POST /v1/auth/sign-out` carries nothing.
 */
export function jsonOnlyAuthBodies(): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const method = c.req.method;
    const unsafe = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

    if (!unsafe) {
      await next();
      return;
    }

    const declaresBody =
      c.req.raw.body !== null ||
      c.req.header('content-length') !== undefined ||
      c.req.header('transfer-encoding') !== undefined;
    if (!declaresBody) {
      await next();
      return;
    }

    const contentType = (c.req.header('content-type') ?? '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE');
    }

    await next();
  };
}
