import { CURRENCY_SETTINGS } from '@inv/contracts';
import { createCurrencyAllowList, type CurrencyAllowList } from '@inv/core';
import type { SettingsReader } from './settings.ts';

/**
 * The supported-currency allow-list read from `platform_settings` (CODE-1 / audit row G-02;
 * PRD A-01; owner rule R-1).
 *
 * The setting key and its declared default come from the config registry
 * (`CURRENCY_SETTINGS.supported`); the stored value is a JSON array of ISO-4217 alpha-3
 * codes, seeded by `packages/db/scripts/seed.mjs`. A missing row falls back to the registry
 * default; a row whose value is not a list of strings, or a list the kernel rejects, is
 * corrupt configuration and fails loudly (TypeError → 500 INTERNAL at a route), never
 * silently narrowed to a smaller allow-list.
 */
export async function readCurrencyAllowList(settings: SettingsReader): Promise<CurrencyAllowList> {
  const key = CURRENCY_SETTINGS.supported.key;
  const values = await settings.getJson([key]);
  const raw = values.has(key) ? values.get(key) : CURRENCY_SETTINGS.supported.defaultValue;
  if (!Array.isArray(raw) || !raw.every((code): code is string => typeof code === 'string')) {
    throw new TypeError(`platform_settings.${key} is not a JSON list of currency codes`);
  }
  return createCurrencyAllowList(raw);
}
