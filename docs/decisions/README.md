# Architecture Decision Records

Every decision that is hard to reverse is recorded here. Statuses are `Proposed`, `Accepted`, `Superseded by ADR-xxx`, and `Rejected`. At the Phase 3 freeze, the owner and orchestrator move the decisions that are ready to `Accepted`. After freeze, a change means a new ADR that supersedes the old one, never an in-place rewrite.

| ADR | Title | Status | Owner decision |
|---|---|---|---|
| [001](ADR-001-repository-and-technology-stack.md) | Repository structure and technology stack | **Accepted** (v1.0) | none |
| [002](ADR-002-personal-invitation-link-tokens-and-url-scheme.md) | Personal invitation link tokens and URL scheme (one-way door) | **Accepted** (v1.0) | OD-11 |
| [003](ADR-003-template-package-schema-and-versioning.md) | Template package, schema and versioning | **Accepted** (v1.0) | none |
| [004](ADR-004-modular-monolith-module-boundaries-and-events.md) | Modular monolith, module boundaries and domain events | **Accepted** (v1.0) | none |
| [005](ADR-005-tenancy-and-data-isolation.md) | Tenancy and data isolation | **Accepted** (v1.0) | OD-18; Amendment 2 (technical ruling under OD-27, 2026-12-13) |
| [006](ADR-006-messaging-channels-and-consent.md) | Messaging channels and consent | **Accepted** (v1.0) | OD-14 |
| [007](ADR-007-payment-provider-and-settlement-model.md) | Payment provider and settlement model (staged gifting) | **Accepted** (v1.0) | OD-04, OD-07, OD-23 |
| [008](ADR-008-ledger-and-versioned-financial-rules.md) | Ledger and versioned financial rules | **Accepted** (v1.0) | none |
| [009](ADR-009-privacy-consent-children-and-retention.md) | Privacy, consent, children's data and retention | **Accepted** (v1.0) | OD-12; Amendment 4 (technical ruling under OD-27, 2026-12-10) |
| [010](ADR-010-media-storage-processing-and-protection.md) | Media storage, processing and protection | **Accepted** (v1.0) | none |
| [011](ADR-011-ai-gateway-and-human-in-the-loop-processing.md) | AI gateway and human-in-the-loop processing | **Accepted** (v1.0) | none |
| [012](ADR-012-analytics-pipeline-and-feature-management.md) | Analytics pipeline and feature management | **Accepted** (v1.0) | OD-19 |
| [013](ADR-013-hosting-and-infrastructure.md) | Hosting and infrastructure | **Accepted** (v1.0) | OD-20 |
| [014](ADR-014-authentication-and-authorization.md) | Authentication and authorization | **Accepted** (v1.0) | OD-20 (hosted-identity alternative), L-15, L-16 (Amendment 2); Amendment 4 (technical ruling under OD-27, 2026-12-10) |
| [015](ADR-015-3d-motion-and-device-tiered-rendering.md) | 3D, motion and device-tiered rendering | **Accepted** (v1.0) | none |
| [016](ADR-016-migration-strategy-from-katha.md) | Migration strategy from the pre-existing Katha application | **Superseded by ADR-017** | none |
| [017](ADR-017-pre-existing-code-out-of-scope.md) | Pre-existing code is out of scope; new build, no migration | **Accepted** (owner decision, 2026-11-09) | none |
| [018](ADR-018-growth-hooks-and-post-event-promo-pages.md) | Growth hooks and post-event promotional pages | **Accepted** (owner, 2026-11-10) | GH-1, L-1 |
| [019](ADR-019-abuse-prevention-and-fraud-detection.md) | Abuse prevention and fraud detection | **Accepted** (owner, 2026-11-10) | L-16..L-19 |
| [020](ADR-020-influencer-program-verification-and-payouts.md) | Influencer program, just-in-time verification and payouts | **Accepted** (owner, 2026-11-10) | OD-09, L-12..L-14 |
| [021](ADR-021-migration-history-baseline.md) | Migration history baseline for the product database (first migration = full draft schema; `auth_*` deferred to P5-08) | **Accepted** (bot-level ruling under OD-27, 2026-12-08; **Amendment 1** — grants and RLS for the four Better Auth tables, 2026-12-13; **Amendment 2** — TRUNCATE capability and the destructive-change detector, 2026-12-13; not an owner decision) | none |

