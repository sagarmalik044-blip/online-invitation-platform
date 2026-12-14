import { authMethodsResponseSchema, errorEnvelopeSchema } from '@inv/contracts';
import { FixedClock, createFlagClient, createFlagProvider } from '@inv/core';
import type { FlagClient, FlagStore, FlagVersionSnapshot } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { parseTrustedOrigins } from '../auth/options.ts';
import { createNullLogger } from '../http/logger.ts';
import type { SettingsReader } from '../runtime/settings.ts';

const clock = new FixedClock(new Date('2026-12-09T00:00:00Z'));

function reader(values: Record<string, boolean>): SettingsReader {
  return {
    async getBooleans(keys) {
      const map = new Map<string, boolean>();
      for (const key of keys) {
        const value = values[key];
        if (value !== undefined) map.set(key, value);
      }
      return map;
    },
    async getJson() {
      return new Map();
    },
  };
}

function facebookFlag(value: boolean): FlagVersionSnapshot {
  return {
    key: 'auth.facebook.enabled',
    type: 'BOOLEAN',
    defaultValue: value,
    isKillSwitch: true,
    version: { id: 'v1', version: 1, status: 'PUBLISHED', rules: {} },
  };
}

function flagsFrom(store: FlagStore): FlagClient {
  return createFlagClient({ provider: createFlagProvider({ store, clock }) });
}

/** What the seeded database produces for the kill switch: declared default OFF (CODE-1, L-15/X-6). */
function seededFlags(): FlagClient {
  return flagsFrom({ loadFlags: async () => [facebookFlag(false)] });
}

/** The admin has turned the kill switch on (provider card landed; setting also on). */
function enabledFlags(): FlagClient {
  return flagsFrom({ loadFlags: async () => [facebookFlag(true)] });
}

/** A store read that fails: evaluation must resolve to the declared safe value (false). */
function failingFlags(): FlagClient {
  return flagsFrom({
    loadFlags: async () => {
      throw new Error('flag store down');
    },
  });
}

function appWith(settings: SettingsReader | null, flags: FlagClient | null = seededFlags()) {
  return createApp({
    clock,
    logger: createNullLogger(),
    settings,
    turnstileSiteKey: '1x00000000000000000000AA',
    flags,
  });
}

describe('GET /v1/auth/methods (ENDPOINT_CATALOGUE_R1 §1)', () => {
  it('returns the customer defaults: email+password and magic link on; Facebook and Google off', async () => {
    const app = appWith(reader({}));
    const res = await app.request('/v1/auth/methods');

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBeTruthy();
    const body = authMethodsResponseSchema.parse(await res.json());
    // CODE-1 (L-15/X-6): no Facebook provider exists yet, so the seeded default offers no
    // Facebook; Google is the off launch toggle (L-15).
    expect(body).toEqual({
      realm: 'customer',
      methods: { emailPassword: true, magicLink: true, facebook: false, google: false },
      turnstileSiteKey: '1x00000000000000000000AA',
    });
  });

  it('lets platform_settings switch a method on (R-1: the server decides)', async () => {
    const app = appWith(
      reader({ 'auth.google_enabled': true, 'auth.facebook_enabled': true }),
      enabledFlags(),
    );
    const res = await app.request('/v1/auth/methods');
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods.google).toBe(true);
    expect(body.methods.facebook).toBe(true);
  });

  it('a setting switched off keeps Facebook off even when the kill switch flag is on', async () => {
    const app = appWith(reader({ 'auth.facebook_enabled': false }), enabledFlags());
    const res = await app.request('/v1/auth/methods');
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods.facebook).toBe(false);
  });

  it('the Facebook kill switch flag gates the Facebook method (P5-10: wired end to end)', async () => {
    const app = appWith(
      reader({ 'auth.facebook_enabled': true }),
      flagsFrom({ loadFlags: async () => [facebookFlag(false)] }),
    );
    const res = await app.request('/v1/auth/methods');

    expect(res.status).toBe(200);
    const body = authMethodsResponseSchema.parse(await res.json());
    // Setting on + kill switch off: only Facebook is turned off.
    expect(body.methods.facebook).toBe(false);
    expect(body.methods.emailPassword).toBe(true);
    expect(body.methods.magicLink).toBe(true);
  });

  it('a failed flag store resolves the kill switch to its declared safe value and the route stays 200', async () => {
    const app = appWith(reader({ 'auth.facebook_enabled': true }), failingFlags());
    const res = await app.request('/v1/auth/methods');

    expect(res.status).toBe(200);
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods.facebook).toBe(false);
    expect(body.methods.emailPassword).toBe(true);
  });

  it('no flag client configured resolves the kill switch to its declared safe value (false)', async () => {
    const app = appWith(reader({ 'auth.facebook_enabled': true }), null);
    const res = await app.request('/v1/auth/methods');

    expect(res.status).toBe(200);
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods.facebook).toBe(false);
    expect(body.methods.emailPassword).toBe(true);
  });

  it('answers the staff realm from the host with social login off (ADR-014)', async () => {
    const app = appWith(reader({ 'auth.google_enabled': true }));
    const res = await app.request('/v1/auth/methods', { headers: { host: 'admin.localhost' } });
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.realm).toBe('staff');
    expect(body.methods).toEqual({
      emailPassword: true,
      magicLink: false,
      facebook: false,
      google: false,
    });
  });

  it('rejects an unknown query parameter with VALIDATION_FAILED and details.fields', async () => {
    const app = appWith(reader({}));
    const res = await app.request('/v1/auth/methods?realm=staff');

    expect(res.status).toBe(400);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(Array.isArray((body.error.details as { fields: unknown[] }).fields)).toBe(true);
    expect(JSON.stringify(body.error.details)).toContain('realm');
  });

  it('503 when no settings store is configured, with no integration detail', async () => {
    const app = appWith(null);
    const res = await app.request('/v1/auth/methods');
    expect(res.status).toBe(503);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(body.error.details).toBeUndefined();
  });

  it('500 INTERNAL when the settings row has the wrong type, with no internals leaked', async () => {
    const app = appWith({
      async getBooleans() {
        throw new TypeError('platform_settings.auth.google_enabled is not a boolean setting');
      },
      async getJson() {
        return new Map();
      },
    });
    const res = await app.request('/v1/auth/methods');
    const text = await res.clone().text();

    expect(res.status).toBe(500);
    const body = errorEnvelopeSchema.parse(JSON.parse(text) as unknown);
    expect(body.error.code).toBe('INTERNAL');
    expect(text).not.toContain('platform_settings');
  });
});

describe('dependency failures on the product route (API_CONVENTIONS §5)', () => {
  it('503 DEPENDENCY_UNAVAILABLE with Retry-After when the database is refusing connections', async () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED',
    });
    const app = createApp({
      clock,
      logger: createNullLogger(),
      settings: {
        async getBooleans() {
          throw refused;
        },
        async getJson() {
          throw refused;
        },
      },
      turnstileSiteKey: '1x00000000000000000000AA',
    });
    const res = await app.request('/v1/auth/methods');

    expect(res.status).toBe(503);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(res.headers.get('retry-after')).toBe('2');
  });
});

describe('Better Auth mount (P5-08a)', () => {
  const uuid = '01900000-0000-7000-8000-0000000009f1';

  function appWithAuth(handler: (request: Request) => Promise<Response>) {
    return createApp({
      clock,
      logger: createNullLogger(),
      settings: reader({}),
      turnstileSiteKey: '1x00000000000000000000AA',
      auth: { handler, getSession: async () => null },
    });
  }

  it('serves /v1/auth/* through the injected handler, after the request-id middleware', async () => {
    let seenUrl: string | undefined;
    const app = appWithAuth(async (request) => {
      seenUrl = request.url;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const res = await app.request('/v1/auth/ok', { headers: { 'X-Request-Id': uuid } });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('x-request-id')).toBe(uuid);
    expect(seenUrl).toContain('/v1/auth/ok');
  });

  it('keeps GET /v1/auth/methods on the contract route when auth is mounted', async () => {
    const app = appWithAuth(
      async () =>
        new Response(JSON.stringify({ ok: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

    const res = await app.request('/v1/auth/methods');
    const body = authMethodsResponseSchema.parse(await res.json());
    expect(body.methods.emailPassword).toBe(true);
  });

  it('a throw inside the auth handler leaves through the Bible §9 envelope, not the library', async () => {
    const app = appWithAuth(async () => {
      throw new Error('auth exploded: secret detail');
    });

    const res = await app.request('/v1/auth/sign-in/email', {
      method: 'POST',
      headers: { 'X-Request-Id': uuid, 'content-type': 'application/json' },
      body: '{}',
    });
    const text = await res.clone().text();
    const body = errorEnvelopeSchema.parse(JSON.parse(text) as unknown);

    expect(res.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL');
    expect(body.error.requestId).toBe(uuid);
    expect(text).not.toContain('auth exploded');
  });

  it('mounts nothing when no auth handler is configured (P5-06 tests keep working)', async () => {
    const app = createApp({
      clock,
      logger: createNullLogger(),
      settings: reader({}),
      turnstileSiteKey: '1x00000000000000000000AA',
    });

    const res = await app.request('/v1/auth/ok');
    expect(res.status).toBe(404);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('parses AUTH_TRUSTED_ORIGINS and fails closed on an empty list', () => {
    expect(parseTrustedOrigins(undefined)).toEqual([]);
    expect(parseTrustedOrigins('')).toEqual([]);
    expect(parseTrustedOrigins(' https://app.example , , https://admin.example ')).toEqual([
      'https://app.example',
      'https://admin.example',
    ]);
  });
});

describe('GET /v1/auth/session (ENDPOINT_CATALOGUE_R1 §1, AUTH-05)', () => {
  it('401 UNAUTHENTICATED when there is no session behind the cookie', async () => {
    const app = createApp({
      clock,
      logger: createNullLogger(),
      settings: reader({}),
      auth: {
        handler: async () => new Response(null, { status: 404 }),
        getSession: async () => null,
      },
    });

    const res = await app.request('/v1/auth/session');

    expect(res.status).toBe(401);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('UNAUTHENTICATED');
  });

  it('200 with the documented shape when the session exists', async () => {
    const app = createApp({
      clock,
      logger: createNullLogger(),
      settings: reader({}),
      auth: {
        handler: async () => new Response(null, { status: 404 }),
        getSession: async () => ({
          user: {
            id: '01900000-0000-7000-8000-000000000101',
            email: 'dev-owner@example.invalid',
            name: 'Dev Owner',
            emailVerified: true,
            tenantId: '01900000-0000-7000-8000-000000000001',
          },
          session: {
            id: '01900000-0000-7000-8000-000000000401',
            expiresAt: new Date('2026-12-17T00:00:00Z'),
          },
        }),
      },
    });

    const res = await app.request('/v1/auth/session', { headers: { host: 'app.localhost' } });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      user: {
        id: '01900000-0000-7000-8000-000000000101',
        email: 'dev-owner@example.invalid',
        name: 'Dev Owner',
        emailVerified: true,
      },
      realm: 'customer',
      roles: [],
      mfa: false,
    });
  });

  it('the staff host refuses a customer session with 403 FORBIDDEN (wrong realm, P5-09)', async () => {
    const app = createApp({
      clock,
      logger: createNullLogger(),
      settings: reader({}),
      auth: {
        handler: async () => new Response(null, { status: 404 }),
        getSession: async () => ({
          user: {
            id: 'u1',
            email: 'staff@example.invalid',
            name: 'Staff',
            emailVerified: false,
            tenantId: '01900000-0000-7000-8000-000000000001',
          },
          session: { id: 's1', expiresAt: new Date('2026-12-17T00:00:00Z') },
        }),
      },
    });

    const res = await app.request('/v1/auth/session', { headers: { host: 'admin.localhost' } });
    const body = errorEnvelopeSchema.parse(await res.json());
    // ADR-014 §2: the customer realm's session is not a staff-realm credential. The policy
    // guard resolves the actor's realm from the actor (customer) and refuses it on the staff
    // host before the route runs. Staff sessions arrive with the staff-realm card.
    expect(res.status).toBe(403);
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('503 DEPENDENCY_UNAVAILABLE when the app has no auth handler at all', async () => {
    const app = createApp({ clock, logger: createNullLogger(), settings: reader({}) });
    const res = await app.request('/v1/auth/session');

    expect(res.status).toBe(503);
    const body = errorEnvelopeSchema.parse(await res.json());
    expect(body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });
});
