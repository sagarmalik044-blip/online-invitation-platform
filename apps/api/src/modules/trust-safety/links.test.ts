import { describe, expect, it } from 'vitest';
import { checkLink } from './links.ts';

/**
 * P6-04: the allow-list half of `trustSafety.checkLink` (MODULE_SPECS §14; FR-CUST-11). The
 * allow-list setting `trust_safety.external_link_allowlist` is read in the caller's
 * transaction by `loadExternalLinkAllowList` (proven end to end in
 * `tests/integration/invitations.integration.test.ts`).
 */

describe('checkLink(url, allowList) — ALLOWED only on the admin allow-list', () => {
  const allow = ['maps.example.com', 'maps.google.com'];

  it('allows an exact host and a subdomain of an allowed domain', () => {
    expect(checkLink('https://maps.example.com/hall', allow)).toEqual({
      allowed: true,
      host: 'maps.example.com',
    });
    expect(checkLink('https://www.maps.google.com/?q=x', allow)).toEqual({
      allowed: true,
      host: 'www.maps.google.com',
    });
    expect(checkLink('HTTPS://MAPS.EXAMPLE.COM/Hall', allow).allowed).toBe(true);
  });

  it('blocks another host, a lookalike suffix and an empty allow-list', () => {
    expect(checkLink('https://evil.example.net/x', allow).allowed).toBe(false);
    expect(checkLink('https://notmaps.example.com.evil.net/x', allow).allowed).toBe(false);
    expect(checkLink('https://maps.example.com/x', []).allowed).toBe(false);
    // parent-domain matching is one-way: a subdomain in the allow-list does not allow its parent
    expect(checkLink('https://example.com/x', ['maps.example.com']).allowed).toBe(false);
  });

  it('blocks non-http(s) schemes and unparseable strings', () => {
    expect(checkLink('javascript:alert(1)', allow)).toEqual({ allowed: false, host: null });
    expect(checkLink('ftp://maps.example.com/x', allow)).toEqual({ allowed: false, host: null });
    expect(checkLink('not a url', allow)).toEqual({ allowed: false, host: null });
  });
});
