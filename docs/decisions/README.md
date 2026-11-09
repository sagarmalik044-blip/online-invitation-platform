# Architecture Decision Records

Every decision that is hard to reverse is recorded here. Statuses are `Proposed`, `Accepted`, `Superseded by ADR-xxx`, and `Rejected`. At the Phase 3 freeze, the owner and orchestrator move the decisions that are ready to `Accepted`. After freeze, a change means a new ADR that supersedes the old one, never an in-place rewrite.

| ADR | Title | Status | Owner decision |
|---|---|---|---|
| [001](ADR-001-repository-and-technology-stack.md) | Repository structure and technology stack | Proposed | none |
| [002](ADR-002-personal-invitation-link-tokens-and-url-scheme.md) | Personal invitation link tokens and URL scheme (one-way door) | Proposed | OD-11 |
| [003](ADR-003-template-package-schema-and-versioning.md) | Template package, schema and versioning | Proposed | none |
| [004](ADR-004-modular-monolith-module-boundaries-and-events.md) | Modular monolith, module boundaries and domain events | Proposed | none |
| [005](ADR-005-tenancy-and-data-isolation.md) | Tenancy and data isolation | Proposed | OD-18 |
| [006](ADR-006-messaging-channels-and-consent.md) | Messaging channels and consent | Proposed | OD-14 |
| [007](ADR-007-payment-provider-and-settlement-model.md) | Payment provider and settlement model (staged gifting) | Proposed compliance path | OD-04, OD-07, OD-23 |
| [008](ADR-008-ledger-and-versioned-financial-rules.md) | Ledger and versioned financial rules | Proposed | none |
| [009](ADR-009-privacy-consent-children-and-retention.md) | Privacy, consent, children's data and retention | Proposed (legal review) | OD-12 |
| [010](ADR-010-media-storage-processing-and-protection.md) | Media storage, processing and protection | Proposed | none |
| [011](ADR-011-ai-gateway-and-human-in-the-loop-processing.md) | AI gateway and human-in-the-loop processing | Proposed | none |
| [012](ADR-012-analytics-pipeline-and-feature-management.md) | Analytics pipeline and feature management | Proposed | OD-19 |
| [013](ADR-013-hosting-and-infrastructure.md) | Hosting and infrastructure | Proposed | OD-20 |
| [014](ADR-014-authentication-and-authorization.md) | Authentication and authorization | Proposed | OD-20 |
| [015](ADR-015-3d-motion-and-device-tiered-rendering.md) | 3D, motion and device-tiered rendering | Proposed | none |
| [016](ADR-016-migration-strategy-from-katha.md) | Migration strategy from the pre-existing Katha application | **Superseded by ADR-017** | none |
| [017](ADR-017-pre-existing-code-out-of-scope.md) | Pre-existing code is out of scope; new build, no migration | **Accepted** (owner decision, 2026-11-09) | none |
