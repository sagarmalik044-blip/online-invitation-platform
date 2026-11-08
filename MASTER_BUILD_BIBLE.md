# MASTER BUILD BIBLE

**Online Invitation & Event Experience Platform** (working name "Katha"; final brand is OD-11)

| | |
|---|---|
| Version | 0.96 (proposed architecture baseline after domain review, **not yet frozen**) |
| Date | 2026-11-09 |
| Owner | Agent 00, Master Orchestrator |
| Status | Phase 1 Discovery complete, Phase 2 Architecture proposed, Phase 3 Review & Freeze pending owner decisions |
| Change control | After freeze, changes to this file need an ADR or a logged decision in `docs/orchestration/AGENT_COMMUNICATION_LOG.md` |

This is the single source of truth. Detail lives in `docs/`, and this document summarises, links and decides. If this file and a detail document disagree, this file wins until the detail document's owner raises a change.

### How to read this document

- **CONFIRMED** = stated in the master build prompt or verified in code.
- **PROPOSED** = engineering default, reversible, documented.
- **OWNER DECISION** = needs the business owner. These are listed in section 25.4 and in `docs/orchestration/BLOCKERS.md`.
- Identifiers used throughout: FR-* (functional requirements), NFR-* (non-functional), BR-* (business rules), UJ-* (user journeys), OD-* (owner decisions), ADR-* (architecture decisions), T-* (tasks), and audit findings F-*, S-*, C-*.

### Document map

| Area | Location | Owner |
|---|---|---|
| Orchestration (agents, tasks, log, integration, blockers, state) | `docs/orchestration/` | 00 |
| Discovery audits of the existing code | `docs/discovery/` | 00 |
| Product (PRD, BRD, journeys, FR, NFR, business rules, findings) | `docs/product/` | 01 |
| Architecture | `docs/architecture/` | 02 |
| Decisions (ADRs) | `docs/decisions/` | 02 / 00 |
| Database | `docs/database/` | 06 |
| API | `docs/api/` | 05 |
| Frontend and design | `docs/frontend/` | 03 / 04 |
| Backend modules | `docs/backend/` | 05 |
| Security and privacy | `docs/security/` | 10 |
| Payments and revenue | `docs/payments/` | 08 |
| Analytics, SEO, GEO | `docs/analytics/` | 09 |
| AI | `docs/ai/` | 07 |
| DevOps and infrastructure | `docs/devops/` | 12 |
| Testing | `docs/testing/` | 11 |
| Deployment | `docs/deployment/` | 12 |
| Operations runbooks | `docs/operations/` | 12 |
| Legacy notes | `docs/deployment.md`, `docs/joy-invite-teardown.md` (pre-existing, kept) | 00 |

---

## 1. Product Vision

An event experience platform. It is not a template shop. A host picks a premium invitation design, personalises it (by hand, through an AI assistant, or by uploading documents), imports guests, and sends **every guest their own secure invitation link**.

Guests open the invitation inside WhatsApp or another in-app browser. There they see their own name and the ceremonies they are invited to, then RSVP, send a blessing or a shagun gift, and later share photos and videos in the event's private social gallery. After the event, the host can buy downloadable media.

The business runs a second website: the administrator and influencer portal, which controls catalogue, pricing, promotions, commissions, payouts, feature releases, SEO/GEO and analytics.

**Core loop (everything is built around it):**

```
Discover -> Buy template -> Customize -> Import guests -> Personal links -> Share
   -> Guest opens (in-app browser) -> RSVP / Blessing / Gift -> Gallery -> Host tracks & downloads
```

**Starting point (CONFIRMED by audit).** A working Next.js 14 app, "Katha", already implements:

- a slice of the loop: events, 8 designs, studio with live preview, per-guest token links, RSVP, wishes, Razorpay plan checkout, QR check-in, and AI extraction of event details;
- a polished editorial design language;
- 62 passing unit tests.

It is the **reference implementation** and is migrated by strangler (ADR-016), not discarded.

## 2. Business Model

Detail: `docs/product/BRD.md`.

| Stream | Description | State today | Status |
|---|---|---|---|
| RS-01 Template sales | Host buys a premium template; base/sale price, coupons, referral and influencer discounts | Not built (Katha sells per-event plans) | CONFIRMED stream; scope of one purchase is OD-01 |
| RS-02 Gift / shagun revenue | **Changed by compliance research (ADR-007).** Launch: guest pays the host **directly by UPI**, and the platform earns a **flat gifting-feature fee** from the host. Later, only with written provider approval and counsel sign-off: a configurable % commission via licensed split settlement (G2). | Collected into the platform account, no split (**non-compliant, C-1/S-1**) | OWNER DECISION OD-04 (accept the staged model) |
| RS-03 Paid media downloads | Host (and maybe others) buys download access to event media; configurable revenue share (example: 60% to the host/media-owner share), paid as a **royalty**, with the platform selling as principal | Not built | CONFIRMED; who the "media owner" is, is OD-07; principal model needs CA/counsel confirmation |
| RS-04 Entitlements / add-ons / subscriptions | Guest caps, watermark removal, premium features, planner plans | Per-event plans exist | OWNER DECISION OD-02 |

**Key conflict CF-01 / CR-01.** Katha sells per-event plans and promises "no subscriptions". The new direction is per-template purchases.

- PROPOSED: template purchase becomes the primary model. Guest caps and watermark removal become configurable entitlements, and existing paid events are grandfathered.
- No public pricing promise changes without notice to existing customers.

**Money rules (CONFIRMED by the prompt):**

- No hardcoded prices, commissions or revenue shares; everything comes from versioned admin configuration.
- No frontend financial calculations.
- Every transaction stores the rule versions it used.
- No informal wallet.

## 3. Product Requirements (PRD summary)

Detail: `docs/product/PRD.md`.

**Personas.** Host, co-host, guest, uploader, super admin, platform admin, finance, marketing, support, template designer, influencer.

**Website A (customer).**

- Premium 3D homepage.
- Marketplace (search, filters, live animated previews, mobile/desktop toggle, prices and coupons).
- Purchase.
- Host dashboard and studio (manual, AI chat, document upload; instant preview; drafts; version history; publish).
- Guest management and import.
- Personal links and sharing.
- Guest invitation runtime.
- RSVP, blessings and gifts.
- Event social gallery.
- Media download purchase.
- Event analytics.

**Website B (admin + influencer portal).**

- KPI dashboard.
- Template management and publishing workflow.
- Pricing and promotions.
- Feature management.
- User management.
- Advanced analytics.
- SEO/GEO control centre.
- Influencer onboarding, tools, analytics, commissions and payouts.
- Finance (refunds, reconciliation, payout approval).
- Support.
- Audit.

**Release scoping (PROPOSED; see section 25).**

| Release | Scope |
|---|---|
| R1 (MVP core loop) | Website A core loop + Website B essentials (templates, pricing, coupons, users, orders, flags, audit) + SEO basics (DB sitemap, robots fix, Product/Offer JSON-LD) |
| R2 | Gifts (G1: direct UPI to host + blessings), gallery with moderation and trust & safety, AI document import, multi-ceremony, analytics funnels |
| R3 | Influencer programme end to end, media downloads with revenue share, SEO/GEO centre, advanced analytics |
| R4 | Premium 3D template tier at scale, B2B/white-label, video invitations (if OD-13) |

**Out of scope until decided:** video invitations (OD-13), automated social posting on influencers' behalf, any stored-value wallet, native mobile apps.

## 4. Functional Requirements

Detail: `docs/product/FUNCTIONAL_REQUIREMENTS.md`. 203 requirements across the 28 modules plus a homepage/experience group, each with a priority (P1/P2/P3), a Katha state (EXISTS / PARTIAL / NEW) and acceptance criteria.

| Group | IDs | Group | IDs |
|---|---|---|---|
| Authentication | FR-AUTH-01..08 | Payments | FR-PAY-01..11 |
| Users | FR-USER-01..06 | Gifts & blessings | FR-GIFT-01..09 |
| Tenants | FR-TEN-01..03 | Media | FR-MED-01..08 |
| Marketplace | FR-MKT-01..10 | Social experience | FR-SOC-01..07 |
| Rendering | FR-REN-01..08 | Media downloads | FR-DL-01..04 |
| Events | FR-EVT-01..08 | Influencers | FR-INF-01..07 |
| Customization | FR-CUST-01..09 | Attribution | FR-ATR-01..04 |
| Guests | FR-GST-01..12 | Commissions | FR-COM-01..05 |
| Invitations / links | FR-INV-01..12 | Payouts | FR-PO-01..05 |
| RSVP | FR-RSVP-01..06 | Promotions | FR-PRM-01..06 |
| AI processing | FR-AI-01..10 | Notifications | FR-NTF-01..05 |
| Analytics | FR-ANL-01..07 | SEO/GEO | FR-SEO-01..08 |
| Admin | FR-ADM-01..07 | Support | FR-SUP-01..04 |
| Audit | FR-AUD-01..03 | Feature management | FR-FF-01..05 |
| Homepage / experience | FR-EXP-01..06 | | |

**Requirements added by discovery** that were not in the prompt (`docs/product/DISCOVERY_FINDINGS.md` section 2):

| ID | Requirement |
|---|---|
| MR-02 | Per-guest link-preview cards |
| MR-03 | In-app browser compatibility |
| MR-04 | Multi-ceremony events with per-guest ceremony access (data model from R1) |
| MR-05 | Link permanence |
| MR-06 | Guest opt-out / suppression |
| MR-08 | Keep the existing check-in tools |
| MR-10 | Asset/font/music licensing registry |
| MR-11 | TRAI DLT for SMS |
| MR-12 | Children's data |
| MR-13 | GST invoices |
| MR-14 | Grievance / takedown process |
| MR-15 | Host KYC for gift receipt |
| MR-16 | Abuse reporting on invitations |

## 5. Non-functional Requirements

Detail: `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`. That file is authoritative for every number. All targets are PROPOSED until the freeze, and capacity claims are made only after load tests.

| Area | Key targets |
|---|---|
| Availability | Guest invitation resolver + shell 99.95%; RSVP / blessing 99.9%; payments 99.9% (excluding gateway); dashboard, studio and portals 99.5% |
| Latency (p95 / p99) | Guest shell (cache hit) 100 / 250 ms; guest-view API 150 / 400 ms; RSVP 300 / 800 ms; quote/coupon 300 / 800 ms |
| Recovery (RPO / RTO) | Ledger and payments ≤ 1 min / ≤ 1 h; events and guests ≤ 5 min / ≤ 1 h; media ≤ 24 h / ≤ 4 h; quarterly timed restore drill |
| Web vitals (p75) | LCP ≤ 2.5 s on 4G mid-range Android; INP ≤ 200 ms; CLS ≤ 0.1; guest invite 2D JS ≤ 150 KB gz |
| Frame time | Low-end mobile 2D only at 16.7 ms; mid 11.1-16.7 ms; high-end mobile 8.3-11.1 ms; desktop 16.7 ms; high-refresh 6.1-8.3 ms; WebGL failure falls back to 2D with no blank screen |
| Scale | Stateless instances; queue-based heavy work; CDN-first guest path; partitioning of analytics and link events above 100 M rows; load profiles LT-01..06 before capacity claims |
| Security | OWASP ASVS L2 (Website A), L2 + MFA (Website B); TLS 1.2+, HSTS; encryption at rest; secrets manager; rate limits on every abuse-prone endpoint; ≥ 128-bit link tokens |
| Accessibility | WCAG 2.2 AA; reduced-motion equivalents for all motion |

## 6. User Journeys

Detail: `docs/product/USER_JOURNEYS.md`. Every journey includes its failure and edge paths.

| ID | Journey | Release |
|---|---|---|
| UJ-01 | Discover and buy a template | R1 |
| UJ-02 | Customize, preview, publish (manual, AI chat, document upload) | R1 (AI chat R2) |
| UJ-03 | Guest import (CSV/XLSX R1; PDF/image AI R1 behind a flag per input type, switched on only after its evaluation thresholds pass), review, correct, approve | R1 |
| UJ-04 | Generate, share, revoke and regenerate personal links; bulk share with safeguards | R1 |
| UJ-05 | Guest opens the link in a WhatsApp in-app browser, then RSVP, blessing, gift | R1 (gift R2) |
| UJ-06 | Guest uploads media, host moderates, gallery | R2 |
| UJ-07 | Host buys a media download | R3 |
| UJ-08 | Influencer signup, approval, links/codes, attributed sale, commission lifecycle, payout | R3 |
| UJ-09 | Admin template publish workflow (validate, QA, approve, canary, publish) | R1 |
| UJ-10 | Admin pricing / coupon change (versioned, audited) | R1 |
| UJ-11 | Feature flag rollout and rollback | R1 |
| UJ-12 | Account deletion and data export (host, guest, support) | R1 |
| UJ-13 | Support resolves an issue (refund, link problem) | R2 |
| UJ-14 | Day-of check-in (exists in Katha) | R1 (kept) |

## 7. System Architecture

Detail: `docs/architecture/` (Agent 02). Decisions: ADR-001, ADR-004, ADR-005.

### 7.1 Deployables

```
                        Cloudflare (DNS, CDN, WAF, Turnstile, bot management)
      +----------------+-----------------+--------------------+---------------------+
      |                |                 |                    |                     |
 www.<domain>   invite.<domain>    admin.<domain>      partners.<domain>      media CDN (signed URLs)
 apps/web       apps/web, guest    apps/admin (Next.js, same build,                 |
 (Next.js)      hostname, no       two hostnames)                                    |
                cookies (ADR-002 A1)                                                 |
           |                    |                                          |
           +---------- HTTPS (typed client from packages/contracts) -------+
                                |
                        apps/api (Hono, /v1, OpenAPI)  <-- payment/WhatsApp/email webhooks
                    [auth | policy engine | modules in packages/core]
                     |            |             |                 |
               PostgreSQL     Redis/Valkey   Object storage    Outbox -> Queue (BullMQ)
              (primary +     (sessions,      (quarantine,                 |
               PITR; RLS)     rate limits,    originals,           apps/worker
                              flag cache)     derivatives)   [imports, AI, media, notifications,
                                                              webhooks, ledger, reconciliation,
                                                              rollups, retention/deletion]
                                                                  |
                                     External: Razorpay (Checkout, Route, Payouts), WhatsApp Business
                                     Platform, SMS (DLT), email (Resend/SES), AI provider (Claude),
                                     video service, Search Console
```

### 7.2 Architectural principles

1. **Modular monolith** (ADR-004): 28 domain modules in `packages/core`, each with a public `index.ts`, contracts, events, policy, repository, tests and README. Boundaries are enforced in CI.
2. **One API owns business logic** (ADR-001). Frontends never touch the database. Every money calculation happens server-side.
3. **Contracts first.** zod schemas generate OpenAPI and the typed client. Changes within a version are additive only.
4. **Asynchronous by default for heavy work:** transactional outbox, then queue, then idempotent consumers. No silent background failure: every job has retries with backoff, a dead-letter queue and alerts.
5. **Guest path is cache-first** (ADR-002): an edge-cached shell keyed by invitation version, plus a tiny per-guest JSON. It degrades to a generic greeting.
6. **Tenant-safe from day one** (ADR-005): `tenant_id` on scoped tables, policy layer plus RLS defence in depth.
7. **Configuration is versioned:** feature flags (ADR-012) separate from business configuration (prices, commissions, shares).

### 7.3 Key flows

| Flow | Path |
|---|---|
| Guest opens invitation | Guest domain → shell cached server-side per `invitation_version` (R1; edge resolver in R2), guest-agnostic and pre-warmed on publish → `GET /v1/guest-view/{token}` (rate-limited, cache-private; names, ceremonies, RSVP state) → render. The open event is recorded asynchronously and bot-filtered (fixes S-18). |
| Template purchase | Quote (server prices, promotions, attribution) → order (idempotency key) → Razorpay order → checkout → webhook (verified, deduped) → order PAID in one transaction with ledger journal + entitlement grant + outbox events |
| Gift (G1) | The host registers their own UPI VPA. The guest page builds a UPI intent / QR (amount, note), and money moves guest bank → host bank directly; **the platform never holds it**. The platform stores a *declared* gift and blessing (display choices respected), flagged unverified until the host marks it received. The gifting feature itself is an entitlement the host buys (ADR-007). G2 split settlement is a later adapter, blocked on OD-04. |
| Guest import | Upload → `import_batch` → worker (deterministic parse, AI for messy inputs) → `import_rows` with issues and confidence → host review UI → commit in one transaction with dedupe |
| Media upload | Presigned PUT to quarantine → worker scan / re-encode / derivatives → moderation → signed delivery |
| Influencer payout | Commission PENDING → (hold window) APPROVED → PAYABLE → payout request → maker-checker approval → provider payout → webhook → PAID + ledger |

### 7.4 Failure isolation

| Dependency down | Behaviour |
|---|---|
| Payment gateway | Checkout shows "try again". The invitation, RSVP and gallery keep working. |
| AI provider | Deterministic import still works. The AI assistant shows "unavailable". |
| WhatsApp API | Falls back to assisted `wa.me` share. |
| Queue | API accepts writes into the outbox. Processing resumes later, and no data is lost. |
| Database | Guest shells keep serving from the CDN with the generic greeting. Writes fail with a clear message. |

## 8. Database Architecture

Detail: `docs/database/` (Agent 06). Decisions: ADR-005, ADR-008.

- **Engine.** PostgreSQL 17+ with Prisma ORM 7. Migrations go through `prisma migrate` only and are checked in. They use expand/contract (additive first, backfill, switch, then remove) and are never destructive without a tested restore. The stale legacy migration is archived (C-11).
- **Identifiers.** UUIDv7 primary keys. Public identifiers are separate where exposed (slugs, tokens).
- **Types.** Enums for state machines only; taxonomies (event types, template categories, traditions) are reference tables, so new occasions need no migration. `jsonb` only for genuinely flexible attributes (template design overrides, provider payload snapshots), never for relations or money. Money is `bigint` paise plus a currency column; rates are integer basis points.
- **Integrity.**
  - Foreign keys everywhere (fixes the missing `guestId` keys).
  - `ON DELETE RESTRICT` for anything financial.
  - Soft delete (`deleted_at`) for user-facing entities.
  - Unique constraints for dedupe: `(event_id, phone_e164)` on guests, every provider ID, webhook event IDs.
  - Idempotency keys.
- **Ledger.** Append-only double-entry (`ledger_journals`, `ledger_entries`). UPDATE and DELETE are revoked by trigger. Balances are derived.
- **Versioned configuration tables:** `product_prices`, `promotions`, `revenue_share_rules`, `commission_agreements`, `flag_versions`. Transactions reference the version row they used.
- **Entity groups:**

| Group | Entities |
|---|---|
| Identity | tenants, workspaces, memberships, users, roles, sessions |
| Catalogue | templates, template_versions, categories, assets, licences |
| Events | events, ceremonies, invitations, invitation_versions |
| Guests | guests, guest_groups, guest_ceremony_access, guest_links, link_events, rsvps, blessings |
| Messaging | share_batches, share_messages, suppression_list |
| Commerce | products, product_prices, orders, order_items, payments, payment_attempts, webhook_events, refunds, promotions, coupons, redemptions |
| Money | ledger accounts/journals/entries, gifts, linked_accounts |
| Media | media_items, media_derivatives, media_moderation, likes, comments, media_download_purchases, entitlements |
| Partners | influencers, referral_links, attributions, commission_agreements, commissions, commission_adjustments, payout_requests, payouts, payout_items |
| Platform | analytics_events (partitioned), rollups, notifications, audit_log, feature_flags, flag_versions, outbox, import_batches, import_rows, seo_pages, redirects |

- **Tenant context** is set transaction-locally (`SET LOCAL`) inside the repository helper, so pooled connections never carry one tenant's setting into another request.
- **Performance.** An index for every list query (tenant first). `pg_stat_statements` and slow-query alerts. PgBouncer or provider pooling. Read replicas only when measured. Partitioning (monthly) for `analytics_events`, `link_events` and `audit_log`.
- **Retention.** A job enforces ADR-009 (guest PII minimised after the retention window; analytics raw events 13 months; financial records kept for the statutory period, OD and CA review).

## 9. API Architecture

Detail: `docs/api/` (Agent 05).

- **Shape.** REST over HTTPS, `/v1/...`, OpenAPI 3.1 generated from zod (`packages/contracts`). The typed client is used by both frontends.
- **Conventions:**
  - Error body `{ error: { code, message, details?, requestId } }` with stable codes.
  - `X-Request-Id` propagated end to end.
  - Cursor pagination on every list.
  - `Idempotency-Key` header required on every mutating money endpoint and on bulk operations.
  - Optimistic concurrency (`If-Match` / version) on editable resources such as invitation drafts.
- **Authentication.** Session cookie per realm (ADR-014), guest capability token for guest endpoints, HMAC for inbound webhooks, signed service tokens between internal deployables.
- **Authorization.** Every handler calls the module policy (`can(actor, action, resource)`). Cross-tenant and IDOR tests are mandatory.
- **Rate limits** in Redis, keyed by trusted client IP (from the proxy hop only, fixes S-5), account, token and route class.
- **Webhooks (inbound).** Raw-body HMAC verification, `webhook_events` inbox with a unique provider event ID, processing in the worker, acknowledgement in under 2 seconds.
- **Versioning.** Breaking changes go to `/v2` with a deprecation window. Contract tests run in CI.

## 10. Frontend Architecture

Detail: `docs/frontend/` (Agents 03 and 04). Decisions: ADR-003, ADR-015.

- **apps/web (Next.js 16, React 19, Tailwind 4).**

| Surface | Routes | Rendering |
|---|---|---|
| Marketing | `/`, categories, occasions, pricing, FAQ, legal | Static / ISR |
| Marketplace | `/templates`, `/templates/[slug]` | ISR; prices fetched fresh |
| Host dashboard | `/dashboard/**` | Dynamic |
| Studio | `/studio/[eventId]` | Dynamic; draft state; autosave with optimistic concurrency; version history and restore |
| Guest runtime | **Dedicated guest domain** `invite.<domain>/i/{token}` (ADR-002 Amendment 1) | Version-keyed, guest-agnostic shell (no ceremony details), then client fetch of guest JSON; no cookies; no auth bundle (fixes F-4) |
| Event gallery | `invite.<domain>/i/{token}/gallery` | Signed media URLs |

Browsers call `/api/v1` on their own site, which proxies to `apps/api` with a 60-second signed service token. The realm comes from the hostname (ADR-001 Amendment 1).

- **apps/admin (Next.js 16).** Route groups `/admin/**` (staff realm, MFA) and `/partner/**` (influencer realm), served on two hostnames. Data tables are virtualised. Real-time KPI tiles use Server-Sent Events from the API where needed.
- **Shared packages.** `packages/ui` (design tokens and accessible primitives, migrated from Katha's editorial language, with AA contrast fixes F-6). `packages/template-runtime` (the single renderer for studio, guest runtime, admin preview and OG images, fixing the drift in F-8).
- **State.** Server state through TanStack Query against the typed client. Editor state in a local store with undo and redo. No business rules on the client beyond input validation that mirrors the server.
- **i18n.** Locale routing (`en`, `hi` at launch, OD-10). Messages in catalogues. Indic font fallback stacks. Invitation language is independent of UI language.
- **Accessibility.** WCAG 2.2 AA, focus management, reduced-motion equivalents, minimum 12 px text on mobile (fixes the 7-8 px labels).

## 11. Backend Architecture

Detail: `docs/backend/` (Agent 05). Decisions: ADR-004.

| # | Module | Owner | Owns data | Publishes events (examples) |
|---|---|---|---|---|
| 1 | auth | 05 | sessions, credentials | `user.signed_in` |
| 2 | users | 05 | users, profiles | `user.deleted` |
| 3 | tenants | 05 | tenants, workspaces, memberships | `membership.changed` |
| 4 | templates (marketplace) | 05 | templates, versions, categories, assets, licences | `template.published` |
| 5 | rendering (template-runtime) | 04 | none (package) | n/a |
| 6 | events | 05 | events, ceremonies | `event.published` |
| 7 | customization | 05 | invitation drafts, invitation_versions | `invitation.version_published` |
| 8 | guests | 05 | guests, groups, ceremony access, suppression | `guest.imported` |
| 9 | invitations (links) | 05 | guest_links, link_events | `link.opened`, `link.revoked` |
| 10 | rsvp | 05 | rsvps, blessings | `rsvp.submitted`, `blessing.submitted` |
| 11 | ai | 07 | import_batches, import_rows, ai_usage | `import.ready_for_review` |
| 12 | payments | 08 | payments, attempts, webhook_events, refunds | `payment.captured` |
| 13 | gifts | 08 | gifts (G1 declared, G2-ready), host UPI payee settings, gift_fee_rules | `gift.declared`, `gift.confirmed` |
| 14 | media | 05 | media_items, derivatives, moderation | `media.ready` |
| 15 | social | 05 | likes, comments | `media.liked` |
| 16 | media-sales | 08 | media_download_purchases, entitlements | `media_purchase.paid` |
| 17 | influencers | 05 | influencers, KYC status | `influencer.approved` |
| 18 | affiliates | 08 | referral_links, attributions, clicks | `attribution.recorded` |
| 19 | commissions | 08 | agreements, commissions, adjustments | `commission.payable` |
| 20 | payouts | 08 | payout_requests, payouts, items | `payout.paid` |
| 21 | promotions | 08 | promotions, coupons, redemptions | `coupon.redeemed` |
| 22 | notifications | 05 | notifications, share_batches, share_messages, templates | `message.delivered` |
| 23 | analytics | 09 | analytics_events, rollups | n/a |
| 24 | seo | 09 | seo_pages, redirects, sitemap state | `seo.page_updated` |
| 25 | admin | 05 | admin views (read models) | n/a |
| 26 | support | 05 | tickets / helpdesk link (OD-16) | `ticket.created` |
| 27 | audit | 05 | audit_log (append-only) | n/a |
| 28 | features | 05 | feature_flags, flag_versions | `flag.changed` |
| + | orders, ledger | 08 | orders, order_items, tax_rules_gst, ledger | `order.paid`, `journal.posted` |
| + | entitlements | 05 | entitlements (foundation layer; orders write into it, so product modules never depend on money modules) | `entitlement.granted` |
| + | privacy | 10 (+05) | notices, consents, rights_requests, processors | `consent.withdrawn`, `erasure.requested` |
| + | trust-safety | 05 (+10 review) | content_reports, takedowns, preservation_vault, moderation SLA timers | `content.reported`, `content.taken_down` |

The full table-ownership index and per-module specs are in `docs/backend/MODULE_SPECS.md`.

**Worker queues.** Each queue has bounded concurrency, retries with exponential backoff and jitter, a dead-letter queue and alerts:

`imports`, `ai`, `media`, `notifications`, `webhooks`, `ledger`, `reconciliation`, `payouts`, `analytics`, `retention`, `seo`.

## 12. AI Architecture

Detail: `docs/ai/` (Agent 07). Decision: ADR-011.

- **Gateway.** Provider adapters (default Claude, model IDs in config), structured zod outputs with per-field confidence, golden-set evaluations, and quotas and cost metering per tenant.
- **Deterministic first.** CSV and XLSX are parsed without AI, and phone numbers are normalised with libphonenumber (E.164, default region IN). AI handles PDFs, images, free text, column-mapping suggestions and conversational form filling.
- **Human-in-the-loop.** Everything lands in staging (`import_rows`). The host reviews, merges duplicates and approves, and only then does the guest module commit.
- **Safety.**
  - Documents are treated as untrusted data, and the model has no write tools.
  - PII is minimised, with a notice before upload, and the provider is registered as a processor.
  - **The AI module cannot import money modules** (enforced by lint).
  - AI never initiates or modifies payments.

## 13. Security Architecture

Detail: `docs/security/` (Agent 10). Decisions: ADR-002, ADR-005, ADR-010, ADR-014.

- **Threat model** (STRIDE per surface), with the guest token, gift flow, admin realm, uploads and the AI import path ranked highest.
- **Controls:**
  - Policy-based authorization plus RLS.
  - MFA for staff and for payout-enabled partners.
  - Step-up re-authentication for sensitive actions.
  - Nonce-based CSP without `unsafe-inline`, plus HSTS (fixes S-19).
  - Guest invitations served from a dedicated origin, so XSS on a guest page cannot reach host sessions (S-3).
  - URL fields restricted to `https:` (S-3).
  - CSV export neutralises formulas (C-8).
  - Upload pipeline as in ADR-010.
  - Secrets in a manager, with startup config validation that fails closed (S-2, S-9).
  - Redis rate limiting with the trusted IP.
  - Login throttling and an async KDF (S-4).
  - Breached-password check and bot protection.
  - Audit log for every privileged, financial, permission and publish action.
- **Incident reporting.** CERT-In report within 6 hours and the DPDP Board report within 72 hours (`docs/security/INCIDENT_RESPONSE.md`). The gallery launch is gated on a staffed 24×7 moderation on-call.
- **Existing defects** are tracked in `docs/discovery/T-004-backend-data-security-audit.md` (S-1..S-20). The hotfix bundle needs owner approval (B-02).
- **Detail:** `docs/security/THREAT_MODEL.md`, `SECURITY_CONTROLS.md` (SC-xx mapped to ASVS L2), `DATA_GOVERNANCE.md`, `INCIDENT_RESPONSE.md`, `LEGAL_REVIEW_QUESTIONS.md` (36 questions for counsel and the CA).
- **Release gate.** Agent 10 signs off on auth, links, payments, uploads and guest data before production. Vulnerability scanning (SCA, SAST, container scan) and secret scanning run in CI. A third-party penetration test happens before the R1 public launch.

## 14. Payment Architecture

Detail: `docs/payments/` (Agent 08). Decisions: ADR-007 (provider and settlement), ADR-008 (ledger and versioned financial rules).

- **Provider.** Razorpay (existing integration) behind a `PaymentProvider` interface (ADR-007):
  - Orders + Checkout for template purchases, entitlements and media downloads. The platform is the **principal seller** of its own digital goods and issues the GST invoices.
  - **Gifts never pass through the platform.** G1 is direct UPI from guest to host plus a flat gifting-feature fee. G2 percentage commission via licensed split settlement (Route or equivalent) needs written provider approval and counsel sign-off, because the RBI PA Directions (Sep 2025) and Route's post-2026 eligibility rules (linked account must supply goods or services; ₹40 lakh turnover) likely exclude shagun.
  - RazorpayX Payouts for influencer commissions and media royalties. These are the platform's own payables: PAN and penny-drop checks, TDS under IT Act 2025 s.393. There is no withdrawable wallet.
  - All of this is subject to fintech counsel and CA review (`docs/discovery/T-007-india-compliance-research.md`).
- **Pricing integrity.** Strike-through prices are shown only against the **lowest price in the preceding 30 days**, kept from price-version history (Consumer Protection E-Commerce Amendment Rules 2026, from 1 Jan 2027). No false urgency, no fake "trending" or "only N left", GST-inclusive totals, no pre-ticked add-ons, and an annual dark-pattern self-audit.
- **Server truth only.**
  - Prices, discounts, attribution and fees are computed on the server from versioned rules and snapshotted on the order.
  - Payment success comes only from verified webhooks or server-side fetch with amount and currency cross-checks.
  - The client's "success" is a display hint.
- **Idempotency** on every step: idempotency keys, unique provider IDs, a `webhook_events` inbox, and single-transaction state transitions with ledger journals.
- **Ledger.** Double-entry and append-only. Refunds and chargebacks are reversing journals plus commission adjustments (clawbacks). Daily reconciliation against provider payments, settlements, transfers and payouts, with mismatches routed to a finance queue.
- **Promotions engine.** Stacking order and rounding are in BR-01..BR-20 (owner to confirm). Usage and per-user limits are enforced atomically via reserve, consume and release. Precedence rules sit between coupon, referral and influencer codes.
- **Commissions.**
  - Versioned agreements per influencer, template or campaign (campaign > template > default).
  - The base is net of discount and tax (PROPOSED).
  - Hold window, then PENDING → APPROVED → PAYABLE → PAID, or REVERSED.
  - Gifts never generate influencer commission.
- **Payouts.** Maker-checker approval. A payee can't hold more than one active request. Each commission joins at most one non-failed payout. TDS is handled per CA guidance.
- **Production safety.** Demo/sandbox mode cannot be enabled in production builds (fixes S-2). Gifts stay disabled for real money until Route and the ledger are live (S-1).

## 15. Analytics Architecture

Detail: `docs/analytics/` (Agent 09). Decision: ADR-012.

- **Pipeline.** First-party events: `analytics-client` → `/v1/collect` → queue → partitioned `analytics_events` → rollups → admin dashboards. Money and conversion events come from server-side domain events, not the browser.
- **Catalogue-governed.** Each event declares name, version, properties, PII class, consent category and owner. Unknown events are rejected.
- **Privacy:**
  - Consent banner (necessary, analytics, marketing).
  - Pseudonymous IDs.
  - IP reduced to coarse geo at ingestion.
  - Guests tracked only for host-facing features.
  - No fingerprinting.
  - Raw events retained 13 months.
- **Reports:** funnels (homepage → purchase; send → open → RSVP), cohorts, retention, LTV, revenue, attribution (frozen per order), template performance, device and geo, search, and influencer performance.

## 16. SEO/GEO Architecture

Detail: `docs/analytics/SEO_GEO.md` (Agent 09).

- **Admin-managed metadata** per page and template: title, description, canonical, robots, OG, structured data. Changes are versioned and audited.
- **Programmatic landing pages:** categories, occasions, traditions, and city pages only where there is genuine local relevance. Internal-linking graph, redirects manager, broken-link monitor, sitemap index generated from the database (fixes F-9).
- **Structured data:** Organization, Product/Offer on templates, ItemList on galleries, BreadcrumbList, FAQPage (de-duplicated), HowTo.
- **Guest pages.** `noindex` via header and meta; `/i/` stays crawlable for previews (fixes F-2).
- **GEO:**
  - Clear entity and FAQ content and an `llms.txt`.
  - AI-search visibility shown only where measurable: AI-assistant referrals by referrer or UTM, and manual citation checks labelled as such.
- **Integrations:** Google Search Console and Bing Webmaster APIs, CrUX / RUM Core Web Vitals. **Never fabricate rankings or citations.**

## 17. Performance Architecture

Decision: ADR-015. Budgets: NFR-PF and NFR-FT.

- **Guest path.** Edge-cached shell, ≤ 150 KB JS, no auth bundle, async open tracking, no heavy blend or blur effects in WebViews (fixes F-5), media lazy after tap.
- **Marketing / marketplace.** ISR, image CDN with AVIF/WebP and responsive `srcset`, font subsetting (Devanagari subsets), and code-split 3D loaded on viewport entry.
- **3D.** Tier selection; `frameloop="demand"`; delta-time animation; no per-frame allocation; worker decoding; KTX2/Draco; pause when hidden; context-loss fallback.
- **Backend.**
  - Connection pooling, request timeouts, per-dependency circuit breakers.
  - Redis caching of read models (published invitations, catalogue, flags).
  - Bulk operations in workers.
  - Pagination everywhere (fixes the 500-guest cap and unpaginated lists).
- **Measurement.** RUM (web-vitals plus a frame-time sampler), synthetic Lighthouse CI budgets per route, and a device lab for real frame rates. No capacity claim without a load-test report.

## 18. Infrastructure Architecture

Detail: `docs/devops/` (Agent 12). Decision: ADR-013 (OWNER DECISION OD-20 on provider and budget).

- **Portable baseline.** Container images for web, admin, api and worker; PostgreSQL; Redis-compatible store; S3-compatible storage; CDN/WAF in front. The same images run on any of the options below.
- **Primary region:** India (Mumbai). Payment-related data stays in India.
- **Options (recommendation in ADR-013):**
  - **A. Lean managed (recommended for R1):** Vercel or Cloudflare for the Next.js apps; Fly.io / Render / AWS App Runner for api and worker; Supabase or Neon Postgres in Mumbai; Upstash or managed Redis; Cloudflare R2 + Stream.
  - **B. AWS enterprise:** ECS Fargate, RDS Multi-AZ, ElastiCache, S3 + CloudFront. Adopted when traffic or compliance demands.
- **Infrastructure as code:** Terraform/OpenTofu. Environments `dev`, `test`, `staging`, `prod`, each with separate database, storage, secrets, domains and provider sandbox keys.
- **Observability.** OpenTelemetry traces, metrics and logs, with request and correlation IDs. Dashboards per surface and per queue. Alerts on SLO burn, queue age, DLQ depth, webhook failures, reconciliation mismatches and payment failure rate.
- **Scaling.** Horizontal autoscaling on CPU, latency or queue depth. The guest path absorbs bursts at the CDN.

## 19. Testing Strategy

Detail: `docs/testing/` (Agent 11).

| Layer | Tooling | Gate |
|---|---|---|
| Unit | Vitest | Every module. Money and rules code ≥ 95% branch coverage; everything else ≥ 70% lines. |
| Integration | Vitest against real Postgres and Redis: Testcontainers in CI only; native or branch databases locally (no Docker on the dev machine) | Every repository, policy and outbox flow |
| Contract | OpenAPI schema tests; consumer tests on the typed client | Every API change |
| Authorization | Generated allow/deny matrix per role and resource; cross-tenant and IDOR tests | Release gate |
| E2E | Playwright (desktop, mobile emulation, WebKit) | Core journeys UJ-01..05, 09..12 |
| Payments | Razorpay test mode; webhook replay, duplicate, out-of-order and amount-mismatch tests; reconciliation fixtures | Release gate |
| Template QA | Render matrix: devices, languages, long/short/missing names, Indic scripts, slow network, low-end tier, 3D fallback | Publishing gate |
| Real device | Low-end Android + iPhone inside WhatsApp and Instagram WebViews; link-preview cards | R1 exit |
| Accessibility | axe in CI + manual screen-reader passes | WCAG 2.2 AA |
| Performance | Lighthouse CI budgets; RUM; k6 load profiles LT-01..06 | Before capacity claims |
| Security | SAST, SCA, secret scan, DAST on staging, penetration test | Before launch |
| Recovery | Restore drill, queue and DB failover drills | Quarterly |

**Definition of Done (module):**

1. Implementation exists.
2. Its APIs are integrated.
3. Unit, integration and contract tests pass.
4. Authorization verified (allow and deny tests).
5. Failure cases handled and tested.
6. Monitoring and alerts defined.
7. Docs and changelog updated.
8. Integration review approved by 00.
9. Security sign-off where applicable.

**A UI alone is never "done".**

## 20. Deployment Strategy

Detail: `docs/deployment/` (Agent 12).

- **Branching.** Trunk-based with short-lived branches (git must be initialised first: B-01). Parallel agents use git worktrees. Pull requests need review by the owning agent plus the cross-cutting reviewer (02 for contracts, 06 for migrations, 08 for money, 10 for security).
- **CI pipeline:** install → lint → typecheck → boundary check (dependency-cruiser) → unit → integration → build → contract → e2e (staging) → security scans → image publish.
- **CD.** Automatic to staging. Production by approved release with migrations run as a separate step (expand/contract), canary or percentage rollout behind feature flags, automatic rollback on SLO breach, and documented manual rollback.
- **Each deployable releases independently:** web, admin, api, worker. The API stays backward compatible with the previous web and admin release.

## 21. Development Standards

Detail: `docs/architecture/DEVELOPMENT_STANDARDS.md` (Agent 02).

- **Language and tooling.** TypeScript `strict`, ESLint and Prettier, conventional commits, and an ADR for any hard-to-reverse choice.
- **Module shape** as in ADR-004. No cross-module table access. No shared mutable globals.
- **Errors.** Typed `Result`/error codes. Never swallow errors, and never `void` a promise in request handlers (fixes the RSVP email loss).
- **Logging.** Structured JSON with request ID. No PII or secrets in logs. Tokens are never logged.
- **Money.** Integer paise, basis points, a single `money` helper. No floats.
- **Time.** UTC storage; event timezone stored; display-time conversion only.
- **Config.** zod-validated env at startup, failing closed.
- **Every agent hand-off reports:** files changed, tests run with results, known limitations, open issues.

## 22. Feature Management Strategy

Decision: ADR-012.

- **Flags** (release, ops kill switch, experiment, permission/entitlement) live in `modules/features`. They are versioned, targeted by tenant, segment, user, percentage or environment, and audit-logged. Rollback means publishing the previous version.
- **Entitlements** (what a customer bought) are data in the foundation-layer `entitlements` module, written by orders. They are not flags.
- **Business configuration** (prices, commissions, revenue shares, coupon rules) is versioned in its own tables. Transactions pin the version, so configuration changes never alter existing events or financial records.
- **Kill switches:** payments, gifts, WhatsApp API, AI, uploads, 3D tier.

## 23. Data Governance

Detail: `docs/security/DATA_GOVERNANCE.md` (Agent 10). Decision: ADR-009.

| Class | Examples | Rule |
|---|---|---|
| Restricted | Payment provider IDs, bank/KYC references (tokenised at the provider), secrets | Never stored raw where the provider can hold them; access logged |
| Confidential PII | Guest names and phones, host contact details, uploads of people | Purpose-limited; retention-bound; export and deletion supported |
| Internal | Analytics (pseudonymous), audit logs | Retention-bound |
| Public | Published template metadata, marketing content | n/a |

- **India DPDP Act 2023 and DPDP Rules 2025** (G.S.R. 846(E), 13 Nov 2025). Consent-manager rules apply from about 13 Nov 2026 and the core obligations from about 13 May 2027 (a compressed timeline was consulted on but not notified). **We build to it from R1** (ADR-009):
  - **Role.** The platform is the Data Fiduciary for host and influencer data and, most likely, for guest data supplied by hosts (⚖ counsel).
  - **Notice and consent.** Standalone itemised notices, versioned consent per purpose, withdrawal as easy as consent, consent-manager hook.
  - **Guest data.** Host attestation at import, purpose limitation to the event, a "remove me" action on every invitation, and no platform marketing to guests without opt-in.
  - **Children.** For birthday, baby and naming events: no profiling or ads, private gallery defaults, host-parent attestation, no minor accounts.
  - **Rights requests** handled within 90 days.
  - **Breach.** The Board is notified without delay, with a detailed report within 72 hours.
  - **Logs** kept at least 1 year.
- **Intermediary obligations for gallery UGC** (IT Rules 2021 + 2026 amendment):
  - report button on every item;
  - takedown SLA timers (3 h for orders, 2 h for specified content, 36 h for urgent complaints, 7 days for grievances);
  - CSAM hash-matching and a nudity classifier;
  - a 180-day preservation vault;
  - a grievance officer;
  - labelling plus C2PA metadata on any AI-generated or AI-altered media.
- **Retention (PROPOSED, OD-12):**
  - Guest PII: 180 days after the event, then minimised or deleted.
  - Media: per the host's paid retention.
  - Raw analytics: 13 months.
  - Financial records: statutory period (CA to confirm).
  - Audit log: 8 years for financial and permission actions (CA to confirm), 1 year otherwise.
  - Rights requests: internal target 30 days; legal ceiling 90 days.
- **Deletion.** Account deletion runs as a workflow: export, grace period, deletion across modules via events, and backups age out under the backup retention policy.

## 24. Recovery and Backup Strategy

Detail: `docs/operations/` (Agent 12).

- **Database.** Continuous WAL archiving / point-in-time recovery (RPO ≤ 1 min for financial data). Daily snapshots retained 35 days. A weekly encrypted logical backup to a separate account and region.
- **Object storage.** Versioning on `originals`, plus lifecycle rules and cross-region replication for paid media.
- **Configuration.** Infrastructure as code in git. Secrets backed up by the manager.
- **Drills.** Quarterly timed restore into staging with data verification (row counts, ledger balance checks). Failover drills for database, cache and queue. Results are recorded in `docs/operations/DRILL_LOG.md`.
- **DR scenarios with runbooks:**
  - database corruption;
  - region outage;
  - provider outage (payments, WhatsApp, AI, video);
  - leaked token key (rotation via key ID);
  - mass link abuse;
  - bad migration;
  - bad template publish (rollback version).
- **Graceful degradation** as in section 7.4. **No "never crashes" claims.** Availability, RPO and RTO targets are in section 5.

## 25. Development Roadmap

### 25.1 Phase plan (mapped to the master prompt's 11 phases)

| Phase | Content | Exit criteria |
|---|---|---|
| 1 Discovery | **Done.** Audits T-004..T-006, research T-007, product T-003 | Reports logged |
| 2 Architecture | **Proposed** (this document + ADR-001..016 + domain docs) | All domain docs written |
| 3 Review & freeze | Domain reviews; owner decisions OD-01..20; hotfix decision B-02 | Baseline v1.0 published; change control on |
| 4 Design | Design system v1 (tokens, primitives, motion), wireframes for UJ-01..05/09..12, template section library spec, 3D hero concept and tier fallbacks | Design review approved; prototype tested on low-end Android in WhatsApp |
| 5 Foundation | **First ticket: Prisma 7 + RLS spike** (ADR-005 A1). Then git + monorepo; Katha moved to `apps/web`; existing QA scripts converted to assertion and visual-regression tests; Next 16/React 19 upgrade; Postgres + migrations; api/worker skeletons; kernel (IDs, errors, money, idempotency, outbox, policy, flags); Better Auth; CI/CD; environments; observability; backup + restore drill | "Hello module" through CI to staging; empty-DB restore drill passes |
| 6 Parallel modules | R1 modules by owner, in worktrees (see 25.2) | Module DoD each |
| 7 Integration | Core loop end to end | Integration reviews logged |
| 8 Testing | Full suites + real-device WebView tests | All R1 gates green |
| 9 Perf & security validation | Load LT-01..06; penetration test; DR drill | Reports published |
| 10 Production | Controlled release, canary, runbooks | Go-live checklist signed |
| 11 Evolution | R2 → R4 | Per-release exit criteria |

### 25.2 R1 work packages (parallelisable after the Phase 5 exit)

| Package | Owner | Depends on |
|---|---|---|
| WP-1 Catalogue + template runtime (pilot 10 templates incl. the 8 Katha designs) | 04 + 05 | Template schema v0 |
| WP-2 Events, customization, versions, publish | 05 + 04 | WP-1 contract |
| WP-3 Guests, CSV/XLSX import, links, resolver, link previews, RSVP | 05 (+10) | Guest/link contracts |
| WP-4 Sharing (assisted WhatsApp, SMS link, email), suppression | 05 | WP-3 contract |
| WP-5 Orders, pricing, promotions, Razorpay checkout, ledger, GST invoice | 08 | Product/price contract |
| WP-6 Admin portal essentials (users, templates workflow, pricing, coupons, orders, flags, audit) | 04 + 05 | WP-1, WP-5 contracts |
| WP-7 Homepage + marketplace UI (2D first, 3D hero behind flag) | 03 + 04 | Design system v1 |
| WP-8 Analytics pipeline + core funnels; consent banner | 09 | Event catalogue |
| WP-9 Security baseline + reviews | 10 | Continuous |
| WP-10 Test suites + device lab | 11 | Continuous |

**R1 exit:**

1. A real host buys a template, customises it, imports 50 guests from CSV (invalid and duplicate numbers reported), publishes, and generates 50 pinned links.
2. The host sends via assisted WhatsApp. Per-guest preview cards show in real WhatsApp on Android and iPhone.
3. Guests open inside WhatsApp and Instagram WebViews on a low-end Android and an iPhone and RSVP without login.
4. The host sees opens and RSVPs, revokes and regenerates a link, and sees the friendly page.
5. Burst test: 300 opens in 2 minutes within NFR-LT-01/02.
6. Restore drill passes.
7. Security review passes.

### 25.3 Immediate next steps (proposed)

1. **B-01:** initialise git with `.gitignore`, after moving the unrelated game folders out (owner approval).
2. **B-02:** hotfix bundle on the frozen Katha code: F-1 studio wrong-event bug, S-2 demo default, S-3 `javascript:` URLs, C-8 CSV injection, S-20 `.gitignore`. Turn off real-money gifts until G1 direct-UPI gifting ships (ADR-007) (owner approval).
3. Owner answers OD-01..OD-20, and the ADRs move from Proposed to Accepted.
4. Domain agents complete detail docs T-010..T-019 and their reviews (T-020). Then baseline v1.0.

### 25.4 Owner decisions

The full list with impact and recommended defaults is in `docs/orchestration/BLOCKERS.md`.

| ID | Decision | Recommended default |
|---|---|---|
| OD-01 | What one template purchase covers | One event, unlimited guests, edits until event end + 30 days |
| OD-02 | Template purchase vs per-event plans | Template purchase primary; caps and watermark become entitlements; grandfather existing customers |
| OD-03 | Gallery + downloads in R1 or later | R2 gallery, R3 downloads |
| OD-04 | Accept staged gifting: direct guest-to-host UPI with a flat feature fee first, % commission only after licensed split settlement is approved | Accept. Engage fintech counsel and ask Razorpay compliance about the shagun use case in writing. |
| OD-05 | Who bears gateway fees on gifts | Moot for G1 (UPI direct, no gateway). Decide with G2. |
| OD-06 | Gift refund policy | Finance-only, on documented request |
| OD-07 | Who the "media owner" is | Uploader; only verified accounts are paid |
| OD-08 | Media download pricing model | Tiered flat price per event |
| OD-09 | Which streams pay influencer commission | Template sales (+ future subscriptions), never gifts |
| OD-10 | Markets, currency, languages | India, INR, English + Hindi |
| OD-11 | Brand and domains (incl. short-link domain) | Decide before the first real link is sent |
| OD-12 | Guest data retention and consent wording | 180 days after the event; lawyer review |
| OD-13 | Video invitations | Not in R1-R3; evaluate for R4 |
| OD-14 | WhatsApp API sending (sender business, cost) | R1 assisted only; R2 platform WABA with metered quota |
| OD-15 | Template refund policy | 7 days if no links shared |
| OD-16 | Support tooling | Integrate a helpdesk |
| OD-17 | Were real guest links already sent with Katha? | Assume no; keep legacy redirect anyway |
| OD-18 | B2B / white-label scope and timing | R4; schema tenant-ready now |
| OD-19 | Third-party product-analytics tool acceptable? | First-party only for R1 |
| OD-20 | Hosting provider and monthly budget; managed identity? | Lean managed (option A) in Mumbai, after Agent 12 verifies Mumbai region + PITR for each candidate; Better Auth self-hosted |
| OD-21 | Allow AI crawlers (GPTBot, ClaudeBot and others) on marketing pages? | Allow on marketing pages; disallow on guest and app domains |
| OD-22 | Who carries the production pager from R1 launch (human on-call) | Name at least two people before launch |

---

## Assumptions (to be confirmed)

- **A-1.** Launch market is India: INR, English and Hindi, Razorpay as the gateway (OD-10).
- **A-2.** Katha has no production customers with real money or real sent links yet. Its README states demo mode by default (OD-17).
- **A-3.** The team is AI-assisted with human owner approval at phase gates. No dedicated human operations team exists before R1.
- **A-4.** The unrelated game projects in this folder are not part of this platform.
- **A-5.** "Tenant" means a B2B workspace (planner or agency) in a later release. B2C hosts share the default tenant.

## Change log

| Date | Version | Change | By |
|---|---|---|---|
| 2026-11-08 | 0.9 | First proposed baseline from Phase 1 discovery | 00 |
| 2026-11-09 | 0.96 | Database review resolutions 30-37: dual token format (ADR-002 A2), trust-safety module, taxonomies as reference tables, transaction-local tenant context, `attribution_touches` in OLTP. | 00 |
| 2026-11-08 | 0.95 | Compliance revision: staged gifting (ADR-007), messaging consent (ADR-006), DPDP/IT Rules controls. T-020 review resolutions 1-29 applied (`docs/orchestration/ARCHITECTURE_REVIEW.md`): dedicated guest domain, version-keyed guest-agnostic shells, separate check-in credential, entitlements and privacy modules, split rule tables, HA Redis, separate analytics database, RLS spike first. OD-21, OD-22 added. | 00 |
