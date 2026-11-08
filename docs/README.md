# Documentation Index

Start with [`../MASTER_BUILD_BIBLE.md`](../MASTER_BUILD_BIBLE.md), the single source of truth. Everything below is detail owned by one agent (see [`orchestration/AGENT_REGISTRY.md`](orchestration/AGENT_REGISTRY.md)).

| Folder | Contents | Owner |
|---|---|---|
| [`orchestration/`](orchestration/) | Agent registry, task registry, communication log, integration status, blockers, project state | 00 |
| [`discovery/`](discovery/) | Phase 1 audits of the existing Katha code (T-004..T-006) and India compliance research (T-007) | 00 |
| [`product/`](product/) | PRD, BRD, user journeys, functional and non-functional requirements, business rules, discovery findings | 01 |
| [`decisions/`](decisions/) | ADR-001..016 | 02 / 00 |
| [`architecture/`](architecture/) | System architecture, kernel, development standards | 02 |
| [`api/`](api/) | API conventions, R1 endpoint catalogue | 05 |
| [`backend/`](backend/) | Module specs, queues and jobs | 05 |
| [`database/`](database/) | Data model, ERD, schema draft, SQL drafts, migration plan, operations | 06 |
| [`frontend/`](frontend/) | Frontend architecture; `design/`: design system, wireframes, interaction and 3D spec | 03 / 04 |
| [`ai/`](ai/) | AI architecture, evaluation | 07 |
| [`payments/`](payments/) | Payment architecture, pricing and promotions, ledger, tax and payout compliance | 08 |
| [`analytics/`](analytics/) | Event catalogue, analytics architecture, SEO/GEO | 09 |
| [`security/`](security/) | Threat model, controls, data governance, incident response, legal review questions | 10 |
| [`testing/`](testing/) | Test strategy, R1 acceptance matrix, device matrix, performance and load tests | 11 |
| [`devops/`](devops/) | Infrastructure, CI/CD, environments, observability | 12 |
| [`deployment/`](deployment/) | Release process | 12 |
| [`operations/`](operations/) | Runbooks, backup and DR, drill log | 12 |

These files predate this documentation set and are kept for reference:

- [`deployment.md`](deployment.md): Katha's current Docker and Vercel deployment notes
- [`joy-invite-teardown.md`](joy-invite-teardown.md): competitive research
