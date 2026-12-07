# System Architecture

Owner: Agent 02. Status: Proposed (baseline v1.0 candidate, updated for T-029). Implements Bible §7 and ADR-001, ADR-002, ADR-004, ADR-005, ADR-006, ADR-007, ADR-009, ADR-010, ADR-012, ADR-013 and ADR-014. When this file and an ADR disagree, the ADR wins. Raise a change rather than diverging.

## 1. Context

```mermaid
flowchart LR
  Host((Host / Co-host)) -->|invitationhub.store| Platform
  Guest((Guest, in-app browser)) -->|invite.invitationhub.store| Platform
  Staff((Staff: admin, finance, marketing, support, designer)) -->|admin.invitationhub.site| Platform
  Influencer((Influencer)) -->|partners.invitationhub.site| Platform
  Platform[[InvitationHub platform]]
  Platform --> PG[Payment gateways via PaymentProvider:<br/>Cashfree primary, Razorpay secondary warm,<br/>PayU optional UPI route]
  Platform --> Verify[Verification APIs:<br/>PAN, bank and UPI name checks]
  Platform --> Email[Email provider]
  Platform --> AI[AI provider: extraction, image classifier, transliteration]
  Platform --> CSAM[CSAM hash-list provider]
  Platform --> FB[Facebook Login; Google behind a toggle]
  Platform --> CF[Cloudflare: DNS, CDN, WAF, Turnstile, Tunnel, R2]
  Platform --> Maps[Google Maps Embed / URLs]
  Platform --> GSC[Search Console / Bing APIs]
  Platform -. later option .-> WA[WhatsApp Business Platform]
  Platform -. later option .-> SMS[DLT-registered SMS provider]
  Platform -. later option .-> Video[Video service]
  Guest -->|QR scan or copied UPI ID| UPI[Guest's UPI app → host's bank]
  Host -->|tap queue: host sends from own app| Apps[WhatsApp / Instagram DM / Messenger]
```

- **The platform is never in the gift money path.** Shagun goes from the guest's UPI app straight to the host's UPI ID. The platform holds no gift money and charges no fee or commission on gifts at launch (OD-04, ADR-007 Amendment 3).
- **The platform never sends from a host's personal WhatsApp, Instagram or Facebook account.** The tap queue prepares each message and the host sends it (ADR-006 Amendment 1).

## 2. Containers and deployables

```mermaid
flowchart TB
  subgraph Edge[Cloudflare: DNS, CDN, WAF, Turnstile, Tunnel; Load Balancing from the second VM]
  end
  subgraph Frontends
    WEB[apps/web · Next.js on Node<br/>website, marketplace, dashboard, studio]
    GUEST[apps/web guest surface<br/>served on invite.invitationhub.store]
    ADMIN[apps/admin · Next.js on Node<br/>admin. and partners. hostnames]
  end
  API[apps/api · Hono /v1<br/>auth, policy, packages/core modules]
  WORKER[apps/worker · BullMQ consumers<br/>+ outbox relay + schedulers]
  PG[(PostgreSQL 17<br/>OLTP primary, RLS)]
  APG[(PostgreSQL<br/>analytics instance)]
  REDIS[(Valkey<br/>sessions, rate limits, caches, queues)]
  OBJ[(Cloudflare R2<br/>quarantine / originals / derivatives / music)]
  Edge --> WEB & GUEST & ADMIN
  WEB & GUEST & ADMIN -->|BFF proxy /api/v1 → service URL| API
  API --> PG & REDIS & OBJ
  API -->|outbox rows| PG
  WORKER --> PG & APG & REDIS & OBJ
  WORKER --> EXT[External providers]
  EXTWH[Provider webhooks] -->|api.invitationhub.store/v1/webhooks/*| API
```

| Deployable | Responsibilities | Talks to | Scales on |
|---|---|---|---|
| `apps/web` | Website (static/ISR), marketplace (ISR, fresh prices), host dashboard, studio, and the guest invitation runtime on the guest origin, including the post-event promo page. Holds no business logic. | `apps/api` through the BFF proxy (`/api/v1/*` → API service URL) and the typed client | Requests, CPU (RSC render) |
| `apps/admin` | Staff console (`/admin/**`) and influencer portal (`/partner/**`). Each hostname has its own realm cookie. | `apps/api` | Requests (low volume) |
| `apps/api` | Every synchronous business operation. Auth (Better Auth), policy checks, validation, writes, outbox. Webhook ingestion. Public guest endpoints. | PostgreSQL, Valkey, object storage (presigning only, never proxies bytes) | Requests, p95 latency |
| `apps/worker` | Outbox relay. All asynchronous jobs (imports, AI, upload scans, media, notifications, reminders, thank-you, webhook processing, gateway health and failover, risk scoring, link-lifetime transitions, influencer verification, payouts, reconciliation, analytics rollups, retention, SEO). Cron schedulers. | PostgreSQL (both instances), Valkey, object storage, external providers | Queue depth, job age |

**Hostnames (ADR-002 Amendment 4).**

| Hostname | Purpose |
|---|---|
| `invitationhub.store` (`www.` redirects) | Website, marketplace, host login, dashboard, studio, checkout |
| `admin.invitationhub.site` | Staff console |
| `partners.invitationhub.site` | Influencer portal |
| `invite.invitationhub.store` | Guest invitations `/{event-slug}/{token}` (alias `/i/{token}`), and the promo page after the link lifetime. Sets no cookies and receives only the privilege-free host viewer hint cookie (ADR-002 Amendment 6, L-27); host session cookies are `__Host-` host-only. |
| `api.invitationhub.store` | Public only for provider webhooks. Frontends reach the API on an internal service URL. |
| `media.invitationhub.store` | Signed media delivery (photos, music) |

**BFF proxy rule.**

1. The browser calls same-origin `/api/v1/*` on its frontend.
2. The frontend's route handler forwards the request to `apps/api`, adding a signed service credential and the realm (`customer`, `staff`, `partner` or `guest`), derived from the hostname, never from the client.
3. Cookies stay host-only per realm.

The API rejects requests that lack a valid service credential, except on `/v1/webhooks/*` and `/v1/health`.

### 2.1 Deployment view: near-free stage (launch; ADR-013 Amendment 3)

Production starts on **Oracle Cloud Always Free**, on a Pay-As-You-Go account in Mumbai or Hyderabad (OD-20 final).

```mermaid
flowchart TB
  U[Hosts, guests, staff, influencers] --> CFE["Cloudflare (Pro recommended): DNS, CDN cache, WAF, Turnstile"]
  CFE -->|"Cloudflare Tunnel, no open ports"| CFD
  subgraph VM["Oracle Always Free: 1 Ampere A1 VM (ARM64), Docker Compose"]
    CFD[cloudflared]
    WEB2["web: Next.js on Node"]
    ADM2["admin: Next.js on Node"]
    API2["api: Hono"]
    WRK2["worker: BullMQ, outbox relay, schedulers"]
    VK[("Valkey: AOF everysec, noeviction")]
    PG2[("Postgres 17: OLTP")]
    AN2[("Postgres: analytics")]
    OT["OTel collector"]
    CFD --> WEB2 & ADM2 & API2
  end
  API2 & WRK2 --> R2[("Cloudflare R2: photos and music")]
  CFE -->|media.invitationhub.store| R2
  PG2 -->|"pgBackRest: WAL every 60 s, encrypted"| OCI[("OCI Object Storage, home region")]
  PG2 -->|"second repository"| S3[("S3 ap-south-1, separate AWS account")]
```

| Item | Near-free stage |
|---|---|
| Compute | One Ampere A1 VM (2 OCPU / 12 GB within Always Free). Docker Compose runs web, admin, api, worker, Valkey, Postgres 17, the analytics Postgres, cloudflared and the OTel collector. |
| Images | The same **multi-arch** images (linux/arm64 + linux/amd64) used at every later stage (ADR-001 Amendment 2; `DEVELOPMENT_STANDARDS.md` §14). |
| Container limits | Every container has CPU and memory limits. The worker starts at `cpus: 0.75`, with CPU-heavy queues at concurrency 1, so the API p95 stays within budget. Starting memory split (estimate, tuned by LT-01 on this VM): Postgres 3 GB, two Next.js apps 0.75 GB each, api 1 GB, worker with ClamAV 2.5 GB, Valkey 0.5 GB, Tunnel and OTel 0.5 GB. |
| Edge | Cloudflare caches static assets, ISR output and guest shells (`stale-while-revalidate`, `stale-if-error`). Origin lockdown: Tunnel only; SSH through Tunnel or Access, with keys and MFA. |
| Object storage | R2 for photos and music only. **No payment data in R2**, because R2 offers no India jurisdiction. |
| Backups | pgBackRest with `archive_timeout = 30s` (RPO within 1 minute, strict; OD-25) to **two encrypted India repositories**: OCI Object Storage in the home region, and S3 Mumbai in a separate AWS account. A **nightly automated restore test** checks ledger invariants. |
| Rebuild | IaC (OpenTofu) rebuilds the stack on Oracle **or** on Lightsail M1, drilled quarterly. |
| Mandatory safeguards | `HOSTING_COMPARISON.md` §9.10.6: Pay-As-You-Go tenancy with budget alerts, the two backup repositories, rebuild IaC, Tunnel-only origin, container limits, Cloudflare Pro, and every go-live gate item except HA and warm DR (penetration test, security review, LT-01 on this VM, paging to two people, payment KYC). |
| On-call | The owner plus one more person (L-22). |

**Accepted risk (owner, ADR-013 Amendment 3).** Until M1-HA, a VM failure can stop RSVP, payments, the dashboard and admin for **1-2 hours** while the stack is rebuilt. Cached guest pages stay up. Payments are not lost: the gateway completes them, and webhooks are retried and reconciled after recovery. NFR-AV targets apply from M1-HA onward.

### 2.2 Upgrade path

Every stage keeps the same multi-arch images, the same OpenTofu module interfaces and the same portability rules (`HOSTING_COMPARISON.md` §9.9). Only the provider behind each module changes, so moves are operational, not rewrites (owner rule R-3).

| Step | Stack | Move (zero downtime for guests) |
|---|---|---|
| 0. Near-free (launch) | §2.1 | n/a |
| 1. Second VM + load balancer | A paid Oracle shape where needed, and a second VM behind **Cloudflare Load Balancing**. The app tier (web, admin, api, worker) runs on both; Postgres and Valkey stay single-primary until M1-HA. | Build from IaC, add the origin to the load-balancer pool, shift traffic by weight. |
| 2. M1-HA | Lightsail Mumbai: two VMs in two AZs behind Cloudflare Load Balancing, managed Postgres HA with PITR, ElastiCache Valkey Multi-AZ, warm DR in Bangalore (`HOSTING_COMPARISON.md` §9.8). | Postgres by logical replication from the self-managed Postgres 17 (§6.4 runbook); drain and repoint Valkey; shift traffic by weight. R2 does not move. The Oracle VM stays as a cold spare. |
| 3. Lean managed (A) or AWS (B) | ADR-013 options A/B | Containers move by weighted load-balancer shift; Postgres follows the §6.4 runbook. |

**Triggers** (any one, ADR-013 Amendment 3 and `HOSTING_COMPARISON.md` §9.9.3 and §9.10.7): the first outage over 1 hour; an Oracle capacity, reclamation or suspension notice; CPU above 60% at peak; memory above 80% or disk above 70%; guest-view p95 above 120 ms; LT-01 failing the design rate; more than about 1,000 events a month; the first wedding season. The later Stage 2 → 3 triggers are in `HOSTING_COMPARISON.md` §9.9.3.

## 3. Module layers and dependency map

Modules live in `packages/core/src/modules/`, and their public surface is `index.ts`. A module may **call** modules in a lower layer, and modules in its own layer only where the allow-list below names them. Upward communication happens only through **domain events**: a subscriber depends on the event *contract* in `packages/contracts`, never on the publishing module. The graph is acyclic by construction, and `dependency-cruiser` enforces it (`DEVELOPMENT_STANDARDS.md` §12).

```mermaid
flowchart TB
  subgraph L4[L4 Orchestration & read models]
    admin; support; analytics; seo; risk
  end
  subgraph L3[L3 Money: isolated]
    orders; payments; ledger; promotions; gifts; mediaSales[media-sales]; affiliates; commissions; payouts
  end
  subgraph L2[L2 Product core]
    templates; customization; events; guests; invitations; rsvp; media; social; notifications; ai; influencers; trustSafety[trust-safety]; growth
  end
  subgraph L1[L1 Foundation]
    auth; users; tenants; audit; features; entitlements; privacy; localization
  end
  K[L0 kernel]
  L4 --> L3 --> L2 --> L1 --> K
```

| Module | May call (synchronously) | Must never call |
|---|---|---|
| kernel | none | any module |
| tenants, users, audit, features, privacy | kernel; `users → tenants`; all of these → `audit` | L2+ |
| auth | users, tenants, audit, features | L2+ |
| entitlements | tenants, audit, features | L2+ |
| **localization** | kernel, audit, features | L2+ (transliteration goes through an `ai` job and returns as an event) |
| templates | L1 | L2 peers, L3+ |
| events | L1 | L3+ |
| customization | L1, templates, events, trust-safety (`checkLink` only) | L3+ |
| guests | L1, events | L3+ |
| invitations (links) | L1, events, customization, guests, growth (read: preview-card brand line) | L3+ |
| rsvp | L1, events, guests, invitations | L3+ |
| media | L1, events, invitations (guest capability check), trust-safety (`scanUpload` only), templates (read: licence status for music) | L3+ |
| trust-safety | L1, ai (`classifyImage` only) | media, social, rsvp, invitations, customization (they react to `takedown.*` and `moderation.*` events), L3+ |
| social | L1, media, invitations | L3+ |
| notifications | L1 (privacy for consent and suppression), events, guests, invitations, rsvp (read: non-responders) | L3+ |
| **ai** | L1 only (kernel, audit, features, entitlements for quota) | **every L3 module**, and every other L2 module (results go back to callers or as events) |
| influencers | L1, the `VerificationProvider` port | L3+ |
| **growth** | L1 only | every other L2 module, L3+ |
| promotions | L1, templates, growth (credits) | other L3 except as listed |
| orders | L1, L2 read-only (templates, events), promotions, affiliates (attribution lookup), entitlements (grant) | payouts, commissions |
| payments | L1, orders, gifts, media-sales (state callbacks through their public interface) | commissions, payouts |
| ledger | kernel, audit | any other module (ledger is called, never calls) |
| gifts | L1, events, invitations, the `VerificationProvider` port; ledger (G2 only, dormant) | commissions, affiliates |
| media-sales | L1, media, ledger, entitlements, promotions | commissions |
| affiliates | L1, influencers, templates, promotions (influencer codes) | orders (consumes `order.*` events) |
| commissions | L1, influencers, affiliates, ledger | gifts, media-sales |
| payouts | L1, influencers, commissions, ledger, affiliates (read), payments (read: `paymentProof`) | orders, gifts |
| analytics | kernel, privacy (consent) | any module (it is a pure event consumer) |
| seo | L1, templates (read) | L3 |
| **risk** | read interfaces of any lower module and of analytics; the single command `events.suspend` (staff actor only) | every other command; direct repository access |
| admin, support | any module's **read** interfaces and explicitly exposed admin commands | direct repository access |

**New modules in T-029.** `localization` (L1) is used by every layer, so it sits at the bottom and reaches `ai` only through a job and an event. `growth` (L2) is read by `invitations` for the preview-card line and by `promotions` for host reward credits, and calls only L1. `risk` (L4) reads across modules for scoring and investigation. Its only command is `events.suspend`, and the policy engine denies that command to any system or job actor, so **the system never stops an event by itself** (L-18).

**Why `entitlements` is separate (L1).** Core modules need to check entitlements (template licence, photo download access, AI quota) without depending on money modules. Orders *grants* entitlements by calling down into `entitlements`, and every module *checks* them. This refines Bible §22, where entitlements are described as "owned by orders and payments".

**Provider ports.** External providers sit behind ports in `packages/core/src/adapters/` (`PaymentProvider`, `VerificationProvider`, `ImageClassifier`, `CsamHashMatcher`, `CdnPurger`, `EmailProvider`; `MODULE_SPECS.md`). Ports have no tables. The active provider comes from admin-managed configuration, never from code (R-1).

## 4. Synchronous vs asynchronous

| Interaction | Mode | Reason |
|---|---|---|
| Guest view, RSVP, blessing, shagun declaration, studio save, quote, order create, link revoke | Synchronous request | The user is waiting. Single-module writes plus outbox. |
| Payment capture, refund result, payout result | Webhook → inbox row (sync, < 2 s ack) → worker processing in one transaction | Provider retries, order not guaranteed, idempotency |
| Gateway choice for a new checkout | Synchronous cached read of `routing_rules` (health-aware) | Switch and failover take effect without a deploy |
| Gateway health checks and failover | Scheduled worker jobs | Never on the checkout path |
| Upload moderation scan | Async worker job **before** the photo is accepted; the client polls the upload status | A photo is visible only after an `ALLOW` scan |
| Link lifetime state | Computed at request time from the admin setting; caches purged by job at transitions | A setting change applies live to existing events (L-1) |
| Risk scoring and soft-limit signals | Async (events → `risk.score-subject`) | Never on the host or guest hot path; host links are never delayed (L-18) |
| Influencer verification, payout verification and execution | Async worker jobs | Slow external providers; proof bundle built once |
| Opens / visits tracking, analytics | Async (outbox or `/v1/collect` → queue) | Never on the guest hot path |
| Imports, AI, transliteration, media, exports, notifications, reminders, thank-you, reconciliation, retention | Async worker jobs | Heavy, slow or rate-limited dependencies |
| Cross-module reactions (`order.paid` → commission accrual and host reward, `rsvp.submitted` → host digest) | Domain events | Keeps the dependency graph acyclic |

## 5. Data flows

### 5.1 Guest opens an invitation (R1)

```mermaid
sequenceDiagram
  participant G as Guest (WhatsApp/Instagram/Facebook WebView)
  participant CDN as Cloudflare
  participant W as apps/web (invite.invitationhub.store)
  participant A as apps/api
  participant R as Valkey
  participant Q as Outbox/Queue
  G->>CDN: GET /{event-slug}/{token} (or /i/{token})
  CDN->>W: (dynamic, not cached per token)
  W->>A: GET /v1/internal/links/{token}/resolve
  A->>R: link:{sha256(token)}
  alt cache miss
    A->>A: DB lookup by token_hash (uniform timing)
    A->>R: set TTL ≤ 60 s for the lifetime state
  end
  A->>A: state = ENDED if now > events.linkEndsAt (setting read live)
  A-->>W: {state, eventId, invitationVersionId, og{firstName, eventTitle, brandLine}, locale, promoPageKey?}
  alt state = ENDED
    W-->>G: promo page (§5.8)
  else other inactive state
    W-->>G: friendly page (revoked / superseded / suspended)
  else known preview crawler
    W-->>G: minimal HTML with per-guest OG tags (first name, event title, admin brand line; no PII)
  else human
    W-->>G: shell rendered once per invitationVersionId (server fragment cache) + CDN static assets
    G->>W: GET /api/v1/guest-view/{token} (no guest cookies; host viewer hint if the host is logged in, ADR-002 A6)
    W->>A: proxy
    A-->>G: {firstName, nameInScript, ceremonies[] ticked only, rsvp, shagun, gallery, music, locale, viewerIsHost} (private, no-store)
    A->>Q: link.opened (bot-filtered, first-open flag)
  end
```

Rules:

- **The shell contains only data common to every guest of that version.** Ceremony-specific sections (time, venue, dress code, animated and 3D sections and their assets) come only in the per-guest JSON, filtered by the guest's function ticks (`guest_ceremony_access`). A guest invited only to the reception therefore never receives mehendi details or assets (L-2).
- If `/guest-view/{token}` fails, the shell renders the generic greeting and the public event details.
- Hooks (`/guest/{token}/hooks`) and music load after the invitation content and never block it.
- **Later option (only if burst tests need it):** a Cloudflare Worker resolves the token through KV and serves `/v/{invitationVersionId}` from the CDN cache. The contract is unchanged.

### 5.2 Template purchase (R1)

```mermaid
sequenceDiagram
  participant H as Host browser
  participant A as apps/api
  participant P as Gateway (routed; Cashfree primary)
  participant WK as apps/worker
  H->>A: POST /v1/quotes {items, couponCode, applyCredits?, referralContext?}
  A-->>H: quote {lines, discount, creditsApplied, gst, total, priceVersionIds, expiresAt}
  H->>A: POST /v1/orders {quoteId} + Idempotency-Key
  A->>A: routing_rules → provider for the method (health-aware)
  A->>P: create order (amount from quote)
  A-->>H: {orderId, provider, checkoutParams}
  H->>P: Checkout (UPI/card)
  H->>A: POST /v1/orders/{id}/checkout-result  (UX hint → triggers server fetch from the same provider)
  P->>A: webhook payment captured (api.invitationhub.store/v1/webhooks/payments/{provider})
  A->>A: insert webhook_events (unique provider event id) → 200
  WK->>WK: process: verify amount/currency vs order → ONE TX: order PAID + payment CAPTURED + ledger journal + entitlement grant + redemption and credit consume + outbox(order.paid)
  WK-->>H: (notification) receipt + GST invoice
```

Both the checkout-result path and the webhook converge on the same idempotent `payments.applyCapture(providerPaymentId)`. Whichever runs first wins, and the second is a no-op. The order records its provider, so a later refund or dispute always runs on that gateway, whatever the routing is by then.

### 5.3 Shagun: direct UPI to the host (R1)

```mermaid
sequenceDiagram
  participant G as Guest
  participant A as apps/api
  participant U as Guest's UPI app
  participant H as Host
  G->>A: GET /v1/guest/{token}/shagun
  A-->>G: {enabled, payee{name, verified}, upiId, qrPayload, presets}  ("goes to: <name>, verified")
  G->>U: scan the QR or paste the copied UPI ID
  U-->>G: payment bank-to-bank to the host (the platform never sees the money)
  G->>A: POST /v1/guest/{token}/shagun {amount?, message, displayName|anonymous} (optional declaration)
  A-->>G: ledger entry DECLARED
  H->>A: PATCH /v1/events/{id}/shagun-ledger/{entryId} {status: HOST_CONFIRMED | NOT_RECEIVED}
```

- **No platform money.** The flow makes no gateway call, posts no ledger journal, and charges no fee or commission (OD-04). The shagun ledger is a record only. Declared and confirmed totals are kept separate, and the platform never claims a gift as "verified".
- The payee's name is verified before the sheet is shown. Changing the UPI ID needs step-up re-authentication, then a 24 h cooling period with alerts. New events get a gifting cool-down. A name mismatch raises a risk signal.
- The UPI ID appears only inside the sheet for a valid token, never in the cached shell or OG tags.

### 5.4 Guest import (R1: CSV/XLSX; PDF/image behind its flag)

```mermaid
sequenceDiagram
  participant H as Host
  participant A as apps/api
  participant S as Object storage
  participant WK as worker (imports, ai)
  H->>A: POST /v1/events/{id}/imports {fileName, size, type}
  A-->>H: {batchId, presigned PUT}
  H->>S: upload to quarantine
  H->>A: POST /events/{eventId}/imports/{batchId}/start
  WK->>WK: scan → deterministic parse (CSV/XLSX) or AI extract (PDF/image, flagged) → libphonenumber E.164 → dedupe (in batch + existing) → import_rows {status, issues, confidence}
  WK-->>H: import.ready_for_review
  H->>A: PATCH rows / merge duplicates / exclude
  H->>A: POST /events/{eventId}/imports/{batchId}/commit + Idempotency-Key
  A->>A: ONE TX: insert guests (unique event_id+phone_e164), mark batch COMMITTED, outbox(guest.imported)
  WK->>WK: localization.transliterate (names into the invitation's script)
  WK->>S: delete source file (ADR-009: on commit or after 7 days)
```

### 5.5 Photo upload with moderation (R1, photos only)

The client presigns, then uploads with a PUT to `quarantine`. The worker then runs these steps in order:

1. `media.ingest`: magic-bytes check (images only; no other files), ClamAV scan, sharp re-encode stripping EXIF/GPS.
2. `trust-safety.scan-upload`: CSAM hash match, then the `ai` image classifier. The result is written to `moderation_scans` (L-19).
3. `BLOCK` or a content-policy reject → the item is never stored in `originals`. The uploader sees "this content violates the rules and cannot be shared". A CSAM match goes to preservation and reporting.
4. `ALLOW` → `media.finalize`: perceptual-hash dedupe, move to `originals`, derivatives (thumbnail, watermarked preview), moderation state `pending` (or `approved` if the host allows auto-approval), emit `media.ready`.

Delivery uses batch-signed short-lived URLs on `media.invitationhub.store`, issued by `media.signForViewer(actor, itemIds)`. Each signature is access-logged and rate-limited. A reported photo is hidden pending review by default (admin-switchable), through `takedown.ordered`. Video stays a later option behind a flag (OD-13).

### 5.6 Commission to payout (R1)

```mermaid
sequenceDiagram
  participant O as orders
  participant C as commissions
  participant L as ledger
  participant I as influencers
  participant P as payouts
  participant X as Payout provider (PaymentProvider.createPayout)
  O-->>C: event order.paid (template or photo download; attribution frozen on the order)
  C->>C: only for referred hosts: resolve agreement version (campaign > template > influencer) → Commission PENDING
  C->>L: journal: PLATFORM_REVENUE → INFLUENCER_PAYABLE (accrual at capture)
  Note over C: scheduler: PENDING → APPROVED → PAYABLE after the hold, with no open refund or dispute
  O-->>C: event order.refunded → CommissionAdjustment (negative) + reversing journal
  P->>P: payouts.build-batch (schedule) or payout request
  P->>I: verification status (first payout: PAN + bank/UPI, just in time)
  I-->>P: AUTO_APPROVED / APPROVED, or MISMATCH (admin tab) → payout held
  P->>P: payouts.verify → proof bundle (captured + reconciled, refund window, no chargeback, attribution, fraud, PAN/bank, TDS)
  alt AUTO mode and every check passed
    P->>P: approved by the system
  else MANUAL mode or any check failed
    P->>P: HELD → finance approves (approver ≠ requester)
  end
  P->>X: create payout for the net amount (gross − TDS − transfer fee), idempotency key = payoutId
  X-->>P: webhook processed / reversed (final states)
  P->>L: journal: INFLUENCER_PAYABLE → BANK, TDS_PAYABLE, PAYOUT_FEE_RECOVERED
```

Influencer shares are recorded at capture and paid by payout. They are never split at payment time (RBI PA Directions; ADR-007 Amendment 2).

### 5.7 Analytics ingestion

- **Browser:** `analytics-client` batches events (consent-gated) and sends `POST /api/v1/collect`. The API checks them against the catalogue and drops unknown events. IP is reduced to coarse geo, then the events are enqueued on `analytics.ingest`.
- **Server-side:** money and RSVP truth events are written to the outbox by domain modules, and the relay maps them to analytics events. The browser is never the source of truth for these.
- **Worker:** the worker does a batch insert into `analytics_events` (monthly partitions) in the separate analytics instance. Hourly and daily rollup jobs feed the admin dashboards. An hourly `analytics.social-proof-snapshot` publishes real counts for `growth`; missing or stale numbers hide the social-proof line.
- **Children:** no profiling or ads based on a child's data (ADR-009 Amendment 2).

### 5.8 Post-event promo hand-off (R1)

```mermaid
sequenceDiagram
  participant WK as apps/worker
  participant CDN as Cloudflare
  participant G as Guest
  participant W as apps/web (invite.invitationhub.store)
  participant A as apps/api
  WK->>WK: links.lifetime-transition (every 5 min): linkEndsAt passed → event.links_ended
  WK->>CDN: purge the event's cached shells (cache tags)
  G->>CDN: GET /{event-slug}/{token}
  CDN->>W: miss
  W->>A: resolve(token)
  A->>A: now > events.linkEndsAt(eventId)? (lifetime setting read live)
  A-->>W: {state: ENDED, promoPageKey}
  W->>A: GET /v1/promo-pages/{key}?locale
  A-->>W: blocks, offers, funnel steps (growth)
  W-->>G: promo page with an opaque referralContext; no guest data
  G->>W: few-step funnel → sign-up / quote with referralContext
  Note over A: order.paid with referralContext → growth grants the host a reward credit (closed-loop, non-withdrawable)
```

- The link stays live until **24 h after the event day ends** (admin setting `link_lifetime`, L-1). Because the resolver reads the setting at request time, an admin change applies live to existing events; `links.lifetime-recompute` purges caches for events whose state flips in either direction.
- The guest never gets a raw 404.

### 5.9 Fraud detection (R1)

```mermaid
sequenceDiagram
  participant M as Modules + kernel rate limiter
  participant O as Outbox
  participant R as risk (worker)
  participant N as notifications
  participant AD as Admin (Risk tab)
  participant E as events
  M->>O: signals: sign-up (account age), link.created and sends (velocity), invitation published (sensitive names, external links), upi_payee.name_mismatch, content.reported, auth.bot_check_failed, ratelimit.soft_exceeded
  O->>R: risk.score-subject (async; never on the host path)
  R->>R: weights from soft_limit_rules → risk_scores; above threshold → risk_cases with evidence
  R->>N: risk.case_opened → staff alert
  AD->>R: case detail and investigation views (read-only, access-logged with a reason)
  AD->>E: one-click stop (admin + step-up) → events.suspend
```

- **The system never stops an event by itself**, and host links are never delayed (L-18). The only automatic block is the rate limiter's bot-speed class (L-17).
- All thresholds, weights and sensitive-name lists are admin-set versions of `soft_limit_rules`.

## 6. Failure-isolation matrix

| Dependency down | Guest invitation | RSVP / blessings | Studio / dashboard | Checkout | Imports / AI | Media | Admin |
|---|---|---|---|---|---|---|---|
| Oracle VM (near-free stage) | Cached shells only, with the generic greeting | Down until rebuild (1-2 h) | Down | Down; gateway captures are reconciled after recovery | Down | Cached derivatives only | Down |
| Primary gateway | OK | OK | OK | Automatic failover to the next healthy gateway for new checkouts; in-flight orders reconcile later; refunds and disputes wait for the original gateway | OK | OK | Payments views show the failover |
| All gateways | OK | OK | OK | "Try again" banner; orders stay PENDING_PAYMENT; reconciliation catches late captures | OK | OK | Payments views stale |
| AI provider | OK | OK | AI assist hidden | OK | CSV/XLSX OK; PDF/image batches wait (retry up to 24 h), then "needs manual entry"; transliteration falls back to the original name | Uploads wait in quarantine ("still processing") | OK |
| Scan or hash-list provider | OK | OK | OK | OK | OK | Uploads wait in quarantine (fail closed) | OK |
| Verification provider | OK | OK | New UPI payees stay unverified; shagun sheet hidden for them | OK | OK | OK | Influencer verifications PENDING; payouts held |
| Email provider | OK | OK; host digest delayed | OK | Receipt delayed (queued) | OK | OK | OK |
| Valkey | Resolve falls back to DB; rate limiting fails **closed** for auth, sign-up and money, and **open with a strict in-process cap** for guest-view | Writes OK | Session cache miss falls back to DB | Fails closed | Queue paused; jobs persist in the outbox | Processing paused | OK |
| Queue workers | OK | OK (outbox accumulates) | OK | Captures wait in the `webhook_events` inbox and are processed on recovery | Paused | Paused | Risk scoring lags; nothing is blocked |
| PostgreSQL primary | Shell served from fragment/CDN cache with generic greeting; `/guest-view` fails gracefully | Fails with a clear retry message | Read-only error state | Fails | Fails | Signed URLs fail | Fails |
| Object storage (R2) | Text-only shell (images missing, layout intact) | OK | Uploads fail | OK | Imports fail | Fails | OK |

Every degraded state has a user-visible message and a metric, and alerts are defined in `docs/devops/`.

## 7. Scaling model and extraction triggers

- **Stateless:** `web`, `admin`, `api` and `worker` keep no in-process state that breaks with more than one instance. Rate limits, sessions, flags and caches live in Valkey. On the near-free stage they all run on one VM, but they stay stateless so that step 1 of §2.2 (a second VM) needs no code change.
- **Database:** pooling (PgBouncer or provider), an index for every list query, partitioning for `analytics_events`, `link_events` and `audit_log` (monthly), and read replicas only for admin/reporting reads once measured.
- **Burst profile:** a 300-guest send gives about 300 resolves in 2 minutes per event. Wedding-season peaks multiply this across concurrent events. The resolver is a single indexed lookup plus a cache, and the shell render is cached per version.

| Candidate to extract (ADR-004) | Trigger (any one) |
|---|---|
| Guest resolver + guest-view | p95 of `/guest-view` > 400 ms at peak while API CPU > 70%, or a cost per 1k opens target missed |
| Media processing (ingest + scan) | Worker CPU saturation delays `media.ingest` plus scan p95 beyond 30 s |
| Analytics ingestion | `analytics_events` insert p95 > 50 ms, or partitions > 100 M rows/month, so move to a columnar store |
| Notifications fan-out | Provider rate-limit contention affecting other queues |

## 8. Multi-region and DR posture

- **Near-free stage (launch):**
  - RPO about 1 minute: pgBackRest ships WAL every 60 s to two encrypted repositories in India (OCI Object Storage in the home region, and S3 Mumbai in a separate AWS account).
  - RTO about 1-2 hours: IaC rebuild on Oracle plus restore and WAL replay. If Oracle has no A1 capacity, rebuild on Lightsail M1 from the S3 copy.
  - A nightly automated restore test checks ledger invariants; the rebuild is drilled quarterly.
  - Photos and music live in R2. No payment data is stored outside India.
- **From M1-HA:** single primary region (Mumbai, multi-AZ), with warm DR in Bangalore at a second provider (`HOSTING_COMPARISON.md` §9.8.3). Target RPO ≤ 1 min for ledger and payments and ≤ 5 min for events and guests; RTO ≤ 1 h. NFR-AV targets apply from here.
- **No active-active.** Writes go to one primary. Active-active is not justified until measured need.
- **Region or VM outage:** guest shells keep serving from the CDN or fragment cache where cached, and everything else shows a maintenance state. The runbook is in `docs/operations/`.
- **Key compromise:** the token encryption key ID is rotated (ADR-002). Old ciphertexts are re-encrypted lazily, and token *hashes* are unaffected, so links keep working.
