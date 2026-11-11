# Task Registry

Owner: Agent 00. Last updated: 2026-11-09 (after architecture review).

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
| T-021 | Owner decisions OD-01..OD-20 recorded in ADRs | owner + 00 | T-008 | blocked (owner input) |
| T-022 | Publish approved baseline v1.0 and change-control rule | 00 | T-020, T-021, T-023, OD-24 | done (2026-11-10) |
| T-023 | Align product docs with T-020 review resolutions | 01 | T-020 | done |
| T-024 | Provenance audit of inherited requirements (`PROJECT_SCOPE_AUDIT.md`) | 00 | owner request | done |
| T-025 | Scope corrections after owner decision "Katha out of scope" (ADR-017, `PROPOSED_ADDITIONS.md`) | 00 | T-024 | done |
| T-026 | Payment gateway research: splits, fees, zero-fee UPI, wallet model, multi-gateway combo | 08 | owner request | done (`docs/payments/GATEWAY_RESEARCH.md`) |
| T-027 | Hosting research: lean vs AWS vs Supabase/Firebase, minimal M1, HA variant | 12 | owner request | done (input to OD-20, decided 2026-11-09; `docs/devops/HOSTING_COMPARISON.md`) |
| T-028 | Move Katha code out of the repository (B-05) | 00 | owner approval | done |
| T-029 | Propagate owner decisions into every detail doc | 01-12 | owner decisions | done (2026-11-10; digest `T-029_DECISION_DIGEST.md`) |

Phase 4+ tickets are created from the approved roadmap (Bible section 25) after T-022.

## Phase 4: Design (queued; starts on the owner's go-ahead)

| ID | Task | Owner | Depends on | Status |
|---|---|---|---|---|
| T-030 | Visual direction and design system v1 for InvitationHub (replace placeholder tokens; AA contrast; Indic typography) | 03 | v1.0 | queued |
| T-031 | Wireframes and clickable prototype for UJ-01..17 (Website A and B) | 03 + 04 | T-030 | queued |
| T-032 | Template section library + per-guest composition prototype (2D/3D tiers) | 04 + 03 | T-030 | queued |
| T-033 | WebView prototype tests: language switcher, mute, tap queue, UPI QR (WhatsApp, Instagram, Facebook) | 11 + 04 | T-031 | queued |
| T-034 | Affiliate suite feature design (marketing kit, campaigns, tiers, leaderboards) | 09 + 03 | v1.0 | queued |

## Carry-over from baseline v1.0

| ID | Task | Owner | Depends on | Status |
|---|---|---|---|---|
| T-035 | Review the tables Agent 00 added under an ownership override (`price_scopes`, `scoped_prices`, `bundle_items`, `template_qa_runs`, `template_qa_findings`) and add them to the ERD diagram | 06 | v1.0 | queued |
