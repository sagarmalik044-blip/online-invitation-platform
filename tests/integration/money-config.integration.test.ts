import { CURRENCY_SETTINGS, SETTING_REGISTRY } from '@inv/contracts';
import { AppError, moneyFromJson } from '@inv/core';
import { createDbClient, type DbClient } from '@inv/db';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readCurrencyAllowList } from '../../apps/api/src/runtime/currency.ts';
import { createSettingsReader } from '../../apps/api/src/runtime/settings.ts';

/**
 * CODE-1 / G-02 — the supported-currency allow-list is configuration on the real stack.
 *
 * PostgreSQL 17.12 `ih_p505` (migrations 001–005 + the seed): the `money.supported_currencies`
 * row in `platform_settings` (`value_type = JSON`, seeded from the config registry default)
 * is read as `app_api` through the same `createSettingsReader` → `readCurrencyAllowList`
 * wiring a route uses; `moneyFromJson` accepts and rejects codes from that value only; an
 * admin change of the row changes the verdict with no code change (restored in `finally`).
 *
 * Synthetic data only; no business row is created or removed.
 */

const ADMIN_DATABASE_URL =
  process.env['ADMIN_DATABASE_URL'] ?? 'postgresql://app_dev@127.0.0.1:5432/ih_p505';
const APP_DATABASE_URL =
  process.env['APP_DATABASE_URL'] ?? 'postgresql://app_api@127.0.0.1:5432/ih_p505';
const CURRENCY_KEY = CURRENCY_SETTINGS.supported.key;

let admin: Pool;
let db: DbClient;

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 2 });
  db = createDbClient(APP_DATABASE_URL, { max: 2 });
});

afterAll(async () => {
  await db?.close();
  await admin?.end();
});

describe('CODE-1 / G-02 — currency allow-list from platform_settings on real PostgreSQL', () => {
  it('registers the setting and reads the seeded row as app_api', async () => {
    const definition = SETTING_REGISTRY.find((entry) => entry.key === CURRENCY_KEY);
    expect(definition).toBeDefined();
    expect(definition?.valueType).toBe('JSON');
    expect(definition?.defaultValue).toEqual(CURRENCY_SETTINGS.supported.defaultValue);

    const { rows } = await db.query<{
      key: string;
      value_type: string;
      value: unknown;
      default_value: unknown;
    }>('select key, value_type, value, default_value from platform_settings where key = $1', [
      CURRENCY_KEY,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.value_type).toBe('JSON');
    expect(rows[0]?.value).toEqual(CURRENCY_SETTINGS.supported.defaultValue);
    expect(rows[0]?.default_value).toEqual(CURRENCY_SETTINGS.supported.defaultValue);

    const allowList = await readCurrencyAllowList(createSettingsReader(db));
    expect(allowList.codes).toEqual(CURRENCY_SETTINGS.supported.defaultValue);
    expect(moneyFromJson({ amountMinor: '199900', currency: 'INR' }, allowList)).toEqual({
      amountMinor: 199_900n,
      currency: 'INR',
    });
    expect(() => moneyFromJson({ amountMinor: '100', currency: 'USD' }, allowList)).toThrow(
      AppError,
    );
  });

  it('an admin change of the setting changes the allow-list with no code change', async () => {
    await admin.query(
      `update platform_settings set value = '["INR","USD"]'::jsonb where key = $1`,
      [CURRENCY_KEY],
    );
    try {
      const allowList = await readCurrencyAllowList(createSettingsReader(db));
      expect(allowList.codes).toEqual(['INR', 'USD']);
      expect(moneyFromJson({ amountMinor: '100', currency: 'USD' }, allowList)).toEqual({
        amountMinor: 100n,
        currency: 'USD',
      });
    } finally {
      await admin.query(`update platform_settings set value = '["INR"]'::jsonb where key = $1`, [
        CURRENCY_KEY,
      ]);
    }
    const restored = await readCurrencyAllowList(createSettingsReader(db));
    expect(restored.codes).toEqual(['INR']);
  });
});
