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
| T-022 | Publish approved baseline v1.0 and change-control rule | 00 | T-020, T-021, T-023, OD-24 | queued |
| T-023 | Align product docs with T-020 review resolutions | 01 | T-020 | done |
| T-024 | Provenance audit of inherited requirements (`PROJECT_SCOPE_AUDIT.md`) | 00 | owner request | done |
| T-025 | Scope corrections after owner decision "Katha out of scope" (ADR-017, `PROPOSED_ADDITIONS.md`) | 00 | T-024 | done |

Phase 4+ tickets are created from the approved roadmap (Bible section 25) after T-022.
