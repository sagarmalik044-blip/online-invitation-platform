import type { SqlQueryable } from '@inv/core';

/**
 * The trust-safety module's link check — the allow-list half of `checkLink` that MODULE_SPECS
 * §14 names (P6-04; MODULE_SPECS §10 customization: "External links in invitation text must
 * be on the admin allow-list and pass `trustSafety.checkLink` at save and at publish";
 * FR-CUST-11: "Admin-managed allow-list (e.g. map providers); any other URL … the host is
 * told why").
 *
 * **The allow-list is configuration data (R-1).** It is the `trust_safety.external_link_allowlist`
 * platform setting (DATA_MODEL §11: "maps and other approved domains"), a JSON array of
 * domain names. The seed ships no value because DATA_MODEL gives no concrete default list —
 * a missing row means **deny every external link** (fail closed: an invitation with no
 * external links still saves and publishes). An entry matches the URL's host exactly or as a
 * parent domain (`maps.google.com` allows `maps.google.com` and `x.maps.google.com`). A
 * corrupt value (not an array of strings) throws `TypeError` → 500 INTERNAL, the same rule
 * the events module applies to its setting.
 *
 * **Not built here (stated honestly):** FR-CUST-11's URL-reputation check ("checked against a
 * URL-reputation source at save and periodically; a flagged link is disabled and raises the
 * risk score") needs a reputation provider and the risk module — it arrives with P6-27.
 * Until then the allow-list is the whole check.
 */

export const EXTERNAL_LINK_ALLOWLIST_SETTING_KEY = 'trust_safety.external_link_allowlist';

function normaliseDomain(entry: string): string {
  return entry.trim().toLowerCase().replace(/^\.+/, '').replace(/\.+$/, '');
}

/** Read the allow-list from `platform_settings` in the caller's transaction. Missing → `[]`. */
export async function loadExternalLinkAllowList(tx: SqlQueryable): Promise<readonly string[]> {
  const result = await tx.query<{ value: unknown }>(
    `SELECT value FROM platform_settings WHERE key = $1`,
    [EXTERNAL_LINK_ALLOWLIST_SETTING_KEY],
  );
  const row = result.rows[0];
  if (row === undefined) return [];
  const value = row.value;
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new TypeError(
      `platform_settings.${EXTERNAL_LINK_ALLOWLIST_SETTING_KEY} is not a JSON array of domain strings`,
    );
  }
  return value.map((entry) => normaliseDomain(entry as string)).filter((entry) => entry.length > 0);
}

export interface LinkCheckResult {
  readonly allowed: boolean;
  /** The URL's lower-case hostname, or `null` when the string is not an http(s) URL. */
  readonly host: string | null;
}

/**
 * `checkLink(url)` → `ALLOWED | BLOCKED` (MODULE_SPECS §14 interface). Only `http:` and
 * `https:` URLs are links to check; an unparseable string is blocked (the caller only passes
 * strings that matched the URL pattern). The final verdict also decides ranking, never the
 * other way round: allowed means "on the allow-list".
 */
export function checkLink(url: string, allowList: readonly string[]): LinkCheckResult {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { allowed: false, host: null };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { allowed: false, host: null };
  }
  const host = parsed.hostname.toLowerCase();
  if (host.length === 0) {
    return { allowed: false, host: null };
  }
  const allowed = allowList.some((domain) => host === domain || host.endsWith(`.${domain}`));
  return { allowed, host };
}
