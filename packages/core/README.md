# @inv/core — kernel

P5-05. The layer every later module and both runtimes (`apps/api`, `apps/worker`) sit on.
The specification is `docs/architecture/KERNEL.md`; this package implements §1–§9 and §11
(flags); §12 (audit) and §13 (crypto) are left to their own cards.

Import through the package index only: `import { withTenantTx } from '@inv/core'`
(dependency-cruiser enforces the module boundary; never reach into `src/kernel/...`).

| File | What it is | Test |
|---|---|---|
| `src/kernel/ids.ts` | RFC 9562 UUIDv7 with a per-instance sequence: ids sort in creation order even in the same millisecond, on a frozen clock or after clock skew. Random bits come from `node:crypto`; `Math.random()` is banned by lint. | `ids.test.ts` |
| `src/kernel/context.ts` | `RequestContext` / `Actor` carried **explicitly** (no ambient globals), and `withTenantTx()`: one transaction with `app.tenant_id` / `app.actor_id` / `app.actor_type` set transaction-locally via `set_config(…, true)` — the form P5-01 proved against RLS. | `tests/integration/kernel.integration.test.ts` |
| `src/kernel/result.ts` | `Result<T>`, `AppError`, `ok/err/andThen/mapErr/unwrapOrThrow`. The error registry lives in `packages/contracts/src/errors.ts` (API_CONVENTIONS §5); `INTERNAL` never leaks details or cause. | `result.test.ts` |
| `src/kernel/clock.ts` | `Clock` seam: `SystemClock` (the only wall-clock reader), `FixedClock`, `AdvancingClock`. Lint bans `new Date()` / `Date.now()` in product code. | `clock.test.ts` |
| `src/kernel/money.ts` | Integer minor units (`bigint`) + currency; `mulBps`, `applyRateBps` (FLOOR / HALF_UP), and `allocate()` which never loses or invents a paisa. | `money.test.ts` (fast-check, 10 000 cases) |
| `src/kernel/idempotency.ts` | The store on `idempotency_keys`: reserve `IN_PROGRESS`, store `COMPLETED` in the same transaction as the work, replay the stored response, `409 IDEMPOTENCY_KEY_REUSED` on a changed body, `409 IDEMPOTENCY_IN_PROGRESS` while locked, takeover after expiry or `FAILED`. | integration |
| `src/kernel/outbox.ts` | Append inside the caller's transaction; the relay claims `FOR UPDATE SKIP LOCKED`, publishes once, records failures; `consumeEventOnce` dedupes through `processed_events`; `measureOutboxLag` + `emitOutboxLagMetrics` raise **AL-06** (oldest unpublished > 60 s). | integration |
| `src/kernel/security/policy.ts` | **P5-09 policy engine + matrix.** `can(actor, action, resource, ctx)` (KERNEL.md §9; ADR-014 §3): 12 roles (ADR-005 §3) × declared actions × 3 ownership classes (`own` / `other_tenant` / `other_event`), every cell declared `allow`/`deny`, deny by default (unknown action, unknown role, missing row). `events.suspend` is admin-only with step-up + access reason and denied to every system/job actor (L-18); `event:read` is the protected example action; `auth.session.read` is self-only. The generated matrix test is `apps/api/src/policy.matrix.test.ts` (126 tests, 108 generated cells). | `apps/api/src/policy.matrix.test.ts` (the CI `authz` job runs it when a `policy.ts` changes) |
| `src/kernel/flags/*` | **P5-10 feature-flag client.** `openfeature.ts` (OpenFeature-compatible provider interface: `ResolutionDetails`, standard reasons/error codes), `rules.ts` (zod-validated rules: tenant override → deterministic percentage rollout → declared default), `store.ts` (`flag_versions` read, one LEFT JOIN query), `provider.ts` (provider with 15 s in-process cache on the injected clock, `invalidate()`, never throws: unknown flag / failed read / missing version → declared safe value), `client.ts` (`flags.bool` / `flags.variant`). | `src/kernel/flags/flags.test.ts` (16) + `tests/integration/flags.integration.test.ts` (5) |
| `src/kernel/state.ts` | Machines declared as data; an illegal transition raises the registry code `STATE_TRANSITION_INVALID` (409). | `state.test.ts` |
| `src/kernel/db.ts` | The structural `SqlPool` / `SqlSession` seam and `fromPgPool()` so the kernel never imports a driver. | via integration |

## Running it

```console
$ pnpm --dir packages/core test          # unit + property tests
$ pnpm test:integration                  # real PostgreSQL (see tests/README.md)
$ pnpm turbo typecheck lint test --force # workspace gate, 0 cached
```

The integration suite needs a migrated database. Default
`postgresql://app_dev@127.0.0.1:5432/ih_p505` (override with `DATABASE_URL`; `app_api` for the
RLS half with `APP_API_DATABASE_URL`), created with:

```console
$ DATABASE_URL='postgresql://app_dev@127.0.0.1:5432/ih_p505' pnpm --dir packages/db migrate:deploy
$ DATABASE_URL='postgresql://app_dev@127.0.0.1:5432/ih_p505' pnpm --dir packages/db seed
```

## Deliberate deviations, recorded

- **No `AsyncLocalStorage`.** KERNEL.md §2 mentions it in addition to explicit passing; the
  P5-05 card requires "carried explicitly (no ambient globals)", and explicit passing is also
  what makes the tenant transaction helper reviewable. If a later card wants an ALS bridge it
  is additive and needs its own review.
- **`allocate()` floors the magnitude** and applies the total's sign, so a refund split cannot
  produce a positive share; the sum is exact either way.
- **The error registry lives in `packages/contracts`** because API_CONVENTIONS §5 names that
  file and frontends need the codes for their i18n keys.
