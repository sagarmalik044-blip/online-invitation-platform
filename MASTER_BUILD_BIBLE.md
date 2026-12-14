# MASTER BUILD BIBLE

**InvitationHub**: Online Invitation & Event Experience Platform (brand and domains decided by the owner on 2026-11-09, OD-11)

| | |
|---|---|
| Version | **1.0: frozen baseline (2026-11-10)**; 1.0.1 and 1.0.2 text corrections (2026-11-11, C-7 and C-8), no decision changed; 1.0.3 owner decision OD-01 (a, b, c; 2026-11-11); 1.0.4 owner decisions OD-08a and L-24..L-26 (2026-11-11, propagation pending); 1.0.5 owner decisions OD-04a, OD-12a, OD-25, OD-26 and text corrections C-9 (2026-11-11); 1.0.6 owner decision L-27, host-login detection on the guest link (ADR-002 Amendment 6; 2026-11-11); 1.0.7 owner decisions L-28 (photo moderation: scan, no host approval, report button, self-delete) and L-29 (likes only, no comments; 2026-11-11); 1.0.8 owner decision L-30, host notification channels in-app + email + web push at launch (2026-11-12); 1.0.9 owner decision OD-08, one flat photo-download price per event (2026-11-12); 1.0.10 text propagation T-037 wave 1 and T-038 b, c, e with review fixes (C-11; 2026-11-16), no decision changed; 1.0.11 owner decision L-31, marketing-website design rules (faith-neutral brand, no scattering, premium look; 2026-11-16); 1.0.12 owner decision L-32, asset downloads approved for the prototype, colour combination to be replaced, reference match measured and scored (2026-11-17); 1.0.13 owner decision L-33, reference-matched touch scrolling on phones of the 3D tiers, native scrolling on weak phones and in in-app browsers (2026-11-17); 1.0.14 owner decision L-34, the marketing website's colours from the owner's own reference set of saturated colour pairs (2026-11-17); 1.0.15 owner decision L-34a, that combination of pairs across the whole site, with heroes made to suit it (2026-11-17); 1.0.16 owner decision L-34b, the whole-site colour look (the "Colour Fan" theme) approved as final (2026-11-18); 1.0.17 owner decision L-35, the marketing menu as stacked cards over the dimmed page, as on the reference (2026-11-18); 1.0.18 owner decision L-36, the marketing hero one in an inset frame that scrolls away with the page, as on the reference (2026-11-18); 1.0.19 owner decision L-37, the Space key keeps scrolling the marketing site, a deliberate difference from the reference (2026-11-18); 1.0.20 owner decision L-38, templates are complete invitation websites of the type of the owner's reference with original art, a pilot template first (2026-12-05); 1.0.21 owner decision L-39, the templates section marked incomplete and templates in several formats (3D, 2D, video, PDF and more), which supersedes the deferral of video invitations (2026-12-06); 1.0.22 owner decision L-40, complete the Phase 4 work with the needed permissions approved and safe downloads only (2026-12-06); 1.0.23 text corrections from T-037 wave 2 and T-038 a, no decision changed (2026-12-06). Change control is on: any change needs an owner decision or ADR, recorded in `docs/orchestration/OWNER_DECISIONS.md` and the change log. Later versions: 1.0.24 pointer in §8 (ADR-021, 2026-12-08); 1.0.25 technical rulings under OD-27 — the CSRF token of §13 is issued and checked by the BFF (ADR-014 Amendment 4) and the sign-up `consents[]` element is the privacy-consents body, written by the privacy module (ADR-009 Amendment 4), no decision changed (2026-12-10); 1.0.26 ADR-021 Amendment 1 — grants for three of the four Better Auth tables to `app_api` only and the stated no-RLS exception (bot-level ruling under the OD-27 delegation, 2026-12-13), no owner decision changed |
| Date | 2026-11-09 |
| Owner | Agent 00, Master Orchestrator |
| Status | Phases 1-3 complete (discovery, architecture, review and freeze). **Phase 4 Design started on the owner's go-ahead of 2026-11-13.** |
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
| Discovery: India compliance research (T-007, an input) and audits of the out-of-scope Katha app (T-004..T-006, historical record only) | `docs/discovery/` | 00 |
| Scope audit (provenance of inherited requirements) | `PROJECT_SCOPE_AUDIT.md` | 00 |
| Inferred requirements and their owner outcomes (all reviewed, OD-24) | `docs/product/PROPOSED_ADDITIONS.md` | 01 / owner |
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
| Owner decisions register | `docs/orchestration/OWNER_DECISIONS.md` | 00 |
| Research: payment gateways, hosting | `docs/payments/GATEWAY_RESEARCH.md`, `docs/devops/HOSTING_COMPARISON.md` | 08, 12 |

---

## Owner rules (binding, 2026-11-09)

1. **Nothing hard-coded.** Every text, offer, hook, price, commission, toggle, language, feature and provider must be changeable, switchable off or removable from the admin portal or configuration without a code change. Each feature sits behind a flag and a module boundary.
2. **Gateway switchable in one click.** Payment gateways run as a multi-provider combo. The admin portal can switch or start a gateway in one click (with maker-checker) without interrupting the website.
3. **Hosting replaceable.** The hosting provider can be changed later while scaling without changing website behaviour (ADR-013 portability rules).
4. **Approval before finalising.** One-way-door items (link formats, money flows, providers) are finalised only after explicit owner approval (register rule R-4).

Two owner decisions apply throughout and are often read with the rules: **guest-to-customer hooks are admin-managed** (GH-1: preview-card brand line, post-RSVP/shagun call-to-action, footer and gallery branding, guest offer + host reward, each editable, A/B-testable, translatable, switchable off or extendable from the admin portal) and **photos first** (OD-13: the gallery launches with photos only; video stays a documented later option).

## 1. Product Vision

An event experience platform. It is not a template shop. A host picks a premium invitation design, personalises it (by hand, through an AI assistant, or by uploading documents), imports guests, and sends **every guest their own secure invitation link**.

Guests open the invitation inside WhatsApp or another in-app browser. There they see their own name and the ceremonies they are invited to, then RSVP, send a blessing or a shagun gift, and later share photos in the event's private social gallery (photos only at launch, OD-13). After the event, the host can buy downloadable media.

The business runs a second website: the administrator and influencer portal, which controls catalogue, pricing, promotions, commissions, payouts, feature releases, SEO/GEO and analytics.

**Core loop (everything is built around it):**

```
Discover -> Buy template -> Customize -> Import guests -> Personal links -> Share
   -> Guest opens (in-app browser) -> RSVP / Blessing / Gift -> Gallery -> Host tracks & downloads
```

**Starting point.** This is a new build. An unrelated application ("Katha") and an older prototype ("Vivaah 3D") found in the same folder are **out of scope**: they are not predecessors, reference implementations or sources of requirements (ADR-017, `PROJECT_SCOPE_AUDIT.md`).

## 2. Business Model

Detail: `docs/product/BRD.md`.

| Stream | Description | Source | Status |
|---|---|---|---|
| RS-01 Template sales | Host buys a premium template; base/sale price, coupons, referral and influencer discounts | PROMPT | CONFIRMED stream. Scope of one purchase (OD-01, decided 2026-11-11): one event with all its functions (OD-01a), guests unlimited at launch (OD-01b), free edits until the guest link lifetime ends (OD-01c) |
| RS-02 Gift / shagun | **Decided (OD-04, 2026-11-09):** at launch the guest pays the host **directly to the host's UPI ID**. The platform holds no money and takes **no fee or commission on gifts**. The dashboard keeps a shagun ledger (guest-declared, host-confirmed) for gift history and reports. Gift earning methods are added only after scale, with counsel (research: `GATEWAY_RESEARCH.md` §G). | PROMPT + OWNER | DECIDED: no gift revenue at launch |
| RS-03 Paid media downloads | Host buys download access to the event's photos. **Decided (OD-07):** revenue goes to the platform; no host or uploader share. If the host was influencer-referred, the influencer's share is cut (OD-09). | PROMPT + OWNER | DECIDED 2026-11-09 |
| RS-04 Entitlements / subscriptions | Feature restriction by subscription or entitlement (prompt §5.4) | PROMPT | **Not at launch (OD-02 decided).** The entitlement engine keeps subscriptions possible later. |

**Decided (OD-02, OD-04, 2026-11-09):** exactly **two revenue streams at launch: template purchases and photo downloads.** **Influencer share (OD-09, decided):** applies to every platform revenue stream (template sales and photo downloads) only when the host was referred through an influencer link, referral, coupon or promo code; otherwise 100% stays with the platform. Where a gift-related amount is involved, the owner chose that the influencer cut is deducted *in addition* to the platform's cut. Influencer earnings are recorded in the ledger immediately and paid through payout requests in **AUTO or MANUAL mode (admin toggle)**, only after automated verification that produces a proof bundle the admin can cross-check.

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

**Release scoping (R1 scope fixed at the v1.0 freeze; see section 25).**

| Release | Scope |
|---|---|
| R1 (launch) | **Website A:** marketplace and purchase; studio with drafts and versions; multi-ceremony with per-guest sections; 7 languages + sticky switcher; transliteration; CSV/XLSX import (+ AI PDF/image behind flags); personal links on `invite.invitationhub.store` + preview cards; in-app browser layer (WhatsApp, Instagram, Facebook); tap-queue sending + email auto-send; RSVP + reminders; co-hosts; shagun direct to UPI + shagun ledger; photo gallery with upload scan and reports; paid photo downloads; thank-you/memories; post-event promo page; growth hooks. **Website B:** template workflow with automatic QA and licence check; pricing toolkit; coupons; users; orders; gateway combo with one-click switch; influencer program core (instant signup, codes and links, attribution, commissions, just-in-time verification, AUTO/MANUAL payouts, mismatch tab, collaboration campaigns); Risk tab and investigation; hooks and promo manager; settings; flags; audit. **Plus:** SEO/GEO basics (AI-crawler toggle). |
| R2 | Extended affiliate suite (tiers, leaderboards, bonuses); platform WhatsApp API and SMS (DLT) as admin toggles; conversational AI assistant; full SEO/GEO centre; advanced analytics (cohorts, LTV, attribution); helpdesk integration |
| R3 | Gift earning models (only with counsel, ADR-007 G2); subscriptions/plans (if OD-02 changes); guest opt-out list (before DPDP core obligations, ~May 2027) |
| R4 | Premium 3D template tier at scale; B2B/white-label (OD-18); video invitations (OD-13; wanted by L-39, which may bring them earlier: release open, L-39a) |

**Out of scope until decided:** video invitations (OD-13; now wanted by the owner, L-39, release open as L-39a), automated social posting on influencers' behalf, any stored-value wallet, native mobile apps.

## 4. Functional Requirements

Detail: `docs/product/FUNCTIONAL_REQUIREMENTS.md`. 255 requirement rows (including withdrawn, toggled-off and later-option entries) across the 28 modules plus a customer-experience group (FR-EXP) and a risk-and-abuse group (FR-RSK). Each row has a priority or release status, a source tag (PROMPT, OWNER, or INFERRED-*; the owner outcomes are in `docs/product/PROPOSED_ADDITIONS.md`) and acceptance criteria. The ID ranges below were recounted from that file on 2026-11-11.

| Group | IDs | Group | IDs |
|---|---|---|---|
| Authentication | FR-AUTH-01..11 | Payments | FR-PAY-01..14 |
| Users | FR-USER-01..06 | Gifts & blessings | FR-GIFT-01..12 |
| Tenants | FR-TEN-01..03 | Media | FR-MED-01..11 |
| Marketplace | FR-MKT-01..10 | Social experience | FR-SOC-01..07 |
| Rendering | FR-REN-01..12 | Media downloads | FR-DL-01..04 |
| Events | FR-EVT-01..09 (05 withdrawn) | Influencers | FR-INF-01..11 |
| Customization | FR-CUST-01..11 | Attribution | FR-ATR-01..04 |
| Guests | FR-GST-01..13 | Commissions | FR-COM-01..06 |
| Invitations / links | FR-INV-01..15 | Payouts | FR-PO-01..08 |
| RSVP | FR-RSVP-01..06 | Promotions | FR-PRM-01..14 |
| AI processing | FR-AI-01..10 | Notifications | FR-NTF-01..07 |
| Analytics | FR-ANL-01..08 | SEO/GEO | FR-SEO-01..09 |
| Admin | FR-ADM-01..08 | Support | FR-SUP-01..05 |
| Audit | FR-AUD-01..03 | Feature management | FR-FF-01..05 |
| Customer experience | FR-EXP-01..09 | Risk and abuse | FR-RSK-01..05 |

**Inferred requirements (reviewed one by one with the owner, OD-24, 2026-11-10).** These were not in the prompt. The full decision wording is in the Decision column of `docs/product/PROPOSED_ADDITIONS.md`:

| ID | Requirement | Owner outcome |
|---|---|---|
| MR-02 | Per-guest link-preview cards | Approved (S-03), with an admin-managed brand line |
| MR-03 | In-app browser compatibility | Approved (S-04): WhatsApp, Instagram and Facebook in-app browsers, plus Telegram |
| MR-04 | Multi-ceremony events with per-guest ceremony access (data model from R1) | Approved for R1 (S-05): the host ticks per guest which functions they are invited to |
| MR-05 | Link permanence | Approved, modified (S-01): the link stays live until 24 h after the event day ends (admin-configurable, applies live), then becomes an admin-managed page (ADR-018) |
| MR-06 | Guest opt-out / suppression | Rejected for now (S-06); revisit before DPDP core obligations (~13 May 2027) or before any platform-sent messaging |
| MR-10 | Asset/font/music licensing registry | Approved and extended (S-09): licence check before publishing, copyright-free music library, host can change the music, guest mute button |
| MR-11 | TRAI DLT for SMS | Not needed now (R-06): no SMS or phone OTP at launch; phone OTP only after DLT registration (C-3) |
| MR-12 | Children's data | Approved, owner design (R-05): no profiling or ads based on a child's data; parental consent tick |
| MR-13 | GST invoices | Approved (R-06): generated automatically |
| MR-14 | Grievance / takedown process | Approved (R-06): grievance officer named on the site, with an automatic complaint system |
| MR-15 | Host KYC for gift receipt | Not needed (R-06): gifts go directly to the host |
| MR-16 | Abuse reporting on invitations | Approved and expanded (A-05): report button, upload-time photo scan, UPI name check, upload and link restrictions, bot protection (ADR-019) |

## 5. Non-functional Requirements

Detail: `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`. That file is authoritative for every number. Every target is a proposal until load tests and owner review confirm it, and capacity claims are made only after load tests.

| Area | Key targets |
|---|---|
| Availability | Guest invitation resolver + shell 99.95%; RSVP / blessing 99.9%; payments 99.9% (excluding gateway); dashboard, studio and portals 99.5% |
| Latency (p95 / p99) | Guest shell (cache hit) 100 / 250 ms; guest-view API 150 / 400 ms; RSVP 300 / 800 ms; quote/coupon 300 / 800 ms |
| Recovery (RPO / RTO) | All database data (ledger, payments, events, guests) ≤ 1 min / ≤ 1 h (OD-25; NFR-RC-01/02); media ≤ 24 h / ≤ 4 h; quarterly timed restore drill |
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
| UJ-05 | Guest opens the link in a WhatsApp in-app browser, then RSVP, shagun (direct to the host's UPI), blessing | R1 (C-1) |
| UJ-06 | Guest uploads photos, upload-time scan, in the gallery at once (no host approval, L-28); the host sees them locked until the download is bought (L-25) | R1 (C-1) |
| UJ-07 | Host buys photo downloads | R1 (C-1; pricing model OD-08: one flat price per event) |
| UJ-08 | Influencer instant signup, links/codes, attributed sale, commission lifecycle, just-in-time verification, payout | R1 core (extended affiliate suite R2) |
| UJ-09 | Admin template publish workflow (validate, QA, approve, canary, publish) | R1 |
| UJ-10 | Admin pricing / coupon change (versioned, audited) | R1 |
| UJ-11 | Feature flag rollout and rollback | R1 |
| UJ-12 | Account deletion and data export (host, guest, support) | R1 |
| UJ-13 | Support resolves an issue (refund, link problem) | R2 |
| UJ-14 | Withdrawn (day-of check-in came from the out-of-scope app, ADR-017) | none |
| UJ-15 | Event over: thank-you, then the post-event promo page | R1 |
| UJ-16 | Admin fraud investigation (Risk tab) | R1 |
| UJ-17 | Admin gateway switch and failover | R1 |

## 7. System Architecture

Detail: `docs/architecture/` (Agent 02). Decisions: ADR-001, ADR-004, ADR-005.

### 7.1 Deployables

```
                        Cloudflare (DNS, CDN, WAF, Turnstile, bot management)
      +----------------+-----------------+--------------------+---------------------+
      |                |                 |                    |                     |
 invitationhub.store  invite.invitationhub.store  admin.invitationhub.site  partners.invitationhub.site  media.invitationhub.store
 apps/web: website,   apps/web, guest hostname,   apps/admin (Next.js, same build, two hostnames)       (signed URLs)
 marketplace, host    no cookies set (A4, A6)                                                                |
 dashboard, studio                                                                                           |
           |                    |                                          |
           +---------- HTTPS (typed client from packages/contracts) -------+
                                |
                        apps/api (Hono, /v1, OpenAPI)  <-- payment/email webhooks
                    [auth | policy engine | modules in packages/core]
                     |            |             |                 |
               PostgreSQL     Redis/Valkey   Object storage    Outbox -> Queue (BullMQ)
              (primary +     (sessions,      (quarantine,                 |
               PITR; RLS)     rate limits,    originals,           apps/worker
                              flag cache)     derivatives)   [imports, AI, media, notifications,
                                                              webhooks, ledger, reconciliation,
                                                              rollups, retention/deletion]
                                                                  |
                                     External: payment gateways behind PaymentProvider (Cashfree
                                     primary, Razorpay secondary, PayU optional; OD-23), verification
                                     APIs (PAN, bank/UPI name), email (Resend/SES), AI provider (Claude),
                                     Facebook Login, CSAM hash-list provider, Search Console.
                                     Later options: WhatsApp Business Platform, SMS (DLT), video service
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
| Guest opens invitation | Guest domain → shell cached server-side per `invitation_version` (R1; edge resolver in R2), guest-agnostic and pre-warmed on publish → `GET /v1/guest-view/{token}` (rate-limited, cache-private; names, ceremonies, RSVP state) → render. The open event is recorded asynchronously and bot-filtered. |
| Template purchase | Quote (server prices, promotions, attribution) → order (idempotency key) → gateway order on the routed provider (Cashfree primary, Razorpay secondary; OD-23) → checkout → webhook (verified, deduped) → order PAID in one transaction with ledger journal + entitlement grant + outbox events |
| Gift (G1) | The host registers their own UPI VPA. The guest page shows a UPI intent button with the QR code and "Copy UPI ID" as the fallback (amount, note; OD-04a: the intent is expected to fail in most apps under NPCI OC-76A, and its failures are tracked in the admin panel), and money moves guest bank → host bank directly; **the platform never holds it**. The platform stores a *declared* gift and blessing (display choices respected), flagged unverified until the host marks it received. There is no gift fee, no gifting-feature entitlement and no gift ledger journal at launch (OD-04, BR-41). G2 (any gift earning method) is deferred until after scale and needs counsel sign-off and a new owner decision ⚖. |
| Guest import | Upload → `import_batch` → worker (deterministic parse, AI for messy inputs) → `import_rows` with issues and confidence → host review UI → commit in one transaction with dedupe |
| Media upload | Presigned PUT to quarantine → worker scan / re-encode / derivatives → moderation → signed delivery |
| Influencer payout | Commission PENDING → (refund window elapsed, no open dispute) APPROVED → (influencer verified just in time, L-12) PAYABLE → payout request → automated checks and proof bundle → **AUTO mode:** paid when every check passes and the amount is within the admin-set caps; **MANUAL mode, a failed check or over cap:** admin approval (maker-checker above the threshold) → provider payout → webhook → PAID + ledger (OD-09a; `docs/payments/PAYMENT_ARCHITECTURE.md` §5.8-5.10) |

### 7.4 Failure isolation

| Dependency down | Behaviour |
|---|---|
| Payment gateway | Checkout shows "try again". The invitation, RSVP and gallery keep working. |
| AI provider | Deterministic import still works. The AI assistant shows "unavailable". |
| WhatsApp API (later option, not at launch) | Falls back to assisted `wa.me` share. |
| Queue | API accepts writes into the outbox. Processing resumes later, and no data is lost. |
| Database | Guest shells keep serving from the CDN with the generic greeting. Writes fail with a clear message. |

## 8. Database Architecture

Detail: `docs/database/` (Agent 06). Decisions: ADR-005, ADR-008.

- **Engine.** PostgreSQL 17+ with Prisma ORM 7. Migrations go through `prisma migrate` only and are checked in. They use expand/contract (additive first, backfill, switch, then remove) and are never destructive without a tested restore. The first product migration carries the whole frozen draft schema, and the four Better Auth tables arrive with Better Auth in P5-08 (ADR-021); their grants and the no-RLS exception are ruled in ADR-021 Amendment 1 (migration 003: `app_api` only).
- **Identifiers.** UUIDv7 primary keys. Public identifiers are separate where exposed (slugs, tokens).
- **Types.** Enums for state machines only; taxonomies (event types, template categories, traditions) are reference tables, so new occasions need no migration. `jsonb` only for genuinely flexible attributes (template design overrides, provider payload snapshots), never for relations or money. Money is `bigint` paise plus a currency column; rates are integer basis points.
- **Integrity.**
  - Foreign keys everywhere.
  - `ON DELETE RESTRICT` for anything financial.
  - Soft delete (`deleted_at`) for user-facing entities.
  - Unique constraints for dedupe: `(event_id, phone_e164)` on guests, every provider ID, webhook event IDs.
  - Idempotency keys.
- **Ledger.** Append-only double-entry (`ledger_journals`, `ledger_entries`). UPDATE and DELETE are revoked by trigger. Balances are derived. The ledger's read gate and the decision to keep one application role in R1 are ruled in ADR-005 Amendment 2; a migration that would hand a table role `TRUNCATE` capability fails the destructive-change detector (ADR-021 Amendment 2).
- **Versioned configuration tables:** `product_prices`, `scoped_prices`, `promotions`, `commission_agreements`, `tax_rules_gst`, `tax_rules_tds`, `payout_fee_rules`, `flag_versions`. Transactions reference the version row they used.
- **Entity groups:**

| Group | Entities |
|---|---|
| Identity | tenants, workspaces, memberships, users, roles, sessions |
| Catalogue | templates, template_versions, categories, assets, licences |
| Events | events, ceremonies, invitations, invitation_versions |
| Guests | guests, guest_groups, guest_ceremony_access, guest_links, link_events, rsvps, blessings |
| Messaging | share_batches, share_messages, suppression_list |
| Commerce | products, product_prices, orders, order_items, payments, payment_attempts, webhook_events, refunds, promotions, coupons, redemptions |
| Money | ledger accounts/journals/entries, account_daily_balances, credit_notes, reconciliation runs/items; shagun_ledger and host_upi_payees (record only, no platform money) |
| Media | media_items, media_derivatives, media_moderation, likes (comments removed, L-29), media_download_purchases, entitlements |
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
- **Rate limits** in Redis, keyed by trusted client IP (from the edge header only), account, token and route class.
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
| Guest runtime | **Guest subdomain** `invite.invitationhub.store/{event-slug}/{token}` (ADR-002 Amendment 4); `/i/{token}` is a short alias for QR codes | Version-keyed, guest-agnostic shell (no ceremony details), then client fetch of guest JSON; sets no cookies (receives only the host viewer hint, ADR-002 A6); no auth bundle |
| Event gallery (photos at launch) | `invite.invitationhub.store/{event-slug}/{token}/gallery` | Signed media URLs |

Browsers call `/api/v1` on their own site, which proxies to `apps/api` with a 60-second signed service token. The realm comes from the hostname (ADR-001 Amendment 1).

- **apps/admin (Next.js 16).** Route groups `/admin/**` (staff realm, MFA) and `/partner/**` (influencer realm), served on two hostnames. Data tables are virtualised. Real-time KPI tiles use Server-Sent Events from the API where needed.
- **Shared packages.** `packages/ui` (design tokens and accessible primitives, for a new design direction set in Phase 4, with AA-verified contrast). `packages/template-runtime` (the single renderer for studio, guest runtime, admin preview and OG images).
- **State.** Server state through TanStack Query against the typed client. Editor state in a local store with undo and redo. No business rules on the client beyond input validation that mirrors the server.
- **i18n (OD-10 decided).** Launch languages: English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu. Languages are data: a new language is a translation file plus an admin toggle, with no code change. Locale routing, message catalogues, Indic font stacks. Invitation language is independent of UI language.
- **Language switcher (owner).** A sticky button that stays visible on every page while scrolling and changes the language in one click. It glows briefly at the start of a visit, then stops (WCAG 2.2.2); reduced-motion is respected. Animation, position and visibility are set from the admin portal.
- **Accessibility.** WCAG 2.2 AA, focus management, reduced-motion equivalents, minimum 12 px text on mobile.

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
| 13 | gifts | 08 | shagun_ledger (guest-declared, host-confirmed), host_upi_payees | `gift.declared`, `gift.confirmed` |
| 14 | media | 05 | media_items, derivatives, moderation | `media.ready` |
| 15 | social | 05 | likes (no comments, L-29) | `media.liked` |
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
  - Nonce-based CSP without `unsafe-inline`, plus HSTS.
  - Guest invitations are served on `invite.invitationhub.store`, which sets no cookies and receives only the privilege-free host viewer hint cookie (ADR-002 Amendment 6, L-27). Website and host-app session cookies use the `__Host-` prefix (host-only, no `Domain`), so they never reach the guest subdomain and cannot be overwritten from it. State-changing requests need `Origin` = own origin plus a CSRF token; the token is issued and checked by the BFF, the only browser-facing hop (ADR-014 Amendment 4). No dangling DNS records. Staff and influencer portals sit on a separate registrable domain (`invitationhub.site`). See ADR-002 Amendment 4.
  - URL fields restricted to `https:`.
  - CSV export neutralises formulas.
  - Upload pipeline as in ADR-010.
  - Secrets in a manager, with startup config validation that fails closed.
  - Redis rate limiting with the trusted IP.
  - Login throttling and an async KDF.
  - Breached-password check and bot protection.
  - Audit log for every privileged, financial, permission and publish action.
- **Incident reporting.** CERT-In report within 6 hours and the DPDP Board report within 72 hours (`docs/security/INCIDENT_RESPONSE.md`). Gallery moderation cover (C-6, ADR-009 Amendment 3 ⚖): an automated upload-time scan with rejection, hide-on-report by default, and the on-call rota (owner + one person) for escalations and government or court orders within the legal timelines. This replaces the earlier 24×7 human-moderation gate.
- **Detail:** `docs/security/THREAT_MODEL.md`, `SECURITY_CONTROLS.md` (SC-xx mapped to ASVS L2), `DATA_GOVERNANCE.md`, `INCIDENT_RESPONSE.md`, `LEGAL_REVIEW_QUESTIONS.md` (36 questions for counsel and the CA).
- **Release gate.** Agent 10 signs off on auth, links, payments, uploads and guest data before production. Vulnerability scanning (SCA, SAST, container scan) and secret scanning run in CI. A third-party penetration test happens before the R1 public launch.

## 14. Payment Architecture

Detail: `docs/payments/` (Agent 08). Decisions: ADR-007 (provider and settlement), ADR-008 (ledger and versioned financial rules).

- **Multi-gateway combo (owner rule 2).** Every gateway sits behind the `PaymentProvider` interface. Decided combo (OD-23, 2026-11-09; research in `GATEWAY_RESEARCH.md` §E, §H): Cashfree primary, Razorpay secondary kept warm, PayU as an optional third UPI route only with a signed 0% quote. New checkouts and payout batches switch in seconds from the admin portal; refunds, disputes and unknown-status payouts finish on the original gateway; automatic failover on health checks; maker-checker on admin changes, with a one-person kill switch that must be reviewed within 24 hours.
- **Provider details** (ADR-007 with Amendments 2-5; the same flow runs on every gateway behind `PaymentProvider`):
  - Orders + Checkout for template purchases and photo downloads, the two revenue streams (OD-02b). The platform is the **principal seller** of its own digital goods and issues the GST invoices.
  - **Gifts never pass through the platform.** Guests pay the host directly by UPI. There is no fee or commission at launch (OD-04), and the shagun ledger is a record only. Gift earnings come only after scale, with counsel (G2).
  - Cashfree Payouts (RazorpayX fallback) for influencer commissions. These are the platform's own payables, with just-in-time PAN and bank/UPI verification and TDS under IT Act 2025 s.393. The transfer fee is deducted from the influencer. No royalties (OD-07), no withdrawable wallet.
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
- **Payouts.** AUTO or MANUAL mode, switched by the admin with maker-checker (OD-09a). AUTO pays only when every automated check passes and the amount is within the admin-set caps; MANUAL mode, failed checks and over-cap payouts need admin approval (maker-checker above the threshold, BR-37). A payee can't hold more than one active request. Each commission joins at most one non-failed payout. TDS is handled per CA guidance.
- **Production safety.** Demo/sandbox mode cannot be enabled in production builds.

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
- **Programmatic landing pages:** categories, occasions, traditions, and city pages only where there is genuine local relevance. Internal-linking graph, redirects manager, broken-link monitor, sitemap index generated from the database.
- **Structured data:** Organization, Product/Offer on templates, ItemList on galleries, BreadcrumbList, FAQPage (de-duplicated), HowTo.
- **Guest pages.** `noindex` via header and meta; `/i/` stays crawlable for previews.
- **GEO:**
  - Clear entity and FAQ content and an `llms.txt`.
  - AI-search visibility shown only where measurable: AI-assistant referrals by referrer or UTM, and manual citation checks labelled as such.
- **Integrations:** Google Search Console and Bing Webmaster APIs, CrUX / RUM Core Web Vitals. **Never fabricate rankings or citations.**

## 17. Performance Architecture

Decision: ADR-015. Budgets: NFR-PF and NFR-FT.

- **Guest path.** Edge-cached shell, ≤ 150 KB JS, no auth bundle, async open tracking, no heavy blend or blur effects in WebViews, media lazy after tap.
- **Marketing / marketplace.** ISR, image CDN with AVIF/WebP and responsive `srcset`, font subsetting (Devanagari subsets), and code-split 3D loaded on viewport entry.
- **3D.** Tier selection; `frameloop="demand"`; delta-time animation; no per-frame allocation; worker decoding; KTX2/Draco; pause when hidden; context-loss fallback.
- **Backend.**
  - Connection pooling, request timeouts, per-dependency circuit breakers.
  - Redis caching of read models (published invitations, catalogue, flags).
  - Bulk operations in workers.
  - Pagination everywhere.
- **Measurement.** RUM (web-vitals plus a frame-time sampler), synthetic Lighthouse CI budgets per route, and a device lab for real frame rates. No capacity claim without a load-test report.

## 18. Infrastructure Architecture

Detail: `docs/devops/` (Agent 12). Decision: ADR-013 with Amendment 3 (OD-20, decided 2026-11-09). Stage detail: `docs/devops/INFRASTRUCTURE.md`.

- **Portable baseline.** Container images for web, admin, api and worker; PostgreSQL; Redis-compatible store; S3-compatible storage; CDN/WAF in front. The same images run on every stage below (owner rule R-3).
- **Primary region:** India (Mumbai or Hyderabad). Payment-related data stays in India.
- **Stages (OD-20 final, ADR-013 Amendment 3):**
  - **Near-free start (production):** one Oracle Cloud Always Free ARM VM (Pay-As-You-Go account) running Docker Compose with the web and admin apps, API, worker, Postgres 17, Valkey and an analytics database; Cloudflare in front (Pro recommended) with Cloudflare Tunnel; R2 for photos; pgBackRest every 60 s to two encrypted India stores; a nightly restore test; IaC that can rebuild on Oracle or Lightsail. About ₹3k/month.
  - **Upgrades as traffic grows:** a paid Oracle shape, then a second VM with a load balancer, then M1-HA; at scale, lean managed services or AWS (the options A and B of the original ADR-013 text). The triggers are in ADR-013 Amendment 3 and `docs/devops/HOSTING_COMPARISON.md` §9.9-9.10.
  - **Accepted risk (L-R2):** until M1-HA, a VM failure can stop RSVP, payments and the dashboard for 1-2 hours; cached guest pages stay up.
- **Infrastructure as code:** Terraform/OpenTofu. Environments `dev`, `test`, `staging`, `prod`, each with separate database, storage, secrets, domains and provider sandbox keys.
- **Observability.** OpenTelemetry traces, metrics and logs, with request and correlation IDs. Dashboards per surface and per queue. Alerts on SLO burn, queue age, DLQ depth, webhook failures, reconciliation mismatches and payment failure rate.
- **Scaling.** The guest path absorbs bursts at the CDN. Horizontal scaling (a second VM and load balancer, then autoscaling on CPU, latency or queue depth) arrives with the upgrade stages above.

## 19. Testing Strategy

Detail: `docs/testing/` (Agent 11).

| Layer | Tooling | Gate |
|---|---|---|
| Unit | Vitest | Every module. Money and rules code ≥ 95% branch coverage; everything else ≥ 70% lines. |
| Integration | Vitest against real Postgres and Redis: Testcontainers in CI only; native or branch databases locally (no Docker on the dev machine) | Every repository, policy and outbox flow |
| Contract | OpenAPI schema tests; consumer tests on the typed client | Every API change |
| Authorization | Generated allow/deny matrix per role and resource; cross-tenant and IDOR tests | Release gate |
| E2E | Playwright (desktop, mobile emulation, WebKit) | Journeys UJ-01..12 (`docs/testing/TEST_STRATEGY.md`) |
| Payments | Every gateway's test mode (Cashfree sandbox, Razorpay test mode, PayU test only if enabled); webhook replay, duplicate, out-of-order and amount-mismatch tests; reconciliation fixtures | Release gate |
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

**Documentation gate (every phase gate, and every commit that changes a canonical file):** `python tools/xref_check.py` exits 0, or each remaining finding is explained in the hand-over (T-038 e; the process rule of C-9).

## 20. Deployment Strategy

Detail: `docs/deployment/` (Agent 12).

- **Branching.** Trunk-based with short-lived branches (git was initialised on 2026-11-09; B-01 is resolved). Parallel agents use git worktrees. Pull requests need review by the owning agent plus the cross-cutting reviewer (02 for contracts, 06 for migrations, 08 for money, 10 for security).
- **CI pipeline:** install → lint → typecheck → boundary check (dependency-cruiser) → unit → integration → build → contract → e2e (staging) → security scans → image publish.
- **CD.** Automatic to staging. Production by approved release with migrations run as a separate step (expand/contract), canary or percentage rollout behind feature flags, automatic rollback on SLO breach, and documented manual rollback.
- **Each deployable releases independently:** web, admin, api, worker. The API stays backward compatible with the previous web and admin release.

## 21. Development Standards

Detail: `docs/architecture/DEVELOPMENT_STANDARDS.md` (Agent 02).

- **Language and tooling.** TypeScript `strict`, ESLint and Prettier, conventional commits, and an ADR for any hard-to-reverse choice.
- **Module shape** as in ADR-004. No cross-module table access. No shared mutable globals.
- **Errors.** Typed `Result`/error codes. Never swallow errors, and never `void` a promise in request handlers.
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
  - **Guest data.** Host attestation at import, purpose limitation to the event, a "Privacy · Contact" link on every invitation that opens a rights request (access, correction, erasure), and no platform marketing to guests without opt-in. A self-service "remove me" opt-out list is not built at launch (L-11 ⚖).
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
- **Retention (defaults decided, OD-12 and L-23; admin-changeable within legal minimums; the wording needs lawyer review ⚖):**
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
- **Drills.** Quarterly timed restore into the isolated recovery environment (never into staging, `docs/testing/TEST_STRATEGY.md` §4) with data verification (row counts, ledger balance checks). Failover drills for database, cache and queue. Results are recorded in `docs/operations/DRILL_LOG.md`.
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
| 1 Discovery | **Done.** Research T-007, product T-003 (audits T-004..T-006 covered the out-of-scope Katha app and are withdrawn as inputs by ADR-017) | Reports logged |
| 2 Architecture | **Done.** This document, ADR-001..020 (ADR-016 superseded by ADR-017) and the domain docs | All domain docs written |
| 3 Review & freeze | **Done 2026-11-10** (OD-01 decided 2026-11-11; OD-08 decided 2026-11-12). Domain reviews; owner decisions OD-01..24; inferred-requirement decisions (`PROPOSED_ADDITIONS.md`) | Baseline v1.0 published; change control on |
| 4 Design | Design system v1 (tokens, primitives, motion), wireframes for every R1 journey (UJ-01..17; UJ-14 withdrawn), template section library spec, 3D hero concept and tier fallbacks | Design review approved; prototype tested on low-end Android in WhatsApp |
| 5 Foundation | **First ticket: Prisma 7 + RLS spike** (ADR-005 A1). Then the new monorepo scaffold (fresh code, no migration); Postgres + migrations; api/worker skeletons; kernel (IDs, errors, money, idempotency, outbox, policy, flags); Better Auth; CI/CD; environments; observability; backup + restore drill | "Hello module" through CI to staging; empty-DB restore drill passes |
| 6 Parallel modules | R1 modules by owner, in worktrees (see 25.2) | Module DoD each |
| 7 Integration | Core loop end to end | Integration reviews logged |
| 8 Testing | Full suites + real-device WebView tests | All R1 gates green |
| 9 Perf & security validation | Load LT-01..06; penetration test; DR drill | Reports published |
| 10 Production | Controlled release, canary, runbooks | Go-live checklist signed |
| 11 Evolution | R2 → R4 | Per-release exit criteria |

### 25.2 R1 work packages (parallelisable after the Phase 5 exit)

| Package | Owner | Depends on |
|---|---|---|
| WP-1 Catalogue + template runtime (pilot set of 10 new templates) | 04 + 05 | Template schema v0 |
| WP-2 Events, customization, versions, publish | 05 + 04 | WP-1 contract |
| WP-3 Guests, CSV/XLSX import, links, resolver, link previews, RSVP | 05 (+10) | Guest/link contracts |
| WP-4 Sharing: tap queue (WhatsApp, Instagram DM, Messenger), email auto-send, reminders, thank-you | 05 | WP-3 contract |
| WP-5 Orders, pricing toolkit, promotions, gateway combo (Cashfree / Razorpay / PayU) with one-click switch and failover, ledger, GST invoice | 08 | Product/price contract |
| WP-6 Admin portal: users, template workflow + automatic QA, pricing, coupons, orders, gateway switch, Risk tab, hooks and promo manager, settings, flags, audit | 04 + 05 | WP-1, WP-5 contracts |
| WP-7 Homepage + marketplace UI (2D first, 3D hero behind flag) | 03 + 04 | Design system v1 |
| WP-8 Analytics pipeline + core funnels; consent banner | 09 | Event catalogue |
| WP-9 Security baseline + reviews | 10 | Continuous |
| WP-10 Test suites + device lab | 11 | Continuous |
| WP-11 Photo gallery: upload scan, reports and hide, paid photo downloads | 05 + 08 + 07 | Media contract |
| WP-12 Influencer program core: instant signup, attribution, commissions, just-in-time verification, AUTO/MANUAL payouts, mismatch tab, collaboration | 05 + 08 | Orders + ledger contracts |
| WP-13 Growth: hooks, post-event promo page, memories | 05 + 09 + 04 | Event + analytics contracts |
| WP-14 Risk and abuse: Turnstile, soft limits, risk scoring, investigation | 10 + 05 | Events contract |
| WP-15 Localization: 7 languages, sticky switcher, transliteration | 04 + 05 + 07 | Template runtime contract |

**R1 exit (approved by the owner, S-11; X-5 adapted to the near-free stage: 125 opens/s sustained is the gate, the 1,250 opens/s spike is measured):**

1. A real host buys a template, customises it, imports 50 guests from CSV (invalid and duplicate numbers reported), publishes, and generates 50 pinned links.
2. The host sends via assisted WhatsApp. Per-guest preview cards show in real WhatsApp on Android and iPhone.
3. Guests open inside WhatsApp and Instagram WebViews on a low-end Android and an iPhone and RSVP without login.
4. The host sees opens and RSVPs, revokes and regenerates a link, and sees the friendly page.
5. Burst test: 300 opens in 2 minutes within NFR-LT-01/02.
6. Restore drill passes.
7. Security review passes.

### 25.3 Immediate next steps

1. **Phase 4 Design** (Agents 03 and 04):
   - fresh visual direction and design system for InvitationHub (the placeholder tokens are replaced);
   - wireframes for every R1 journey (UJ-01..17);
   - template section library and per-guest composition prototype;
   - language switcher, mute and tap-queue prototypes tested in WhatsApp, Instagram and Facebook WebViews.
2. **Owner:** OD-08 decided 2026-11-12 (one flat photo-download price per event). Engage the lawyer and CA (B-04) with `docs/security/LEGAL_REVIEW_QUESTIONS.md`.
3. **Phase 5 preparation:**
   - Oracle Cloud PAYG account, Cloudflare zones for both domains, and Cashfree/Razorpay merchant onboarding (sandbox first);
   - first engineering ticket: the Prisma + RLS spike, plus the guest-shell edge-cache spike (ADR-002 Amendment 5).

### 25.4 Owner decisions

The full list with impact and recommended defaults is in `docs/orchestration/BLOCKERS.md`.

| ID | Decision | Recommended default |
|---|---|---|
| OD-01 | What one template purchase covers | **DECIDED 2026-11-11.** OD-01a: one event, including all its functions (FR-EVT-03). OD-01b: guests unlimited at launch; guest limits per template and pricing change later, from admin. OD-01c: free edits until the guest link lifetime ends (24 h after the event day, L-1), then the promo page stays |
| OD-02 | Monetisation mix | **DECIDED 2026-11-09:** template purchases at launch, no subscriptions; OD-02b: exactly two revenue streams, template purchases and photo downloads |
| OD-03 | Gallery + downloads timing | **DECIDED (C-1, from OD-02b):** photo gallery and paid photo downloads in R1 |
| OD-04 | Shagun money flow | **OD-04a (2026-11-11):** UPI intent button kept with QR / Copy UPI ID fallback and admin failure tracking. **DECIDED 2026-11-09:** gift goes directly to the host's UPI; no platform fee or commission on gifts at launch; shagun ledger for records; gift earnings only after scale |
| OD-05 | Who bears gateway fees on gifts | Moot for G1 (UPI direct, no gateway). Decide with G2. |
| OD-06 | Gift refund policy | G1 (launch): none, because the platform never holds gift money (OD-04). G2: finance-only on documented request; decide with G2 |
| OD-07 | Media download revenue | **DECIDED 2026-11-09:** platform revenue; no host or uploader share; influencer share only if referred |
| OD-08 | Media download pricing model | **DECIDED 2026-11-12:** one flat price per event, whatever the photo count; photos uploaded after the purchase included (uploads close with the link, BR-72); the purchased download is not tied to the link lifetime; removed photos excluded from the export with no price adjustment; "selected photos" not offered at launch. **OD-08a:** the price is admin-set and can be changed, discounted or put on offer at any time; slabs possible later from admin |
| OD-09 | Influencer commission scope | **DECIDED 2026-11-09:** all platform revenue, only for influencer-referred hosts; additive cut on gift-related amounts only if gift revenue is introduced later, so no gift cut at launch (C-2); AUTO/MANUAL payouts with proof bundle |
| OD-10 | Launch market, currency, languages | **DECIDED 2026-11-09:** India, INR; English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu |
| OD-11 | Brand and domains | **DECIDED 2026-11-09:** InvitationHub; website `invitationhub.store`, guest links `https://invite.invitationhub.store/{event-slug}/{token}`, admin `admin.invitationhub.site`, influencer `partners.invitationhub.site` |
| OD-12 | Guest data retention and consent wording | **OD-12a (2026-11-11):** the shagun ledger is kept while the host account exists, with safeguards. **DECIDED (A-09):** 180 days default, admin-changeable within legal minimums; wording needs lawyer review ⚖ |
| OD-13 | Video | **DECIDED 2026-11-09:** not at launch; photos-only gallery; video kept as a documented later option |
| OD-14 | Sending channels | **DECIDED:** tap queue + email auto-send at launch; platform WhatsApp API and SMS later, as admin toggles |
| OD-15 | Template refund policy | **DECIDED (A-09):** 7 days if no guest link was sent; admin-changeable |
| OD-16 | Support tooling | Integrate a helpdesk |
| OD-17 | Withdrawn (ADR-017): there are no earlier links for this project | none |
| OD-18 | B2B / white-label scope and timing | R4; schema tenant-ready now |
| OD-19 | Third-party product-analytics tool acceptable? | First-party only for R1 |
| OD-20 | Hosting | **DECIDED 2026-11-09:** start production near-free on Oracle Cloud Always Free + Cloudflare (Pro recommended), ≈ ₹3k/month, with mandatory safeguards; staged upgrades to M1-HA and beyond as traffic grows (ADR-013 A3) |
| OD-21 | AI crawlers on marketing pages | **DECIDED (A-07):** allowed with full GEO; admin toggle; guest and app pages blocked |
| OD-22 | On-call | **DECIDED (A-08):** owner + one more person |
| OD-23 | Payment gateway combo | **DECIDED 2026-11-09:** Cashfree primary, Razorpay secondary (warm), PayU optional third UPI route only with a signed 0% quote; one-click switch from admin |
| OD-25 | Database RPO | **DECIDED 2026-11-11:** 1 minute strict for all data; `archive_timeout` 30 s; the nightly restore test fails above 60 s |
| OD-26 | Release slot of the extended affiliate suite and the SEO centre | **DECIDED 2026-11-11:** both R2 (section 3); admin-set commission per influencer, template and campaign stays in R1 |

---

**OD-24 resolved (2026-11-10):** every inferred requirement was reviewed one by one with the owner. The outcomes are in `docs/product/PROPOSED_ADDITIONS.md` and `docs/orchestration/OWNER_DECISIONS.md` (L-1..L-23). Detail-doc propagation is task T-029.

**Owner decisions of 2026-11-11 and 2026-11-12 on the photo gallery (L-24, L-25, L-26, L-27, L-28, L-29, L-30; `docs/orchestration/OWNER_DECISIONS.md`). Not yet propagated into the detail docs (task T-037), except the cookie rule of L-27, which is in ADR-002 Amendment 6 and its mirrors.** Until T-037 is done, these override any conflicting text in this document and in the detail docs:

- **L-24.** Photos are compressed at upload to about the level Instagram uses. Only the compressed photo is stored, so the paid download is that photo, not a camera original. This replaces "full resolution" in BR-54 and the 4 MB original in WL-07.
- **L-25.** The host sees guest photos locked, with a price tag and a download (purchase) control. This supersedes the host seeing and approving every upload (UJ-06 step 5, FR-SOC-05). Guests keep the full social gallery.
- **L-26.** The host is notified when guests add photos (push notification or message), with truthful wording.
- **L-27 (answers L-25a question 1).** A logged-in host who opens a guest link of their own event sees the locked gallery there too, detected through a privilege-free viewer hint cookie (ADR-002 Amendment 6); the lock is soft and the real protection is the download lock, which lives only on `invitationhub.store`. No IP blocking, no fingerprinting, no device claim; forwarding stays allowed (BR-73); admin toggle, default on.
- **L-28 (answers L-25a question 2).** Photos are scanned at upload and violating content is never accepted (L-19); no host approval step; every photo has a report button, a reported photo is hidden pending staff review (BR-123, C-6) ⚖; uploaders can delete their own photos (BR-63). This replaces the host pre-approval of BR-90 and UJ-06 step 5.
- **L-29.** Likes only; no comments on photos. Comments came from the prompt (FR-SOC-04), not from the owner, and are removed (endpoint, `media_comments`, BR-90 comment moderation, "commented" interaction in BR-134/UJ-15). Blessings on the invitation are unchanged.
- **Gallery lifetime (unchanged, for clarity):** the guest gallery is reachable only within the link lifetime (BR-72: 24 h after the event day ends, admin-set). Afterwards only the host's purchased downloads and the thank-you and memories view for interacting guests (FR-NTF-07, selected photos) remain.
- **L-30 (answers L-25a question 3).** The L-26 notice reaches the host in-app (FR-NTF-05 becomes P1 R1), by email and by web push, all at launch; bursts coalesced; each channel an admin toggle and a host preference. Web push is limited by the permission prompt and, on iPhone, by the Home Screen install, so email and the dashboard remain the channels that reach every host. L-25a is closed; T-037 is unblocked.

## Assumptions (to be confirmed)

- **A-1.** Launch market is India and currency INR, with 7 launch languages (OD-10). Gateways are Cashfree + Razorpay (+PayU) (OD-23).
- **A-2.** Withdrawn (ADR-017). It assumed the pre-existing Katha app was this project's predecessor.
- **A-6.** Pre-existing code found in the workspace is out of scope unless the owner says otherwise.
- **A-3.** The team is AI-assisted with human owner approval at phase gates. No dedicated human operations team exists before R1.
- **A-4.** The unrelated game projects in this folder are not part of this platform.
- **A-5.** "Tenant" means a B2B workspace (planner or agency) in a later release. B2C hosts share the default tenant.

## Change log

| Date | Version | Change | By |
|---|---|---|---|
| 2026-11-08 | 0.9 | First proposed baseline from Phase 1 discovery | 00 |
| 2026-11-08 | 0.95 | Compliance revision: staged gifting (ADR-007), messaging consent (ADR-006), DPDP/IT Rules controls. T-020 review resolutions 1-29 applied (`docs/orchestration/ARCHITECTURE_REVIEW.md`): dedicated guest domain, version-keyed guest-agnostic shells, separate check-in credential, entitlements and privacy modules, split rule tables, HA Redis, separate analytics database, RLS spike first. OD-21, OD-22 added. | 00 |
| 2026-11-09 | 0.96 | Database review resolutions 30-37: dual token format (ADR-002 A2), trust-safety module, taxonomies as reference tables, transaction-local tenant context, `attribution_touches` in OLTP. | 00 |
| 2026-11-09 | 0.97 | Scope correction per owner decision (ADR-017): pre-existing Katha app out of scope; Katha-derived requirements withdrawn; inferred requirements moved to `PROPOSED_ADDITIONS.md`; gift requirement restated (staged model is a proposed path, OD-04); OD-02, OD-10 redefined; OD-17 withdrawn; OD-23 added. | 00 |
| 2026-11-09 | 0.98 | Owner decisions: brand InvitationHub and domains (Model A, ADR-002 A4; the 09:45 option-2 record is superseded); event-slug link format; template-only launch; influencer and media-download rules; 7 languages and sticky switcher; photos-only gallery; growth hooks; one-click gateway combo; no-hard-coding rule. Katha code moved out of the repository (B-05). | 00 |
| 2026-11-10 | **1.0** | Baseline frozen. T-029 propagated every owner decision into all detail docs (product, architecture/API/backend, database, payments/security, frontend/AI/analytics, testing/DevOps/operations). Added ADR-018..020 and ADR amendments; R1 scope is fixed (release table, WP-1..15); OD-03, OD-12, OD-14, OD-15, OD-21, OD-22 closed. OD-01 remains open. | 00 |
| 2026-11-11 | 1.0.1 | Text corrections on the owner's instruction, no decision changed (C-7): the §4 inferred-requirements table now shows the OD-24 outcomes; the §25.4 OD-09 row carries the C-2 qualifier. | 00 |
| 2026-11-11 | 1.0.2 | Text corrections on the owner's instruction after a full project audit, no decision changed (C-8). Stale lines now match existing decisions: §1 photos only; §3 release scoping label; §4 requirement count and ID ranges recounted (255 rows, FR-RSK group); §5 NFR status wording; §6 journey releases (UJ-05..08 in R1) and UJ-14..17 added; §7 external services, purchase, gift and payout flows; §13 gallery moderation cover (C-6); §14 gateway combo decided (OD-23), provider details, AUTO/MANUAL payouts (OD-09a); §18 hosting stages (OD-20 final); §19 E2E journeys and gateway test modes; §20 git note; §23 "Privacy · Contact" link in place of "remove me" (L-11) and retention status; §25.1 phase status; §25.3 and §25.4 OD-02, OD-06 and OD-08 rows (OD-08 is open and needed for R1). | 00 |
| 2026-11-11 | 1.0.3 | Owner decision OD-01, now closed: one template purchase covers one event with all its functions (OD-01a); guests are unlimited at launch, with guest limits per template and pricing to change later from admin (OD-01b); free edits until the guest link lifetime ends (OD-01c). | 00 |
| 2026-11-11 | 1.0.4 | Owner decisions on the photo gallery: download prices are admin-set and can be changed or discounted at any time (OD-08a; the pricing model OD-08 stays open); photos are compressed at upload to an Instagram-like level (L-24); the host sees guest photos locked with a price tag until the download is bought, which supersedes host pre-approval of uploads (L-25); the host is notified when guests add photos (L-26). Recorded in §25.4; detail-doc propagation is T-037 and three follow-up questions are open (L-25a). | 00 |
| 2026-11-11 | 1.0.5 | Owner decisions OD-04a (UPI intent kept with fallback and failure tracking), OD-12a (shagun ledger kept while the host account exists), OD-25 (RPO 1 min strict, archive every 30 s) and OD-26 (affiliate suite extras and SEO centre in R2), plus text corrections C-9 after the owner's audit: owner rules list matches the register (R-4); §5 RPO; §7 gift flow; §11 versioned tables, entity groups and module inventory (no `gifts`, `linked_accounts`, `gift_fee_rules`, `revenue_share_rules`); §14 ADR-007 amendment range; §24 drills never restore into staging; §25.1 owner decisions OD-01..24; change log in version order. | 00 |
| 2026-11-11 | 1.0.6 | Owner decision L-27: a logged-in host opening a guest link of their own event sees the locked gallery there too, through a privilege-free host viewer hint cookie (ADR-002 Amendment 6); IP blocking, device fingerprinting and first-open device binding rejected; forwarding and the passcode option unchanged. §12 cookie sentence, §4 and §8 guest-runtime rows, §25.4 note. Mirrors updated: SC-02, API_CONVENTIONS, ENDPOINT_CATALOGUE §10 (`viewerIsHost`), SYSTEM_ARCHITECTURE, FRONTEND_ARCHITECTURE, ANALYTICS_ARCHITECTURE, THREAT_MODEL, DATA_MODEL (setting key). Remaining propagation in T-037. | 00 |
| 2026-11-11 | 1.0.7 | Owner decisions L-28 (photo moderation after L-25: scan at upload, no host approval, per-photo report button into the staff queue, uploader self-delete) and L-29 (likes only; comments on photos removed, they came from the prompt and not from the owner). §11 media entity row and §13 social module row say comments are removed; §25.4 note adds L-28, L-29 and the gallery-lifetime clarification. Detail-doc propagation in T-037. | 00 |
| 2026-11-12 | 1.0.8 | Owner decision L-30: host notification channels at launch are in-app, email and web push (against the recommendation to defer web push; the permission and iPhone limits are recorded). L-25a is closed and T-037 unblocked. §25.4 note. | 00 |
| 2026-11-12 | 1.0.9 | Owner decision OD-08: one flat photo-download price per event (against the slab recommendation), photos uploaded after the purchase included (uploads close with the link, BR-72), the purchased download not tied to the link lifetime, no price adjustment for removed photos, "selected" purchase not offered at launch; wording corrected before commit on the owner's question (C-10). §4 UJ-07 row, §25.1 phase table and next steps, §25.4 OD-08 row. Detail docs: UJ-07, FR-DL-01, BRD, DISCOVERY_FINDINGS, BLOCKERS, DATA_MODEL. | 00 |
| 2026-11-16 | 1.0.10 | Text propagation and corrections, no decision changed (C-11). T-037 wave 1 carries L-24..L-30, OD-08 and C-10 into the product docs (FR-SOC-04 withdrawn; FR-SOC-08 and FR-NTF-08 added; FR-NTF-05 now P1 R1), `ENDPOINT_CATALOGUE_R1.md` (comments route removed, uploader self-delete added, new §28 host notifications and web push), `API_CONVENTIONS.md`, `DATA_MODEL.md`, `ERD.md`, the Prisma and SQL drafts (`media_comments` removed; `push_subscriptions` added; `storage_key`; `WEB_PUSH`) and `OPERATIONS.md`. T-038: technical tables catalogued (b), FR-INV-11 registered as S-12 (c), duplicate-capture guards written into `LEDGER.md` (d; the finance review stays open ⚖), cross-reference script `tools/xref_check.py` (e). Review fixes: the burst-key index on `notifications` now includes the channel; BR-93 (children's galleries) is marked as an open consequence of L-28 for the owner. §19 gets the documentation gate. T-037 wave 2 and T-038 a stay open. | 00 |
| 2026-11-16 | 1.0.11 | Owner decision L-31, design rules for the marketing website after the owner's review of the first running prototype: the Lusion website is the motion reference (mechanics only); the font style is kept; the first colour set and single hero are rejected; no diya or other single-religion symbol in the global brand, that is the main website only (the owner clarified that templates are made per religion and keep their own symbols, the diya included); nothing is scattered or pushed away (objects gather, orbit, bloom, open); a premium, dark, glowing palette; the site name as a 3D glowing opening animation; several unique hero sections; transitions driven by the cursor and background colours. `DESIGN_SYSTEM.md` §1 and `INTERACTION_AND_3D_SPEC.md` §1 and §2 row 9 updated (the diya was named there). No release slot, scope, price or ADR changed. | 00 |
| 2026-11-17 | 1.0.12 | Owner decision L-32 for the marketing prototype: downloading assets (HDRI, textures, models, images) is approved under a licence check and an asset manifest; the current colour combination is to be replaced through a research-based process with live options; "exact match" with the reference website (animation, scroll, smoothness, cursor, mobile touch) is defined by a requirements register, measured metrics and an independent audit, and is scored; the full instruction set for the next session is the master prompt in the prototype folder. No release slot, scope, price or ADR changed. | 00 |
| 2026-11-17 | 1.0.13 | Owner decision L-33 at the Phase 0 gate of the marketing prototype (answers the master prompt's C06): on the marketing website, phones that get the `3d-high` or `3d-low` tier scroll like the measured reference on touch (1:1 follow, then an exponential glide of about 2.15 per second); phones on the `2d` tier and the WhatsApp, Instagram and Facebook in-app browsers keep native scrolling; the behaviour sits behind a configuration switch with native scrolling as the fallback (R-1); reduced motion and the guest runtime are unchanged. The owner first answered "every phone" and changed it to the recommendation before anything was recorded. `INTERACTION_AND_3D_SPEC.md` §1 principle 2 updated. No release slot, scope, price or ADR changed. | 00 |
| 2026-11-17 | 1.0.14 | Owner decision L-34 at the Phase 1 gate of the marketing prototype: none of the four proposed palettes; the colours come from the owner's own reference, a set of saturated two-colour pairs (neon lime and royal blue, fire red and electric yellow, midnight plum and honey dawn, bright leaf and emerald green, honey gold and deep navy, electric coral and royal maroon), sampled from the image; the agent's reading (each hero and occasion takes one pair, deep ground and bright glow) is shown live for the owner to confirm, with one pair for the whole site as the open alternative; WCAG 2.2 AA still applies. The owner also asked for real object movement in the scroll and real hero effects (L-31, L-32). No release slot, scope, price or ADR changed. | 00 |
| 2026-11-17 | 1.0.15 | Owner decision L-34a, answering L-34's open point: the combination of colour pairs (not one pair) covers the whole marketing site, every section and page, and each hero is made to suit its pair (accent words, buttons and objects in the pair's bright colour); WCAG 2.2 AA still applies. No release slot, scope, price or ADR changed. | 00 |
| 2026-11-18 | 1.0.16 | Owner decision L-34b: shown the running marketing prototype and a contact sheet of every section, page and hero, the owner approved the whole-site colour look as final ("Haan, final karo"): the "Colour Fan" theme with a pair per hero and occasion and per section and page, each hero's words, lines and buttons in its own pair, non-metal keepsakes in their occasion's pair and metals in physical colours; it stays configuration data (R-1) and every text pair passes WCAG 2.2 AA. No release slot, scope, price or ADR changed. | 00 |
| 2026-11-18 | 1.0.17 | Owner decision L-35: asked at a Phase 2 checkpoint of the marketing prototype, the owner chose the reference's menu structure ("Reference jaise cards"): the menu opens as stacked cards over the page, which stays visible behind a dimming wash, with the measured motion and in the menu's own colour pair; the content stays the prototype's own; timings and sizes stay configuration data (R-1). No release slot, scope, price or ADR changed. | 00 |
| 2026-11-18 | 1.0.18 | Owner decision L-36: asked at a Phase 2 checkpoint of the marketing prototype, the owner chose the reference's hero structure ("Reference jaisa frame"): hero one shows its 3D scene inside an inset frame with rounded corners and scrolls away with the page; the journey's other heroes follow, pinned; the frame's sizes stay configuration data (R-1). No release slot, scope, price or ADR changed. | 00 |
| 2026-11-18 | 1.0.19 | Owner decision L-37: asked at a Phase 2 checkpoint of the marketing prototype, the owner kept the Space key scrolling by one screen ("space chalu rehne do"), a deliberate difference from the reference, which ignores it; it stays a configuration switch (R-1). No release slot, scope, price or ADR changed. | 00 |
| 2026-12-05 | 1.0.20 | Owner decision L-38: after seeing the prototype's templates pages, the owner asked for templates of the type of their reference (invitima.com/templates): each template a complete mobile invitation website (opening, painted hero, invitation with the guest's name, countdown, scratch-to-reveal date, couple, family, ceremonies, gallery, venues, RSVP, blessings, shagun, contacts, music) that the host customises after purchase and sends to guests. A 1:1 copy is not possible (third-party copyright); the art is original, generated by the owner in ChatGPT from Agent 00's prompt pack, the screens approved on a Claude Design canvas, the template built in code; one pilot ("Rajmahal") first. No release slot, price or ADR changed. | 00 |
| 2026-12-06 | 1.0.21 | Owner decision L-39: after seeing the Rajmahal pilot and its marketplace demo, the owner marked the templates section incomplete (corrections later) and asked for many templates in different formats: 3D, 2D, video, PDF and more. Video invitations, deferred to R4 and "out of scope until decided" under OD-13, are now wanted; the release of each format, the contents of the video and PDF formats, how they are sold and the 3D level are open (L-39a). The release table and the out-of-scope line below are read together with L-39 until L-39a is answered. No price or ADR changed. | 00 |
| 2026-12-06 | 1.0.22 | Owner decision L-40: the owner asked for all Phase 4 work to be completed and approved the permissions it needs (downloads from trusted sources with licence checks and a malware scan; no account, key or payment), with no mistakes and nothing harmful downloaded. Tracker: `prototype/web/PHASE-4-PLAN.md`. No release slot, scope, price or ADR changed. | 00 |
| 2026-12-06 | 1.0.23 | Text corrections, no decision changed: the UJ-06 row of §6 follows L-25 and L-28 (no host approval of photos; the host sees them locked until the download is bought); the R4 row notes L-39. Carried into the detail docs at the same time: L-24 to L-30 (T-037 wave 2: `MODULE_SPECS`, `QUEUES_AND_JOBS`, `SECURITY_CONTROLS` with SC-107, `DATA_GOVERNANCE`, `DEVICE_AND_BROWSER_MATRIX`, `WIREFRAMES`, `ACCEPTANCE_MATRIX_R1`, `THREAT_MODEL`, `LEGAL_REVIEW_QUESTIONS`, plus `AI_ARCHITECTURE` and `FRONTEND_ARCHITECTURE`), L-38 and L-39 (FR-REN-08, FR-REN-13, FR-REN-14 and the scope notes), and T-038 a (the ownership index of `MODULE_SPECS` regenerated from the catalogue; endpoints aligned with the catalogue; the cross-reference check at 0 errors). | 00 |
| 2026-12-08 | 1.0.24 | One pointer sentence added to §8, no decision text changed: the first product migration carries the whole frozen draft schema and the four Better Auth tables arrive with Better Auth in P5-08. Recorded as **ADR-021**, a bot-level technical ruling under the OD-27 delegation on card `t_fd21439f` (P5-04, requested by ih-db) — not an owner decision. | ih-architect |
| 2026-12-10 | 1.0.25 | One clarifying clause in §13 plus two bot-level technical rulings, no decision text changed. §13 now says the CSRF token of the own-origin rule is issued and checked by the BFF, the only browser-facing hop (**ADR-014 Amendment 4**). The sign-up `consents[]` element of `ENDPOINT_CATALOGUE_R1` §1 is the `POST /privacy/consents` body of §2 and is written by the privacy module, never by auth (**ADR-009 Amendment 4**); P5-08 therefore signs up on `{email, password, name}` until the privacy module lands. Both are bot-level rulings under the OD-27 delegation on card `t_8aebf33e` (raised by ih-api on P5-08) — not owner decisions. | ih-architect |
| 2026-12-13 | 1.0.26 | One pointer sentence in §8 plus **ADR-021 Amendment 1**, no owner decision changed: migration 003 grants `SELECT, INSERT, UPDATE, DELETE` on `auth_session` and `auth_account` and `SELECT, INSERT, DELETE` on `auth_verification` to `app_api` only; `auth_two_factor` stays ungranted until the staff-MFA card; no RLS on the four tables (stated exception: pre-auth lookup, no `tenant_id`, a user-keyed policy is circular; protection is privilege scope + query shape). The ruling is a bot-level technical ruling under the OD-27 delegation on card `t_6c4da6fb` (AR-2), requested by P5-08b — **not an owner decision**. | ih-architect |
| 2026-12-13 | 1.0.27 | One pointer sentence in §8 plus **ADR-005 Amendment 2** and **ADR-021 Amendment 2**, no decision text rewritten and no owner decision changed. ADR-005 A2: the ledger read gate keyed on `app.staff_cross_tenant` stays as a missing-filter guard, not a privilege boundary (the GUC is settable by `app_api` itself, so the API's authorization plus the audit log are the control); the privilege gate is the baseline-named `app_staff` role when the staff console lands; no dedicated `app_ledger` write role in R1 — the module boundary plus the INSERT-only grants and the append-only/balance triggers are the control, and `app_ledger` is the recorded upgrade path. ADR-021 A2: the destructive-change detector must fail on a TRUNCATE-capable grant (`GRANT ALL`, `GRANT … TRUNCATE`, `ALTER TABLE … OWNER TO` an application role) and may exempt only the `BEFORE TRUNCATE` trigger form as a guard; SQL draft §1's two ledger `BEFORE TRUNCATE` guards are owed in a later additive migration. Both are bot-level technical rulings under the OD-27 delegation on card `t_f2f74284` (AR-3, raised by ih-db on P5-11) — **not owner decisions**. | ih-architect |
