# System Architecture

Owner: Agent 02. Status: Proposed (baseline v0.9). Implements Bible §7 and ADR-001, ADR-002, ADR-004, ADR-005, ADR-007, ADR-010, ADR-012 and ADR-013. When this file and an ADR disagree, the ADR wins. Raise a change rather than diverging.

## 1. Context

```mermaid
flowchart LR
  Host((Host / Co-host)) -->|www| Platform
  Guest((Guest, in-app browser)) -->|guest origin| Platform
  Staff((Staff: admin, finance, marketing, support, designer)) -->|admin.| Platform
  Influencer((Influencer)) -->|partners.| Platform
  Platform[[Invitation & Event Platform]]
  Platform --> Razorpay[Razorpay: Checkout, Payouts; Route only at G2]
  Platform --> Email[Email provider]
  Platform --> AI[AI provider: Claude default]
  Platform --> Video[Video service: Stream/Mux]
  Platform --> Maps[Google Maps Embed / URLs]
  Platform --> GSC[Search Console / Bing APIs]
  Platform -. R2 .-> WA[WhatsApp Business Platform]
  Platform -. R2 .-> SMS[DLT-registered SMS provider]
  Guest -->|UPI intent / QR, G1 gifts| UPI[Guest's UPI app → host bank]
```

The platform never sits in the gift money path at G1. UPI moves the money directly from the guest to the host (ADR-007).

## 2. Containers and deployables

```mermaid
flowchart TB
  subgraph Edge[Cloudflare: DNS, CDN, WAF, Turnstile, bot management]
  end
  subgraph Frontends
    WEB[apps/web · Next.js<br/>marketing, marketplace, dashboard, studio]
    GUEST[apps/web guest surface<br/>served on the dedicated guest origin]
    ADMIN[apps/admin · Next.js<br/>admin. and partners. hostnames]
  end
  API[apps/api · Hono /v1<br/>auth, policy, packages/core modules]
  WORKER[apps/worker · BullMQ consumers<br/>+ outbox relay + schedulers]
  PG[(PostgreSQL<br/>primary + PITR, RLS)]
  REDIS[(Redis/Valkey<br/>sessions, rate limits, caches, queues)]
  OBJ[(Object storage<br/>quarantine / originals / derivatives)]
  Edge --> WEB & GUEST & ADMIN
  WEB & GUEST & ADMIN -->|BFF proxy /api/v1 → service URL| API
  API --> PG & REDIS & OBJ
  API -->|outbox rows| PG
  WORKER --> PG & REDIS & OBJ
  WORKER --> EXT[External providers]
  EXTWH[Provider webhooks] -->|api.<domain>/v1/webhooks/*| API
```

| Deployable | Responsibilities | Talks to | Scales on |
|---|---|---|---|
| `apps/web` | Marketing (static/ISR), marketplace (ISR, fresh prices), host dashboard, studio, and the guest invitation runtime on the guest origin. Holds no business logic. | `apps/api` through the BFF proxy (`/api/v1/*` → API service URL) and the typed client | Requests, CPU (RSC render) |
| `apps/admin` | Staff console (`/admin/**`) and influencer portal (`/partner/**`). Each hostname has its own realm cookie. | `apps/api` | Requests (low volume) |
| `apps/api` | Every synchronous business operation. Auth (Better Auth), policy checks, validation, writes, outbox. Webhook ingestion. Public guest endpoints. | PostgreSQL, Redis, object storage (presigning only, never proxies bytes) | Requests, p95 latency |
| `apps/worker` | Outbox relay. All asynchronous jobs (imports, AI, media, notifications, webhook processing, ledger maturation, reconciliation, payouts, analytics rollups, retention, SEO). Cron schedulers. | PostgreSQL, Redis, object storage, external providers | Queue depth, job age |

**Hostnames.**

| Hostname | Purpose |
|---|---|
| `www.<domain>` | Customer website |
| `admin.<domain>` | Staff console |
| `partners.<domain>` | Influencer portal |
| `<guest-domain>` | A **separate registrable domain** for guest invitations, so an XSS on a guest page cannot read host session cookies (Bible §13, S-3). OD-11. |
| `api.<domain>` | Public only for provider webhooks. Frontends reach the API on an internal service URL. |

**BFF proxy rule.**

1. The browser calls same-origin `/api/v1/*` on its frontend.
2. The frontend's route handler forwards the request to `apps/api`, adding a signed service credential and the realm (`customer`, `staff`, `partner` or `guest`), derived from the hostname, never from the client.
3. Cookies stay host-only per realm.

The API rejects requests that lack a valid service credential, except on `/v1/webhooks/*` and `/v1/health`.

## 3. Module layers and dependency map

Modules live in `packages/core/src/modules/`, and their public surface is `index.ts`. A module may **call** modules in a lower layer, and modules in its own layer only where the allow-list below names them. Upward communication happens only through **domain events**: a subscriber depends on the event *contract* in `packages/contracts`, never on the publishing module. The graph is acyclic by construction, and `dependency-cruiser` enforces it (`DEVELOPMENT_STANDARDS.md` §12).

```mermaid
flowchart TB
  subgraph L4[L4 Orchestration & read models]
    admin; support; analytics; seo
  end
  subgraph L3[L3 Money: isolated]
    orders; payments; ledger; promotions; gifts; mediaSales[media-sales]; affiliates; commissions; payouts
  end
  subgraph L2[L2 Product core]
    templates; customization; events; guests; invitations; rsvp; media; social; notifications; ai; influencers; trustSafety[trust-safety]
  end
  subgraph L1[L1 Foundation]
    auth; users; tenants; audit; features; entitlements; privacy
  end
  K[L0 kernel]
  L4 --> L3 --> L2 --> L1 --> K
```

| Module | May call (synchronously) | Must never call |
|---|---|---|
| kernel | none | any module |
| tenants, users, audit, features, privacy | kernel; `users → tenants`; all of these → `audit` | L2+ |
| auth | users, tenants, audit | L2+ |
| entitlements | tenants, audit, features | L2+ |
| templates | L1 | L2 peers, L3+ |
| events | L1 | L3+ |
| customization | L1, templates, events | L3+ |
| guests | L1, events | L3+ |
| invitations (links) | L1, events, customization, guests | L3+ |
| rsvp | L1, events, guests, invitations | L3+ |
| media | L1, events, invitations (guest capability check), trust-safety (`scanUpload` hook only) | L3+ |
| trust-safety | L1 only (audit, privacy, features) | media, social, rsvp, invitations (they react to `takedown.*` events), L3+ |
| social | L1, media, invitations | L3+ |
| notifications | L1 (privacy for suppression), events, guests, invitations | L3+ |
| **ai** | L1 only (kernel, audit, features, entitlements for quota) | **every L3 module**, and every L2 module (results go back to callers or as events) |
| influencers | L1 | L3+ |
| promotions | L1, templates | other L3 except as listed |
| orders | L1, L2 read-only (templates, events), promotions, affiliates (attribution lookup), entitlements (grant) | payouts, commissions |
| payments | L1, orders, gifts, media-sales (state callbacks through their public interface) | commissions, payouts |
| ledger | kernel, audit | any other module (ledger is called, never calls) |
| gifts | L1, events, invitations, ledger (G2) | commissions, affiliates |
| media-sales | L1, media, ledger, entitlements, promotions | commissions |
| affiliates | L1, influencers, templates | orders (consumes `order.*` events) |
| commissions | L1, influencers, affiliates, ledger | gifts, media-sales |
| payouts | L1, influencers, commissions, ledger | orders, gifts |
| analytics | kernel, privacy (consent) | any module (it is a pure event consumer) |
| seo | L1, templates (read) | L3 |
| admin, support | any module's **read** interfaces and explicitly exposed admin commands | direct repository access |

**Why `entitlements` is separate (L1).** Core modules need to check entitlements (guest caps, watermark, gifting feature, AI quota) without depending on money modules. Orders *grants* entitlements by calling down into `entitlements`, and every module *checks* them. This refines Bible §22, where entitlements are described as "owned by orders and payments".

## 4. Synchronous vs asynchronous

| Interaction | Mode | Reason |
|---|---|---|
| Guest view, RSVP, blessing, studio save, quote, order create, link revoke | Synchronous request | The user is waiting. Single-module writes plus outbox. |
| Payment capture, refund result, payout result | Webhook → inbox row (sync, < 2 s ack) → worker processing in one transaction | Provider retries, order not guaranteed, idempotency |
| Opens / visits tracking, analytics | Async (outbox or `/v1/collect` → queue) | Never on the guest hot path (S-18) |
| Imports, AI, media, exports, notifications, reconciliation, payouts, retention | Async worker jobs | Heavy, slow or rate-limited dependencies |
| Cross-module reactions (`order.paid` → commission accrual, `rsvp.submitted` → host digest) | Domain events | Keeps the dependency graph acyclic |

## 5. Data flows

### 5.1 Guest opens an invitation (R1)

```mermaid
sequenceDiagram
  participant G as Guest (WhatsApp WebView)
  participant CDN as Cloudflare
  participant W as apps/web (guest origin)
  participant A as apps/api
  participant R as Redis
  participant Q as Outbox/Queue
  G->>CDN: GET /i/{token}
  CDN->>W: (dynamic, not cached per token)
  W->>A: GET /v1/internal/links/{token}/resolve
  A->>R: link:{sha256(token)}
  alt cache miss
    A->>A: DB lookup by token_hash (uniform timing)
    A->>R: set TTL 10 min
  end
  A-->>W: {state, eventId, invitationVersionId, ogFirstName, locale}
  alt state != active
    W-->>G: friendly page (revoked / superseded / expired / ended)
  else known preview crawler
    W-->>G: minimal HTML with per-guest OG tags (first name + event title, no PII)
  else human
    W-->>G: shell rendered once per invitationVersionId (server fragment cache) + CDN static assets
    G->>W: GET /api/v1/guest/{token}/view (no cookies)
    W->>A: proxy
    A-->>G: {firstName, greeting, ceremonies[] allowed, rsvp, gifting, locale} (private, no-store)
    A->>Q: link.opened (bot-filtered, first-open flag)
  end
```

Rules:

- **The shell contains only data common to every guest of that version.** Ceremony-specific details (time, venue, dress code per ceremony) come only in the per-guest JSON, filtered by `guest_ceremony_access`. A guest invited only to the reception therefore cannot see mehendi details in the HTML.
- If `/view` fails, the shell renders the generic greeting and the public event details.
- **R2 option (only if burst tests need it):** a Cloudflare Worker resolves the token through KV and serves `/v/{invitationVersionId}` from the CDN cache. The contract is unchanged.

### 5.2 Template purchase (R1)

```mermaid
sequenceDiagram
  participant H as Host browser
  participant A as apps/api
  participant P as Razorpay
  participant WK as apps/worker
  H->>A: POST /v1/quotes {items, couponCode}
  A-->>H: quote {lines, discount, gst, total, priceVersionIds, expiresAt}
  H->>A: POST /v1/orders {quoteId} + Idempotency-Key
  A->>P: create order (amount from quote)
  A-->>H: {orderId, providerOrderId, checkout params}
  H->>P: Checkout (UPI/card)
  H->>A: POST /v1/orders/{id}/checkout-result {signature}  (UX hint → triggers server fetch)
  P->>A: webhook payment.captured (raw-body HMAC)
  A->>A: insert webhook_events (unique provider event id) → 200
  WK->>WK: process: verify amount/currency vs order → ONE TX: order PAID + payment CAPTURED + ledger journal + entitlement grant + redemption consume + outbox(order.paid)
  WK-->>H: (notification) receipt + GST invoice
```

Both the checkout-result path and the webhook converge on the same idempotent `payments.applyCapture(providerPaymentId)`. Whichever runs first wins, and the second is a no-op.

### 5.3 Gift G1: direct UPI to the host (R2)

```mermaid
sequenceDiagram
  participant G as Guest
  participant A as apps/api
  participant U as Guest UPI app
  G->>A: GET /v1/guest/{token}/gifting
  A-->>G: {enabled (host has the gifting entitlement + VPA verified), presets, min/max, payeeName}
  G->>A: POST /v1/guest/{token}/gifts {amount, message, displayName|anonymous} + Idempotency-Key
  A-->>G: {giftId, upiIntentUri, qrPayload}  (status DECLARED)
  G->>U: open upi://pay?pa=<host VPA>&am=<amount>&tn=<gift ref>
  U-->>G: (result shown in the UPI app only; the platform does not see the money)
  Note over A: Host later marks "received" → status HOST_CONFIRMED. The platform never claims "verified".
```

### 5.4 Guest import (R1: CSV/XLSX; R2: PDF/image)

```mermaid
sequenceDiagram
  participant H as Host
  participant A as apps/api
  participant S as Object storage
  participant WK as worker (imports, ai)
  H->>A: POST /v1/events/{id}/imports {fileName, size, type}
  A-->>H: {batchId, presigned PUT}
  H->>S: upload to quarantine
  H->>A: POST /imports/{batchId}/start
  WK->>WK: scan → deterministic parse (CSV/XLSX) or AI extract (PDF/image, R2) → libphonenumber E.164 → dedupe (in batch + existing) → import_rows {status, issues, confidence}
  WK-->>H: import.ready_for_review
  H->>A: PATCH rows / merge duplicates / exclude
  H->>A: POST /imports/{batchId}/commit + Idempotency-Key
  A->>A: ONE TX: insert guests (unique event_id+phone_e164), mark batch COMMITTED, outbox(guest.imported)
  WK->>S: delete source file (ADR-009: on commit or after 7 days)
```

### 5.5 Media upload (R2)

The client presigns, then uploads with a PUT to `quarantine`. The worker's `media.ingest` job then runs these steps in order:

1. magic bytes check;
2. ClamAV scan;
3. CSAM hash match and nudity classifier;
4. sharp re-encode, stripping EXIF/GPS (video: ffprobe caps, then transcode via the video service);
5. perceptual hash dedupe;
6. move to `originals`;
7. generate derivatives (thumbnail, watermarked preview, HLS);
8. moderation state `pending` (or `approved` if the host allows auto-approval);
9. emit `media.ready`.

Delivery uses batch-signed short-lived URLs issued by `media.signForViewer(actor, itemIds)`. Each signature is access-logged and rate-limited.

### 5.6 Commission to payout (R3)

```mermaid
sequenceDiagram
  participant O as orders
  participant C as commissions
  participant L as ledger
  participant P as payouts
  participant X as RazorpayX
  O-->>C: event order.paid (attribution frozen on the order)
  C->>C: resolve agreement version (campaign > template > default) → Commission PENDING (eligibleAt = capture + holdDays)
  C->>L: journal: PLATFORM_REVENUE → INFLUENCER_PAYABLE (accrual)
  Note over C: scheduler: PENDING → APPROVED → PAYABLE after eligibleAt with no open refund/dispute
  O-->>C: event order.refunded → CommissionAdjustment (negative) + reversing journal
  P->>P: influencer requests a payout (≤ payable, one open request) → maker-checker approval (requester ≠ approver)
  P->>X: create payout (X-Payout-Idempotency = payoutId), TDS computed per tax_rules version
  X-->>P: webhook payout.processed / payout.reversed (final states)
  P->>L: journal: INFLUENCER_PAYABLE → BANK, TDS_PAYABLE
```

### 5.7 Analytics ingestion

- **Browser:** `analytics-client` batches events (consent-gated) and sends `POST /api/v1/collect`. The API checks them against the catalogue and drops unknown events. IP is reduced to coarse geo, then the events are enqueued on `analytics.ingest`.
- **Server-side:** money and RSVP truth events are written to the outbox by domain modules, and the relay maps them to analytics events. The browser is never the source of truth for these.
- **Worker:** the worker does a batch insert into `analytics_events` (monthly partitions). Hourly and daily rollup jobs feed the admin dashboards.

## 6. Failure-isolation matrix

| Dependency down | Guest invitation | RSVP / blessings | Studio / dashboard | Checkout | Imports / AI | Media | Admin |
|---|---|---|---|---|---|---|---|
| Razorpay | OK | OK | OK | "Try again" banner; orders stay PENDING_PAYMENT; reconciliation catches late captures | OK | OK | Payments views stale |
| AI provider | OK | OK | AI assist hidden | OK | CSV/XLSX OK; PDF/image batches wait (retry up to 24 h), then "needs manual entry" | OK | OK |
| Email provider | OK | OK; host digest delayed | OK | Receipt delayed (queued) | OK | OK | OK |
| Redis | Resolve falls back to DB; rate limiting fails **closed** for auth/OTP and **open with a strict in-process cap** for guest-view | Writes OK | Session cache miss falls back to DB | OK | Queue paused; jobs persist in the outbox | Processing paused | OK |
| Queue workers | OK | OK (outbox accumulates) | OK | Captures wait in `webhook_events` inbox and are processed on recovery | Paused | Paused | OK |
| PostgreSQL primary | Shell served from fragment/CDN cache with generic greeting; `/view` fails gracefully | Fails with a clear retry message | Read-only error state | Fails | Fails | Signed URLs fail | Fails |
| Object storage | Text-only shell (images missing, layout intact) | OK | Uploads fail | OK | Imports fail | Fails | OK |
| Video service | Poster image only | OK | OK | OK | OK | Video uploads queue | OK |

Every degraded state has a user-visible message and a metric, and alerts are defined in `docs/devops/`.

## 7. Scaling model and extraction triggers

- **Stateless:** `web`, `admin`, `api` and `worker` keep no in-process state that breaks with more than one instance. Rate limits, sessions, flags and caches live in Redis.
- **Database:** pooling (PgBouncer or provider), an index for every list query, partitioning for `analytics_events`, `link_events` and `audit_log` (monthly), and read replicas only for admin/reporting reads once measured.
- **Burst profile:** a 300-guest send gives about 300 resolves in 2 minutes per event. Wedding-season peaks multiply this across concurrent events. The resolver is a single indexed lookup plus a Redis cache, and the shell render is cached per version.

| Candidate to extract (ADR-004) | Trigger (any one) |
|---|---|
| Guest resolver + guest-view | p95 of `/view` > 400 ms at peak while API CPU > 70%, or a cost per 1k opens target missed |
| Media processing | Worker CPU saturation delays `media.ingest` p95 beyond 30 s |
| Analytics ingestion | `analytics_events` insert p95 > 50 ms, or partitions > 100 M rows/month, so move to a columnar store |
| Notifications fan-out | Provider rate-limit contention affecting other queues |

## 8. Multi-region and DR posture

- **R1-R3:** single primary region (Mumbai, multi-AZ where the provider supports it). The CDN is global.
  - Cross-region encrypted backups and storage replication for paid media go to a second Indian region (e.g. Hyderabad) or a separate account.
  - Target: RPO ≤ 1 min for ledger/payments and ≤ 5 min for events/guests (PITR); RTO ≤ 1 h by restore into a standby environment from IaC.
- **No active-active.** Writes go to one primary. Active-active is not justified until measured need.
- **Region outage:** guest shells keep serving from CDN or fragment cache where cached, and everything else shows a maintenance state. The runbook is in `docs/operations/`.
- **Key compromise:** the token encryption key ID is rotated (ADR-002). Old ciphertexts are re-encrypted lazily, and token *hashes* are unaffected, so links keep working.
