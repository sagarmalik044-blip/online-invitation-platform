import { CURRENCY_SETTINGS } from '@inv/contracts';
import { AppError, moneyFromJson } from '@inv/core';
import { describe, expect, it } from 'vitest';
import { readCurrencyAllowList } from './currency.ts';
import { createSettingsReader, type SettingsReader, type SqlReader } from './settings.ts';

function settingsWith(values: Record<string, unknown>): SettingsReader {
  return {
    async getBooleans() {
      return new Map();
    },
    async getJson(keys) {
      const map = new Map<string, unknown>();
      for (const key of keys) {
        if (key in values) map.set(key, values[key]);
      }
      return map;
    },
  };
}

describe('readCurrencyAllowList (CODE-1 / G-02)', () => {
  const key = CURRENCY_SETTINGS.supported.key;

  it('falls back to the registry default when the row is absent', async () => {
    const allowList = await readCurrencyAllowList(settingsWith({}));
    expect(allowList.codes).toEqual(CURRENCY_SETTINGS.supported.defaultValue);
    expect(moneyFromJson({ amountMinor: '199900', currency: 'INR' }, allowList)).toEqual({
      amountMinor: 199900n,
      currency: 'INR',
    });
  });

  it('accepts a currency the admin configured without any code change', async () => {
    const allowList = await readCurrencyAllowList(settingsWith({ [key]: ['INR', 'USD'] }));
    expect(allowList.codes).toEqual(['INR', 'USD']);
    expect(moneyFromJson({ amountMinor: '100', currency: 'USD' }, allowList)).toEqual({
      amountMinor: 100n,
      currency: 'USD',
    });
  });

  it('rejects a currency that is not in the configured list with VALIDATION_FAILED', async () => {
    const allowList = await readCurrencyAllowList(settingsWith({ [key]: ['INR'] }));
    try {
      moneyFromJson({ amountMinor: '100', currency: 'USD' }, allowList);
      expect.unreachable('USD is not configured');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('VALIDATION_FAILED');
      expect((error as AppError).details).toEqual({ currency: 'USD', supported: ['INR'] });
    }
  });

  it('fails loudly on a corrupt stored value instead of narrowing the allow-list', async () => {
    for (const bad of [true, 'INR', ['inr'], [], [1], null]) {
      await expect(readCurrencyAllowList(settingsWith({ [key]: bad }))).rejects.toThrow(TypeError);
    }
  });

  it('queries the key through the registered config key, not a literal', async () => {
    const queries: Array<{ text: string; values: unknown[] | undefined }> = [];
    const db: SqlReader = {
      async query<T>(text: string, values?: unknown[]) {
        queries.push({ text, values });
        return {
          rows: [{ key, value: ['INR', 'USD'] }] as unknown as T[],
        };
      },
    };
    const reader = createSettingsReader(db);
    const allowList = await readCurrencyAllowList(reader);

    expect(queries).toHaveLength(1);
    expect(queries[0]?.text).toContain('from platform_settings');
    expect(queries[0]?.values).toEqual([[key]]);
    expect(allowList.codes).toEqual(['INR', 'USD']);
  });

  it('getJson keeps the dependency-error mapping (ECONNREFUSED → DEPENDENCY_UNAVAILABLE)', async () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED',
    });
    const reader = createSettingsReader({
      async query() {
        throw refused;
      },
    });
    await expect(readCurrencyAllowList(reader)).rejects.toMatchObject({
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });
});
