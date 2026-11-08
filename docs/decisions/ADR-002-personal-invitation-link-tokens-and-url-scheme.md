# ADR-002: Personal invitation link tokens and URL scheme

- Status: **Proposed**. This is a one-way door: once links are sent, the format must be honoured forever.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 10 (security review required), Agent 00. Owner confirmation needed on OD-17 (whether any real guest links were already sent with the current Katha scheme).

## Context

- Katha today serves `/i/{eventSlug}?g={token}`. The token is 144 bits (base64url), looked up by SHA-256 hash, and an AES-256-GCM copy is stored so the host can re-share it.
- A token in the query string leaks more easily: through referrer headers, analytics and proxy logs, and copy/paste truncation.
- Guests open links inside WhatsApp and Instagram in-app browsers, often on low-end phones, in bursts (a host sends 300 links and most open within minutes).

## Decision

1. **Token.** 128 bits from a CSPRNG, encoded as 22 base62 characters.
   - Never derived from a name, phone number or ID.
   - Stored as `token_hash = SHA-256(token)`, unique-indexed for lookup.
   - Also stored as `token_ciphertext`: AES-256-GCM with a key ID (`kid`), so keys can rotate without breaking old links. The host can re-share; rotation re-encrypts lazily.
2. **URL.** `https://{guest-domain}/i/{token}`. The token is the identity; the event slug is not in the URL, so renaming an event never breaks a link.
   - Optional decorative form `/i/{token}/{event-slug}`. The slug is ignored on resolve and redirected to the canonical form.
3. **Kinds of link.** Per-guest (default), household/group, and a public event link (generic greeting).
4. **Version pinning.** Each link pins the published invitation version it was created against. Host edits create a new draft, and guests see a change only when the host republishes.
5. **Lifecycle.** States: `active`, `revoked`, `superseded` (regenerated), `expired` (event end + host-configurable grace).
   - A known token in any non-active state renders a friendly page, never a raw 404.
   - Unknown tokens get a uniform response with uniform timing.
6. **Headers on guest pages:**
   - `Referrer-Policy: no-referrer`
   - `X-Robots-Tag: noindex, nofollow`
   - `Cache-Control: private` for the personalized JSON
   - `frame-ancestors 'none'`
   - `/i/` is *allowed* in robots.txt so that noindex is visible to crawlers.
7. **Rendering split.**
   - Cacheable shell keyed by `invitation_version`.
   - Small per-guest JSON (`GET /v1/guest-view/{token}`), rate-limited.
   - If the JSON fails, the generic greeting still renders.
8. **Link previews.** Known preview crawlers get server-rendered per-guest Open Graph tags: the guest's first name and the event title. No phone numbers, emails or full addresses.
9. **Abuse controls.**
   - Per-IP and per-token-prefix rate limits, plus enumeration detection with alerting.
   - Optional event passcode or OTP for private events.
   - Host-visible "unusually many opens" signal. No device fingerprinting.
10. **Backward compatibility.** `/i/{slug}?g={legacyToken}` keeps resolving through a lookup table and 301-redirects to the canonical URL, for as long as legacy links exist.

## Alternatives considered

| Option | Why not |
|---|---|
| Short code (10 base62, ~59 bits) on a short domain | Shorter for SMS, but needs strict enumeration controls and a second domain. Kept as an optional P2 alias (short code → canonical token), not the identity. |
| Signed JWT containing guest ID | It cannot be revoked without a denylist, leaks structure, and is long. |
| Hash-only storage (no ciphertext) | Safer if the DB leaks, but the host could never re-share an existing link without regenerating it, which breaks the link the guest already has. |

## Consequences

- An encryption key service with key IDs is required (ADR-013 secrets manager).
- The guest-view endpoint is the highest-traffic, highest-availability surface: SLO 99.95% (NFR in `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`).

## Amendment 1 (T-020 review, 2026-11-08)

1. **Dedicated guest domain.** Canonical URL `https://{guest-domain}/i/{token}` (the `/i/` prefix keeps the guest domain's path namespace free for `/privacy`, `/report` and future short links), where the guest domain is separate from `www` (for example `invite.<domain>`; final name in OD-11).
   - Guest pages set no cookies.
   - The domain gets its own CSP.
   - Any XSS on a guest page cannot reach host or staff sessions.
2. **Caching.**
   - R1: the rendered shell is cached **server-side per `invitation_version`**; per-token URLs are not cached at the CDN.
   - R2 option: an edge resolver (Cloudflare Worker + KV: token hash → invitation version, revocation state) serves version-keyed shells from the edge.
   - Shells are pre-warmed when an invitation version is published.
3. **Shell content is guest-agnostic.** It contains no guest names and **no ceremony-specific details**. Ceremony access, names and RSVP state come only from the per-guest JSON, so uninvited guests can never read sub-event details.
4. **Log hygiene.** Application logs record the route template and `link_id`, never the token. Edge/CDN logs are access-restricted, redacted where the provider supports it, and kept 30 days.
5. **Check-in pass is separate.** The QR/check-in credential is a separate random token bound to the guest. It is revocable independently, and forwarding an invitation does not forward the entry pass (fixes S-8).

## Amendment 2 (T-020 database review, 2026-11-09)

- **Two token formats are valid.** Katha's existing 144-bit base64url tokens (24 chars) stay valid identities alongside new 128-bit base62 tokens (22 chars). Both are resolved by the same SHA-256 hash lookup, so no alias table and no re-issue are needed.
- **New links only use base62.** The 22-char base62 format is used for every newly issued link.
- **Legacy URLs redirect.** `/i/{slug}?g={token}` permanently redirects to `https://{guest-domain}/i/{token}` with the same token.
- **Old encrypted copies migrate in place.** Legacy tokens' AES-GCM copies (no key ID) are re-encrypted with a key ID during migration by the `tokens:reencrypt` job.
