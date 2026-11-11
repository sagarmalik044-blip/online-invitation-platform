# Agent Registry

Owner: Agent 00 (Master Orchestrator). Last updated: 2026-11-08.

Each agent has one accountable area, its own task queue (see `TASK_REGISTRY.md`), explicit file ownership, and contract-based handoffs. All agents have the same tool access (repo read/write, terminal, tests, browser verification, approved MCP integrations). Having the same tools does not give an agent authority over files outside its ownership.

## Rules that apply to every agent

1. Only edit files you own. To change another agent's files, open a ticket in `TASK_REGISTRY.md` and log it in `AGENT_COMMUNICATION_LOG.md`.
2. Write the contract (request/response schema, event payload, table shape) before writing the implementation. Contracts are versioned; a breaking change needs a new version.
3. Modules talk only through public interfaces (`modules/<name>/index.ts`) and domain events. A module never reads another module's database tables directly.
4. A feature is not done because its UI exists. See the Definition of Done in `MASTER_BUILD_BIBLE.md` section 19.
5. Every hand-off reports: completed work, files modified, test results, known limitations, unresolved issues.
6. Financial rules, prices, commissions, consent wording and retention periods are business-owner decisions. Agents propose them and never invent them.
7. Secrets never go into the repository, the logs or the agent messages.

## Registry

| ID | Agent | Accountable for | Owns: documentation | Owns: code (from Phase 5) | Primary inputs | Primary outputs | Reviews |
|---|---|---|---|---|---|---|---|
| 00 | Master Orchestrator | Project state, phase gates, conflict resolution, integration sign-off | `MASTER_BUILD_BIBLE.md`, `docs/orchestration/**`, `docs/README.md` | Root workspace config (`package.json`, `pnpm-workspace.yaml`, `turbo.json`) | All agent reports | Approved baseline, roadmap, gate decisions | Every integration |
| 01 | Product Discovery & Business Analyst | PRD, BRD, journeys, FR/NFR, business rules, acceptance criteria | `docs/product/**` | none | Master build prompt, owner answers | PRD, BRD, UJ, FR, NFR, BR catalogue | Acceptance criteria of every module |
| 02 | Principal Software Architect | System architecture, module boundaries, contracts, ADRs, cross-cutting kernel | `docs/architecture/**`, `docs/decisions/**` | `packages/core/src/kernel/**`, `packages/contracts/**` | PRD, NFRs, audits | Architecture doc, ADRs, dependency map, data flows | Every contract change |
| 03 | UI/UX & Experience Designer | Design system, IA, wireframes, interaction and motion specs, accessibility standard | `docs/frontend/design/**` | `packages/ui/src/tokens/**` | PRD, journeys | Design system, wireframes, component/interaction specs | UI pull requests (visual) |
| 04 | Frontend Engineering | Customer website, admin portal, influencer portal, template renderer | `docs/frontend/*.md` (excluding `design/`) | `apps/web/**`, `apps/admin/**`, `packages/ui/src/components/**`, `packages/template-runtime/**` | Design specs, API contracts | Working UI integrated with the API | none |
| 05 | Backend & API Engineering | API service, non-financial domain modules, notifications, audit log | `docs/backend/**`, `docs/api/**` | `apps/api/**`, `packages/core/src/modules/{auth,users,tenants,templates,events,guests,invitations,rsvp,media,social,notifications,support,audit,features,admin}/**` | Architecture, contracts, DB schema | Versioned API (OpenAPI), module services | API contract conformance |
| 06 | Database & Data Engineering | Schema, migrations, indexes, partitioning, retention, backup and restore | `docs/database/**` | `packages/db/**` (schema, migrations, seeds, RLS policies) | Domain models from 05/07/08/09 | ERD, schema, migrations, restore drill | Every migration |
| 07 | AI & Automation | Guest extraction, document processing, normalization, dedupe, conversational form fill, AI gateway | `docs/ai/**` | `packages/core/src/modules/ai/**`, `apps/worker/src/jobs/ai/**` | Guest contract, AI ADR | Import pipeline with human review | AI safety on every AI feature |
| 08 | Payment & Revenue | Checkout, coupons, ledger, gifts, commissions, media-download revenue share, payouts, refunds, reconciliation | `docs/payments/**` | `packages/core/src/modules/{payments,orders,promotions,ledger,gifts,media-sales,affiliates,commissions,payouts}/**` | Pricing rules (owner), payment ADR | Idempotent, auditable money flows | Anything that touches money |
| 09 | Analytics, SEO & GEO | Event tracking, funnels, attribution, dashboards, SEO/GEO control centre | `docs/analytics/**` | `packages/core/src/modules/{analytics,seo}/**`, `packages/analytics-client/**` | Event catalogue, consent rules | Event pipeline, reports, SEO tooling | Tracking plan changes |
| 10 | Security & Privacy | Threat model, authN/authZ review, tenant isolation, uploads, privacy and DPDP controls | `docs/security/**` | `packages/core/src/kernel/security/**` (policy engine, crypto helpers) | All designs and diffs | Threat model, reviews, sign-off | Release gate for auth, links, payments, uploads, guest data |
| 11 | QA & Automation | Test strategy, suites, device matrix, accessibility, load and recovery tests | `docs/testing/**` | `tests/**` (e2e, load, contract), shared test utilities | FR acceptance criteria | Test plans and documented results | Module completion gate |
| 12 | DevOps, Infrastructure & Performance | Environments, CI/CD, infrastructure as code, queues, CDN, observability, backup automation, DR | `docs/devops/**`, `docs/deployment/**`, `docs/operations/**` | `infra/**`, `.github/workflows/**`, `Dockerfile*`, `apps/worker/src/runtime/**` | Architecture, NFRs | Pipelines, environments, runbooks, load tests | Deployability of every change |

## Shared or contested files

| File or area | Owner | Others may | Rule |
|---|---|---|---|
| `packages/db/prisma/schema.prisma` | 06 | Propose models by ticket | Only 06 writes migrations. 05, 07, 08 and 09 own their models' meaning; 06 owns their physical shape. |
| `packages/contracts/**` (zod and OpenAPI schemas) | 02 | Propose by ticket | Additive changes within a version; breaking change means a new version. |
| `packages/ui/**` | 03 (tokens), 04 (components) | Use | No module-specific styling in shared components. |
| `MASTER_BUILD_BIBLE.md` | 00 | Request updates | Agents send section updates to 00; 00 merges them and records the change. |
| Pre-existing Katha code | none | none | **Out of scope (ADR-017)** and moved out of the repository to `Downloads\katha-app` (B-05). |

## Current activations (Phase 4 Design is next; baseline v1.0, Bible 1.0.5)

| Agent | Status | Last task |
|---|---|---|
| 00 | Active | Baseline v1.0 freeze, C-7..C-9 corrections, T-035/T-036 drafting, owner decision records |
| 01 | Idle | T-003, T-023 done |
| 02 + 05 | Idle | T-010, T-015 done; trust-safety module + dual-token follow-up done |
| 03 + 04 + 07 + 09 | Idle | T-014, T-016, T-017 done |
| 06 | Idle | T-011 done; ownership, taxonomy and token follow-up done (`prisma validate` passes on the draft) |
| 08 + 10 | Idle | T-012, T-013 done |
| 11 + 12 | Idle | T-018, T-019 done |

Next activations need the owner decisions: Phase 4 design (03, 04) and Phase 5 foundation (02, 06, 12 first; RLS spike first).
