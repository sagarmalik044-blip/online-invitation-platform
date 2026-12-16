import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

/**
 * Guest phone normalisation — FR-GST-06; ADR-011 §2; MODULE_SPECS §11 guests ("Config: default
 * country `IN`"); ENDPOINT_CATALOGUE_R1 §7 line 126 ("Phone normalised to E.164").
 *
 * `libphonenumber-js` (pinned 1.13.18, the same package `@inv/core`'s import-extract module
 * uses) does the parsing — **never a model** (ADR-011 §2). National formats are read with the
 * default region `IN` (`"98765 43210"`, `"09876543210"`, `"+91-9876543210"` → one E.164
 * number); an explicit international prefix (`+44 …`, `0091 …`) is honoured as typed.
 * Returns null when the input does not parse or is not a valid number; the callers turn that
 * into `400 VALIDATION_FAILED` on field `phone`.
 *
 * The default region is the documented config value of MODULE_SPECS §11; the platform
 * settings table has no `guests.default_country` row in the seeded registry yet (DATA_MODEL
 * §11 lists none), so the value lives here as one exported constant rather than being invented
 * as a setting key.
 */

export const DEFAULT_PHONE_REGION: CountryCode = 'IN';

export function normalisePhoneToE164(
  raw: string,
  defaultRegion: CountryCode = DEFAULT_PHONE_REGION,
): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  try {
    const parsed = parsePhoneNumberFromString(trimmed, defaultRegion);
    if (parsed === undefined || !parsed.isValid()) return null;
    return parsed.number; // E.164, e.g. +919…
  } catch {
    return null;
  }
}
