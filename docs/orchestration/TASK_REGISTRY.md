# Task Registry

Owner: Agent 00. Last updated: 2026-11-16 (Phase 4 started; T-037 wave 1 and T-038 b, c, e done; C-11).

Ticket format (required for every Phase 5+ build task):

```
Ticket: T-<n>
Module / FR IDs: <module> / FR-...
Goal: one sentence
Owner agent: NN          Depends on: T-...
Inputs (contracts + versions): ...
Allowed to modify: exact paths
Must not modify: ...
Deliverables: code, tests, docs, migration
Acceptance tests: runnable list
Definition of done: Bible section 19 checklist
```

Statuses: `queued`, `in progress`, `blocked`, `review`, `done`.

## Phase 1: Discovery

| ID | Task | Owner | Depends on | Status | Output |
|---|---|---|---|---|---|
| T-001 | Inspect workspace, stack, tools, existing docs | 00 | none | done | `PROJECT_STATE.md` |
| T-002 | Verify baseline (typecheck, unit tests) | 00 | T-001 | done | typecheck pass; 62/62 tests pass |
| T-003 | Product discovery: PRD, BRD, journeys, FR, NFR, business rules, findings | 01 | T-001 | done | `docs/product/*` |
| T-004 | Audit existing backend, data model and security | 05+06+10 | T-001 | done | `docs/discovery/T-004-backend-data-security-audit.md` |
| T-005 | Audit existing frontend, design, templates, 3D, SEO | 03+04+09 | T-001 | done | `docs/discovery/T-005-frontend-ux-3d-seo-audit.md` |
| T-006 | Audit existing commerce, AI, legacy prototype | 07+08 | T-001 | done | `docs/discovery/T-006-commerce-ai-legacy-audit.md` |
| T-007 | India compliance and external platform research | 01+08+10 | none | done | `docs/discovery/T-007-india-compliance-research.md` |
| T-008 | Consolidate discovery findings, identify blockers | 00 | T-003..T-007 | done | `BLOCKERS.md` |

## Phase 2: Architecture (proposed baseline)

| ID | Task | Owner | Depends on | Status | Output |
|---|---|---|---|---|---|
| T-009 | Write `MASTER_BUILD_BIBLE.md` + ADR-001..016 | 00 | T-008 | done | Bible v0.9, `docs/decisions/*` |
| T-010 | System architecture, module map, data flows, ADRs | 02 | T-009 | done | `docs/architecture/*`, `docs/decisions/*` |
| T-011 | Database architecture, ERD, schema draft, retention, backup | 06 | T-009 | done | `docs/database/*` |
| T-012 | Security threat model, privacy and DPDP controls | 10 | T-009 | done | `docs/security/*` |
| T-013 | Payment, ledger, commission and payout architecture | 08 | T-009 | done | `docs/payments/*` |
| T-014 | Frontend architecture, design system spec, 3D performance budgets | 03+04 | T-009 | done | `docs/frontend/*` |
| T-015 | API conventions and backend module specs | 05 | T-010 | done | `docs/api/*`, `docs/backend/*` |
| T-016 | AI architecture | 07 | T-009 | done | `docs/ai/*` |
| T-017 | Analytics, SEO and GEO architecture | 09 | T-009 | done | `docs/analytics/*` |
| T-018 | Infrastructure, CI/CD, environments, deployment, operations | 12 | T-010 | done | `docs/devops/*`, `docs/deployment/*`, `docs/operations/*` |
| T-019 | Test strategy and acceptance matrix | 11 | T-003 | done | `docs/testing/*` |

## Phase 3: Review & freeze

| ID | Task | Owner | Depends on | Status |
|---|---|---|---|---|
| T-020 | Independent architecture review by each domain agent | 02..12 | T-010..T-019 | done (37 findings resolved in `ARCHITECTURE_REVIEW.md`) |
| T-021 | Owner decisions OD-01..OD-24 recorded in ADRs | owner + 00 | T-008 | done for the freeze (2026-11-10; register: `OWNER_DECISIONS.md`). OD-01 was decided on 2026-11-11 and OD-08 on 2026-11-12 |
| T-022 | Publish approved baseline v1.0 and change-control rule | 00 | T-020, T-021, T-023, OD-24 | done (2026-11-10) |
| T-023 | Align product docs with T-020 review resolutions | 01 | T-020 | done |
| T-024 | Provenance audit of inherited requirements (`PROJECT_SCOPE_AUDIT.md`) | 00 | owner request | done |
| T-025 | Scope corrections after owner decision "Katha out of scope" (ADR-017, `PROPOSED_ADDITIONS.md`) | 00 | T-024 | done |
| T-026 | Payment gateway research: splits, fees, zero-fee UPI, wallet model, multi-gateway combo | 08 | owner request | done (`docs/payments/GATEWAY_RESEARCH.md`) |
| T-027 | Hosting research: lean vs AWS vs Supabase/Firebase, minimal M1, HA variant | 12 | owner request | done (input to OD-20, decided 2026-11-09; `docs/devops/HOSTING_COMPARISON.md`) |
| T-028 | Move Katha code out of the repository (B-05) | 00 | owner approval | done |
| T-029 | Propagate owner decisions into every detail doc | 01-12 | owner decisions | done (2026-11-10; digest `T-029_DECISION_DIGEST.md`) |

Phase 4+ tickets are created from the approved roadmap (Bible section 25) after T-022.

## Phase 4: Design (started on the owner's go-ahead, 2026-11-13)

| ID | Task | Owner | Depends on | Status |
|---|---|---|---|---|
| T-030 | Visual direction and design system v1 for InvitationHub (replace placeholder tokens; AA contrast; Indic typography) | 03 | v1.0 | **done (v1 written down 2026-12-07)**; history: (2026-11-13) the first look sheet was rejected by the owner as simple and generic; restart with a running 3D scroll prototype of the homepage hero, after the owner names 2-3 reference sites (checkpoint §2 design bar, `PROJECT_STATE.md`); 2026-11-18 to 2026-12-06: the marketing site's look decided by the owner (L-31, L-33 to L-37, final colour look L-34b) and built in `prototype/web`; the design system written down as v1 from what is built (B12, 2026-12-07: `docs/frontend/design/DESIGN_SYSTEM.md`) |
| T-031 | Wireframes and clickable prototype for UJ-01..17 (Website A and B) | 03 + 04 | T-030 | **done in the prototype** (L-40, 2026-12-06 and 2026-12-07; the owner's design review is the Phase 4 exit): Website A journeys prototyped in `prototype/web` (UJ-01 buying a template, UJ-02 the studio, UJ-03 CSV and Excel import, UJ-04 links and sending, UJ-05 the guest's reply and shagun, UJ-06 and UJ-07 photos and their purchase, UJ-12 account data, UJ-15 after the event); Website B prototyped too (B11, 2026-12-06: the partners' portal `/portal/`, UJ-08; B10, 2026-12-07: the staff console `/admin/`, UJ-09 to UJ-11, UJ-13, UJ-16, UJ-17), each with its check script |
| T-032 | Template section library + per-guest composition prototype (2D/3D tiers) | 04 + 03 | T-030 | **in progress**, incomplete by owner decision L-39: the pilot "Rajmahal" (L-38) with per-guest composition built in `prototype/web/src/invite/`; the owner's corrections and the formats' decisions (L-39a) wait for the owner; the formats exist as design prototypes from the same data (B9, 2026-12-07: printable card, video recording, a 3D layer after the tap) |
| T-033 | WebView prototype tests: language switcher, mute, tap queue, UPI QR (WhatsApp, Instagram, Facebook) | 11 + 04 | T-031 | **done without phones; real phones open (owner)** (L-40, B13 of `prototype/web/PHASE-4-PLAN.md`): checks with emulated in-app browsers done (B13, 2026-12-07: `inapp-check.mjs`, seven app signatures); tests on real phones inside WhatsApp, Instagram and Facebook need the owner (`prototype/web/DEVICE-TEST-SCRIPT.md`) |
| T-034 | Affiliate suite feature design (marketing kit, campaigns, tiers, leaderboards) | 09 + 03 | v1.0 | **done in the prototype** (B11, 2026-12-06): the partners' portal with sign-up, code, link and QR, the marketing kit, campaigns (empty state), tiers note, earnings and payout verification (`prototype/web/src/portal/`) |

## Carry-over from baseline v1.0

| ID | Task | Owner | Depends on | Status |
|---|---|---|---|---|
| T-035 | Review the tables Agent 00 added under an ownership override (`price_scopes`, `scoped_prices`, `bundle_items`, `template_qa_runs`, `template_qa_findings`) and add them to the ERD diagram. Also add `analytics_events` and `idempotency_keys`, which are in the Prisma draft but not in the ERD | 06 | v1.0 | done (2026-11-11: the five models match `DATA_MODEL.md`; no change needed; all seven tables are in `ERD.md` §2, §3 and §10) |
| T-036 | Complete the Prisma draft. `DATA_MODEL.md` catalogues 143 tables; `schema.draft.prisma` has 102. Draft the 37 missing tables, classify each as R1 or later, and enable the matching payout constraints in `sql/ledger_and_rls.draft.sql`: `influencers`, `referral_links`, `referral_clicks`, `attributions`, `commission_agreements`, `commissions`, `commission_adjustments`, `tax_rules_tds`, `payee_tds_ledger`, `payees`, `payout_requests`, `payouts`, `payout_items` (influencer program, WP-12); `media_items`, `media_derivatives`, `media_moderation_actions`, `media_likes`, `media_comments`, `media_access_log`, `media_download_purchases`, `media_download_purchase_items` (photo gallery and downloads, WP-11); `content_reports`, `takedown_actions`, `takedown_preservations` (trust and safety); `notifications`, `rights_requests`, `retention_runs` (messaging and privacy); `credit_notes`, `account_daily_balances`, `reconciliation_runs`, `reconciliation_items` (payments and ledger); `ai_usage`, `seo_pages`, `seo_page_versions`, `redirects`, `search_console_snapshots`, `support_case_links` (platform). The four Better Auth tables are generated by its CLI in Phase 5 and are not part of this task. Done when `prisma validate` passes and the ERD shows the new tables. Must finish before Phase 6 (WP-11, WP-12) | 06 (+08 review for money tables, +10 for trust-safety and privacy) | v1.0 | done (2026-11-11: 37 models and 39 enums drafted, 139 of 143 tables; `prisma validate` passes on Prisma CLI 7.10.1; payout constraints enabled, RLS, append-only, exclusion and partition guards added in `sql/ledger_and_rls.draft.sql`; ERD updated; release classification and added columns in `DATA_MODEL.md` §14. The SEO-centre release gap was settled by OD-26) |
| T-037 | Propagate owner decisions L-24 (upload compression), L-25 (host sees guest photos locked until the download is bought), L-26 (host notifications on new photos) L-27 (host-login detection on the guest link, ADR-002 Amendment 6; the cookie-rule mirrors are already updated), L-28 (scan at upload, no host approval, per-photo report button, uploader self-delete) L-29 (likes only, comments removed) and L-30 (host notices in-app, email and web push at launch) into the detail docs. L-25a is closed (L-27, L-28 on 2026-11-11; L-30 on 2026-11-12). For L-30: `FUNCTIONAL_REQUIREMENTS.md` (FR-NTF-05 to P1 R1 with the three channels, a web-push requirement row: permission prompt only after a host action, iPhone Home Screen note, VAPID), `DATA_MODEL.md`, `ERD.md` and `schema.draft.prisma` (`push_subscriptions`; `notifications.channel` values), `MODULE_SPECS.md` and `QUEUES_AND_JOBS.md` (notifications module, coalescing window as a `platform_settings` key), `SECURITY_CONTROLS.md` (VAPID key custody), `DATA_GOVERNANCE.md` (subscription retention), `DEVICE_AND_BROWSER_MATRIX.md` (web push per browser and iOS install), `WIREFRAMES.md` (badge, notice list, permission moment), `ACCEPTANCE_MATRIX_R1.md`. For L-28: `BUSINESS_RULES.md` (BR-90 host pre-approval and comment moderation dropped), `USER_JOURNEYS.md` (UJ-06 title and step 5; step 7), `FUNCTIONAL_REQUIREMENTS.md` (FR-SOC-05 "approval", FR-SOC-06), `MODULE_SPECS.md` (`media_moderation_actions` scope), `WIREFRAMES.md`. For L-29, remove photo comments everywhere: `FUNCTIONAL_REQUIREMENTS.md` (FR-SOC-04), `ENDPOINT_CATALOGUE_R1.md` (the `/gallery/{mediaItemId}/comments` endpoint, SOC-04), `DATA_MODEL.md` and `ERD.md` (`media_comments`, trust-safety paragraph), `schema.draft.prisma` (`MediaComment`, then re-validate), `BUSINESS_RULES.md` (BR-90, BR-134 "commented"), `USER_JOURNEYS.md` (UJ-06 step 7, UJ-15 step 1), `MODULE_SPECS.md`, `DATA_GOVERNANCE.md`, `THREAT_MODEL.md`, `PRD.md`, `WIREFRAMES.md`, `ACCEPTANCE_MATRIX_R1.md`, `DEVICE_AND_BROWSER_MATRIX.md`, `QUEUES_AND_JOBS.md`, `API_CONVENTIONS.md`, Bible §11 and §13 (already marked). Note: "comment" also appears as code comments in `DEVELOPMENT_STANDARDS.md` and `RELEASE_PROCESS.md`; leave those. For L-27 also: `FUNCTIONAL_REQUIREMENTS.md` (realm table, FR-AUTH-05, FR-INV-01: "no cookies" means sets none and receives only the viewer hint; a requirement row for the locked view on the host-detected guest link), `ACCEPTANCE_MATRIX_R1.md` (A04-07 plus forged-hint, cookie-independent-shell and locked-view rows), `LEGAL_REVIEW_QUESTIONS.md` (cookie classification of the hint, L-DP-10), `MODULE_SPECS.md` (media-sales setting key, identity module sets the hint), `SECURITY_CONTROLS.md` (test column of SC-02), `WIREFRAMES.md` (locked gallery view on the guest link). Known affected text: `USER_JOURNEYS.md` (UJ-06 step 5, UJ-07 step 1), `FUNCTIONAL_REQUIREMENTS.md` (FR-MED-03, FR-MED-06, FR-SOC-05, FR-DL-01, FR-NTF), `BUSINESS_RULES.md` (BR-54), `BRD.md` (photo downloads), `PRD.md` (gallery row), `NON_FUNCTIONAL_REQUIREMENTS.md` (WL-07, NFR-PF-09), `MODULE_SPECS.md` (media, social, media-sales, notifications), `ENDPOINT_CATALOGUE_R1.md`, `WIREFRAMES.md`, `DATA_MODEL.md` (push subscriptions), `ACCEPTANCE_MATRIX_R1.md`, `THREAT_MODEL.md` and `DATA_GOVERNANCE.md`. Sweep every doc for further mentions before editing | 01 + 05 + 04 + 06 (+10 review, +11 tests) | none (L-25a closed 2026-11-12) | **done** (2026-12-06, under L-40). Wave 1 (2026-11-16, C-11) and wave 2: `MODULE_SPECS.md`, `QUEUES_AND_JOBS.md`, `SECURITY_CONTROLS.md` (SC-02 test column, new SC-107 web-push keys), `DATA_GOVERNANCE.md`, `DEVICE_AND_BROWSER_MATRIX.md`, `WIREFRAMES.md`, `ACCEPTANCE_MATRIX_R1.md` (A04-10, A04-11, A06-11, A06-12), `THREAT_MODEL.md` (a forged viewer hint), `LEGAL_REVIEW_QUESTIONS.md` (the hint's cookie class in L-DP-10); a final sweep also fixed `AI_ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md` and the Bible's UJ-06 row (1.0.23). The four open design questions are answered as proposals in `MODULE_SPECS.md` (notice preferences as a `notice_preferences` column on `users`; the generic platform-settings routes for the new keys; start values for the compression and the coalescing window), for Agent 06 and admin to confirm in Phase 5 |
| T-038 | **Follow-ups from the C-9 audit (2026-11-11).** (a) Regenerate the `MODULE_SPECS.md` table-ownership index from `DATA_MODEL.md` and reconcile the names that exist in only one of them (for example `gifting_settings`, `gift_status_history`); (b) catalogue the technical tables `invoice_number_counters`, `audit_log_fin` and `attribution_touches` with owners and retention; (c) register FR-INV-11 (group/family link, INFERRED-SKILL) in `PROPOSED_ADDITIONS.md` for an owner decision; (d) finance review of LEDGER J-14 + J-04 so a duplicate capture never credits `CUSTOMER_REFUND_PAYABLE` twice; (e) add the cross-reference check script (paths, enum values, numbers, ADR amendment citations against the canonical files) to the Definition of Done | 02 + 06 + 08 + 01 | C-9 | **done** (2026-12-06, under L-40): (a) the ownership index regenerated from the catalogue, endpoints aligned, planned documents listed, two enum rows corrected, `tools/xref_check.py` at **0 errors and 0 warnings**; (d) the finance review of J-14 and J-04 written into `LEDGER.md` (one gap found and fixed: a failed refund of a duplicate capture no longer reverses anything); the CA's confirmation of that review is an owner item ⚖ (B-04) |

## Planned documents (referenced by the baseline, not created yet)

Each file is created by its owner at the trigger shown. None blocks Phase 4.

| File | Referenced in | Owner | Created when |
|---|---|---|---|
| `docs/analytics/METRICS.md` | `docs/analytics/ANALYTICS_ARCHITECTURE.md` | 09 | With the first dashboards |
| `docs/security/PROCESSOR_REGISTER.md` | `docs/security/DATA_GOVERNANCE.md` §7 | 10 | Once processor contracts are signed |
| `docs/security/CVE_EXCEPTIONS.md` | `docs/devops/CI_CD.md` | 12 (+10) | With the first recorded exception |
| `docs/deployment/releases/go-live.md` | `docs/deployment/RELEASE_PROCESS.md` | 12 | At the go-live gate (signed copy) |
| `tests/devices/inventory.md` | `docs/testing/DEVICE_AND_BROWSER_MATRIX.md` | 11 | When the test devices are bought |
| `docs/api/openapi.v1.json` | `docs/api/API_CONVENTIONS.md` | 06 | Generated from the code on the first release (Phase 5 on) |
| `docs/operations/incidents/` | `docs/deployment/RELEASE_PROCESS.md`, `docs/devops/OBSERVABILITY.md` | 12 | With the first incident record |
| `docs/operations/templates/` | `docs/security/INCIDENT_RESPONSE.md` | 10 | Phase 10 (the notice templates) |
| `docs/devops/cost-model.xlsx` | `docs/devops/INFRASTRUCTURE.md` | 12 | At provisioning, before go-live |
