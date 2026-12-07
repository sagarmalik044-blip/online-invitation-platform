# Endpoint Catalogue: Release R1

Owner: Agent 05. Status: Proposed, contract v1 draft (updated for T-029 and T-037). Paths are relative to `/v1`. Conventions are in `API_CONVENTIONS.md`. R1 is the launch release.

**Hostnames (ADR-002 Amendment 4).** Browsers never call `apps/api` directly. Each site forwards same-origin `/api/v1/*` to the API, and the realm comes from the hostname.

| Realm | Browser address | Notes |
|---|---|---|
| Customer (host) | `https://invitationhub.store/api/v1/*` | Website, marketplace, dashboard, studio, checkout. `www.` redirects. |
| Guest | `https://invite.invitationhub.store/api/v1/*` | No guest cookies; a logged-in host's browser also sends the privilege-free host viewer hint cookie (ADR-002 Amendment 6, L-27). Guest link `https://invite.invitationhub.store/{event-slug}/{token}`, short alias `/i/{token}`, gallery `/{event-slug}/{token}/gallery`. After the link lifetime the same URL shows the promo page. |
| Staff | `https://admin.invitationhub.site/api/v1/*` | Staff realm, MFA |
| Partner | `https://partners.invitationhub.site/api/v1/*` | Influencer realm |
| Webhooks | `https://api.invitationhub.store/v1/webhooks/*` | Providers only |
| Media | `https://media.invitationhub.store/...` | Signed media URLs only, issued by the endpoints below |

`Pub` endpoints are reachable through any of the sites above.

**Column meanings:**
- **Realm:** `C` customer (host), `S` staff (role in brackets), `P` partner, `G` guest token, `Svc` service-only, `Pub` public (no auth), `WH` webhook.
- **Idem:** `K` means an `Idempotency-Key` is required; `N` means naturally idempotent (PUT, or a state transition by compare-and-set); `-` means not applicable.
- **Rate:** the class from conventions §7.
- **†** means a Cloudflare Turnstile token is required in `X-Captcha-Response` (L-16).
- **‡** (staff and partner tables) means **step-up** re-authentication is required.

Endpoints deferred beyond R1 are listed only in §17. Sections 18-27 were added by T-029 and section 28 by T-037; all are part of the R1 contract.

## 1. Auth and session (`auth`)

Better Auth is mounted under `/v1/auth/*`. The contract-relevant operations are below. The same customer endpoints serve the partner realm on `partners.invitationhub.site`.

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/auth/sign-up/email` † | Pub | - | signup | `{email, password, name, consents[]}` → `202` (verification email sent). The response is always generic. | AUTH-01 |
| POST | `/auth/sign-in/email` † | Pub | - | auth | `{email, password}` → session cookie (via BFF) or `MFA_REQUIRED` | AUTH-01, 05 |
| POST | `/auth/sign-out` | C/S/P | N | user-write | → `204`, session revoked | AUTH-05 |
| POST | `/auth/password/forgot` † | Pub | - | auth | `{email}` → `202` (generic) | AUTH-03 |
| POST | `/auth/password/reset` | Pub | - | auth | `{token, newPassword}` → `204`, all sessions revoked | AUTH-03 |
| POST | `/auth/email/verify` | Pub | N | auth | `{token}` → `204` | AUTH-01 |
| GET | `/auth/session` | C/S/P | - | user-write | → `{user, realm, roles, mfa}` | AUTH-05 |
| POST | `/staff/auth/sign-in` | Pub (staff realm) | - | auth | `{email, password}` → `MFA_REQUIRED` challenge | AUTH-04, 08 |
| POST | `/staff/auth/mfa/verify` | Pub (staff realm) | - | auth | `{challengeId, totp \| passkeyAssertion}` → staff session | AUTH-04 |
| POST | `/staff/auth/step-up` | S | - | auth | `{totp \| passkey}` → `{stepUpAt}` | ADR-014 §6 |
| POST | `/auth/sign-in/magic-link` † | Pub | - | auth | `{email, callbackURL}` → `202` (generic) | AUTH-01, L-15 |
| GET | `/auth/magic-link/verify` | Pub | - | auth | `?token&callbackURL` → session cookie (via BFF). Single-use, short expiry. | AUTH-01, L-15 |
| POST | `/auth/sign-in/social` | Pub | - | auth | `{provider: facebook \| google, callbackURL}` → `{url}` (provider redirect). `google` returns `403 FEATURE_DISABLED` while its admin toggle is off. | AUTH-06, L-15 |
| GET | `/auth/callback/{provider}` | Pub | - | auth | OAuth callback (state + PKCE) → session. Accounts link by verified email only. | AUTH-06, L-15 |
| GET | `/auth/methods` | Pub | - | public-read | → `{methods[], turnstileSiteKey}` for the realm of the calling host, from admin toggles. Frontends never hard-code login methods. | L-15, R-1 |

**Phone OTP** has no endpoint in the R1 contract (L-15, ADR-014 Amendment 2). If the owner switches it on later, its endpoints are added additively together with a DLT-registered SMS provider.

## 2. Me, account, privacy rights (`users`, `privacy`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/me` | C | - | user-write | → profile | USER-01 |
| PATCH | `/me` | C | N | user-write | `{name?, phone?, locale?}` → profile | USER-01 |
| GET / PATCH | `/me/notification-preferences` | C | N | user-write | preferences per channel (in-app, email, web push; L-30) and category. A channel the admin has switched off is reported as unavailable and cannot be turned on. Email marketing preferences and the one-click unsubscribe below are unchanged. | NTF-04, NTF-05, NTF-08, L-30 |
| POST | `/me/exports` | C | K | bulk | → `202 {exportJobId}` (zip of the account's data) | USER-05 |
| GET | `/me/exports/{exportJobId}` | C | - | user-write | → `{status, downloadUrl?, expiresAt}` | USER-05 |
| POST | `/me/deletion` | C (step-up via password) | K | bulk | `{reason?}` → `{status: PENDING_DELETION, purgeAt}` | USER-06 |
| DELETE | `/me/deletion` | C | N | user-write | Cancels during the grace period → `204` | USER-06 |
| GET | `/privacy/notices/{audience}/current` | Pub | - | public-read | → `{noticeId, version, locale, body}` | ADR-009 |
| POST | `/privacy/consents` | C/G/Pub | N | guest-write | `{noticeVersionId, purposes[], messageTypes?[{type, channel}], granted}` → consent record. Consent is captured per message type (ADR-006 Amendment 1). | ANL-02, ADR-009 |
| POST | `/privacy/requests` | C/G/Pub | K | guest-write | `{type: access\|correct\|erase\|grievance\|nominate, contact, details}` → `{requestId, dueBy}`. Guests use this for erasure; there is no "remove me" list (L-11). | ADR-009 §5 |
| POST | `/unsubscribe/{unsubToken}` | Pub | N | guest-write | One-click unsubscribe (RFC 8058) → `204`. Email channel only; it is not a guest opt-out list. | NTF-04, ADR-006 |

## 3. Catalogue (`templates`, read side)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/templates` | Pub | - | public-read | `?q&filter[category,language,style,tier,priceMin,priceMax]&sort&cursor` → template cards with `price {mrp?, current, reference30dLow, currency, offer?{endsAt, remainingQty?}}` from the server. Countdowns and quantities are real (L-8). | MKT-01..03, 05 |
| GET | `/templates/{slug}` | Pub | - | public-read | → detail: versions summary, languages, variations, preview media, price, licence notes | MKT-04, 05 |
| GET | `/templates/{slug}/preview-data` | Pub | - | public-read | `?variation&locale` → sample data plus a pinned version reference for the renderer | MKT-04, REN-02 |
| GET | `/categories` | Pub | - | public-read | → category tree with counts | MKT-01 |
| GET | `/collections/{key}` | Pub | - | public-read | `featured\|trending\|premium` → template cards. "Trending" is computed from real data (T-007 §4). | MKT-06 |
| GET | `/me/templates` | C | - | user-write | → purchased or entitled templates | MKT-08 |

## 4. Pricing, quotes, orders, checkout (`promotions`, `orders`, `payments`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/quotes` | C | - | money | `{items:[{productId, qty}], couponCode?, applyCredits?, referralContext?, eventId?, billingState}` → `{quoteId, lines[], discount, creditsApplied, tax[], total, priceVersionIds, promotionVersionId?, expiresAt}` | PAY-01, PRM-01, 02 |
| POST | `/orders` | C | **K** | money | `{quoteId}` → `{orderId, orderNumber, status: PENDING_PAYMENT, provider: {name, checkoutParams, amountMinor, currency}}`. The provider comes from the current routing rules. Fails with `QUOTE_EXPIRED`, `COUPON_LIMIT_REACHED` or `OFFER_SOLD_OUT`. | PAY-02 |
| POST | `/orders/{orderId}/checkout-result` | C | N | money | `{provider, providerPaymentId, signature?}` → `{status}`. Triggers a server-side fetch from the order's provider; this is never the source of truth on its own. | PAY-03, 09 |
| GET | `/orders/{orderId}` | C | - | user-write | → order with lines, status, invoice link when PAID | PAY-08 |
| GET | `/me/orders` | C | - | user-write | Cursor list | PAY-08 |
| GET | `/orders/{orderId}/invoice` | C | - | user-write | → signed PDF URL (GST invoice, generated automatically) | PAY-08 |
| POST | `/orders/{orderId}/cancel` | C | N | money | Allowed only while PENDING_PAYMENT → `CANCELLED` (redemption and credits released) | PAY-09 |

## 5. Events (`events`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/events` | C | K | user-write | `{type, title, slug, startsAt{local,timeZone}, templateId?, childEvent: boolean, parentalConsent?: true}` → event (DRAFT). `parentalConsent` is required when `childEvent` is true (ADR-009 Amendment 2). | EVT-01 |
| GET | `/events` | C | - | user-write | `?filter[status]&cursor` → list | EVT-01 |
| GET | `/events/{eventId}` | C | - | user-write | → event + readiness checklist | EVT-01, 07 |
| PATCH | `/events/{eventId}` | C | N (If-Match) | user-write | hosts, venue (`placeId`, address, `mapsUrl` **https only**), contacts, privacy (`publicLink`, `passcode`), RSVP settings | EVT-01, 04 |
| POST | `/events/{eventId}/archive` | C | N | user-write | → ARCHIVED (links keep showing the friendly page) | EVT-02 |
| GET | `/events/{eventId}/stats` | C | - | user-write | → sent, opened, RSVP breakdown, blessings (from rollups) | EVT-07, ANL-06 |
| POST | `/events/{eventId}/reports` | C | K | bulk | `{type: guests\|rsvps\|blessings\|shagun}` → `202 {exportJobId}` (formula-safe CSV) | EVT-08, GST-11 |
| GET | `/events/{eventId}/calendar.ics` | C | - | user-write | ICS file | EVT-06 |
| POST | `/events/{eventId}/ceremonies` | C | K | user-write | `{name, kind, startsAt{local,timeZone}, endsAt?, venue?, dressCode?, sort}` → ceremony | EVT-03, L-2 |
| PATCH | `/events/{eventId}/ceremonies/{ceremonyId}` | C | N (If-Match) | user-write | partial → ceremony | EVT-03, L-2 |
| DELETE | `/events/{eventId}/ceremonies/{ceremonyId}` | C | N | user-write | → `204`; guest ticks for it are removed | EVT-03, L-2 |
| GET | `/events/{eventId}/link-lifetime` | C | - | user-write | → `{linksEndAt}` computed live from the admin setting (24 h after the event day ends by default) | L-1 |

## 6. Customization and publishing (`customization`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/invitation/draft` | C | - | user-write | → `{draftVersion, templateVersionId, variation, content, assets[], ETag}` | CUST-01 |
| PUT | `/events/{eventId}/invitation/draft` | C | N (**If-Match**) | user-write | Full draft (validated against the template's field schema) → new `ETag`. Autosave target. External links outside the admin allow-list return `LINK_NOT_ALLOWED`. | CUST-01, 03, 09 |
| GET | `/events/{eventId}/invitation/revisions` | C | - | user-write | Cursor list of autosave checkpoints and published versions | CUST-04 |
| POST | `/events/{eventId}/invitation/revisions/{revisionId}/restore` | C | K | user-write | → new draft equal to that revision | CUST-04 |
| POST | `/events/{eventId}/invitation/publish` | C | **K** | user-write | `{acknowledgeLinksSent?: boolean}` → `{invitationVersionId, diffSummary}`. Returns `PUBLISH_VALIDATION_FAILED` or `ENTITLEMENT_REQUIRED`. Warns when links already exist. | CUST-05, REN-07 |
| POST | `/events/{eventId}/invitation/unpublish` | C | N | user-write | → links show "temporarily unavailable" | CUST-05 |
| POST | `/events/{eventId}/assets` | C | K | upload | `{kind: cover\|photo, contentType (image only), bytes}` → presigned PUT. Every image passes the upload moderation scan (ADR-010 pipeline). | CUST-06, L-19 |
| POST | `/events/{eventId}/ai/extract-details` | C | K | ai | `{text? , assetId?}` → `202 {jobId}`; result is fetched via GET and never auto-applied | CUST-08, AI-02, 05 |
| GET | `/events/{eventId}/ai/jobs/{jobId}` | C | - | user-write | → `{status, fields{value, confidence, source}}` | AI-02 |

## 7. Guests (`guests`, `localization`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/guests` | C | - | user-write | `?q&filter[status,group,ceremony]&sort&cursor` → guests (**no token fields**) | GST-08 |
| POST | `/events/{eventId}/guests` | C | K | user-write | `{name, phone?, email?, group?, ceremonyIds?[], notes?}` → guest. Phone normalised to E.164; `DUPLICATE` returns the existing ID. | GST-01, 06, 07 |
| PATCH | `/events/{eventId}/guests/{guestId}` | C | N (If-Match) | user-write | partial → guest | GST-01 |
| DELETE | `/events/{eventId}/guests/{guestId}` | C | N | user-write | Soft delete; revokes the active link | GST-01, INV-03 |
| POST | `/events/{eventId}/guests:bulk-delete` | C | K | bulk | `{guestIds[]}` → `{deleted}` | GST-01 |
| PUT | `/events/{eventId}/guests/{guestId}/ceremonies` | C | N | user-write | `{ceremonyIds[]}` → the guest's function ticks. The guest view then contains only those sections. | GST-09, L-2 |
| POST | `/events/{eventId}/guests:set-ceremonies` | C | K | bulk | `{guestIds[], add[], remove[]}` → `{updated}` | GST-09, L-2 |
| GET | `/events/{eventId}/guests/{guestId}/transliterations` | C | - | user-write | → `{<script>: {text, source: ai\|host}}` | L-3 |
| PUT | `/events/{eventId}/guests/{guestId}/transliterations/{script}` | C | N | user-write | `{text}` → host override | L-3 |

## 8. Guest imports (`guests` + `ai`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/events/{eventId}/imports` | C | K | upload | `{fileName, contentType (csv\|xlsx; pdf\|image flagged), bytes, defaultCountry: "IN", attestation: true}` → `{batchId, uploadUrl}` | GST-02..05, ADR-009 |
| POST | `/events/{eventId}/imports/{batchId}/start` | C | N | user-write | → `202` (status PARSING) | GST-02 |
| GET | `/events/{eventId}/imports/{batchId}` | C | - | user-write | → `{status, counts{ok, warning, error, duplicate}, columnMapping, suggestedMapping}` | GST-05 |
| PUT | `/events/{eventId}/imports/{batchId}/column-mapping` | C | N | user-write | `{mapping}` → re-validate | AI-03 |
| GET | `/events/{eventId}/imports/{batchId}/rows` | C | - | user-write | `?filter[status]&cursor` → rows with issues, confidence and source span | GST-05, AI-05 |
| PATCH | `/events/{eventId}/imports/{batchId}/rows/{rowId}` | C | N | user-write | Edit values or `exclude` | GST-05 |
| POST | `/events/{eventId}/imports/{batchId}/rows/{rowId}/resolve-duplicate` | C | N | user-write | `{action: keep_both\|merge_into:{guestId}\|skip}` | GST-07 |
| POST | `/events/{eventId}/imports/{batchId}/commit` | C | **K** | bulk | → `{created, merged, skipped}` (one transaction) | GST-05, AI-05 |
| POST | `/events/{eventId}/imports/{batchId}/discard` | C | N | user-write | → DISCARDED; source file deleted | ADR-009 |

## 9. Personal links and sharing (`invitations`, `notifications`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/events/{eventId}/links:generate` | C | **K** | host-send | `{guestIds? (default all without active link)}` → `{generated, jobId?}` (async above 500). Never delayed by risk scoring. | INV-01 |
| GET | `/events/{eventId}/guests/{guestId}/link` | C | - | user-write | → `{linkId, url, state, createdAt, invitationVersionId}` (decrypted for the host; access-logged) | INV-01, 07 |
| POST | `/events/{eventId}/guests/{guestId}/link/revoke` | C | N | user-write | → REVOKED (old token shows the friendly page) | INV-03, 04 |
| POST | `/events/{eventId}/guests/{guestId}/link/regenerate` | C | K | user-write | → new link; old one becomes SUPERSEDED | INV-03 |
| GET | `/events/{eventId}/public-link` | C | - | user-write | → `{url, enabled}` (generic greeting link) | INV-10 |
| PUT | `/events/{eventId}/public-link` | C | N | user-write | `{enabled}` | INV-10 |
| POST | `/events/{eventId}/share-batches` | C | K | host-send | `{mode: tap_queue_whatsapp\|tap_queue_instagram\|tap_queue_messenger\|email_auto, guestIds[] \| all: true, messageTemplateId, locale?, attestation: true}`. **Tap-queue modes** → per-guest prepared messages with the personal link (`wa.me` deep link with text for WhatsApp; copy text and open the app for Instagram DM and Messenger); the host sends each one from their own app, and the platform never sends from it. **`email_auto`** → `202 {queued, skipped{noEmail, unsubscribed}}`; the platform sends the emails. SMS and the platform WhatsApp API are later admin toggles. | INV-07, 08, L-7 |
| GET | `/events/{eventId}/share-batches/{batchId}` | C | - | user-write | → items with status | INV-08 |
| POST | `/events/{eventId}/share-batches/{batchId}/items/{itemId}/mark-sent` | C | N | user-write | → host-marked sent | INV-08 |
| POST | `/events/{eventId}/guests/{guestId}/email-invite` | C | K | host-send | → queued email (dedicated subdomain, unsubscribe) | INV-07, ADR-006 |
| GET | `/events/{eventId}/share-batches/{batchId}/next` | C | - | user-write | → the next unsent item, so the tap queue advances automatically | INV-08, L-7 |

Email recipients are skipped only when they have no address or have used the per-email one-click unsubscribe (§2). There is no guest opt-out list and no opt-out exclusion (L-11).

## 10. Guest runtime (`invitations`, `rsvp`, `privacy`, `growth`, `media`, `gifts`): token realm

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/internal/links/{token}/resolve` | Svc | - | guest-read | `{token}` → `{state: ACTIVE\|REVOKED\|SUPERSEDED\|ENDED\|SUSPENDED, eventId, invitationVersionId, og{firstName, eventTitle, imageUrl, brandLine}, locale, promoPageKey?}`. `ENDED` (link lifetime passed, evaluated live) → the web app renders the promo page (§18). Other inactive states render the friendly variant. | INV-04, 05, L-1 |
| GET | `/guest-view/{token}` | G | - | guest-read | The per-guest data path (ADR-002 §7) → `{firstName, nameInScript?, salutation, group?, ceremonies[] (ticked only; sections and assets of other functions are never included), rsvp{state, deadline}, blessingsEnabled, shagunEnabled, galleryEnabled, musicEnabled, locale, viewerIsHost}`. `shagunEnabled` is true when the host has a verified UPI payee: shagun by direct UPI is R1, with no fee (OD-04). `viewerIsHost` is true only when a valid host viewer hint cookie belongs to the event's owner (ADR-002 Amendment 6, L-27); it grants nothing and only switches the gallery section to the locked host view (L-25: photo count, price tag, download control) while the admin setting `gallery.lock_for_host_on_guest_link` is on. The gallery endpoints below do not read the hint, and no download is ever served on the guest hostname (§10 notes). | INV-02, AUTH-07, L-2, L-27 |
| GET | `/guest/{token}/rsvp` | G | - | guest-read | → current RSVP | RSVP-02 |
| PUT | `/guest/{token}/rsvp` † | G | N | guest-write | `{response, ceremonyResponses?[], message?, consents?[{messageType: thank_you, channel: email\|whatsapp}]}` → RSVP. Fails with `RSVP_DEADLINE_PASSED`. | RSVP-01, 02, 03 |
| POST | `/guest/{token}/blessings` | G | K | guest-write | `{message, displayName \| anonymous}` → blessing (PENDING moderation by default) | GIFT-08 |
| POST | `/guest/{token}/report` † | G | K | guest-write | `{reason, details?}` → content report owned by trust-safety (SLA timer starts) | MR-16 |
| GET | `/guest/{token}/calendar.ics` | G | - | guest-read | ICS for the allowed ceremonies | EVT-06 |
| POST | `/guest/{token}/passcode` | G | - | auth | `{passcode}` → short-lived guest grant (for passcode-protected events) | EVT-04 |
| GET | `/public/events/{publicSlug}/view` | Pub | - | guest-read | → generic view (no guest data) | INV-10 |
| PUT | `/public/events/{publicSlug}/rsvp` † | Pub | K | guest-write | `{name, phone?, response}`. Only if the host enabled open RSVP. Never overwrites an existing token-held RSVP. | RSVP-06 |
| GET | `/guest/{token}/hooks` | G | - | guest-read | `?placement=post_rsvp_cta,post_gift_cta,footer_brand,gallery_brand,guest_offer` → active hook variants in the guest's locale (deterministic A/B per link), each with an opaque `referralContext`. Social proof only from real rollups. | EXP-08, GH-1 |
| GET | `/guest/{token}/music` | G | - | guest-read | → `{track{title, artist, durationMs}, url (signed, media.invitationhub.store), mutedByDefault}`. The mute button in a bottom corner is client-side. | L-5 |
| GET | `/guest/{token}/shagun` | G | - | guest-read | → `{enabled, payee{name, verified: true}, upiId, qrPayload, presets[], min, max}` ("goes to: <name>, verified"). Hidden while the payee is unverified or in cooling, or during the event's gifting cool-down. Never in the cached shell or OG tags. | GIFT-02, 09, OD-04 |
| POST | `/guest/{token}/shagun` | G | K | guest-write | `{amount?, message?, displayName \| anonymous}` → shagun ledger entry `DECLARED`. No payment passes through the platform. | GIFT-03, 05, OD-04 |
| GET | `/guest/{token}/gallery` | G | - | guest-read | `?cursor` → photos that passed the upload scan, with batch-signed preview URLs (5 min). There is no host approval step (L-28). Photos hidden pending review after a report, and removed photos, are not listed. Reachable only within the link lifetime (BR-72); afterwards the endpoint returns `410` with the promo variant. | SOC-01, MED-05, L-28 |
| POST | `/guest/{token}/gallery/uploads` | G | K | upload | `{contentType: image/jpeg\|image/png\|image/webp\|image/heic, bytes}` → `{mediaItemId, uploadUrl}` (presigned PUT to quarantine; images only, no other files) | SOC-02, MED-01, L-19 |
| POST | `/guest/{token}/gallery/uploads/{mediaItemId}/complete` | G | N | guest-write | → `202` (scan starts; a photo that passes is compressed lightly, and only the compressed photo is stored, L-24; size and quality are admin settings, see NFR WL-07) | MED-02, L-19, L-24 |
| GET | `/guest/{token}/gallery/uploads/{mediaItemId}` | G | - | guest-read | → `{status: PROCESSING\|READY\|REJECTED_SCAN, messageKey?}` (values of `MediaItemStatus`; UPLOADING and QUARANTINED show as PROCESSING). `READY` means the photo passed the scan and is in the guest gallery at once; there is no host approval (L-28). A content-policy rejection carries "this content violates the rules and cannot be shared". | L-19, L-28 |
| POST | `/guest/{token}/gallery/{mediaItemId}/report` † | G | K | guest-write | `{reason, details?}` → content report. The photo is hidden pending review by default (admin-switchable); the SLA timer starts. | SOC-06, L-19 |
| PUT / DELETE | `/guest/{token}/gallery/{mediaItemId}/like` | G | N | guest-write | Like or unlike (when the host enables reactions). Likes only; there are no comments on photos (L-29). | SOC-03, L-29 |
| DELETE | `/guest/{token}/gallery/{mediaItemId}` | G | N | guest-write | Uploader self-delete → `204`. Only the guest the token belongs to, and only for a photo that guest uploaded; any other photo returns `404 NOT_FOUND`. A photo removed after a download purchase is left out of the re-built export with no price adjustment (OD-08). | MED-06, BR-63, L-28 |

**Token format (ADR-002).** Every `{token}` path parameter in this section, and the web routes `/{event-slug}/{token}` and `/i/{token}`, is a 22-character base62 token (128-bit). It is resolved by `SHA-256(token)` against `guest_links.token_hash`. Anything else returns the uniform `404 NOT_FOUND` before any lookup. There is only one format (ADR-017).

**Guest data path.** The per-guest JSON is `GET /v1/guest-view/{token}`, the name used in ADR-002. All other guest actions use `/v1/guest/{token}/...`. There is no `/guest/{token}/view` path and no alias.

**Gallery on the guest hostname (L-25, L-27, L-28).** Guests keep the social gallery: view, upload, like and report on every photo (no comments, L-29). The locked host view on the guest link is a presentation switch driven by `viewerIsHost` in the guest-view payload; it needs no new guest endpoint and the hint grants nothing (ADR-002 Amendment 6). The soft lock is accepted by the owner (L-27): the gallery list endpoint above does not read the hint. Downloads are sold and served only on `invitationhub.store` against the host's real session (§27); no download, purchase or signed export URL is issued under the guest realm, and no guest endpoint accepts or returns one.

**No opt-out endpoint.** The guest opt-out list is not built (L-11, ADR-009 Amendment 2). Guests exercise their data rights through `POST /privacy/requests`.

## 11. Check-in: withdrawn

Day-of check-in is not an approved requirement (ADR-017). See `docs/product/PROPOSED_ADDITIONS.md`.

## 12. Blessings moderation (`rsvp` / blessings owner, see MODULE_SPECS)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/blessings` | C | - | user-write | `?filter[status]` → list | GIFT-08 |
| PATCH | `/events/{eventId}/blessings/{blessingId}` | C | N | user-write | `{status: APPROVED\|HIDDEN, displayPublic}` | GIFT-07, 08 |

## 13. Analytics (`analytics`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/collect` | Pub/G/C | - | collect | `{anonId, consentState, events:[{name, version, ts, props}]}` → `202`. Unknown events are dropped and counted. Hook exposures and clicks are catalogued events. | ANL-01, 02 |
| GET | `/events/{eventId}/analytics` | C | - | user-write | → event engagement funnel (send → open → RSVP) | ANL-06 |

## 14. Webhooks and health

Webhooks arrive on `https://api.invitationhub.store/v1/webhooks/*` only.

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/webhooks/payments/{provider}` | WH | provider event ID | webhook | `{provider}` is `cashfree`, `razorpay` or `payu`. Raw body, verified with that provider's signature scheme → `200` (inbox). | PAY-03, 04, OD-23 |
| POST | `/webhooks/payouts/{provider}` | WH | provider event ID | webhook | Payout status (processed, reversed, failed) → `200` (inbox) | PO-04 |
| POST | `/webhooks/email/{provider}` | WH | provider event ID | webhook | Delivery, bounce and complaint → suppression | NTF-02, ADR-006 |
| GET | `/health` | Pub | - | - | Liveness: `{status}` only, no integration details | n/a |
| GET | `/health/ready` | Svc | - | - | Dependency readiness for the orchestrator or load balancer | n/a |

## 15. Admin: staff realm (`admin` orchestrating module commands)

All admin routes require the staff realm and MFA. Access to customer data needs `X-Access-Reason`, and `‡` marks actions that need **step-up** re-authentication.

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET | `/admin/kpis` | admin, finance, marketing | - | `?from&to&filter[campaign,category,template,country]` → KPI tiles (rollups) | ADM-01, ANL-04 |
| GET | `/admin/users` · `/admin/users/{userId}` | admin, support | - | Search and profile with events, orders, refunds, audit | ADM-03 |
| POST | `/admin/users/{userId}/suspend` · `/reinstate` | admin, support | N | `{reason}` | ADM-03, USER-04 |
| POST | `/admin/users/{userId}/deletion` | admin ‡ | K | Starts the deletion workflow | ADM-03 |
| GET | `/admin/events` · `/admin/events/{eventId}` | admin, support | - | Oversight | ADM-04 |
| POST | `/admin/events/{eventId}/suspend` · `/reinstate` | admin ‡ | N | `{reason, riskCaseId?}`. Guest links show "unavailable". This is the only way an event is stopped; the system never stops one by itself (L-18). | ADM-04 |
| POST | `/admin/templates` | admin, designer | K | `{slug, categories[], languages[]}` → template (DRAFT) | ADM-02 |
| POST | `/admin/templates/{templateId}/versions` | designer | K | → `{versionId, packageUploadUrl}` | ADM-02, REN-01 |
| POST | `/admin/templates/{templateId}/versions/{versionId}/validate` | designer | N | → `202`; validation report (schema, assets, licences including music, budgets) | ADM-02, MR-10 |
| POST | `.../versions/{versionId}/submit-qa` · `/approve` · `/reject` | designer / admin | N | QA workflow (automatic test matrix and defect report); the approver must differ from the submitter | ADM-02, UJ-09, L-6 |
| POST | `.../versions/{versionId}/publish` | admin | K | `{canaryPercent?}` → PUBLISHED (immutable). Blocked while QA or the licence check fails. | ADM-02, L-6 |
| POST | `/admin/templates/{templateId}/unpublish` · `/archive` | admin | N | Existing events keep their pinned version | ADM-02 |
| PUT | `/admin/templates/{templateId}/merchandising` | marketing | N (If-Match) | `{featured, trendingEligible, premium, collections[]}` | ADM-02, MKT-06 |
| POST | `/admin/products/{productId}/prices` | marketing ‡ | K | `{mrpPaise?, basePaise, salePaise?, currency, validFrom, validTo?, region?, locale?, reason}` → new price version | PRM-01, ADR-008 |
| GET | `/admin/products/{productId}/prices` | marketing, finance | - | Version history plus the 30-day reference low | PRM-01 |
| POST | `/admin/promotions` | marketing ‡ | K | `{type: percent\|flat\|bundle\|first_purchase\|flash_sale\|early_bird\|limited_qty\|referral\|influencer, value, caps, window, limits, scope, codes[]?}` → promotion v1. Fake reference prices, resetting timers and fake stock are rejected by validation (L-8). | PRM-02 |
| POST | `/admin/promotions/{promotionId}/versions` | marketing ‡ | K | New version (future-dated) | PRM-02 |
| POST | `/admin/promotions/{promotionId}/deactivate` | marketing | N | `{reason}` | PRM-02 |
| POST | `/admin/quotes:preview` | marketing, finance | - | Same body as `/quotes` plus `asUserId?` → quote (not stored) | PRM-06 |
| GET | `/admin/orders` · `/admin/orders/{orderId}` | finance, support | - | Orders, payments (with provider), refunds | ADM-05 |
| POST | `/admin/orders/{orderId}/refunds` | support (request), finance (approve) | K | `{amount, reason}` → refund REQUESTED; a separate finance approval is required. Refunds run on the original gateway. | PAY-06 |
| POST | `/admin/refunds/{refundId}/approve` · `/reject` | finance ‡ | K | Maker-checker: the approver must differ from the requester | PAY-06 |
| GET | `/admin/reconciliation/runs` · `/{runId}` | finance | - | Mismatches and their status, per provider | PAY-07 |
| GET / POST | `/admin/flags` · `/admin/flags/{key}/versions` | admin ‡ | K | Create flag; publish a version (targeting) | FF-01, 03 |
| POST | `/admin/flags/{key}/rollback` | admin ‡ | K | `{toVersion}` | FF-03 |
| GET | `/admin/audit` | admin, finance (scoped) | - | `?actor&action&target&from&to&cursor` | AUD-02 |
| GET / POST / DELETE | `/admin/staff` · `/admin/staff/{staffId}/roles` | super_admin ‡ | K | Grant or revoke staff roles | USER-02 |
| GET | `/admin/trust-safety/reports` · `POST /{id}/decide` · `POST /admin/trust-safety/takedowns` · `POST /admin/trust-safety/takedowns/{id}/lift` | support, admin (law-enforcement/CSAM: admin ‡) | K | trust-safety queue for invitations and photos, with SLA status (MR-16, IT Rules timers) and scan results | ADM-04 |
| GET | `/admin/privacy-requests` · `POST /{id}/complete` | support | N | Rights requests with an SLA clock | ADR-009 |
| GET / PUT | `/admin/settings/link-lifetime` | admin ‡ (PUT) | K | `{hoursAfterEventDayEnd}` (default 24) → new version; applies live to existing events | L-1 |
| GET / PUT | `/admin/settings/login-methods` | admin ‡ (PUT) | K | `{realm, methods{emailPassword, magicLink, facebook, google}, turnstile{forms[], outageMode}}` | L-15, L-16 |
| GET / PUT | `/admin/settings/retention` | admin ‡ (PUT) | K | Guest data days, raw analytics months, template refund days. Values below the legal minimum are rejected. | L-23 |
| GET / PUT | `/admin/trust-safety/settings` | admin ‡ (PUT) | K | `{hideReportedPhotosByDefault, classifierThresholds, linkAllowList[]}` | L-19 |
| PUT | `/admin/seo/ai-crawlers` | admin, marketing | N | `{enabled}` for marketing pages; guest and app pages stay blocked | L-21 |

## 16. Contract notes

- Guest endpoints never return phone numbers, emails, other guests' data, token hashes or ciphertexts, or the sections and assets of functions the guest is not invited to.
- Host endpoints return link URLs only from the dedicated `/link` endpoint, which is access-logged. They are never included in list responses.
- Every list endpoint is cursor-paginated. The guest list has no hard 500 cap.
- User-facing text in responses is a translation key or admin-managed content, never a literal in code (R-1).
- PAN appears only masked in any response, for any realm. Bank and UPI details appear masked.
- No endpoint lets the system stop an event; only staff can call the suspend commands.

## 17. Deferred beyond R1 (not in the v1 R1 contract)

| When | Endpoints |
|---|---|
| R2 | AI chat assistant |
| R2 | Support tickets |
| R2 | SEO/GEO control centre APIs (the AI-crawler toggle is R1, §15) |
| R2-R3 | Advanced analytics APIs |
| Later option (admin toggle) | Platform WhatsApp API and SMS sending; phone OTP sign-in (needs a DLT SMS provider) |
| Later option (flag) | Video upload and playback (OD-13) |
| After scale, with counsel ⚖ | G2 gift settlement and gift fee rules; revenue-share rule versions (`/admin/revenue-rules`), which have no active rule at launch (no gift fee, no media-owner share) |
| Design pending (L-14) | Affiliate suite extras: tiers, leaderboards, bonuses |

**Moved into R1 by T-029:** shagun (§10, §26), photo gallery and downloads (§10, §27), ceremonies and per-guest access (§5, §7), co-hosts (§22), the Google sign-in toggle (§1), the influencer programme with referral links, commissions and payouts (§20).

**Moved into R1 by T-037:** in-app host notices (FR-NTF-05 is now P1, L-30) and web push (NTF-08, L-30), both in §28. The uploader self-delete route `DELETE /guest/{token}/gallery/{mediaItemId}` (BR-63, confirmed in L-28) was missing from the catalogue and is added in §10.

**Removed by T-037:** `POST /guest/{token}/gallery/{mediaItemId}/comments` (SOC-04; photos have likes only, L-29); the host gallery approval mode (`approval: auto|manual` in the gallery settings) and the host's approve and reject statuses on a photo (L-28).

**Removed by T-029:** phone-OTP endpoints, royalty endpoints (none remain), the guest opt-out ("remove me") endpoint and opt-out filters, the `whatsapp_assisted` and `sms_link` share modes (replaced by `tap_queue_whatsapp`, `tap_queue_instagram`, `tap_queue_messenger`, `email_auto`), `/guest/{token}/view` (now `/guest-view/{token}`), `/webhooks/razorpay` (replaced by `/webhooks/payments/{provider}`).

## 18. Growth: promo pages, hooks, host credits (`growth`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/promo-pages/{key}` | Pub | - | public-read | `?locale&context=post_event&referralContext?` → `{blocks[] (benefits, offers, social proof from real data), funnel{steps[]}, experimentVariant}`. Served on the guest URL after the link lifetime; the web app maps the token to `promoPageKey` server-side, and the page carries no guest data. Cacheable per locale. | L-1, S-01 |
| GET | `/me/credits` | C | - | user-write | → `{balance, entries[] (granted, redeemed, reversed, expiresAt)}`. Closed-loop platform credit; cannot be withdrawn. | GH-1 |

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET / POST | `/admin/growth/hooks` | marketing | K | List; create `{placement, name, enabled, targeting{eventTypes[], locales[]}}`. Placements: `preview_card_brand`, `post_rsvp_cta`, `post_gift_cta`, `footer_brand`, `gallery_brand`, `guest_offer`. | EXP-08 |
| PATCH / DELETE | `/admin/growth/hooks/{hookId}` | marketing | N | `{enabled, order, targeting}`; DELETE archives | EXP-08 |
| POST | `/admin/growth/hooks/{hookId}/variants` | marketing | K | `{locale, text, cta{labelKey, target}, socialProof?{metric, floor}}` → draft variant | EXP-08 |
| PATCH | `/admin/growth/hooks/{hookId}/variants/{variantId}` | marketing | N (If-Match) | Edit text, toggle | EXP-08 |
| POST | `/admin/growth/hooks/{hookId}/publish` | admin | K | Publishes the current variants; preview-card images regenerate | EXP-08 |
| POST | `/admin/growth/experiments` | marketing | K | `{hookId, variantIds[], split[], metric, startAt, endAt?}` → experiment | EXP-08 |
| GET | `/admin/growth/experiments/{experimentId}` | marketing, admin | - | → results from rollups (exposures, clicks, conversions, confidence) | EXP-08 |
| POST | `/admin/growth/experiments/{experimentId}/stop` · `/promote` | admin | N | Stop, or promote the winning variant | EXP-08 |
| GET / POST / PATCH | `/admin/growth/promo-pages` · `/{pageId}` · `/{pageId}/blocks` | marketing | K | Draft promo pages and their blocks per language | L-1 |
| POST | `/admin/growth/promo-pages/{pageId}/publish` | admin | K | → published version; caches purged | L-1 |
| PUT | `/admin/growth/reward-rules` | marketing ‡ | K | `{rewardAmount, expiryDays, guestOfferPromotionId, enabled}` → new version | GH-1 |

## 19. Risk and investigation (`risk`): staff realm

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET | `/admin/risk/cases` | admin, support | - | `?filter[status,severity,signal,subjectType]&sort=-score&cursor` → Risk tab: score, top signals with evidence summary, subject, age | L-18 |
| GET | `/admin/risk/cases/{caseId}` | admin, support | - | → case detail: score history, every signal with its evidence, linked entities (host, events, UPI payee, links), notes, timeline. Needs `X-Access-Reason`. | L-18 |
| PATCH | `/admin/risk/cases/{caseId}` | admin | N (If-Match) | `{status: OPEN\|INVESTIGATING\|ACTIONED\|DISMISSED\|CLOSED, assigneeId?}` (`RiskCaseStatus`) | L-18 |
| POST | `/admin/risk/cases/{caseId}/notes` | admin, support | K | `{text}` | L-18 |
| POST | `/admin/risk/investigations` | admin | - | `{subject{type: user\|event\|influencer (`RiskSubjectType`), id}, views[]: link_velocity\|send_pattern\|open_geo\|rsvp_pattern\|report_timeline\|payee_changes\|related_accounts, from, to}` → aggregated views. Read-only, access-logged with `X-Access-Reason`; never returns raw tokens or full phone numbers. | L-18 |
| POST | `/admin/risk/cases/{caseId}/stop-event` | admin ‡ | K | `{eventId, reason}` → `events.suspend`, the same command as `/admin/events/{eventId}/suspend`. Only a staff actor can call it. | L-18, ADM-04 |
| GET / POST | `/admin/risk/rules` | admin (POST ‡) | K | Versioned soft-limit rules: soft thresholds, bot-speed hard limits, signal weights, sensitive-name lists | L-17 |

## 20. Influencers, partner portal and payouts (`affiliates`, `influencers`, `commissions`, `payouts`)

Partner realm on `partners.invitationhub.site`. Sign-up uses `/auth/sign-up/email` † or `/auth/sign-in/social` (Facebook) from §1, with no KYC.

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/partner/onboarding` | P | K | user-write | `{displayName, socialProfiles?[{network, handle, url?}], agreementVersionId, disclosureAck: true}` → `{influencerId, promoCode, referralLink, qrUrl}` **at once** | L-12, L-14, INF-01, 03 |
| GET / PATCH | `/partner/profile` | P | N | user-write | Profile and social profiles on any network | INF-01 |
| GET | `/partner/dashboard` | P | - | user-write | Clicks, sign-ups, purchases, commission by state, payouts (from ledger and attribution tables) | INF-06 |
| GET / POST | `/partner/links` | P | K | user-write | Deep links and QR codes for templates and campaigns | INF-05 |
| GET | `/partner/verification` | P | - | user-write | → `{status: NOT_REQUIRED\|PENDING\|AUTO_APPROVED\|MISMATCH\|APPROVED\|REJECTED, required, panMasked?, payoutMethodMasked?, reasons[]?}` | L-12 |
| POST | `/partner/verification` | P (MFA, step-up) | K | money | `{pan, nameAsPerPan, payoutMethod: {type: bank, accountNumber, ifsc} \| {type: upi, vpa}}` → `202 {verificationId, status: PENDING}`. Fields are encrypted on receipt, never logged and never echoed. | L-12, INF-04 |
| GET | `/partner/payouts` · `/partner/payouts/{payoutId}` | P | - | user-write | Statements with gross, TDS, transfer fee and net | PO-01, 05, L-13 |
| POST | `/partner/payout-requests` | P (MFA) | K | money | `{amount?}` → request. `422 VERIFICATION_REQUIRED` before the first verification. | PO-02 |
| GET | `/partner/collab-campaigns` | P | - | user-write | Open campaigns promoting InvitationHub's own social channels | L-14 |
| POST | `/partner/collab-campaigns/{campaignId}/submissions` | P | K | user-write | `{network, postUrl, disclosureConfirmed: true}` → submission PENDING_REVIEW (URL safety-checked) | L-14 |

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET | `/admin/influencers` · `/admin/influencers/{influencerId}` | marketing, admin, finance | - | List and profile (PAN masked) | INF-02 |
| POST | `/admin/influencers/{influencerId}/suspend` · `/reinstate` | admin | N | `{reason}` | INF-02 |
| GET | `/admin/influencers/verifications` | finance, admin | - | `?filter[status]=MISMATCH&cursor` → **mismatch tab**: sign-up details, contact, each check result, provider reference IDs, timestamps; PAN masked | L-12 |
| POST | `/admin/influencers/verifications/{verificationId}/decide` | finance, admin ‡ | K | `{decision: APPROVED\|REJECTED, reason}` | L-12 |
| GET / POST / PATCH | `/admin/collab-campaigns` · `/{campaignId}` | marketing | K | Campaigns: channel, brief, dates, reward reference | L-14 |
| GET | `/admin/collab-campaigns/{campaignId}/submissions` | marketing | - | Review queue | L-14 |
| POST | `/admin/collab-submissions/{submissionId}/decide` | marketing | K | `{status: APPROVED\|REJECTED, reason}` | L-14 |
| POST | `/admin/commission-agreements` · `/{agreementId}/versions` | finance ‡ | K | Rates per influencer, template and campaign (versioned) | COM-01 |
| GET | `/admin/payouts` · `/admin/payouts/{payoutId}` | finance | - | `?filter[status]=HELD` and others | PO-03 |
| GET | `/admin/payouts/{payoutId}/proof-bundle` | finance, admin | - | → each check with its result, gateway and settlement IDs, timestamps | PO-07 |
| POST | `/admin/payouts/{payoutId}/approve` · `/reject` | finance ‡ | K | MANUAL mode or held payouts; the approver differs from the requester | PO-03 |
| GET / POST | `/admin/payouts/mode` · `/admin/payouts/mode/changes/{changeId}/approve` | admin, finance ‡ | K | `{mode: AUTO\|MANUAL, autoCaps?}` proposed by one person and approved by another | PO-06 |
| POST | `/admin/payout-fee-rules` | finance ‡ | K | `{method, feeMinor, borneBy: PAYEE, validFrom}` → new version | L-13 |

## 21. Payment gateways (`payments`): staff realm

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET | `/admin/payments/providers` | admin, finance | - | → per provider: enabled, role (primary, secondary, optional), methods, health, kill-switch state, which secrets are present (names only, never values) | OD-23 |
| PUT | `/admin/payments/providers/{provider}/config` | admin ‡ | K | `{enabled, methods[], contractRef?}` → proposed change, with the same maker-checker as routing. Enabling PayU requires `contractRef` (signed 0% quote). | OD-23 |
| GET | `/admin/payments/routing` | admin, finance | - | → current routing per method and pending changes | R-2 |
| POST | `/admin/payments/routing/changes` | admin, finance ‡ | K | `{rules: [{method: upi\|card\|netbanking\|wallet, order: [provider, …]}], reason}` → change PENDING_APPROVAL. The one-click switch is a preset ("make X primary"). | R-2 |
| POST | `/admin/payments/routing/changes/{changeId}/approve` · `/reject` | admin, finance ‡ (≠ proposer) | K | Approval applies the routing to new checkouts and payout batches at once, without downtime | R-2 |
| POST | `/admin/payments/providers/{provider}/kill-switch` | admin ‡ | K | `{reason}` → provider disabled immediately by one person; a review is due within 24 h | OD-23 |
| POST | `/admin/payments/kill-switches/{killSwitchId}/review` | admin, finance ‡ (≠ activator) | K | `{decision, notes}`: the decision is keep (the gateway stays KILLED) or restore (back to its earlier state); a request value, not a stored enum: the review is kept in `kill_switch_reviewed_by` and `kill_switch_reviewed_at` of `provider_configs` and in `audit_log` | OD-23 |
| GET | `/admin/payments/health` | admin, finance | - | `?provider&method&from&to` → health samples and failover history | OD-23 |

## 22. Co-hosts (`tenants`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/cohosts` | C | - | user-write | → co-hosts and pending invites with permissions | USER-03, L-20 |
| POST | `/events/{eventId}/cohosts/invites` | C (owner) | K | user-write | `{email, permissions[]}` → invite, emailed, expiring in 7 days (admin-set) | USER-03, L-20 |
| DELETE | `/events/{eventId}/cohosts/invites/{inviteId}` | C (owner) | N | user-write | → `204` | USER-03 |
| POST | `/cohost-invites/{inviteToken}/accept` | C | N | user-write | → membership. The invite token is single-use and separate from guest tokens. | USER-03 |
| PATCH | `/events/{eventId}/cohosts/{memberId}` | C (owner) | N | user-write | `{permissions[]}` from `guests.view`, `guests.edit`, `content.edit`, `links.share`, `rsvp.view`, `shagun.view`, `gallery.moderate` | USER-03 |
| DELETE | `/events/{eventId}/cohosts/{memberId}` | C (owner) | N | user-write | → `204`; access ends at once | USER-03 |

## 23. Reminders and thank-you (`notifications`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET / PUT | `/events/{eventId}/reminders` | C | N | user-write | `{enabled, offsets[] (within admin bounds), modes[]: tap_queue_whatsapp\|tap_queue_instagram\|tap_queue_messenger\|email_auto, quietHours?}` → reminder schedule | RSVP-05, L-20 |
| GET | `/events/{eventId}/reminders/runs` | C | - | user-write | → prepared tap-queue batches and email counts per run | RSVP-05 |
| GET / PUT | `/events/{eventId}/thank-you` | C | N | user-write | `{enabled, messageTemplateId?, memories: boolean}`. Recipients are always computed: only guests who interacted, and messages only with consent. | L-4 |
| GET | `/events/{eventId}/thank-you/dispatches` | C | - | user-write | → per guest: interaction, channel (page, email), status | L-4 |
| GET | `/guest/{token}/thank-you` | G | - | guest-read | → on-page thank-you and memories for a guest who interacted | L-4 |

## 24. Music (`media`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/music` | C | - | user-write | `?filter[mood,occasion,language]&cursor` → library tracks `{trackId, title, artist, durationMs, previewUrl (signed)}`; copyright-free and licence-checked | L-5 |
| GET / PUT | `/events/{eventId}/music` | C | N | user-write | `{trackId \| useTemplateDefault: true \| off: true}` → event music | L-5 |

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| GET / POST | `/admin/music` | designer, admin | K | `{title, artist, licenceId, mood[], contentType, bytes}` → `{trackId, uploadUrl}`; rejected unless the licence is valid | L-5, MR-10 |
| PATCH | `/admin/music/{trackId}` | designer, admin | N | `{active, tags}`; retiring a track falls events back to the template default | L-5 |
| PUT | `/admin/templates/{templateId}/versions/{versionId}/music` | designer | N | `{trackId}` → template default music (licence checked before publish) | L-5 |

## 25. Languages and translations (`localization`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/languages` | Pub | - | public-read | → enabled languages `{code, nativeName, script, dir, order}` plus the switcher config `{position, glowMs, enabled}` | EXP-05, 07 |
| GET | `/translations/{locale}/{namespace}` | Pub | - | public-read | → published bundle (versioned `ETag`, cacheable) | EXP-05 |

| Method | Path | Roles | Idem | Request → Response | FR |
|---|---|---|---|---|---|
| POST | `/admin/languages` | admin ‡ | K | `{code, nativeName, script, dir, fallback}` → language, disabled until its bundle passes the completeness check | OD-10 |
| PATCH | `/admin/languages/{code}` | admin | N | `{enabled, order}` | OD-10 |
| PUT | `/admin/languages/switcher` | admin, marketing | N | `{position, glowMs, enabled}`. The glow stops after it runs, and reduced motion is respected. | OD-10a, EXP-07 |
| GET | `/admin/translations` | marketing, designer | - | `?locale&namespace&filter[status: missing\|draft\|published]&q&cursor` | EXP-05 |
| PUT | `/admin/translations/{locale}/{key}` | marketing, designer | N (If-Match) | `{text}` → draft entry | EXP-05 |
| POST | `/admin/translations/{locale}/publish` | admin | K | → new bundle version; caches purged | EXP-05 |

Host overrides of name transliterations are in §7.

## 26. Shagun ledger and UPI payee (`gifts`)

The ledger is a record only. No money moves through the platform and no fee is charged (OD-04). The guest side is in §10.

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET / PUT | `/events/{eventId}/gifting-settings` | C (owner) | N | user-write | `{enabled, payeeId, presets[], min, max, showAmountsPublicly: false}` | GIFT-01, 07 |
| GET | `/me/upi-payees` | C | - | user-write | → `{payeeId, upiIdMasked, verifiedName, status: PENDING_VERIFICATION\|COOLING\|ACTIVE\|SUPERSEDED\|DISABLED (`HostUpiPayeeStatus`), coolingEndsAt?}` | GIFT-10 |
| POST | `/me/upi-payees` | C (step-up) | K | money | `{upiId}` → payee PENDING_VERIFICATION. The verified name is what guests see. | GIFT-01, 10 |
| POST | `/me/upi-payees/{payeeId}/replace` | C (step-up) | K | money | `{upiId}` → new payee in a 24 h cooling period, with alerts on all channels; the old payee stays active until then | GIFT-10 |
| GET | `/events/{eventId}/shagun-ledger` | C (owner; co-host with `shagun.view`) | - | user-write | `?filter[hostConfirmation,source]&cursor` → entries `{amount, guestName, message, source: GUEST_DECLARED\|HOST_RECORDED (derived: guest-declared entries carry `guestId`), hostConfirmation: UNCONFIRMED\|RECEIVED\|NOT_RECEIVED (`ShagunConfirmation`)}` with declared and confirmed totals kept separate | GIFT-06 |
| POST | `/events/{eventId}/shagun-ledger` | C | K | user-write | `{guestId?, name?, amount, note?}` → host-recorded entry (no payment-mode column exists in `shagun_ledger`) | GIFT-06 |
| PATCH | `/events/{eventId}/shagun-ledger/{entryId}` | C | N | user-write | `{hostConfirmation: RECEIVED\|NOT_RECEIVED}` | GIFT-06 |

## 27. Photo gallery and downloads (`media`, `trust-safety`, `media-sales`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET / PUT | `/events/{eventId}/gallery-settings` | C | N | user-write | `{enabled, guestUploads, reactions}`. There is no approval mode: a photo that passes the upload scan appears in the guest gallery at once (L-28). | SOC-05, L-28 |
| GET | `/events/{eventId}/gallery` | C | - | user-write | `?cursor` → **until the download is purchased: the locked view.** The host sees the event's guest photos in locked form, with a price tag and a download (purchase) control; buying the download unlocks them (L-25, owner's words). The locked view carries the photo count (L-27). **After the purchase: the unlocked view** of the event's photos, with `?filter[status]` (for example `HIDDEN_REPORTED`, `REMOVED`). The host's dashboard access does not end with the guest link lifetime (OD-08, C-10). | SOC-05, L-25, L-27 |
| PATCH | `/events/{eventId}/gallery/{mediaItemId}` | C (owner; co-host with `gallery.moderate`) | N | user-write | `{status: REMOVED}` → host removal (FR-MED-06). The host does not approve or reject photos (L-28). Offered in the unlocked (purchased) view. | SOC-05, MED-06, L-28 |
| POST | `/events/{eventId}/gallery/{mediaItemId}/report` | C | K | user-write | `{reason}` → content report. This is how the host acts on a photo in the locked view; the photo is hidden pending review by default (BR-123, admin toggle) and goes to the staff queue. Agent 00 note in L-28, not an owner decision: in the locked view host removal works through the report button, in the unlocked (purchased) view directly. | SOC-06, L-28 |
| POST | `/events/{eventId}/media-downloads` | C | K | money | `{scope: all}` → `{productId, quoteId}` for the normal order flow (§4). One flat price per event, admin-set and changeable, with offers and discounts from the pricing toolkit (OD-08, OD-08a, L-8); the price is never hard-coded (R-1). One purchase covers all of the event's photos, including photos uploaded after the purchase (uploads close with the link, BR-72). The `selected` scope (with `mediaItemIds`) is not offered at launch (OD-08); it stays in the data model for a later admin option. | DL-01, OD-08 |
| GET | `/events/{eventId}/media-downloads/{purchaseId}` | C | - | user-write | → `{status, downloadUrl? (signed, single-user, expiring)}`. The download is the compressed photo that was stored (L-24). The purchased download is not tied to the guest link lifetime (C-10); it follows the media retention class R-MEDIA, and the export can be re-built. A photo removed after the purchase (report or uploader delete) is left out with no price adjustment (OD-08). | DL-03, OD-08 |

**Contract notes for §27.**
- All routes above are customer realm on `invitationhub.store`. Downloads are sold and served only there, against the real session and the purchase record; there is no download route on the guest hostname (§10 notes, L-27).
- Photo comments do not exist (L-29). Likes are on the guest side (§10).
- The locked view is described only by the owner's words (L-25) and the photo count (L-27). Any further payload detail (for example blurred previews) is a Phase 4 design decision and is not part of this contract yet.

## 28. Host notifications and web push (`notifications`)

Host notices for new guest photos (L-26) reach the host in-app, by email (FR-NTF-01) and by web push, all at launch (L-30). The platform creates the notices in the worker; bursts are coalesced into one notice per admin-set window (`notifications.dedupe_key`). Each channel is an admin toggle and a host preference (R-1). Notice wording is a translation key or admin-managed content and must stay truthful, with no false urgency (L-8, §16). The platform WhatsApp API and SMS stay later options (FR-NTF-03).

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/me/notifications` | C | - | user-write | `?filter[read]&cursor` → cursor list `{data[] (notice key, params, createdAt, readAt?, link?), page}` plus `unreadCount` for the dashboard badge | NTF-05, L-30 |
| POST | `/me/notifications/{notificationId}/read` | C | N | user-write | → `204`, notice marked read | NTF-05 |
| POST | `/me/notifications:mark-all-read` | C | K | user-write | → `{updated}` | NTF-05 |
| GET | `/me/push/vapid-public-key` | C | - | user-write | → `{publicKey}`. Public by nature; the private key never leaves the server (key custody is in `SECURITY_CONTROLS.md`). | NTF-08, L-30 |
| POST | `/me/push-subscriptions` | C | N | user-write | `{endpoint, expirationTime?, keys{p256dh, auth}}` (the browser's standard push subscription) → `{subscriptionId}`. Sending the same `endpoint` again updates the existing subscription. The client shows the browser's permission prompt only after a host action, never on first visit (L-30). Returns `403 FEATURE_DISABLED` while the web push channel is switched off by the admin. | NTF-08, L-30 |
| DELETE | `/me/push-subscriptions/{subscriptionId}` | C | N | user-write | Unsubscribe this browser → `204`. A subscription the push service reports as expired or gone is also removed by the worker. | NTF-08, L-30 |

Web push works on Android browsers; on iPhone only after the host adds the site to the Home Screen (iOS 16.4 or later). Email and the dashboard are therefore the channels that reach every host (L-30).
