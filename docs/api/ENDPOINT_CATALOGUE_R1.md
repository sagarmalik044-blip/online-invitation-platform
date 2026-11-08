# Endpoint Catalogue: Release R1

Owner: Agent 05. Status: Proposed, contract v1 draft. Paths are relative to `/v1`. Conventions are in `API_CONVENTIONS.md`.

**Column meanings:**
- **Realm:** `C` customer (host), `S` staff (role in brackets), `P` partner, `G` guest token, `Svc` service-only, `Pub` public (no auth), `WH` webhook.
- **Idem:** `K` means an `Idempotency-Key` is required; `N` means naturally idempotent (PUT, or a state transition by compare-and-set); `-` means not applicable.
- **Rate:** the class from conventions §7.

R2 and R3 endpoints are listed only in §17 and are not part of the R1 contract.

## 1. Auth and session (`auth`)

Better Auth is mounted under `/v1/auth/*`. The contract-relevant operations are below.

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/auth/sign-up/email` | Pub | - | signup | `{email, password, name, consents[]}` → `202` (verification email sent). The response is always generic. | AUTH-01 |
| POST | `/auth/sign-in/email` | Pub | - | auth | `{email, password}` → session cookie (via BFF) or `MFA_REQUIRED` | AUTH-01, 05 |
| POST | `/auth/sign-out` | C/S/P | N | user-write | → `204`, session revoked | AUTH-05 |
| POST | `/auth/password/forgot` | Pub | - | auth | `{email}` → `202` (generic) | AUTH-03 |
| POST | `/auth/password/reset` | Pub | - | auth | `{token, newPassword}` → `204`, all sessions revoked | AUTH-03 |
| POST | `/auth/email/verify` | Pub | N | auth | `{token}` → `204` | AUTH-01 |
| GET | `/auth/session` | C/S/P | - | user-write | → `{user, realm, roles, mfa}` | AUTH-05 |
| POST | `/staff/auth/sign-in` | Pub (staff realm) | - | auth | `{email, password}` → `MFA_REQUIRED` challenge | AUTH-04, 08 |
| POST | `/staff/auth/mfa/verify` | Pub (staff realm) | - | auth | `{challengeId, totp \| passkeyAssertion}` → staff session | AUTH-04 |
| POST | `/staff/auth/step-up` | S | - | auth | `{totp \| passkey}` → `{stepUpAt}` | ADR-014 §6 |

## 2. Me, account, privacy rights (`users`, `privacy`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/me` | C | - | user-write | → profile | USER-01 |
| PATCH | `/me` | C | N | user-write | `{name?, phone?, locale?}` → profile | USER-01 |
| GET / PATCH | `/me/notification-preferences` | C | N | user-write | preferences per channel and category | NTF-04 |
| POST | `/me/exports` | C | K | bulk | → `202 {exportJobId}` (zip of the account's data) | USER-05 |
| GET | `/me/exports/{exportJobId}` | C | - | user-write | → `{status, downloadUrl?, expiresAt}` | USER-05 |
| POST | `/me/deletion` | C (step-up via password) | K | bulk | `{reason?}` → `{status: PENDING_DELETION, purgeAt}` | USER-06 |
| DELETE | `/me/deletion` | C | N | user-write | Cancels during the grace period → `204` | USER-06 |
| GET | `/privacy/notices/{audience}/current` | Pub | - | public-read | → `{noticeId, version, locale, body}` | ADR-009 |
| POST | `/privacy/consents` | C/G/Pub | N | guest-write | `{noticeVersionId, purposes[], granted}` → consent record | ANL-02, ADR-009 |
| POST | `/privacy/requests` | C/Pub | K | guest-write | `{type: access\|correct\|erase\|grievance\|nominate, contact, details}` → `{requestId, dueBy}` | ADR-009 §5 |
| POST | `/unsubscribe/{unsubToken}` | Pub | N | guest-write | One-click unsubscribe (RFC 8058) → `204` | NTF-04, ADR-006 |

## 3. Catalogue (`templates`, read side)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/templates` | Pub | - | public-read | `?q&filter[category,language,style,tier,priceMin,priceMax]&sort&cursor` → template cards with `price {current, reference30dLow, currency}` from the server | MKT-01..03, 05 |
| GET | `/templates/{slug}` | Pub | - | public-read | → detail: versions summary, languages, variations, preview media, price, licence notes | MKT-04, 05 |
| GET | `/templates/{slug}/preview-data` | Pub | - | public-read | `?variation&locale` → sample data plus a pinned version reference for the renderer | MKT-04, REN-02 |
| GET | `/categories` | Pub | - | public-read | → category tree with counts | MKT-01 |
| GET | `/collections/{key}` | Pub | - | public-read | `featured\|trending\|premium` → template cards. "Trending" is computed from real data (T-007 §4). | MKT-06 |
| GET | `/me/templates` | C | - | user-write | → purchased or entitled templates | MKT-08 |

## 4. Pricing, quotes, orders, checkout (`promotions`, `orders`, `payments`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/quotes` | C | - | money | `{items:[{productId, qty}], couponCode?, eventId?, billingState}` → `{quoteId, lines[], discount, tax[], total, priceVersionIds, promotionVersionId?, expiresAt}` | PAY-01, PRM-01, 02 |
| POST | `/orders` | C | **K** | money | `{quoteId}` → `{orderId, orderNumber, status: PENDING_PAYMENT, provider: {keyId, providerOrderId, amountMinor, currency}}`. Fails with `QUOTE_EXPIRED` or `COUPON_LIMIT_REACHED`. | PAY-02 |
| POST | `/orders/{orderId}/checkout-result` | C | N | money | `{providerPaymentId, signature}` → `{status}`. Triggers a server-side fetch; this is never the source of truth on its own. | PAY-03, 09 |
| GET | `/orders/{orderId}` | C | - | user-write | → order with lines, status, invoice link when PAID | PAY-08 |
| GET | `/me/orders` | C | - | user-write | Cursor list | PAY-08 |
| GET | `/orders/{orderId}/invoice` | C | - | user-write | → signed PDF URL (GST invoice) | PAY-08 |
| POST | `/orders/{orderId}/cancel` | C | N | money | Allowed only while PENDING_PAYMENT → `CANCELLED` (redemption released) | PAY-09 |

## 5. Events (`events`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/events` | C | K | user-write | `{type, title, startsAt{local,timeZone}, templateId?, childEvent: boolean}` → event (DRAFT) | EVT-01 |
| GET | `/events` | C | - | user-write | `?filter[status]&cursor` → list | EVT-01 |
| GET | `/events/{eventId}` | C | - | user-write | → event + readiness checklist | EVT-01, 07 |
| PATCH | `/events/{eventId}` | C | N (If-Match) | user-write | hosts, venue (`placeId`, address, `mapsUrl` **https only**), contacts, privacy (`publicLink`, `passcode`), RSVP settings | EVT-01, 04 |
| POST | `/events/{eventId}/archive` | C | N | user-write | → ARCHIVED (links keep showing the friendly page) | EVT-02 |
| GET | `/events/{eventId}/stats` | C | - | user-write | → sent, opened, RSVP breakdown, blessings (from rollups) | EVT-07, ANL-06 |
| POST | `/events/{eventId}/reports` | C | K | bulk | `{type: guests\|rsvps\|blessings}` → `202 {exportJobId}` (formula-safe CSV) | EVT-08, GST-11 |
| GET | `/events/{eventId}/calendar.ics` | C | - | user-write | ICS file | EVT-06 |

## 6. Customization and publishing (`customization`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/invitation/draft` | C | - | user-write | → `{draftVersion, templateVersionId, variation, content, assets[], ETag}` | CUST-01 |
| PUT | `/events/{eventId}/invitation/draft` | C | N (**If-Match**) | user-write | Full draft (validated against the template's field schema) → new `ETag`. Autosave target. | CUST-01, 03, 09 |
| GET | `/events/{eventId}/invitation/revisions` | C | - | user-write | Cursor list of autosave checkpoints and published versions | CUST-04 |
| POST | `/events/{eventId}/invitation/revisions/{revisionId}/restore` | C | K | user-write | → new draft equal to that revision | CUST-04 |
| POST | `/events/{eventId}/invitation/publish` | C | **K** | user-write | `{acknowledgeLinksSent?: boolean}` → `{invitationVersionId, diffSummary}`. Returns `PUBLISH_VALIDATION_FAILED` or `ENTITLEMENT_REQUIRED`. Warns when links already exist. | CUST-05, REN-07 |
| POST | `/events/{eventId}/invitation/unpublish` | C | N | user-write | → links show "temporarily unavailable" | CUST-05 |
| POST | `/events/{eventId}/assets` | C | K | upload | `{kind: cover\|photo, contentType, bytes}` → presigned PUT (images only in R1, ADR-010 pipeline) | CUST-06 |
| POST | `/events/{eventId}/ai/extract-details` | C | K | ai | `{text? , assetId?}` → `202 {jobId}`; result is fetched via GET and never auto-applied | CUST-08, AI-02, 05 |
| GET | `/events/{eventId}/ai/jobs/{jobId}` | C | - | user-write | → `{status, fields{value, confidence, source}}` | AI-02 |

## 7. Guests (`guests`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/guests` | C | - | user-write | `?q&filter[status,side,group,optedOut]&sort&cursor` → guests (**no token fields**) | GST-08 |
| POST | `/events/{eventId}/guests` | C | K | user-write | `{name, phone?, email?, group?, side?, plusOnesAllowed, notes?}` → guest. Phone normalised to E.164; `DUPLICATE` returns the existing ID. | GST-01, 06, 07 |
| PATCH | `/events/{eventId}/guests/{guestId}` | C | N (If-Match) | user-write | partial → guest | GST-01 |
| DELETE | `/events/{eventId}/guests/{guestId}` | C | N | user-write | Soft delete; revokes the active link | GST-01, INV-03 |
| POST | `/events/{eventId}/guests:bulk-delete` | C | K | bulk | `{guestIds[]}` → `{deleted}` | GST-01 |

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
| POST | `/events/{eventId}/links:generate` | C | **K** | bulk | `{guestIds? (default all without active link)}` → `{generated, jobId?}` (async above 500) | INV-01 |
| GET | `/events/{eventId}/guests/{guestId}/link` | C | - | user-write | → `{linkId, url, state, createdAt, invitationVersionId}` (decrypted for the host; access-logged) | INV-01, 07 |
| POST | `/events/{eventId}/guests/{guestId}/link/revoke` | C | N | user-write | → REVOKED (old token shows the friendly page) | INV-03, 04 |
| POST | `/events/{eventId}/guests/{guestId}/link/regenerate` | C | K | user-write | → new link; old one becomes SUPERSEDED | INV-03 |
| GET | `/events/{eventId}/public-link` | C | - | user-write | → `{url, enabled}` (generic greeting link) | INV-10 |
| PUT | `/events/{eventId}/public-link` | C | N | user-write | `{enabled}` | INV-10 |
| POST | `/events/{eventId}/share-batches` | C | K | bulk | `{channel: whatsapp_assisted\|sms_link\|email, guestIds[], messageTemplateId, attestation: true}` → batch of per-guest share payloads (`wa.me` URL, text). Suppressed and opted-out guests are excluded and reported. | INV-07, 08, GST-10 |
| GET | `/events/{eventId}/share-batches/{batchId}` | C | - | user-write | → items with status | INV-08 |
| POST | `/events/{eventId}/share-batches/{batchId}/items/{itemId}/mark-sent` | C | N | user-write | → host-marked sent | INV-08 |
| POST | `/events/{eventId}/guests/{guestId}/email-invite` | C | K | bulk | → queued email (dedicated subdomain, unsubscribe) | INV-07, ADR-006 |

## 10. Guest runtime (`invitations`, `rsvp`, `privacy`): token realm

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/internal/links/{token}/resolve` | Svc | - | guest-read | `{token}` in either accepted format (see the token note below) → `{state, eventId, invitationVersionId, og{firstName, eventTitle, imageUrl}, locale}` or the friendly variant | INV-04, 05 |
| GET | `/guest/{token}/view` | G | - | guest-read | `{token}` in either accepted format → `{firstName, salutation, group?, ceremonies[] (allowed only), rsvp{state, deadline, allowance}, blessingsEnabled, giftingEnabled:false (R1), locale}` | INV-02, AUTH-07 |
| GET | `/guest/{token}/rsvp` | G | - | guest-read | → current RSVP | RSVP-02 |
| PUT | `/guest/{token}/rsvp` | G | N | guest-write | `{response, partySize, meal?, message?, contactOptIn?}` → RSVP. Fails with `RSVP_DEADLINE_PASSED` or `RSVP_PARTY_SIZE_EXCEEDED`. | RSVP-01, 02 |
| POST | `/guest/{token}/blessings` | G | K | guest-write | `{message, displayName \| anonymous}` → blessing (PENDING moderation by default) | GIFT-08 |
| POST | `/guest/{token}/remove-me` | G | N | guest-write | → `204`. Personal data suppressed or erased for this event, host notified. | ADR-009 §3 |
| POST | `/guest/{token}/report` | G | K | guest-write | `{reason, details?}` → content report owned by trust-safety (SLA timer starts) | MR-16 |
| GET | `/guest/{token}/calendar.ics` | G | - | guest-read | ICS for the allowed ceremonies | EVT-06 |
| POST | `/guest/{token}/passcode` | G | - | auth | `{passcode}` → short-lived guest grant (for passcode-protected events) | EVT-04 |
| GET | `/public/events/{publicSlug}/view` | Pub | - | guest-read | → generic view (no guest data) | INV-10 |
| PUT | `/public/events/{publicSlug}/rsvp` | Pub | K | guest-write | `{name, phone?, response, partySize}`. Only if the host enabled open RSVP. Never overwrites an existing token-held RSVP (fixes S-6). | RSVP-06 |

**Token formats (ADR-002 Amendment 2).** Every `{token}` path parameter in this section, and in the web route `/i/{token}`, accepts two formats:

- **legacy** Katha tokens: 144-bit base64url, 24 characters `[A-Za-z0-9_-]`;
- **current** tokens: 128-bit base62, 22 characters `[0-9A-Za-z]`.

Both formats are resolved by `SHA-256(token)` against `guest_links.token_hash`, and both use the same rate-limit class and uniform `404 NOT_FOUND` for unknown tokens. A string that matches neither shape is rejected before any lookup, with the same response and timing budget. New links are only ever issued in the current format. Legacy `/i/{slug}?g={token}` URLs are 301-redirected to `/i/{token}` (ADR-002 §10).

## 11. Check-in (`events`; kept from Katha)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/checkins` | C | - | user-write | Search and roster | EVT-05 |
| POST | `/events/{eventId}/checkins` | C | N | user-write | `{passCode \| guestId}` → check-in. The pass credential is **separate** from the invitation token (fixes S-8). | EVT-05 |
| DELETE | `/events/{eventId}/checkins/{guestId}` | C | N | user-write | Undo | EVT-05 |

## 12. Blessings moderation (`rsvp` / blessings owner, see MODULE_SPECS)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| GET | `/events/{eventId}/blessings` | C | - | user-write | `?filter[status]` → list | GIFT-08 |
| PATCH | `/events/{eventId}/blessings/{blessingId}` | C | N | user-write | `{status: APPROVED\|HIDDEN, displayPublic}` | GIFT-07, 08 |

## 13. Analytics (`analytics`)

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/collect` | Pub/G/C | - | collect | `{anonId, consentState, events:[{name, version, ts, props}]}` → `202`. Unknown events are dropped and counted. | ANL-01, 02 |
| GET | `/events/{eventId}/analytics` | C | - | user-write | → event engagement funnel (send → open → RSVP) | ANL-06 |

## 14. Webhooks and health

| Method | Path | Realm | Idem | Rate | Request → Response | FR |
|---|---|---|---|---|---|---|
| POST | `/webhooks/razorpay` | WH | provider event ID | webhook | Raw body → `200` (inbox) | PAY-03, 04 |
| POST | `/webhooks/email/{provider}` | WH | provider event ID | webhook | Delivery, bounce and complaint → suppression | NTF-02, ADR-006 |
| GET | `/health` | Pub | - | - | Liveness: `{status}` only, no integration details (fixes S-16) | n/a |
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
| POST | `/admin/events/{eventId}/suspend` · `/reinstate` | admin | N | `{reason}`. Guest links show "unavailable". | ADM-04 |
| POST | `/admin/templates` | admin, designer | K | `{slug, categories[], languages[]}` → template (DRAFT) | ADM-02 |
| POST | `/admin/templates/{templateId}/versions` | designer | K | → `{versionId, packageUploadUrl}` | ADM-02, REN-01 |
| POST | `/admin/templates/{templateId}/versions/{versionId}/validate` | designer | N | → `202`; validation report (schema, assets, licences, budgets) | ADM-02, MR-10 |
| POST | `.../versions/{versionId}/submit-qa` · `/approve` · `/reject` | designer / admin | N | QA workflow; the approver must differ from the submitter | ADM-02, UJ-09 |
| POST | `.../versions/{versionId}/publish` | admin | K | `{canaryPercent?}` → PUBLISHED (immutable) | ADM-02 |
| POST | `/admin/templates/{templateId}/unpublish` · `/archive` | admin | N | Existing events keep their pinned version | ADM-02 |
| PUT | `/admin/templates/{templateId}/merchandising` | marketing | N (If-Match) | `{featured, trendingEligible, premium, collections[]}` | ADM-02, MKT-06 |
| POST | `/admin/products/{productId}/prices` | marketing ‡ | K | `{basePaise, salePaise?, currency, validFrom, validTo?, reason}` → new price version | PRM-01, ADR-008 |
| GET | `/admin/products/{productId}/prices` | marketing, finance | - | Version history plus the 30-day reference low | PRM-01 |
| POST | `/admin/promotions` | marketing ‡ | K | `{type, value, caps, window, limits, scope, codes[]?}` → promotion v1 | PRM-02 |
| POST | `/admin/promotions/{promotionId}/versions` | marketing ‡ | K | New version (future-dated) | PRM-02 |
| POST | `/admin/promotions/{promotionId}/deactivate` | marketing | N | `{reason}` | PRM-02 |
| POST | `/admin/quotes:preview` | marketing, finance | - | Same body as `/quotes` plus `asUserId?` → quote (not stored) | PRM-06 |
| GET | `/admin/orders` · `/admin/orders/{orderId}` | finance, support | - | Orders, payments, refunds | ADM-05 |
| POST | `/admin/orders/{orderId}/refunds` | support (request), finance (approve) | K | `{amount, reason}` → refund REQUESTED; a separate finance approval is required | PAY-06 |
| POST | `/admin/refunds/{refundId}/approve` · `/reject` | finance ‡ | K | Maker-checker: the approver must differ from the requester | PAY-06 |
| GET | `/admin/reconciliation/runs` · `/{runId}` | finance | - | Mismatches and their status | PAY-07 |
| POST | `/admin/revenue-rules` | finance ‡ | K | New version of the gift/media share rules (inactive for G1 gifts) | ADM-06 |
| GET / POST | `/admin/flags` · `/admin/flags/{key}/versions` | admin ‡ | K | Create flag; publish a version (targeting) | FF-01, 03 |
| POST | `/admin/flags/{key}/rollback` | admin ‡ | K | `{toVersion}` | FF-03 |
| GET | `/admin/audit` | admin, finance (scoped) | - | `?actor&action&target&from&to&cursor` | AUD-02 |
| GET / POST / DELETE | `/admin/staff` · `/admin/staff/{staffId}/roles` | super_admin ‡ | K | Grant or revoke staff roles | USER-02 |
| GET | `/admin/trust-safety/reports` · `POST /{id}/decide` · `POST /admin/trust-safety/takedowns` · `POST /admin/trust-safety/takedowns/{id}/lift` | support, admin (law-enforcement/CSAM: admin ‡) | K | trust-safety queue with SLA status (MR-16, IT Rules timers) | ADM-04 |
| GET | `/admin/privacy-requests` · `POST /{id}/complete` | support | N | Rights requests with an SLA clock | ADR-009 |

## 16. Contract notes

- Guest endpoints never return phone numbers, emails, other guests' data, or token hashes or ciphertexts.
- Host endpoints return link URLs only from the dedicated `/link` endpoint, which is access-logged. They are never included in list responses (fixes S-15).
- Every list endpoint is cursor-paginated. The guest list has no hard 500 cap (fixes Katha's 500 limit).

## 17. Deferred to R2 and R3 (not in the v1 R1 contract)

| Release | Endpoints |
|---|---|
| R2 | Gifts G1: `/guest/{token}/gifting`, `/guest/{token}/gifts`, `/events/{eventId}/gifts`, `/events/{eventId}/gifting-settings` (VPA verify) |
| R2 | Media and gallery: upload presign, gallery list, signed URLs, likes, comments, moderation, reports |
| R2 | Ceremonies and per-guest access |
| R2 | Co-hosts |
| R2 | AI chat assistant |
| R2 | WhatsApp API and SMS sending for opted-in guests |
| R2 | Phone OTP and Google sign-in |
| R2 | Support tickets |
| R3 | Influencer registration and approval |
| R3 | Referral links, codes and click capture (`/r/{code}`) |
| R3 | Commissions, payout requests, approvals |
| R3 | Media download purchase and export |
| R3 | SEO/GEO control centre APIs |
| R3 | Advanced analytics APIs |
