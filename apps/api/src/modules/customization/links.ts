import { AppError, type SqlQueryable } from '@inv/core';
import { checkLink, loadExternalLinkAllowList } from '../trust-safety/links.ts';

/**
 * External links in invitation content (P6-04; MODULE_SPECS §10: "External links in
 * invitation text must be on the admin allow-list and pass `trustSafety.checkLink` at save
 * and at publish"; FR-CUST-11; ENDPOINT_CATALOGUE_R1 §6 line 112: "External links outside
 * the admin allow-list return `LINK_NOT_ALLOWED`").
 *
 * What counts as an external link: any `http://` or `https://` URL appearing in any string of
 * the host content — the typed URL slots (`venue.mapsUrl`, `functions[i].venue.mapsUrl`) and
 * links written inside free text (story, notes-like fields) alike. The content is pure data
 * (ADR-003), so a single string walk finds them all; there is no executable markup to parse.
 * A non-allowed link rejects the whole save/publish with `422 LINK_NOT_ALLOWED` and
 * `details.links[] = {url, host}` — never silently stripped (the host is told why).
 */

/** `http(s)://…` inside a string. Stops at whitespace, quotes, angle brackets and closing parens/brackets. */
const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]}]+/gi;

/** Every distinct http(s) URL in the content's string values, sorted (deterministic). */
export function collectExternalLinks(content: unknown): string[] {
  const found = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(URL_PATTERN)) {
        const cleaned = (match[0] ?? '').replace(/[.,;:!?]+$/, '');
        if (cleaned.length > 0) found.add(cleaned);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (value !== null && typeof value === 'object') {
      for (const item of Object.values(value as Record<string, unknown>)) visit(item);
    }
  };
  visit(content);
  return [...found].sort();
}

/**
 * Assert every external link in `content` is on `trust_safety.external_link_allowlist`
 * (read in the caller's transaction). Returns the links when allowed; throws
 * `LINK_NOT_ALLOWED` with the blocked ones otherwise. A missing allow-list setting means the
 * allow-list is empty → every external link is blocked (fail closed).
 */
export async function assertExternalLinksAllowed(
  tx: SqlQueryable,
  content: unknown,
): Promise<string[]> {
  const links = collectExternalLinks(content);
  if (links.length === 0) return [];
  const allowList = await loadExternalLinkAllowList(tx);
  const blocked = links
    .map((url) => ({ url, ...checkLink(url, allowList) }))
    .filter((result) => !result.allowed);
  if (blocked.length > 0) {
    throw new AppError('LINK_NOT_ALLOWED', {
      message: 'An external link in the invitation is not on the admin allow-list.',
      details: { links: blocked.map((item) => ({ url: item.url, host: item.host })) },
    });
  }
  return links;
}
