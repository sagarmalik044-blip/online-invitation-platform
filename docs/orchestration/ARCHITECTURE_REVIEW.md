# Architecture Review (T-020) and Resolutions

Owner: Agent 00. Date: 2026-11-08. Baseline reviewed: Bible v0.9 + ADR-001..016.

Each domain agent reviewed the baseline from its own angle. The orchestrator then resolved each finding: **Accepted** (change applied or scheduled), **Owner** (needs a business decision), or **Deferred** (tracked with a trigger). If an item was raised by several agents, it is listed once, with every source.

## Resolutions

| # | Finding | Raised by | Resolution | Applied to |
|---|---|---|---|---|
| 1 | Guest invitations need their **own domain** (the XSS boundary from host and staff sessions). Bible §7/§10 showed `/i/` on `www`. The URL scheme is a one-way door. | R-FE-1, R-PS-2, R-AR-6, R-QO-7 | **Accepted.** Guest pages move to a dedicated guest domain (e.g. `invite.<domain>`, final name in OD-11), served by `apps/web` under a separate hostname with its own cookie-less config. A separate `apps/invite` deployable is deferred until bundle or SLO data justifies it. | ADR-002 amendment, Bible §7.1, §10, OD-11 |
| 2 | Tokens in URL paths reach CDN and access logs. The CDN cannot cache per-token URLs. Shared shells must not leak ceremony details. | R-PS-3, R-AR-3, R-QO-6 | **Accepted.** (a) R1 caches the rendered shell server-side per `invitation_version`; an edge resolver (Worker + KV, token → version) is an R2 option. (b) The shell is guest-agnostic and holds **no ceremony-specific details**; those come only in the per-guest JSON. (c) App logs record only the route template and `link_id`. Edge logs are access-restricted and kept 30 days. (d) Shells are pre-warmed on publish. | ADR-002 amendment |
| 3 | The check-in pass must be a separate credential from the invite token (fixes S-8). | R-AR-8, R-FE (align) | **Accepted.** | ADR-002 amendment |
| 4 | Product docs still assume split settlement for gifts (BR-40..42, BR-46, FR-GIFT-01/04, WL-06). | R-PS-1, R-AR-1, R-QO-11 | **Accepted.** Agent 01 to rewrite them for G1 (R2) / G2 (gated). | Ticket T-023 → Agent 01 |
| 5 | Release mismatch for PDF/image AI import (FR-AI-04 / FR-GST-04 say P1 flagged; Bible says R2). | R-FE-3, R-AR-2 | **Accepted:** R1 behind a flag per input type. Each type is enabled only when it passes its AI_EVALUATION thresholds. CSV/XLSX are not flagged. | Bible §6 UJ-03 |
| 6 | SEO basics belong with the marketplace (DB sitemap, robots fix, Product/Offer JSON-LD). | R-FE-4 | **Accepted.** These move to R1. The full SEO/GEO control centre stays R3. | Bible §3 |
| 7 | Data-subject request SLA: 30 days (NFR) vs 90 days (ADR-009). | R-FE-2, R-QO-9 | **Accepted:** internal target 30 days, legal ceiling 90 days. | ADR-009 note; T-023 |
| 8 | Audit-log retention: 7 years (Bible §23) vs 8 years (ADR-009). | R-QO-9 | **Accepted:** 8 years for financial and permission actions (CA to confirm), 1 year otherwise. | Bible §23 |
| 9 | Entitlements must not make product modules depend on money modules. | R-AR-4, R-AR-5 | **Accepted.** `entitlements` is a foundation-layer module that orders write into. `privacy` is added as a module. Blessings move to `rsvp` (R1); `gifts` covers gifting only. | Bible §11, §22 |
| 10 | Frontend → API access path. | R-AR-7 | **Accepted.** The browser calls `/api/v1` on its own site. The site forwards to the API with a 60-second signed service token, and the realm comes from the hostname, never from the client. | ADR-001 amendment |
| 11 | Shared money-rule tables across modules. | R-AR-9 | **Accepted.** `tax_rules_gst` (orders), `tax_rules_tds` (payouts), and `gift_fee_rules` separate from `revenue_share_rules`. | ADR-008 amendment |
| 12 | Redis is critical: auth, OTP and money rate limits fail closed. Upstash per-command pricing is a poor fit for BullMQ. | R-AR-10, R-QO-4 | **Accepted.** Requirement: highly available, persistent Redis with `noeviction`, fixed capacity. Upstash is removed as the default queue store. | ADR-013 amendment |
| 13 | Hosting candidates must be verified for Mumbai region and for PITR meeting RPO ≤ 1 min. | R-QO-4 | **Accepted.** This becomes a pre-condition of OD-20. Agent 12 verifies before the owner decides. | ADR-013, BLOCKERS OD-20 |
| 14 | Analytics peak load on the OLTP database. | R-QO-5 | **Accepted:** a separate analytics Postgres database (same engine, separate instance) from R1. The columnar migration trigger stays as in ADR-012. | ADR-012 amendment |
| 15 | The Prisma 7 + RLS spike is on the critical path. | R-AR-11 | **Accepted:** first Phase 5 ticket. | Roadmap §25.1 |
| 16 | Testcontainers needs Docker, which this machine doesn't have. | R-QO-2 | **Accepted:** containers in CI only. Local runs use native Postgres or branch databases (`docs/devops/ENVIRONMENTS.md` §3). | Bible §19 |
| 17 | Coverage thresholds conflict (95% branch in Bible vs 90% lines in NFR-MT-03). | R-QO-3 | **Accepted:** money and rules code ≥ 95% branch; everything else ≥ 70% lines. NFR-MT-03 to be aligned. | Bible §19; T-023 |
| 18 | The existing `qa-*.mjs` screenshot scripts assert nothing, so they are not a safety net for the Next 14→16 upgrade. | R-QO-10 | **Accepted.** Convert them to assertion and visual-regression Playwright tests before the upgrade. | ADR-016 step 3 |
| 19 | The workload model's average vs design rate (WL-05: 35/s average vs 125/s clustering) is unstated. | R-QO-1 | **Accepted:** Agent 01 states the design rate explicitly. | T-023 |
| 20 | G1 gifting fraud: a hijacked host account changes the UPI VPA; fake events collect money. | R-PS-4 | **Accepted.** 24-hour cooling period plus step-up re-authentication on VPA change, gifting cool-down on new accounts, report-and-suspend. These are gates for R2. | ADR-007 amendment |
| 21 | TDS timing (on credit vs on payment) changes when the ledger liability is recognised. | R-PS-5 | **Owner + CA.** The design supports both (L-TAX-03). | LEGAL_REVIEW_QUESTIONS |
| 22 | Fallback if the RLS spike fails. | R-PS-6 | **Accepted:** repository-layer enforcement plus tests everywhere. RLS stays mandatory at minimum on the money, guest and audit tables. | ADR-005 amendment |
| 23 | CERT-In 6-hour incident reporting, and a 24×7 moderation on-call before the gallery launches. | R-PS-7 | **Accepted.** CERT-In added to incident response. The gallery launch is gated on a moderation on-call. | Bible §13, §23 |
| 24 | A human on-call is needed from R1. | R-QO-8 | **Owner (new OD-22).** | BLOCKERS |
| 25 | Do we allow AI crawlers (GPTBot, ClaudeBot and others) on marketing pages? | R-FE-9 | **Owner (new OD-21).** Recommended: allow on marketing pages, disallow on guest and app domains. | BLOCKERS |
| 26 | Strike-through reference price must be computed server-side. | R-FE-6 | **Accepted:** the quote contract returns `referencePrice` (the 30-day low). | Agents 05 + 08 contract |
| 27 | UPI intent inside in-app browsers is unproven. | R-FE-7 | **Accepted:** G1 is not committed until the NFR-CP-02 real-device test passes. QR and copy-VPA fallbacks are specified. | ADR-007 amendment |
| 28 | Analytics consent classes (essential server facts vs consented analytics). | R-FE-8 | **Owner + counsel (B-04).** Recommended: server-side business facts needed for host features are essential; behavioural analytics needs consent. | LEGAL_REVIEW_QUESTIONS |
| 29 | Contrast tokens. | R-FE-5 | **Accepted:** new AA tokens in `DESIGN_SYSTEM.md`. Agent 04 migrates rather than reusing the old Katha classes. | Design system |

## Database review (T-011, Agent 06)

| # | Finding | Resolution |
|---|---|---|
| 30 | Accept Katha's 144-bit base64url tokens as a second valid token format. Existing links then keep their identity with no alias table. | **Accepted.** ADR-002 to be amended: the resolver accepts both formats by hash lookup; new tokens use 22-char base62. |
| 31 | Ownership gaps: privacy tables, trust & safety tables (reports, takedowns, preservation). Blessings were assigned to `social` in DATA_MODEL. | **Accepted.** Privacy tables belong to `privacy` (10/05). Add a `trust-safety` module (05, reviewed by 10). **Blessings belong to `rsvp`** (MODULE_SPECS wins). Agent 06 must align DATA_MODEL §6. |
| 32 | Enums for taxonomies (event type, category) need a migration for every new occasion. | **Accepted.** Taxonomies become reference tables; enums only for state machines. |
| 33 | RLS with transaction pooling: tenant context must be transaction-local (`SET LOCAL`). | **Accepted.** Repository helper wraps all tenant-scoped queries in transactions; the Phase 5 spike tests this. |
| 34 | Attribution vs the separate analytics database. | **Accepted.** `attribution_touches` lives in the OLTP database with a 30-day TTL (Agents 08 and 09 align). |
| 35 | Katha's real-money gifts (if any) cannot be migrated into the new gifts table. | **Accepted.** Read-only archive plus finance/counsel remediation (B-02/B-03). |
| 36 | Erasure vs append-only records. | **Accepted, pending Agent 10 confirmation.** One narrow, logged erasure function bypasses the triggers; the audit log gets a redaction contract. |
| 37 | Migrated guests get new check-in passes. | **Accepted** (follows resolution 3). |

**Open follow-ups:**

- ADR-002 Amendment 2 (dual token format).
- Bible §11: add the `trust-safety` module.
- Agent 06: blessings ownership in DATA_MODEL.

## Follow-up ticket

**T-023 (Agent 01):** align product docs with the resolutions:

- BR-40..42 and BR-46, FR-GIFT-01/04: rewrite for G1 (R2) / G2 (gated).
- WL-06: update for G1, where gifts bypass the gateway.
- WL-05: state the design rate explicitly.
- NFR-PR-05: 30-day target, 90-day ceiling.
- NFR-MT-03: coverage thresholds as in item 17.
- FR-AI-04 / FR-GST-04: R1 behind a flag.
- FR-SEO-01/03/04/05: R1 basics.
