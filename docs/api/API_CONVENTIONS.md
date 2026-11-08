# API Conventions

Owner: Agent 05 (with Agent 02 for contracts and Agent 10 for auth and rate limits). Status: Proposed. Applies to `apps/api`.

## 1. Base URL and versioning

| Caller | Address |
|---|---|
| Internal service URL (used by the frontends' BFF proxies) | `http://api.internal:8080/v1` |
| Public host (webhooks, health only) | `https://api.<domain>/v1` |
| Browser | Same-origin `/api/v1/*` on its frontend, which forwards to the internal URL (see `SYSTEM_ARCHITECTURE.md` §2) |

- **Major version** is in the path (`/v1`). Within a major version, changes are additive only:
  - new endpoints;
  - new optional request fields;
  - new response fields;
  - new enum values only where the contract marks the enum `extensible`.
- **Breaking changes** go to `/v2`, with a deprecation window of at least 90 days for internal frontends and at least 180 days for any external consumer.
- **Resource naming:** plural nouns, kebab-case, nested at most two levels (`/events/{eventId}/guests/{guestId}`). Actions that are not CRUD use a sub-resource verb: `POST /links/{linkId}/revoke`.

## 2. Authentication per realm

| Realm | Credential | Set by | Notes |
|---|---|---|---|
| `customer` | Better Auth session cookie `__Host-ws_session` on www, forwarded by the BFF | apps/web | Sessions are DB-backed and revocable. Idle timeout 7 days, absolute 30 days. |
| `staff` | `__Host-adm_session` on admin. | apps/admin | Mandatory TOTP or passkey. 30-minute idle timeout. Step-up for sensitive actions. |
| `partner` | `__Host-ptn_session` on partners. | apps/admin | MFA required before `payoutsEnabled` |
| `guest` | Link token in the path (`/v1/guest/{token}/...`). No cookies. | apps/web (guest origin) | The token is a capability scoped to one guest and one event (ADR-002) |
| `service` | Signed service JWT (EdDSA, 60 s expiry, `aud=api`, `realm` claim) on every BFF → API call | BFF proxies, worker | The API rejects user-facing routes that lack it |
| `webhook` | Provider HMAC over the raw body (`X-Razorpay-Signature`, webhook secret) | Provider | `/v1/webhooks/*` only |

**CSRF.** Cookies are `SameSite=Lax`, and the BFF requires `Origin` to match its own host on unsafe methods. A missing `Origin` is rejected on unsafe methods, which fixes Katha's allow-when-absent behaviour.

## 3. Standard headers

| Header | Direction | Rule |
|---|---|---|
| `X-Request-Id` | in/out | Accepted if it is a valid UUID or ULID, otherwise generated. Always echoed, and appears in logs and error bodies. |
| `Idempotency-Key` | in | **Required** on all money endpoints, bulk operations, import commit, publish and link generation. Format: 16-64 chars `[A-Za-z0-9_-]`. Semantics in `KERNEL.md` §4. |
| `Idempotent-Replayed: true` | out | Set when a stored response is replayed |
| `If-Match: "<version>"` | in | **Required** on PUT/PATCH of versioned editable resources (invitation draft, template draft, price draft). A mismatch returns `412 VERSION_MISMATCH` with the current version. |
| `ETag` | out | Returned on versioned resources |
| `X-Access-Reason` | in (staff) | Required when staff read or modify customer data (audit) |
| `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` | out | On rate-limited classes and on 429/503 responses |
| `Cache-Control` | out | `private, no-store` on everything personalised and on all guest endpoints. Public catalogue reads use `public, s-maxage=60, stale-while-revalidate=300`. |
| `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow` | out | Guest endpoints and guest pages |

## 4. Request and response bodies

- JSON is UTF-8, with camelCase fields.
- Timestamps are ISO 8601 UTC (`2026-11-08T10:15:00Z`). Local event times are sent as `{ local: "2026-12-12T19:30", timeZone: "Asia/Kolkata" }`.
- Money is `{ "amountMinor": "199900", "currency": "INR" }`. The amount is a **string**, never a JSON number.
- IDs are opaque strings.
- Unknown request fields are rejected (`strict()` schemas), to catch client drift early.
- Single resources return the object directly. Collections return `{ "data": [...], "page": { "nextCursor": "...", "hasMore": true } }`.

## 5. Error envelope and status mapping

```json
{ "error": { "code": "RSVP_DEADLINE_PASSED", "message": "RSVP closed on 10 Dec.", "details": { "deadline": "2026-12-10T18:29:59Z" }, "requestId": "01J..." } }
```

| HTTP | Generic codes |
|---|---|
| 400 | `VALIDATION_FAILED` (`details.fields[]` with path and issue) |
| 401 | `UNAUTHENTICATED`, `SESSION_EXPIRED`, `MFA_REQUIRED`, `STEP_UP_REQUIRED` |
| 403 | `FORBIDDEN`, `ACCESS_REASON_REQUIRED`, `ACCOUNT_SUSPENDED`, `FEATURE_DISABLED`, `ENTITLEMENT_REQUIRED` |
| 404 | `NOT_FOUND` (also returned for resources the actor may not know exist) |
| 409 | `CONFLICT`, `STATE_TRANSITION_INVALID`, `IDEMPOTENCY_KEY_REUSED`, `IDEMPOTENCY_IN_PROGRESS`, `DUPLICATE` |
| 410 | `LINK_REVOKED`, `LINK_SUPERSEDED`, `LINK_EXPIRED`, `EVENT_ENDED` (guest endpoints; body carries the friendly-page variant) |
| 412 | `VERSION_MISMATCH` |
| 413 / 415 | `PAYLOAD_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Domain rule failures, for example: `QUOTE_EXPIRED`, `COUPON_INVALID`, `COUPON_LIMIT_REACHED`, `COUPON_NOT_APPLICABLE`, `RSVP_DEADLINE_PASSED`, `RSVP_PARTY_SIZE_EXCEEDED`, `GUEST_CAP_REACHED`, `IMPORT_NOT_REVIEWABLE`, `TEMPLATE_VERSION_IMMUTABLE`, `PUBLISH_VALIDATION_FAILED`, `GIFTING_NOT_ENABLED`, `PAYOUT_BELOW_MINIMUM`, `PAYOUT_ALREADY_OPEN` |
| 429 | `RATE_LIMITED`, `QUOTA_EXCEEDED` |
| 502 / 503 / 504 | `DEPENDENCY_UNAVAILABLE` (with `Retry-After`), `MAINTENANCE` |
| 500 | `INTERNAL`, which never leaks a stack trace or cause |

**Unknown-token responses.** Guest endpoints return `404 NOT_FOUND` with identical body and timing for unknown tokens (ADR-002 §5). Known but inactive tokens return 410 with the variant.

The full registry of error codes is in `packages/contracts/src/errors.ts` (format in `DEVELOPMENT_STANDARDS.md` §5).

## 6. Pagination, filtering and sorting

- **Cursor pagination** on every list: `?limit=50&cursor=<opaque>`. The default limit is 50 and the maximum is 200. The cursor encodes `(sortKey, id)`. Offset pagination is not offered.
- **Filters:** `?filter[status]=ATTENDING&filter[side]=BRIDE`. Multiple values are comma-separated. The filterable fields are declared per endpoint in the catalogue, and undeclared filters return `VALIDATION_FAILED`.
- **Search:** `?q=` is applied only where declared. It runs on a trigram or full-text index, never an unindexed `contains`.
- **Sort:** `?sort=-createdAt,name`. Only indexed sort keys are allowed.
- **Large exports** (more than 5,000 rows) are asynchronous. They return `202` with an `exportJobId` and a later download link.

## 7. Rate-limit classes and default limits

Limits are Redis sliding windows keyed by the **trusted client IP** (the CDN-provided header from the trusted hop only) plus the subject. Values live in config and are tuned after load tests.

| Class | Applies to | Default limits |
|---|---|---|
| `auth` | sign-in, password reset, MFA verify | 5 / 15 min per account; 20 / 15 min per IP; lockout backoff |
| `otp` | send / verify OTP (R2) | 3 sends / 10 min per phone; 5 verifies per code |
| `signup` | sign-up | 5 / h per IP, plus Turnstile |
| `guest-read` | guest view, link resolve | 60 / min per token; 300 / min per IP; enumeration alert above 20 unknown tokens / min per IP |
| `guest-write` | RSVP, blessing, gift declare, remove-me, report | 10 / min per token; 60 / h per IP |
| `public-read` | catalogue, template detail | 600 / min per IP (CDN absorbs most) |
| `user-write` | normal host mutations | 120 / min per user |
| `bulk` | link generation, share batches, exports | 10 / h per user |
| `money` | quotes 60 / min per user; orders 10 / min per user; refunds (staff) 30 / h | as listed |
| `upload` | presign | 60 / h per user, plus byte quotas from entitlements |
| `ai` | AI extraction / assistant | Entitlement quota per day plus 20 / h per user |
| `admin` | staff realm | 600 / min per staff user |
| `collect` | `/v1/collect` | 120 batches / min per anonymous ID; 50 events per batch |
| `webhook` | provider webhooks | Not limited (signature-gated). Payload ≤ 1 MB. |

If Redis is unavailable, `auth`, `otp`, `signup` and `money` **fail closed** (503). Other classes fall back to a conservative in-process cap.

## 8. Webhook ingestion contract

1. Read the **raw body** before parsing, and verify the HMAC with the provider-specific webhook secret. During rotation both the current and previous secrets are accepted. Comparisons are timing-safe.
2. Insert into `webhook_events`:
   - `provider`
   - `provider_event_id` (unique)
   - `event_type`
   - `payload_hash`
   - `payload` (jsonb, redacted)
   - `received_at`
   - `status=RECEIVED`

   A duplicate `provider_event_id` returns 200 immediately as a no-op.
3. Respond `200` within 2 s. All business processing happens in the worker (`webhooks.process`) inside one database transaction per event.
4. Processing must tolerate out-of-order events. Handlers check current state and apply only forward transitions. Late or obsolete events are recorded as `IGNORED_STALE` with a reason.
5. Amount and currency are cross-checked against the expected order, gift or payout. A mismatch sets `QUARANTINED` and raises a finance alert, and nothing is applied.
6. Signature failures return 401. They are counted and alerted on above a threshold, and the payload is not stored.

## 9. OpenAPI generation

- Routes are defined with `@hono/zod-openapi`, using the schemas in `packages/contracts`. `pnpm contracts:build` emits `openapi.v1.json` and the typed client (`@inv/contracts/client`).
- CI diffs the spec against `main` and fails on breaking changes within `/v1` (removed paths or fields, narrowed types, new required request fields).
- Each operation carries:
  - `operationId` (`<module>.<verb><Noun>`);
  - tags (module);
  - `x-realm`, `x-rate-class`, `x-idempotent`, `x-fr` (FR IDs);
  - error codes.
- The spec is published to `docs/api/openapi.v1.json` on every release. A rendered reference is available in the staff console.

## 10. Deprecation policy

- A deprecated operation or field is marked `deprecated: true` in OpenAPI and gets response headers `Deprecation: true` and `Sunset: <date>`, and the change is logged in the changelog.
- Usage is monitored per operation. Removal happens only in the next major version, and only after usage reaches zero or the sunset date passes with an orchestrator decision.
- Guest-facing URL and link formats are **never** deprecated (ADR-002). Old forms redirect for as long as such links exist.
