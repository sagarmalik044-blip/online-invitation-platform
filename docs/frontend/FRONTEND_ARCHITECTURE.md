# Frontend Architecture

Owners: Agent 04 (Frontend), with Agent 03 for design. Status: **Proposed**, revised in T-029 for the baseline v1.0 freeze. Date: 2026-11-10 (first draft 2026-11-08).

Baseline: Bible v0.9 sections 10 and 17; ADR-001, ADR-002 (Amendment 4), ADR-003 (Amendment 1), ADR-006 (Amendment 1), ADR-010 (Amendments 1-2), ADR-012, ADR-013 (Amendment 3), ADR-014 (Amendment 2), ADR-015, ADR-018, ADR-019, ADR-020; `docs/orchestration/OWNER_DECISIONS.md`; NFR-PF, NFR-FT, NFR-CP.

**Owner rule R-1 applies to every screen in this document.** No user-facing text, offer, hook, price, toggle, language, threshold or provider is hard-coded. The frontend renders what the API returns from admin-managed configuration, and a switched-off feature renders nothing.

## 1. Deployables and shared packages

| Unit | Stack | Hostnames | Notes |
|---|---|---|---|
| `apps/web` | Next.js 16 App Router, React 19, Tailwind 4 | `invitationhub.store` (`www.` redirects): marketing, marketplace, host login, dashboard, studio, checkout. `invite.invitationhub.store`: guest invitations and post-event promo pages (§2.3, §4). | Customer website. Middleware routes by hostname. The guest route group ships no auth code and sets no cookies. |
| `apps/admin` | Next.js 16 | `admin.invitationhub.site` (staff realm), `partners.invitationhub.site` (influencer realm) | One build. Middleware routes by hostname to route groups `(staff)` and `(partner)`. |
| `packages/ui` | React + Tailwind preset | n/a | Tokens and accessible primitives (see `design/DESIGN_SYSTEM.md`) |
| `packages/template-runtime` | React (RSC-compatible) + JSON schema validator | n/a | The **single renderer** used by the studio, guest runtime, marketplace preview, admin preview, template QA and OG images. It composes sections per guest (§4.5). |
| `packages/contracts` | zod 4 + generated OpenAPI client | n/a | The only way frontends reach data |
| `packages/analytics-client` | TypeScript | n/a | Consent-aware `track()`; catalogue-typed events |

Hard rules:

- Frontends **never import** `packages/core` or `packages/db` (ADR-001). This is enforced by dependency-cruiser.
- The client never computes a price, discount, commission, fee or tax. It only displays server quotes.
- The client never decides a moderation, risk, verification or link-lifetime outcome. It renders the state the server returns.
- Hooks, promo blocks, offers and social-proof numbers render only through registered slot components (`HookSlot`, `PromoBlock`) from server data. No hook text and no social-proof number lives in code.

### 1.1 Server rendering and hosting in the near-free stage

- Both Next.js apps run as **Node.js SSR servers** (`next start`, standalone output, multi-arch ARM images) in Docker Compose on the single Oracle Always Free VM, next to the api, worker, Valkey, Postgres 17 and the analytics database (ADR-013 Amendment 3, `HOSTING_COMPARISON.md` §9.10).
- **Cloudflare** (Pro recommended) sits in front through Cloudflare Tunnel. Cache Rules cache:
  - hashed static assets (immutable, 1 year);
  - ISR marketing HTML (route `s-maxage` plus `stale-while-revalidate`);
  - guest shells and promo pages (§3), which carry no guest data.

  All of these use `stale-if-error`, so cached guest and promo pages keep loading when the VM is down (the accepted risk until M1-HA).
- **Node only.** No feature depends on an edge runtime. Middleware stays light: hostname routing, locale, security headers.
- **Images.** The worker generates AVIF/WebP derivatives at upload and publish time (ADR-010). A custom `next/image` loader points at those derivatives, so the VM never resizes images per request.
- **Revalidation.** The ISR cache lives on the VM disk. On-demand revalidation (`revalidateTag`) also purges the matching Cloudflare entries through a worker job (purge by tag or URL; verify the purge limits of the chosen plan). After a VM rebuild the caches warm from misses.
- **Load.** Uncached dashboard SSR is the main origin cost, so dashboard pages use small RSC payloads with client islands. Containers run with CPU and memory limits (§9.10.3 of the hosting comparison).
- **Replaceable hosting (R-3).** The same containers move to a second VM plus load balancer, M1-HA or another platform without code changes. App code uses no provider-specific API.

## 2. Route maps

Rendering codes:

- **S**: static at build
- **ISR(n)**: revalidate every n seconds, plus on-demand revalidation tag
- **D**: dynamic per request (Node SSR on the origin)
- **E**: Cloudflare-cached shell with no guest data, rendered once per version by the origin
- **C**: client-only island

### 2.1 apps/web, public (no session required)

Every public route also exists under `/{locale}` for the non-English launch languages (§6).

| Route | Purpose | Rendering | Cache | FR |
|---|---|---|---|---|
| `/` | Homepage (PRD §3, Website A) | ISR(3600) + client 3D island | CDN 1 h; tag `home` | FR-EXP-01..03 |
| `/templates` | Marketplace list, search, filters (URL-driven) | ISR(300) for the base list; client fetch for filter/search results | Results `s-maxage=60` | FR-MKT-01..03 |
| `/templates/[slug]` | Template detail, live preview, price | ISR(300) for content; **price fetched fresh** (D island, `no-store`) | Content tag `template:{id}` | FR-MKT-04,05,09 |
| `/categories/[slug]`, `/occasions/[slug]` | Category and occasion landing pages | ISR(3600) | tag `seo:{page}` | FR-SEO-07 |
| `/pricing`, `/faq`, `/about`, `/legal/[slug]` | Content | ISR(3600) | tag | FR-EXP-06 |
| `/grievance` | Named grievance officer and the complaint form (Turnstile); complaints get a reference and timeline | ISR content + D form | `no-store` for the form | R-06 |
| `/login`, `/signup`, `/verify`, `/reset` | Customer realm auth (§13): email (password or magic link) and Facebook. Google and phone OTP render only when the admin switches them on. | D | `no-store` | FR-AUTH, ADR-014 A2 |
| `/r/[code]` | Referral and influencer link: records the click server-side, then 302 to the landing page | D | `no-store` | FR-INF-05 |
| `/start` | Few-step purchase funnel from a hook or promo page (choose template → customise → pay), with the guest offer applied by the server from an opaque `ref` | D | `no-store` | ADR-018 §5 |
| `/checkout/[orderId]` | Checkout. The server chooses the gateway through `PaymentProvider` (Cashfree primary, Razorpay warm secondary, PayU optional) and the page loads only the SDK named in the order response. | D | `no-store` | FR-PAY |

### 2.2 apps/web, host (customer session)

| Route | Purpose | Rendering |
|---|---|---|
| `/dashboard` | Overview: events, drafts, purchases, KPIs | D (RSC) + client islands |
| `/dashboard/templates` | My templates (entitlements) | D |
| `/dashboard/events/new` | Wizard: template → basics → ceremonies → guests → preview → publish. Includes the children's-event flag and the parental consent tick (L-9). | D + client |
| `/dashboard/events/[id]` | Event overview, readiness, thank-you status (§10.7) | D |
| `/dashboard/events/[id]/guests` | Guest CRM (virtualised table), import, groups, **per-guest ceremony ticks**, name transliteration review (§10.6) | D + client |
| `/dashboard/events/[id]/import/[batchId]` | AI/CSV import review grid | D + client |
| `/dashboard/events/[id]/links` | Link states, QR, revoke/regenerate | D + client |
| `/dashboard/events/[id]/send` | Fast tap queue (WhatsApp, Instagram DM, Messenger) and email auto-send (§10.1) | D + client |
| `/dashboard/events/[id]/reminders` | RSVP reminders (§10.3) | D + client |
| `/dashboard/events/[id]/cohosts` | Co-hosts with scoped permissions (§10.2) | D |
| `/dashboard/events/[id]/shagun` | Verified UPI payee and shagun ledger (§10.4) | D + client |
| `/dashboard/events/[id]/music` | Music from the licensed library (§10.5) | D + client |
| `/dashboard/events/[id]/rsvps`, `/wishes`, `/gallery`, `/analytics`, `/settings`, `/billing` | Event modules. The gallery is photos only (ADR-010 A1). | D |
| `/studio/[eventId]` | Studio editor | D shell + client editor |
| `/dashboard/settings`, `/dashboard/privacy`, `/dashboard/credits` | Account, consents, export/delete; host reward credit (closed-loop platform credit, not withdrawable) | D |

### 2.3 apps/web, guest runtime on `invite.invitationhub.store` (token capability, no account)

Every response on this host carries `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer`, sets **no cookies**, and has its own nonce-based CSP (ADR-002 Amendment 4).

| Route | Purpose | Rendering |
|---|---|---|
| `/[eventSlug]/[token]` | Personal invitation (canonical). While the link is live, the invitation composed for this guest (§4.5). After the link lifetime, the post-event promo page **on the same URL** (§4.9). | **E** shell + client fetch of guest JSON |
| `/[eventSlug]/[token]/rsvp` | RSVP (in-page sheet; the route exists for deep links) | Same shell |
| `/[eventSlug]/[token]/gallery` | Event photo gallery (signed media) with scanned upload | E shell + client |
| `/[eventSlug]/[token]/shagun` | Shagun sheet: direct UPI to the host (§4.8) | E shell + client |
| `/[eventSlug]/[token]/report` | Report sheet (deep link) | E shell + client |
| `/i/[token]` | Short alias for QR codes | 301 to canonical |
| `/[outdatedSlug]/[token]` | Old slug after a rename | 301 to canonical |
| `/e/[publicCode]` | Public event link (generic greeting) | E |

The slug is decorative and the token is the identity. Guest names never appear in URLs.

### 2.4 apps/admin, staff realm (`admin.invitationhub.site`; MFA required)

Every route needs the listed permission. A missing permission renders 403, never a hidden button only. Permission names are indicative; Agent 10 owns the final list.

| Route | Purpose | Permission |
|---|---|---|
| `/` | KPI dashboard with filters | `analytics.read` |
| `/templates`, `/templates/[id]`, `/templates/[id]/versions/[v]`, `/templates/[id]/qa` | Template management, publish workflow and the automatic QA defect report. A failed QA run blocks publishing (L-6). | `templates.*` |
| `/pricing`, `/promotions`, `/coupons` | **Pricing toolkit** (§11.6) | `pricing.*` (marketing/finance) |
| `/users`, `/users/[id]` | Users, history, suspension, deletion workflow | `users.*` (support) |
| `/events/[id]` | Read-only event inspector (reason prompt, audited) | `events.inspect` |
| `/orders`, `/refunds`, `/reconciliation`, `/invoices` | Finance, including automatic GST invoices | `finance.*` |
| `/payments/gateways` | **Gateway switch panel** (§11.3) | `payments.gateway.request`, `payments.gateway.approve`, `payments.killswitch` |
| `/influencers`, `/influencers/[id]`, `/commissions`, `/payouts`, `/payouts/[id]` | Partner programme; payout mode AUTO/MANUAL; proof bundle per payout (§11.7) | `partners.*`, `payouts.approve` |
| `/influencers/mismatches` | **Mismatch tab** for verification cases (§11.4) | `partners.verify` |
| `/influencers/campaigns`, `/influencers/kit`, `/influencers/tiers` | Collaboration campaigns and submissions, marketing kit, tiers, leaderboards and bonuses | `partners.*` |
| `/growth/hooks`, `/growth/hooks/[id]`, `/growth/experiments` | **Hooks manager** and experiment results (§11.1) | `growth.*` |
| `/growth/promo-pages`, `/growth/promo-pages/[id]` | **Promo page builder** (§11.1) | `growth.*` |
| `/risk`, `/risk/cases/[id]`, `/risk/cases/[id]/investigate` | **Risk tab** and deep investigation (§11.2). The only action is the one-click stop. | `risk.read`, `risk.investigate`, `events.suspend` |
| `/risk/rules` | Soft-limit thresholds, sensitive-name list, signal weights | `risk.admin` |
| `/moderation`, `/moderation/appeals`, `/moderation/settings` | Reports queue with SLA timers; upload-scan appeals; classifier thresholds; the "hide reported photos pending review" toggle (§11.5) | `moderation.*` |
| `/localization/languages`, `/localization/strings`, `/localization/switcher` | **Languages** (add, enable, order, fonts), translation entries, language switcher settings | `localization.*` |
| `/music` | **Music library**: tracks, licence references, licence-check status, template defaults | `media.music.*` |
| `/features` | Feature flags and versions | `features.*` |
| `/settings/platform` | Link lifetime (default 24 h after the event day ends), retention defaults, login method toggles, Turnstile, gifting cool-down | `settings.*` (step-up) |
| `/seo`, `/seo/pages`, `/seo/redirects`, `/seo/health`, `/seo/geo` | SEO/GEO control centre, including the AI crawler toggle | `seo.*` |
| `/grievances` | Complaint queue with legal timelines | `grievance.*` |
| `/audit` | Audit log viewer | `audit.read` |
| `/settings/roles` | Role grants (step-up re-auth) | `super_admin` |

### 2.5 apps/admin, partner realm (`partners.invitationhub.site`)

| Route | Purpose |
|---|---|
| `/signup` | **Instant signup** (L-12): email or Facebook, optional social handles (Instagram, Facebook, YouTube, any other). No KYC. The next screen shows the promo code, referral link and QR code. |
| `/` | Dashboard: real-time tiles, tier, leaderboard position |
| `/links`, `/codes` | Deep links to any page or template, QR codes, promo codes |
| `/kit` | Marketing kit: assets and captions with the ASCI disclosure helper |
| `/campaigns`, `/campaigns/[id]` | Collaboration campaigns that promote InvitationHub's own social channels; submissions and their status |
| `/analytics` | Clicks, signups, sales, commission states |
| `/earnings` | Commission ledger by state |
| `/payouts`, `/payouts/new` | Payout requests and statements (transfer fee and TDS lines shown) |
| `/payouts/verify` | **Just-in-time verification** at the first payout: PAN + bank account or UPI ID (§12.2) |
| `/profile`, `/agreements` | Social handles, accepted agreement versions |

All partner routes render D. The server checks that the session belongs to an active influencer; signup needs no approval. Payout routes also need MFA enrolment (ADR-002 Amendment 4) and a verification status of `AUTO_APPROVED` or `APPROVED`.

## 3. Data fetching, caching and state

- **Server components** call the API through `packages/contracts` client (`api.v1.*`), forwarding the session cookie or a service token.
  - Errors map to the error-boundary taxonomy (section 7).
  - Request IDs are propagated in the `X-Request-Id` header.
- **Client data:** TanStack Query against the same typed client. Query keys come from the contract (`['events', id]`). Mutations send an `Idempotency-Key` (UUIDv7) where the contract requires one.
- **Cache classes:**

| Class | Examples | Policy |
|---|---|---|
| Public content | Home, categories, template content | ISR + on-demand `revalidateTag` from admin publish events; Cloudflare purge by the same tags |
| Public dynamic | Prices, availability, coupon quotes, sale countdown end times | `no-store`; never cached at the CDN |
| Private | Dashboard, studio, admin, partner portal | `no-store`, `Cache-Control: private` |
| Guest shell | HTML at `/{eventSlug}/{token}` on `invite.` | A Cloudflare Worker rewrites the request to the guest-agnostic shell `/_shell/{eventSlug}/v{invitationVersion}` (ADR-002 Amendment 5); only that shell URL is cached, so the token is never a cache key and never logged at the edge (NFR-SC-02). The origin renders one shell per `invitation_version` and locale. Responses carry `Cache-Tag: invver:{id}, event:{id}` so a republish, a revoke or the link-lifetime expiry purges the shell. **Never contains guest data or ceremony details.** |
| Promo page | The same URL after the link lifetime | Served through the same Worker and cached by promo page version (`promo:{pageVersion}`), never by token. Personal blocks (thank-you, memories) come only from the guest JSON. |
| Guest data | `GET /v1/guest-view/{token}` (the canonical path, ENDPOINT_CATALOGUE_R1 §10; ADR-002 §7) | `private, no-store`; rate-limited |

- **State:**
  - server state goes in TanStack Query;
  - URL state (filters, tabs, pagination cursor) goes in the search params;
  - editor state lives in a local store (Zustand) with a command history;
  - no global client store for business data;
  - on the invite host, visit state (glow shown, mute) lives in `sessionStorage` behind a try/catch, never in cookies.
- **Realtime:** SSE from the API for host RSVP/open counters, the upload-scan result and admin KPI tiles. Polling is the fallback, and nothing depends on a socket.

## 4. Guest runtime

### 4.1 Origin isolation

All guest routes and promo pages are served from `invite.invitationhub.store` (OD-11, ADR-002 Amendment 4).

- That origin sets no cookies and receives none of the `__Host-` session cookies, so XSS on a guest page cannot reach host, staff or partner sessions.
- It keeps the guest bundle free of auth code.
- Every page on it is `noindex` (`docs/analytics/SEO_GEO.md`).

### 4.2 Load sequence

1. **Shell from Cloudflare** (≤ 150 KB JS gz):
   - template theme CSS variables;
   - the common sections (cover, hosts, story) and skeletons;
   - the generic greeting;
   - the sticky language switcher and the mute button (hidden until music is available).
2. **Guest data fetch.** `GET /v1/guest-view/{token}` returns:
   - `{ state, firstName, salutation, group, sections[], ceremonies[], rsvp, locale, languages[], music, shagun, galleryAccess, viewerIsHost, hooks[], promo?, thankYou? }`
   - `viewerIsHost` (ADR-002 Amendment 6, L-27) is true only when the browser carries a valid host viewer hint for the event's owner. While the admin setting `gallery.lock_for_host_on_guest_link` is on, the gallery section then renders the locked host view of L-25 (count, price tag, download control leading to the dashboard) instead of the guest gallery; nothing else on the page changes. It is never used for authorisation.
   - `sections[]` and `ceremonies[]` list only what this guest is invited to (§4.5). `firstName` is in the invitation's script, host override first (§6).
   - `shagun` carries the verified payee name and the UPI data only for a valid token. They never appear in the shell, OG tags or HTML source (FR-GIFT-09).
   - **Timeout 2.5 s.** On failure keep the generic greeting and show a quiet retry. Never show a blank page.
3. **Compose and hydrate.** `template-runtime` composes the guest's sections (§4.5) and renders them. Escape all values (React default), so a guest named `<script>` renders as text.
4. **Defer the heavy parts.** Audio and 3D load only after a user tap on the "Open invitation" gate. The tap also satisfies browser autoplay rules, so music starts then (§4.7). **No video at launch** (ADR-010 Amendment 1): the video player and video sections are not in the bundle. They return later behind a flag.
5. **Track the open asynchronously.** Send `invitation_opened` with `sendBeacon` after first render. The server de-duplicates per guest and filters bots.

### 4.3 In-app browser handling

Detection uses UA tokens for WhatsApp, Instagram, Facebook (FBAN/FBAV), Messenger and Telegram, plus feature detection (FR-INV-12).

| Concern | Strategy |
|---|---|
| Heavy effects | `2d` tier forced. No `backdrop-filter`, fixed blend overlays or infinite animations. |
| Downloads | Not offered in WebViews (unreliable). Show "Open in browser" hint with copy-link. |
| Shagun (direct UPI) | **QR code and "Copy UPI ID" are always visible**, with the verified payee name. An "Open UPI app" intent button appears only where the admin enables it; if no app opens within 2 s, focus moves to the QR and copy actions. Tested per NFR-CP-02 in WhatsApp, Instagram, Facebook and Messenger WebViews. |
| Audio | WebViews block audio until a gesture. Music starts only from the gate tap; the mute button is always reachable. |
| Bot checks | Turnstile on RSVP and report forms runs inside WebViews (L-16). If the challenge fails twice, show "Open in browser". Viewing the invitation never depends on it. |
| Calendar | `.ics` download falls back to a Google Calendar URL in WebViews. |
| Maps | Maps URL (no key) as the primary action; the embed iframe only in full browsers. |
| Cookies | None set on this host. Guest identity = token in the path. A logged-in host's browser sends only the privilege-free host viewer hint cookie (ADR-002 Amendment 6, L-27), which the BFF forwards to `/v1/guest-view/{token}`. |
| Back button | RSVP, shagun and report are sheets with history entries, so "back" closes the sheet and doesn't leave the invite. |

### 4.4 Link states

The resolver returns a typed state. Every non-active state renders a designed page, never a raw 404 (ADR-002 §5):

`active | revoked | superseded | promo | suspended | unknown (uniform page)`.

- `promo` is what ADR-002 calls `expired`: the link lifetime has passed, so the promo page renders (§4.9).
- The link lifetime is an admin setting with an optional per-event override, **read at request time** (ADR-018 §4). A change applies live to existing events. The client never computes expiry.
- `suspended` follows an admin stop (`events.suspend`, ADR-019). The page says the invitation is unavailable, without detail.

### 4.5 Per-guest section composition (multi-ceremony; L-2, S-05, ADR-003 Amendment 1)

- Template sections are tagged `common` or `ceremony:{key}`. Each ceremony section has its own design, animation and optional 3D scene. The host ticks, per guest, which functions they are invited to (§10.6).
- **The server filters.** The guest JSON lists only the allowed section IDs, in template order, with the details of the allowed ceremonies. Ceremony details never appear in the shell, OG tags, HTML source or any shared cache.
- **The client fetches only what it composes.** Each section type is a separate code chunk with its own asset manifest (images, Lottie-free 2D layers, 3D scene, audio cues). The runtime imports the chunk and loads the manifest only for included sections. Event-specific media in a ceremony section uses signed URLs issued only for allowed sections. **Excluded sections and their assets are never requested.**
- **The timeline is rebuilt without gaps**, in every tier, including the animated and 3D sections (`design/INTERACTION_AND_3D_SPEC.md` §8). 3D ceremony sections share one WebGL canvas.
- RSVP, calendar files and directions cover only the allowed ceremonies (FR-RSVP-03).
- **Zero allowed ceremonies** (for example a public link) renders the common sections plus a neutral line from the template. It never leaves an empty gap.
- **Verification.** Template QA runs the ceremony combinations and asserts from the network log that no excluded asset was requested. A failure blocks publishing (ADR-003 Amendment 1).

### 4.6 Language switcher (FR-EXP-07, OD-10a)

- **Where.** On every page of `invitationhub.store`, `invite.invitationhub.store` (invitation and promo page) and `partners.invitationhub.site`. It is sticky and stays visible while scrolling. The position per surface comes from admin; it never overlaps the mute button or the sticky action bar.
- **One click.** When two languages are available, the switcher is a single toggle and one tap changes the language. With more, one tap opens the list and one tap on a language applies it at once: no confirm step, scroll position kept.
- **Glow.** At the start of a visit (first page view in the session) the switcher glows briefly: two pulses within 3 s, then it stops for the rest of the visit. It never loops, and it stays under the 5 s limit of WCAG 2.2.2. Under `prefers-reduced-motion` there is no pulse; a static highlight ring shows for the same time, or nothing (admin setting).
- **Admin settings:** enabled, position per surface, glow on/off, duration, pulse count, colour token, and the pages where it appears.
- **Behaviour per surface:**
  - marketing pages navigate to the `/{locale}` URL through real `<a href>` links, so crawlers see them (SEO_GEO §5);
  - the dashboard and partner portal save the preference to the account;
  - the guest page switches among the host-enabled invitation languages in place, with guest names in the matching script (§6).
- **Accessibility.** A `<button>` named "Language: हिन्दी. Change language". Each language name is shown in its own script with a `lang` attribute. Full keyboard support; focus is never moved on page load.
- **Data.** The list comes from the `languages` table through the API. A language added in admin appears everywhere without a deploy (R-1). The fonts for a script load only when it is selected.

### 4.7 Music player and mute button (L-5, ADR-003 Amendment 1)

- The track is the template default or the host's choice from the licensed library (§10.5).
- **Audio never autoplays.** The "Open invitation" gate tap starts it; this user gesture satisfies autoplay policies in browsers and WebViews. If the guest skips the gate or audio fails, the page works silently.
- **MuteButton** sits in a bottom corner (corner set by admin), above the sticky action bar and inside the safe-area insets. It has a 44 × 44 px target and `aria-pressed`, and it is visible whenever a track exists.
- The mute choice holds for the visit (`sessionStorage`). Audio pauses when the tab is hidden and resumes only if it was playing and not muted.
- Audio uses `preload="none"` until the tap and a compressed format within the template size budget. The button's equaliser animation is off under reduced motion.

### 4.8 Guest actions: RSVP, blessings, shagun, photos, reports

- **RSVP sheet.** Allowed ceremonies only; Turnstile on submit; offline queue with the same idempotency key. After submit, the `post_rsvp_cta` hook slot may render (§4.9).
- **Shagun** (OD-04, ADR-007 A3, ADR-019). The `ShagunPanel` shows:
  - "Goes to: <payee name>, verified" from the server;
  - a QR code built from the server's UPI URI, and "Copy UPI ID";
  - the optional "Open UPI app" button (§4.3);
  - "Paid directly to the host. InvitationHub charges no fee."

  After paying, the guest may tap "I've sent shagun" to declare an amount and message. That creates a **declared** entry that the host confirms in the shagun ledger (§10.4). Copy never says "payment successful" or "verified payment". During a payee-change cooling period or the new-event gifting cool-down, the panel renders whatever state the server returns.
- **Photo upload with scan.** Every photo is scanned before it is accepted into the gallery (ADR-010 A2, ADR-019):
  1. The client checks type, size and dimensions first (images only; no other files or APKs). This is a fast fail, not the authority.
  2. The photo goes by presigned PUT to quarantine. The tile shows "Checking photo…" until the scan result arrives by SSE, or polling up to 10 s; after that it says "Still checking; it will appear once the check passes".
  3. Accepted photos appear in the gallery at once; there is no host approval step (L-28). Every photo has a report button, and the uploader can delete their own.
  4. Rejected photos show the admin-managed message, by default "This content violates the rules and cannot be shared", with "I think this is a mistake" to appeal to the admin (`docs/ai/AI_ARCHITECTURE.md` §17).
  5. Uncertain results say "Your photo is being reviewed".
  6. A CSAM hash match shows the same generic rejection, with no appeal button and no further detail.
- **Report buttons** on every invitation (footer and menu) and on every photo (lightbox). The sheet offers the admin-managed categories and optional details, with Turnstile. The reply is "Thanks. Our team will review this." Reported photos are hidden pending review by default (admin toggle); the server applies it and the gallery refreshes.
- **External links** in invitation text render only as the server returns them (allow-listed and safety-checked) with `rel="noopener noreferrer nofollow ugc"`. Anything else renders as plain text.

### 4.9 Hooks and the post-event promo page (GH-1, FR-EXP-08, ADR-018)

- **Hook slots.** `HookSlot` components sit at the registered placements: `post_rsvp_cta`, `post_gift_cta`, `footer_brand`, `gallery_brand` and `guest_offer`. `preview_card_brand` is server-rendered into the OG tags. Content arrives in the guest JSON, already resolved for the guest's language and experiment variant. A switched-off hook renders nothing.
- **Content first.** No slot sits above or inside the invitation content. Hooks appear after the main content or after an action.
- **Social proof** inside a hook uses tokens such as `{invitations_sent_this_month}` that the server fills from analytics rollups. If a rollup is missing or below its floor, the server drops the sentence. The component cannot accept a literal number from the CMS.
- **Guest offer.** The CTA links to `invitationhub.store/start?ref=…`. The opaque `ref` identifies the hook variant and the originating event, so the server applies the offer and credits the host reward.
- **Promo page.** When the guest JSON returns `state: promo`, the same URL renders the promo page from admin-managed blocks (`PromoBlock`: hero, benefits, offers, template carousel, testimonials, FAQ, CTA) in the guest's language, with the A/B variant chosen by the server.
  - Guests who interacted see their thank-you and memories block first (L-4).
  - The CTA leads to the few-step funnel on `invitationhub.store/start`.
  - The promo page has the same budgets as the 2D guest page and is `noindex`.
  - The scheduled purge at expiry (ADR-018 §4) makes the first HTML response after expiry the promo page. The client also handles `state: promo` from the JSON, so a stale cached shell still switches.

### 4.10 Bot protection on guest forms

- Turnstile runs on the RSVP and report forms (L-16). It loads when the form opens, not at page load, to keep the guest bundle small.
- `challenges.cloudflare.com` is allowed in the guest CSP for scripts and frames.
- A failed challenge never blocks viewing the invitation.

## 5. Studio editor architecture

| Concern | Design |
|---|---|
| Data model | `invitation_draft` (one per invitation, mutable, `revision` integer) → `invitation_revision` (append-only snapshot per save) → `invitation_version` (immutable, created on publish). Guest links pin a version. |
| Form | Generated from the pinned template version's `schema.json` (ADR-003): typed slots with max length, fallback text, required flags. |
| Preview | `template-runtime` renders the draft in the same React tree (no iframe for 2D). Updates are debounced to ≤ 300 ms (FR-CUST-02). A 3D-tier preview runs in a sandboxed iframe with the tier forced. Toggle: Mobile 390 / Tablet 768 / Desktop 1440, with a "WebView simulation" (2D tier). |
| View as guest | A picker previews any ceremony combination and any enabled language, using the same composition as the guest runtime (§4.5). |
| Autosave | 1.2 s debounce plus Ctrl/Cmd+S. `PUT /v1/events/{eventId}/invitation/draft` with `If-Match: <ETag>` (ENDPOINT_CATALOGUE_R1 §4). On 409, show a merge dialog (mine / theirs / view diff); never silently overwrite (FR-CUST-09). This also protects co-host edits. Unload guard plus local-storage draft buffer for crash recovery. |
| Undo/redo | Command pattern in the editor store (field set, section reorder, visibility toggle, asset swap). 100-step history per session. Server revisions provide cross-session restore. |
| Version history | A panel lists revisions (autosave points collapsed per 10 minutes) and published versions. "Restore" creates a new draft revision from the snapshot; it never mutates history. |
| Publish | Validation (required slots, asset and music licences, budgets, link allow-list) → diff view vs the last published version → warning "N guests already have links; they will see this version after republish" (FR-CUST-05) → publish creates `invitation_version`. |
| Assets | Images only, uploaded via presigned URL (ADR-010) and scanned like guest photos (§4.8). Images are private until publish. |
| Music | Picker from the licensed library with preview and "reset to template default" (§10.5). |
| Links in text | External links are checked against the allow-list as the host types. A blocked link is explained inline. |
| AI assist | "Fill from document" (FR-CUST-08) and the conversational assistant (P2, FR-AI-06) produce **suggestions** applied to the form through the same commands, so undo works. See `docs/ai/AI_ARCHITECTURE.md`. |
| Code shape | Structure the editor as: `EditorShell`, `SlotForm` (schema-driven), `SectionList`, `ThemePanel`, `MusicPanel`, `PreviewPane`, `HistoryPanel`, `PublishDialog`, `AiAssistPanel`. |

## 6. Internationalisation

- **Launch languages:** English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu (OD-10, FR-EXP-05). Languages are **data**: the `languages` table holds code, endonym, script, fonts, enabled surfaces and order. Adding a language is an admin action plus translations, with no deploy.
- **Locale routing.** `/{locale}/...` for marketing and marketplace pages: `en` is the unprefixed default; `hi`, `mr`, `gu`, `bn`, `ta` and `te` are prefixed. Dashboard and partner portal locale comes from a user preference.
- **Strings.** All UI strings go through ICU message catalogues (`next-intl` or equivalent), filled from `translation_entries` through the API with the fallback chain locale → `en`. Lint fails on hard-coded user-facing strings in `apps/*`.
- **Invitation language** is a property of the invitation (template supports `languages[]`), independent of UI locale. The guest switches between the languages the host enabled (§4.6).
- **Name transliteration (L-3).** Guest names render in the invitation's script from `name_transliterations`: the host override first, then the engine result, then the original name. It never renders blank. See `docs/ai/AI_ARCHITECTURE.md` §18.
- **Formatting.** Dates, numbers and currency use the `Intl` APIs with `en-IN`, `hi-IN`, `mr-IN`, `gu-IN`, `bn-IN`, `ta-IN` and `te-IN`. Lakh/crore grouping comes from `Intl.NumberFormat`. Latin digits are the default; native digits are a per-language admin setting.
- **Fonts.** Latin, Devanagari (Hindi, Marathi), Gujarati, Bengali, Tamil and Telugu stacks with per-script subsets, loaded only when that script is on the page (Design System section 3).
- **Text expansion.** Layouts are tested in all seven languages with long and short names; template QA covers this (L-6).
- **hreflang:** see `docs/analytics/SEO_GEO.md`.

## 7. Error, loading and empty states

| State | Pattern |
|---|---|
| Loading | Skeletons that match the final layout (CLS ≤ 0.1). No spinners longer than 300 ms without a skeleton. |
| Empty | Each list has an empty state with a primary action (e.g. "Import guests"). |
| Validation | Inline field errors from the server's `details`, mapped by field path. The summary at the top receives focus. |
| Recoverable error | Toast plus retry. Mutation state is preserved. |
| Route error | `error.tsx` boundary per segment, showing `requestId` ("Reference: …") for support. |
| Not found / forbidden | Designed 404 and 403 pages. Guest links use the link-state pages (4.4). |
| Offline / slow | Guest runtime keeps the shell. RSVP submit queues locally and retries with the same idempotency key. |
| Dependency down | Feature-level banners driven by kill switches (ADR-012), e.g. "Payments are temporarily unavailable". |
| Origin VM down (near-free stage) | Cached guest shells and promo pages keep loading from Cloudflare (`stale-if-error`) with the generic greeting. RSVP queues locally; shagun declaration, uploads and reports say "temporarily unavailable, please try again shortly". Dashboard, checkout and portals show a maintenance page. |
| Upload rejected | Per-file message with the appeal action (§4.8) |

## 8. Bundle and performance budgets

Numbers are from NFR-PF; they are enforced by Lighthouse CI and `@next/bundle-analyzer` budgets in CI.

| Route class | JS (gz) first load | Other |
|---|---|---|
| Guest invite (2D tier) | ≤ 150 KB | ≤ 600 KB total before interaction; 3D and audio after the tap; only the guest's sections are fetched |
| Promo page | ≤ 150 KB | Template carousel images lazy |
| Homepage (no 3D) | ≤ 200 KB | 3D chunk lazy on viewport; ≤ 1.5 MB (mid) / ≤ 4 MB (high) assets |
| Marketplace / detail | ≤ 220 KB (NFR-PF-11) | Preview renderer chunk lazy |
| Dashboard / studio | ≤ 350 KB (NFR-PF-11) | Editor chunks split per panel |
| Partner portal | ≤ 400 KB (NFR-PF-11, desktop profile) | Charts lazy |
| Admin | ≤ 400 KB (NFR-PF-11, desktop profile) | Charts lazy-loaded per tile |

Practices:

- RSC by default and `"use client"` only for islands.
- `next/image` with AVIF/WebP derivatives from the worker and `sizes`.
- Fonts with `display: swap` and per-script subsets.
- Each language's UI strings are their own chunk: only the default language ships with the first load, and a page in another language waits for its strings before it renders (a page change waits under its cover; a link fetches them on hover or focus). Pages beyond the homepage load on demand the same way. The marketing prototype does both since 2026-12-06 (`prototype/web/src/app/i18n.ts`, `src/pages/chunks.ts`), which keeps the homepage inside its budget as the launch languages are added.
- No global providers on guest routes. The language switcher and mute button together stay ≤ 5 KB gz. Turnstile loads only when a form opens.
- Virtualise lists above 100 rows.
- Use `React.memo` and selectors to avoid re-render storms in the studio.

## 9. Pre-existing components

None are reused. Everything is built new (ADR-017).

## 10. Host features

### 10.1 Sending: fast tap queue and email auto-send (L-7, ADR-006 Amendment 1, FR-INV-07/08)

- The queue is built server-side from the selected guests (share batches). Each item has the prepared message in the guest's language and the personal link.
- **Channels:** WhatsApp, Instagram DM and Messenger.
  - Where the app accepts a prefilled message (WhatsApp), the text is prefilled.
  - Otherwise the queue copies the message to the clipboard before opening the app, and says "Message copied: paste and send".
  - Instagram DM and Messenger need the guest's handle. Guests without one are listed under "Add handle".
- **Flow.** One large button, "Send to Rohan", opens the app. When the host returns (`visibilitychange` to visible), the item is marked sent (with undo) and the next guest is ready for one tap. Skip, pause, filters (not sent, group, channel) and desktop keyboard shortcuts are available. Progress is saved server-side, so the queue resumes on any device.
- **Every send is a host tap.** The platform never sends from the host's personal WhatsApp, Instagram or Facebook account.
- **Email auto-send.** Guests with an email address are sent by the platform in the background after the host confirms the batch. Status per guest: queued, delivered, bounced.
- **Smart soft limits (L-17).** Genuine hosts are never blocked. Only bot-like speed is blocked by the server; the UI then shows a neutral "Please slow down" message.

### 10.2 Co-hosts (L-20, A-01, FR-USER-03)

- The owner invites co-hosts by email and picks scoped permissions: view guests, edit guests, edit content, send, view the shagun ledger.
- Co-hosts log in with their own account. Activity is attributed, and access is revocable.
- Concurrent-edit protection: the studio 409 merge dialog (§5) and a presence line such as "Meher is editing guests".
- UPI payee changes and event deletion stay with the event owner.

### 10.3 RSVP reminders (L-20, A-02, ADR-006 Amendment 1)

- The host picks a schedule (for example 7 days and 2 days before the RSVP deadline) within the frequency limits the admin sets.
- The platform prepares reminders for non-responders. They are sent through a reminder tap queue (the §10.1 UI filtered to non-responders, with reminder text) or by email auto-send.
- Guests who responded in the meantime are skipped automatically. The page lists each reminder's status.

### 10.4 Shagun payee and ledger (OD-04, ADR-007 Amendment 3, ADR-019)

- **Payee setup.** The host enters a UPI ID. The server verifies the payee name and the UI shows "Guests will see: goes to Rohan Mehta, verified".
- **Changing the UPI ID** needs step-up re-authentication, then a 24 h cooling period with alerts on every channel. The UI shows the active payee and the cooling end time from the server.
- New events show the gifting cool-down from the server.
- **Shagun ledger.** Guest declarations (amount, message, name or anonymous, time) with "Received" and "Not received" actions. Declared and host-confirmed totals are shown separately and never summed as "received". CSV export. It is a record only: no balance, no fee.

### 10.5 Music (L-5)

The host chooses a track from the copyright-free library, previews it and sets it for the event. The licence reference is shown. "Reset" returns to the template default.

### 10.6 Guests: ceremonies and names

- **Per-guest ceremony ticks** (L-2, FR-GST-09), with bulk ticks by group. The guest's invitation, RSVP and calendar follow these ticks (§4.5).
- **Transliteration review** (L-3). For each enabled invitation language the table shows each guest's name in that script with a confidence chip. A filter shows "Needs review". An inline edit becomes a host override that re-runs never replace; "Reset to automatic" removes it.

### 10.7 Thank-you and memories (L-4)

- The platform sends thank-you and memories automatically, only to guests who interacted (shagun, photo upload, social features).
- The event overview shows who qualifies and the status per channel: on the page for everyone, and WhatsApp or email only where the guest ticked consent.
- The host can preview and edit the text.

### 10.8 Children's events (L-9, ADR-009 Amendment 2)

The wizard asks whether the event features a child. A parental consent tick for the child's details and photos records the parent's responsibility ⚖. Flagged events emit only essential analytics and never profile the child.

## 11. Admin consoles (`admin.invitationhub.site`)

### 11.1 Hooks manager and promo page builder (ADR-018)

- **Hooks:** a list of placements with on/off switches; variants per language with translation status; A/B split; schedule and audience rules; preview in a guest frame with sample data; publish with audit. New placements are data, rendered by registered slot components.
- **Social-proof tokens:** the editor offers only tokens backed by a rollup, each with its definition and current value.
- **Promo pages:** a block palette, per-language versions, mobile and in-app preview, A/B variants and publish.
  - Testimonials require the consented flag.
  - A countdown block requires a real end time.

### 11.2 Risk tab and investigation (L-18, ADR-019)

- **Risk list:** score, band, subject (account or event), top signals with evidence, age and status. Filters by band, signal and date.
- **Case view:** evidence panels; a timeline; linked accounts; events; link and guest velocity charts; reports; payee verification; payments (IDs masked); similar cases; notes.
- **Deep investigation:** analytics drill-downs from `docs/analytics/ANALYTICS_ARCHITECTURE.md` §10. Exports need a reason and are audited. Personal data is masked by default, with per-field reveal on a stated reason.
- **Actions:** "Stop event" (one click plus a reason and step-up, `events.suspend`), "Clear" and "Watch".
- **The system never stops an event by itself**, and nothing in the UI delays host links.

### 11.3 Gateway switch panel (OD-23, R-2)

- **Provider cards** for Cashfree, Razorpay and PayU: health, success rate over the last 15 minutes, latency, last webhook time.
- **Routing table:** per method (UPI, cards, netbanking, wallets) → provider.
- **Switch or start a gateway in one click.** That creates a request; a second admin approves it (maker-checker), and it takes effect for new checkouts at once, without the website stopping.
- **Kill switch:** one person can disable a provider immediately. A banner shows "review required within 24 h" until a second admin reviews it.
- **Failover log:** automatic failovers from health checks.
- An info note states that refunds and disputes stay on the original gateway. Payout providers have their own tab.

### 11.4 Mismatch tab (L-12, ADR-020)

- **Table** of influencers with verification status `MISMATCH`: signup name and email, social handles, the PAN name (PAN masked), the bank or UPI holder name, the match score, failed checks, and duplicate links.
- **Actions:** contact (email, phone if given), Approve, Reject, Request new details, Note. Approval follows maker-checker where the admin configures it.
- **Evidence** is decrypted on demand with a reason, and the access is audited.

### 11.5 Moderation (L-10, L-19)

- **Reports queue** with SLA timers (IT Rules).
- **Upload-scan appeals:** images blurred by default with click-to-reveal. CSAM hash matches never appear here; they follow the restricted admin path.
- **Threshold editor:** shows the effect on the evaluation set (false-positive and miss rates) before saving (`docs/ai/AI_EVALUATION.md` §7).
- **Toggle:** "Hide reported photos pending review" (on by default).

### 11.6 Pricing toolkit, languages and music (L-8, OD-10, L-5)

- **Pricing toolkit:** MRP and strike-through, % and flat discounts, coupons, promo codes, flash and festival sales with real end times, early-bird and scheduled price rises, bundles, first-purchase offers, referral and influencer codes, real limited-quantity offers, region and language pricing. Validation:
  - The strike-through price is computed by the server (the lowest real price of the last 30 days). There is no field to type a reference price.
  - A countdown needs a real end time and never resets.
  - A limited-quantity offer needs a real server counter. There is no field for a stock number.
- **Languages:** add, enable per surface, order, fonts, translation progress.
- **Music library:** upload tracks with licence references; the licence check status blocks publishing.

### 11.7 Payouts (OD-09a, L-13)

- The **AUTO / MANUAL** toggle uses maker-checker.
- Each payout shows its **proof bundle**: captured and reconciled payment, refund window passed, no chargeback, valid attribution, fraud checks, PAN and bank verified, TDS at 2%. The admin can cross-verify it.
- The statement shows the transfer fee (₹3-5, admin-changeable) deducted from the influencer's payout.

## 12. Partner portal (`partners.invitationhub.site`)

### 12.1 Instant signup (L-12, L-14, ADR-020)

- One screen: email or Facebook, display name, optional social handles (Instagram, Facebook, YouTube, other), agreement acceptance, Turnstile.
- The next screen shows the promo code, referral link and QR code, with copy and share actions. No KYC and no waiting for approval.

### 12.2 Verification at payout

- It is triggered at the first payout request (an admin setting).
- **Form:** PAN, then a bank account (account number and IFSC) **or** a UPI ID. The reason is explained in plain language: tax deduction (TDS) needs a PAN, and the payout goes to an account in the same name.
- **Result states:** `AUTO_APPROVED` (payout proceeds), `MISMATCH` ("We could not match the names. Our team will contact you"), `REJECTED` with a reason. The PAN is shown masked after submit.

### 12.3 Collaboration and marketing kit

- **Campaigns:** brief, deliverables, InvitationHub social channels to promote, submit a post link, status.
- **Marketing kit:** assets and captions with the ASCI disclosure helper (`#ad` / "Paid partnership" reminder), deep links and QR codes.
- **Gamification:** tiers, leaderboards and bonuses as configured by the admin.

## 13. Authentication UI (L-15, ADR-014 Amendment 2)

- **Customer and partner realms:** email with password or magic link, and "Continue with Facebook". Google sign-in and phone OTP buttons render only when the admin switches them on; neither is used at launch.
- **Turnstile** on signup and login (L-16).
- A magic-link email also carries a one-time code, so a host who opens the email in another browser or an in-app browser can type the code instead.
- Facebook Login asks only for email and public profile. Accounts link only by verified email.
- **Staff realm:** email + password with mandatory TOTP or passkey; no self-signup.
- **Step-up re-authentication** dialogs guard the UPI payee change, payout details, refund approval, commission rules and role grants.
