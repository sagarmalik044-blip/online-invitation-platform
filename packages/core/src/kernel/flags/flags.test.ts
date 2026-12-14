import type { FlagKey } from '@inv/contracts';
import { FLAG_REGISTRY, getFlagDefinition, isRegisteredFlagKey } from '@inv/contracts';
import { describe, expect, it } from 'vitest';
import { FixedClock } from '../clock.ts';
import {
  DEFAULT_FLAG_CACHE_TTL_MS,
  createFlagClient,
  createFlagProvider,
  evaluateFlagRules,
  rolloutBucket,
  type FlagClient,
  type FlagEvaluationFailure,
  type FlagStore,
  type FlagVersionSnapshot,
  type OpenFeatureProvider,
} from './index.ts';

const T0 = new Date('2026-12-14T00:00:00.000Z');

function flag(
  key: string,
  overrides: Partial<Omit<FlagVersionSnapshot, 'key'>> = {},
): FlagVersionSnapshot {
  return {
    key,
    type: 'BOOLEAN',
    defaultValue: true,
    isKillSwitch: true,
    version: { id: 'v1', version: 1, status: 'PUBLISHED', rules: {} },
    ...overrides,
  };
}

function storeOf(
  flags: readonly FlagVersionSnapshot[] | (() => Promise<readonly FlagVersionSnapshot[]>),
): FlagStore & { readonly loads: number } {
  let loads = 0;
  const store = {
    get loads() {
      return loads;
    },
    async loadFlags(): Promise<readonly FlagVersionSnapshot[]> {
      loads += 1;
      return typeof flags === 'function' ? flags() : flags;
    },
  };
  return store;
}

function clientFor(
  store: FlagStore,
  options: { ttlMs?: number; onError?: (failure: FlagEvaluationFailure) => void } = {},
): FlagClient {
  const clock = new FixedClock(T0);
  const provider = createFlagProvider({
    store,
    clock,
    ...(options.ttlMs === undefined ? {} : { ttlMs: options.ttlMs }),
    ...(options.onError === undefined ? {} : { onError: options.onError }),
  });
  return createFlagClient({ provider });
}

describe('P5-10 flag evaluation semantics (KERNEL.md §11; ADR-012)', () => {
  it('returns the declared default when no tenant override or rollout applies', async () => {
    const store = storeOf([flag('payments.enabled', { defaultValue: true })]);
    const client = clientFor(store);

    expect(await client.bool('payments.enabled', {}, false)).toBe(true);

    const details = await client.provider.resolveBooleanEvaluation('payments.enabled', false, {});
    expect(details).toEqual({
      value: true,
      variant: 'default',
      reason: 'DEFAULT',
      flagMetadata: { flagVersion: 1 },
    });
  });

  it('resolves a tenant override for two tenants with different overrides (both results)', async () => {
    const store = storeOf([
      flag('payments.enabled', {
        defaultValue: true,
        version: {
          id: 'v2',
          version: 2,
          status: 'PUBLISHED',
          rules: { tenants: { 'tenant-a': false, 'tenant-b': true } },
        },
      }),
    ]);
    const client = clientFor(store);

    const tenantA = await client.bool('payments.enabled', { tenantId: 'tenant-a' }, false);
    const tenantB = await client.bool('payments.enabled', { tenantId: 'tenant-b' }, false);
    const tenantC = await client.bool('payments.enabled', { tenantId: 'tenant-c' }, false);

    expect(tenantA).toBe(false);
    expect(tenantB).toBe(true);
    // No override for tenant-c → falls through to the declared default (true).
    expect(tenantC).toBe(true);
  });

  it('tenant override wins over rollout and the declared default (order: override → rollout → default)', async () => {
    const store = storeOf([
      flag('gifts.enabled', {
        defaultValue: true,
        version: {
          id: 'v2',
          version: 2,
          status: 'PUBLISHED',
          rules: { tenants: { 'tenant-a': false }, rollout: { percentage: 100 } },
        },
      }),
    ]);
    const client = clientFor(store);

    expect(await client.bool('gifts.enabled', { tenantId: 'tenant-a' }, false)).toBe(false);
    expect(await client.bool('gifts.enabled', { tenantId: 'tenant-b' }, false)).toBe(true);
  });

  it('rollout buckets deterministically by flagKey + subjectId and splits at the percentage', async () => {
    const store = storeOf([
      flag('ai.enabled', {
        defaultValue: true,
        version: {
          id: 'v2',
          version: 2,
          status: 'PUBLISHED',
          rules: { rollout: { percentage: 50 } },
        },
      }),
    ]);
    const client = clientFor(store);

    let inside = 0;
    for (let i = 0; i < 200; i += 1) {
      const subject = `user-${i}`;
      const expected = rolloutBucket('ai.enabled', subject) < 50;
      const actual = await client.bool('ai.enabled', { targetingKey: subject }, false);
      expect(actual).toBe(expected);
      if (actual) inside += 1;
      // Stable for the same subject.
      expect(await client.bool('ai.enabled', { targetingKey: subject }, false)).toBe(actual);
    }
    expect(inside).toBeGreaterThan(0);
    expect(inside).toBeLessThan(200);

    // 0 % is OFF for everyone, 100 % is ON for everyone; no subject key is outside the rollout.
    const zero = storeOf([
      flag('ai.enabled', {
        version: {
          id: 'v3',
          version: 3,
          status: 'PUBLISHED',
          rules: { rollout: { percentage: 0 } },
        },
      }),
    ]);
    const hundred = storeOf([
      flag('ai.enabled', {
        version: {
          id: 'v4',
          version: 4,
          status: 'PUBLISHED',
          rules: { rollout: { percentage: 100 } },
        },
      }),
    ]);
    expect(await clientFor(zero).bool('ai.enabled', { targetingKey: 'u1' }, false)).toBe(false);
    expect(await clientFor(hundred).bool('ai.enabled', { targetingKey: 'u1' }, false)).toBe(true);
    expect(await clientFor(hundred).bool('ai.enabled', {}, false)).toBe(false);
  });

  it('unknown flag returns the declared safe value, never throws, and reports FLAG_NOT_FOUND', async () => {
    const failures: FlagEvaluationFailure[] = [];
    const client = clientFor(storeOf([]), { onError: (failure) => failures.push(failure) });

    const value = await client.bool('does.not.exist' as FlagKey, {}, false);
    expect(value).toBe(false);
    expect(failures).toEqual([
      {
        flagKey: 'does.not.exist',
        errorCode: 'FLAG_NOT_FOUND',
        errorMessage: 'flag is not declared in feature_flags',
      },
    ]);

    const details = await client.provider.resolveBooleanEvaluation('does.not.exist', false, {});
    expect(details).toEqual({
      value: false,
      reason: 'ERROR',
      errorCode: 'FLAG_NOT_FOUND',
      errorMessage: 'flag is not declared in feature_flags',
    });
  });

  it('store failure returns the declared safe value (false), does not throw, and is observable', async () => {
    const failures: FlagEvaluationFailure[] = [];
    const client = clientFor(
      storeOf(async () => {
        throw new Error('connection terminated unexpectedly');
      }),
      { onError: (failure) => failures.push(failure) },
    );

    // The seed default of payments.enabled is true; the declared safe value is false.
    const value = await client.bool('payments.enabled', {}, false);
    expect(value).toBe(false);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toEqual({
      flagKey: 'payments.enabled',
      errorCode: 'GENERAL',
      errorMessage: 'flag store read failed',
    });

    const details = await client.provider.resolveBooleanEvaluation('payments.enabled', false, {});
    expect(details.reason).toBe('ERROR');
    expect(details.errorCode).toBe('GENERAL');
    expect(details.value).toBe(false);
  });

  it('a store failure after the TTL drops the snapshot and returns the safe value; recovery serves fresh data', async () => {
    let healthy = true;
    const store: FlagStore = {
      async loadFlags() {
        if (!healthy) throw new Error('database down');
        return [flag('payments.enabled', { defaultValue: true })];
      },
    };
    const clock = new FixedClock(T0);
    const provider = createFlagProvider({ store, clock });
    const client = createFlagClient({ provider });

    expect(await client.bool('payments.enabled', {}, false)).toBe(true);

    // Within the TTL the cached snapshot is served — the store is not consulted.
    healthy = false;
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);

    // Past the TTL the read is attempted, fails, and the declared safe value is returned.
    clock.set(new Date(T0.getTime() + DEFAULT_FLAG_CACHE_TTL_MS + 1));
    expect(await client.bool('payments.enabled', {}, false)).toBe(false);

    // Recovery: the next evaluation reads again and returns the declared default.
    healthy = true;
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
  });

  it('a flag with no published version returns the declared safe value, not its default', async () => {
    const store = storeOf([
      flag('payments.enabled', { defaultValue: true, version: null }),
      flag('three_d.enabled', {
        defaultValue: true,
        version: { id: 'v1', version: 1, status: 'SUPERSEDED', rules: {} },
      }),
    ]);
    const client = clientFor(store);

    expect(await client.bool('payments.enabled', {}, false)).toBe(false);
    expect(await client.bool('three_d.enabled', {}, false)).toBe(false);

    const details = await client.provider.resolveBooleanEvaluation('payments.enabled', false, {});
    expect(details).toEqual({
      value: false,
      reason: 'ERROR',
      errorCode: 'GENERAL',
      errorMessage: 'flag has no published version',
    });
  });

  it('unparseable rules and a type mismatch return the declared safe value', async () => {
    const store = storeOf([
      flag('ai.enabled', {
        version: {
          id: 'v2',
          version: 2,
          status: 'PUBLISHED',
          rules: { targeting: 'not-a-recognised-field' },
        },
      }),
      flag('uploads.enabled', { defaultValue: 'not-a-boolean' }),
    ]);
    const client = clientFor(store);

    expect(await client.bool('ai.enabled', {}, false)).toBe(false);
    expect(await client.bool('uploads.enabled', {}, false)).toBe(false);

    const parse = await client.provider.resolveBooleanEvaluation('ai.enabled', false, {});
    expect(parse.errorCode).toBe('PARSE_ERROR');
    const mismatch = await client.provider.resolveBooleanEvaluation('uploads.enabled', false, {});
    expect(mismatch.errorCode).toBe('TYPE_MISMATCH');
  });

  it('variant<T> resolves string/number/object variants and falls back safely on type mismatch', async () => {
    const store = storeOf([
      flag('gifts.enabled', {
        type: 'VARIANT',
        defaultValue: 'control',
        version: {
          id: 'v2',
          version: 2,
          status: 'PUBLISHED',
          rules: { tenants: { 'tenant-a': 'treatment' } },
        },
      }),
      flag('payments.enabled', { type: 'BOOLEAN', defaultValue: true }),
    ]);
    const client = clientFor(store);

    expect(await client.variant('gifts.enabled', { tenantId: 'tenant-a' }, 'control')).toBe(
      'treatment',
    );
    expect(await client.variant('gifts.enabled', { tenantId: 'tenant-b' }, 'control')).toBe(
      'control',
    );
    // TYPE_MISMATCH: a BOOLEAN flag cannot resolve a string variant → declared fallback.
    expect(await client.variant('payments.enabled', {}, 'fallback')).toBe('fallback');
    expect(await client.variant('payments.enabled', {}, false)).toBe(true);
    expect(await client.variant('payments.enabled', {}, 7)).toBe(7);
  });

  it('the in-process cache serves evaluations for the TTL without touching the store; invalidate() re-reads', async () => {
    const store = storeOf([flag('payments.enabled', { defaultValue: true })]);
    const clock = new FixedClock(T0);
    const provider = createFlagProvider({ store, clock });
    const client = createFlagClient({ provider });

    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
    expect(store.loads).toBe(1);

    clock.set(new Date(T0.getTime() + 14_999));
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
    expect(store.loads).toBe(1);

    clock.set(new Date(T0.getTime() + 15_000));
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
    expect(store.loads).toBe(2);

    client.invalidate();
    expect(await client.bool('payments.enabled', {}, false)).toBe(true);
    expect(store.loads).toBe(3);
  });

  it('concurrent evaluations share one in-flight store read', async () => {
    const store = storeOf(async () => {
      await Promise.resolve();
      return [flag('payments.enabled', { defaultValue: true })];
    });
    const client = clientFor(store);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => client.bool('payments.enabled', {}, false)),
    );
    expect(results).toEqual([true, true, true, true, true]);
    expect(store.loads).toBe(1);
  });

  it('a provider that throws still resolves to the declared safe value through the client', async () => {
    const throwing: OpenFeatureProvider = {
      metadata: { name: 'throwing-vendor' },
      async resolveBooleanEvaluation() {
        throw new Error('vendor exploded');
      },
      async resolveStringEvaluation() {
        throw new Error('vendor exploded');
      },
      async resolveNumberEvaluation() {
        throw new Error('vendor exploded');
      },
      async resolveObjectEvaluation() {
        throw new Error('vendor exploded');
      },
    };
    const client = createFlagClient({ provider: throwing });

    expect(await client.bool('payments.enabled', {}, false)).toBe(false);
    expect(await client.variant('payments.enabled', {}, 'safe')).toBe('safe');
  });

  it('evaluateFlagRules rejects unknown rule fields and non-boolean rollout', () => {
    const outcome = evaluateFlagRules({
      flagKey: 'payments.enabled',
      flagType: 'BOOLEAN',
      defaultValue: true,
      rules: { tenants: { 'tenant-a': true }, extra: 1 },
      context: { tenantId: 'tenant-a' },
      expects: 'boolean',
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errorCode).toBe('PARSE_ERROR');

    const rolloutOnVariant = evaluateFlagRules({
      flagKey: 'gifts.enabled',
      flagType: 'VARIANT',
      defaultValue: 'control',
      rules: { rollout: { percentage: 50 } },
      context: { targetingKey: 'u1' },
      expects: 'string',
    });
    expect(rolloutOnVariant.ok).toBe(false);
    if (!rolloutOnVariant.ok) expect(rolloutOnVariant.errorCode).toBe('TYPE_MISMATCH');
  });
});

describe('P5-10 config registry — the flag catalogue', () => {
  it('declares every kill switch with the declared safe value OFF (false) and a seeded default', () => {
    expect(FLAG_REGISTRY.length).toBeGreaterThanOrEqual(6);
    for (const entry of FLAG_REGISTRY) {
      expect(entry.kind).toBe('flag');
      expect(entry.adminScreen.startsWith('/')).toBe(true);
      if (entry.killSwitch) expect(entry.safeValue).toBe(false);
      expect(entry.safeValue).not.toBe(true);
    }
  });

  it('registers the login-method kill switch wired end to end', () => {
    expect(isRegisteredFlagKey('auth.facebook.enabled')).toBe(true);
    expect(isRegisteredFlagKey('not.registered')).toBe(false);
    const entry = getFlagDefinition('auth.facebook.enabled');
    // CODE-1 (L-15/X-6): no Facebook provider exists yet, so the declared default is OFF.
    expect(entry?.defaultValue).toBe(false);
    expect(entry?.safeValue).toBe(false);
    expect(entry?.ownerModule).toBe('auth');
    expect(entry?.killSwitch).toBe(true);
  });
});
