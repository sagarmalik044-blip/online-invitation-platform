# ADR-002: Personal invitation link tokens and URL scheme

- Status: **Proposed**. This is a one-way door: once links are sent, the format must be honoured forever.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 10 (security review required), Agent 00. Owner confirmation needed on OD-11 (guest domain).

## Context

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
10. **Single format.** There is no earlier link format to honour (ADR-017). Only the format above is issued or accepted.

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
5. **Check-in (only if approved later).** Day-of check-in is not an approved requirement (ADR-017). If the owner approves it, its entry pass must be a separate credential from the invitation token, so forwarding an invitation never forwards an entry pass.

## Amendment 2: withdrawn (2026-11-09)

Withdrawn by ADR-017. It had made a second, pre-existing token format valid and redirected old URLs. That requirement came from the out-of-scope Katha app and was never approved by the owner (`PROJECT_SCOPE_AUDIT.md`, K-02).
