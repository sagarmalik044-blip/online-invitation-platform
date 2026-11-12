# ADR-002: Personal invitation link tokens and URL scheme

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 10 (security review required), Agent 00. Hostnames and link format decided by the owner on 2026-11-09 (Amendment 4).

## Context

- A token in the query string leaks more easily: through referrer headers, analytics and proxy logs, and copy/paste truncation.
- Guests open links inside WhatsApp and Instagram in-app browsers, often on low-end phones, in bursts (a host sends 300 links and most open within minutes).

## Decision

1. **Token.** 128 bits from a CSPRNG, encoded as 22 base62 characters.
   - Never derived from a name, phone number or ID.
   - Stored as `token_hash = SHA-256(token)`, unique-indexed for lookup.
   - Also stored as `token_ciphertext`: AES-256-GCM with a key ID (`kid`), so keys can rotate without breaking old links. The host can re-share; rotation re-encrypts lazily.
2. **URL.** `https://invite.invitationhub.store/{event-slug}/{token}` (Amendment 4). The token is the identity; the event slug is decorative, so renaming an event never breaks a link.
   - Short alias `/i/{token}` (for QR codes and SMS) and any outdated slug 301-redirect to the canonical form.
3. **Kinds of link.** Per-guest (default), household/group, and a public event link (generic greeting).
4. **Version pinning.** Each link pins the published invitation version it was created against. Host edits create a new draft, and guests see a change only when the host republishes.
5. **Lifecycle.** States: `active`, `revoked`, `superseded` (regenerated), `expired` (link lifetime: an **admin** setting, default 24 h after the event day ends, read at request time, with an optional per-event admin override; ADR-018). After expiry the URL serves the post-event promotional page.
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

1. **Guest subdomain.** Final form in Amendment 4: `invite.invitationhub.store`.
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

## Amendment 3: superseded (recorded 2026-11-09 09:45 by another session)

> **Superseded by Amendment 4.** Later the same day the owner chose Model A (guest subdomain) in this session. The text below is kept only as the record.

The owner chose **option 2**: personalised guest links live on the **main domain**, and the logged-in host app moves to its own subdomain.

| Hostname | Serves | Login cookies |
|---|---|---|
| `<main-domain>` (for example `aapkabrand.com`) | Marketing, marketplace browsing, **guest invitations** `/i/{token}`, gallery `/i/{token}/gallery` | **None** |
| `app.<main-domain>` | Host login and signup, dashboard, studio, checkout, account settings | Host session (host-only) |
| `admin.<main-domain>` | Staff portal | Staff session |
| `partners.<main-domain>` | Influencer portal | Partner session |
| `www.<main-domain>` | 301 redirect to the main domain | None |

**Canonical guest link:** `https://<main-domain>/i/{token}`. The token is 22-char base62. One link per guest, generated from the host dashboard; opens and RSVPs appear in the dashboard. This format is fixed before the first real link is sent.

**Security controls that replace the separate guest domain:**

1. Host, staff and partner session cookies use the `__Host-` prefix: host-only, `Secure`, `Path=/`, no `Domain` attribute. They are never sent to the main domain, and the main domain cannot overwrite them ("cookie tossing").
2. The main domain never sets a cookie with `Domain=<main-domain>`, and never sets login cookies at all.
3. The app's BFF accepts state-changing requests only when `Origin` equals its own origin, plus a CSRF token. `SameSite` alone does not protect between subdomains of the same site.
4. CORS on every BFF allows only its own origin, so a script on a guest page cannot read dashboard responses.
5. Strict nonce-based CSP on both hosts. All user content is sanitised and escaped (ADR-003 slots, SC-31).
6. DNS hygiene: no dangling subdomain records (prevents subdomain takeover). Audited in CI and on every DNS change.

**Consequences:**

- The marketplace "Buy" step and every logged-in action hand off from the main domain to `app.<main-domain>`.
- The guest bundle on the main domain carries no auth code.

## Amendment 4: final hostnames and link format (owner decision, 2026-11-09)

| Hostname | Serves | Cookies |
|---|---|---|
| `invitationhub.store` (`www.` redirects here) | Website, marketplace, host login, dashboard, studio, checkout | Host session, `__Host-` prefix (host-only) |
| `invite.invitationhub.store` | Guest invitations, RSVP, blessings, gifts, photo gallery | **Sets none**; receives only the privilege-free host viewer hint (Amendment 6) |
| `admin.invitationhub.site` | Staff portal | Staff session (host-only, MFA) |
| `partners.invitationhub.site` | Influencer portal | Partner session (host-only, MFA before payouts) |
| `api.invitationhub.store` | Provider webhooks only | None |
| `media.invitationhub.store` | Signed media delivery | None |

**Canonical guest link:** `https://invite.invitationhub.store/{event-slug}/{token}`.
- `{event-slug}` is chosen by the host (for example `aarav-weds-meher`). It is decorative, and reserved words (`i`, `e`, `api`, `privacy`, `report`, `assets`, `static`, `_next` and similar) are blocked.
- `{token}` is the 22-char base62 capability token and the only identity.
- The guest's name is **not** in the URL (data minimisation). It appears on the page and in the per-guest preview card.
- `/i/{token}` is the short alias for QR codes and SMS.

**Security controls** (adapted from the superseded Amendment 3):
1. Session cookies on `invitationhub.store` and the portals use the `__Host-` prefix: host-only, `Secure`, `Path=/`, no `Domain`. They are never sent to `invite.invitationhub.store`, and that subdomain cannot overwrite them.
2. `invite.invitationhub.store` never sets cookies. The only cookie it receives is the host viewer hint of Amendment 6, which carries no privilege.
3. State-changing requests are accepted only when `Origin` equals the app's own origin, plus a CSRF token. `SameSite` alone does not separate subdomains of the same site.
4. CORS allows only the app's own origin.
5. Strict nonce-based CSP on every host; all user content is sanitised and escaped.
6. DNS hygiene: no dangling records, audited in CI and on every DNS change.
7. Staff and influencer portals live on a separate registrable domain (`invitationhub.site`), so guest-facing content shares no site with privileged sessions.

## Amendment 5: guest pages survive an origin outage in the near-free stage (2026-11-10)

**Problem.** Amendment 1 cached guest shells only on the server in R1. In the near-free stage there is one VM, so a VM failure would take guest pages down too. That contradicts OD-20 ("cached guest pages stay up"). Test gate G-8.

**Decision.**
1. A small **Cloudflare Worker** sits in front of `invite.invitationhub.store`. It maps `/{event-slug}/{token}` to a canonical, **guest-agnostic** shell URL, `/_shell/{event-slug}/v{invitation_version}`.
   - The shell holds no guest names and no ceremony-specific details (Amendment 1 §3).
   - The Worker keeps a slug-to-current-version map in Workers KV, written on publish.
2. Shells are **pre-warmed on publish** and served from the edge cache. If the origin errors, the Worker serves the cached copy (stale-if-error).
3. The per-guest JSON (`GET /v1/guest-view/{token}`) is still fetched from the API. If the API is down, the page shows the generic greeting and all sections the event has, with ceremony details withheld. RSVP and uploads show "please try again shortly".
4. Cost: Workers Free while within its limits, otherwise Workers Paid (~$5/month). Verify in the Phase 5 spike that the CPU limits allow the mapping step (no server rendering in the Worker).
5. Tokens are never part of a cache key and never logged at the edge (Amendment 1 §4).

## Amendment 6: host viewer hint on the guest link (owner decision L-27, 2026-11-11)

**Problem.** L-25 shows the host the event's guest photos locked until the download is bought, but a host can open any guest link of their own event and see the guest gallery there. The owner asked whether the link could detect the sending device or IP, and hide the gallery on any other device. That cannot be built honestly: a web page cannot know which device a WhatsApp, Instagram or Facebook message reached; IPs are shared (CGNAT, home Wi-Fi) and change; device fingerprinting is out of scope (§9, PRD OOS-07, ADR-009 ⚖); and a first-open device claim locks out genuine guests (cleared cookies, in-app browser versus Chrome, one link per family). The owner chose host-login detection and accepts that it is soft.

**Decision.**
1. **Viewer hint cookie.** At host login `invitationhub.store` sets one extra cookie, `ih_vh`, with `Domain=invitationhub.store`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, lifetime bound to the session (refreshed with it; cleared at logout, on password change and on revoke-all-sessions). Value: a key id plus an HMAC of the host account id and a per-session random salt, under a dedicated key. It holds no session id, no name and nothing a reader could use. It is the only cookie the guest subdomain ever receives.
2. **No privilege.** The hint is a UX signal only. The API never authorises anything from it. Downloads are sold and served only on `invitationhub.store` against the `__Host-` session and `media_download_purchases`.
3. **Where it is read.** `GET /v1/guest-view/{token}` (§7): the guest BFF forwards the hint to the API in a header (never the raw cookie into logs); the API verifies the signature and compares the account with the event owner; the response gains `viewerIsHost: boolean`. A bad, foreign or absent hint means `false` and the normal guest view.
4. **What changes on the page.** When `viewerIsHost` is true and the admin setting `gallery.lock_for_host_on_guest_link` (`platform_settings`, BOOLEAN, default true, owner module media sales; R-1) is on, the gallery section renders the locked host view of L-25 (photo count, price tag, a download control that leads to the dashboard) instead of the guest gallery. Everything else on the page (RSVP, shagun, blessings, music) is unchanged. The exact locked presentation is Phase 4 design (`WIREFRAMES.md`).
5. **Cache and edge.** The Worker of Amendment 5 strips the `Cookie` header before fetching or caching the shell; the shell stays guest-agnostic and cookie-independent; the hint is never part of a cache key and never logged at the edge. Only the per-guest JSON, already `private, no-store`, varies with it.
6. **Unchanged.** `invite.invitationhub.store` still sets no cookies (Amendment 4 §2). Session cookies stay `__Host-` and never reach the subdomain (Amendment 4 §1). Forwarding is allowed (BR-73). The per-event passcode of §9 remains the option for private galleries. No fingerprinting (§9, ADR-009). Guests get no cookie.
7. **Threats accepted.** Cookie tossing from the guest subdomain can only plant a hint that fails verification, which shows the guest view. XSS on a guest page cannot read the hint (`HttpOnly`) and gains nothing from it. A host in a private window, another browser or a logged-out state sees the guest view; the owner accepts this because the paid value is the download, not the viewing.

**Consequences.** The Amendment 4 table now reads "sets none; receives the viewer hint" for the guest subdomain; SC-02, `API_CONVENTIONS.md`, `ENDPOINT_CATALOGUE_R1.md` §10, `SYSTEM_ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`, `DATA_MODEL.md` (setting key) and the Bible carry the same sentence. Tests to add (T-037): a cookie-scope test that the hint grants nothing and that a forged hint yields `viewerIsHost=false`; a Worker test that the shell cache ignores cookies; an acceptance row for the locked view on the host-detected guest link. Legal: the hint is a first-party cookie strictly necessary for logged-in hosts, listed in the cookie notice; counsel confirms the classification ⚖ (B-04, L-DP-10).
