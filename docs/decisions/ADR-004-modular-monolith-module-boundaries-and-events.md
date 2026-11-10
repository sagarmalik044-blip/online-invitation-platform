# ADR-004: Modular monolith, module boundaries and domain events

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 00

## Context

The platform has 28 domain modules. The build rules require:

- modularity;
- no duplicated business logic;
- no unnecessary microservices;
- the ability to split out high-volume workloads later.

## Decision

1. **Modular monolith.** `packages/core/src/modules/<module>/` deploys inside `apps/api` (synchronous requests) and `apps/worker` (asynchronous jobs).
2. **Fixed shape per module:**
   - `index.ts`: the only public surface (service functions + types)
   - `contracts.ts`: zod input/output schemas, versioned
   - `events.ts`: domain events published and consumed
   - `policy.ts`: authorization rules for the module's resources
   - `repo.ts`: data access to the module's own tables only
   - `*.test.ts`: unit and integration tests
   - `README.md`: responsibilities, data ownership, configuration, failure modes
3. **Data ownership.** Each table has exactly one owning module. Other modules read through the owner's service or subscribe to its events. No cross-module joins in repositories.
   - Exception: read-only reporting views, which are owned by the analytics module, built from events or explicit read models.
4. **Domain events via a transactional outbox.** A module writes its state change and an `outbox` row in one database transaction. A relay publishes outbox rows to the queue, and consumers are idempotent (they dedupe by event ID). This makes background work observable and retryable, never silent.
5. **Cross-cutting kernel** (`packages/core/src/kernel/`):
   - IDs (UUIDv7), request and correlation IDs;
   - `Result`/error types with stable error codes;
   - idempotency-key store;
   - lifecycle state-machine helper;
   - clock;
   - money (integer paise, basis points);
   - logging and tracing;
   - feature-flag client;
   - policy engine;
   - resilience helpers (timeouts, retries with jitter, circuit breaker).
6. **Enforcement.** `dependency-cruiser` rules in CI fail the build on any import into another module's internals, or from `ai` into the money modules.

## Candidate extractions (only when measured load justifies)

| Workload | Trigger to extract |
|---|---|
| Guest invitation resolver + guest-view API | p95 latency or cost under burst exceeds budget while sharing the API pool |
| Media processing (scan, transcode, watermark) | CPU contention on the worker pool |
| Analytics ingestion | Event volume threatens OLTP database capacity, so move to a columnar store |
| Notifications fan-out | Provider rate-limit isolation needed |

## Consequences

- The outbox, idempotent consumers and boundary linting are Phase 5 foundation work.
- Each module is testable in isolation with an in-memory or test-container database.
