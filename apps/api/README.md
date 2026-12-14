# apps/api — the HTTP surface

Hono on Node 24, every product route under `/v1`, one error body, one request id. The contract
is the zod schema; the OpenAPI document and the typed client are generated from it, never
hand-written. Bible §9; `docs/api/API_CONVENTIONS.md`; card P5-06.

```
src/
  app.ts            createApp(options) — middleware, routes, error handling; no I/O at import
  index.ts          the app a test or the harness imports (`parseEnv` once, no connections)
  serve.ts          the process: parses env, fails closed, opens the real stack, owns shutdown
  openapi.ts        the OpenAPI 3.1 document metadata + serialiser
  http/             request id (+ path redaction), JSON logger, error mapping, realm from host,
                    policy guard (`policy-guard.ts`), route → policy manifest (`route-policies.ts`)
  routes/health.ts  /health (process only), /health/ready (DB + Valkey + queue), /healthz (M0)
  routes/auth.ts    GET /v1/auth/methods — public (a contract operation);
                    GET /v1/auth/session — the canonical protected call (policy `auth.session.read`)
  routes/events-example.ts  GET /v1/events/{eventId} — the P5-09 protected example (`event:read`)
  routes/ceremonies.ts      POST /v1/events/{eventId}/ceremonies and PATCH/DELETE
                    /v1/events/{eventId}/ceremonies/{ceremonyId} — the P5-17 "Hello module"
                    (policy `event:ceremony.create|update|delete`)
  modules/ceremonies/repository.ts  the ceremonies repository: RLS tenant context per transaction
                    (`withTenantTx`), idempotent create (`idempotency_keys`), outbox append in
                    the same transaction, soft delete + guest-tick removal, ETag content hash
  auth/             Better Auth options/model/server, password, mailer, and `principal.ts`
                    (the DB-backed policy actor resolver: memberships under RLS)
  runtime/          the stack (PostgreSQL/Valkey/BullMQ), settings reader, readiness probes,
                    PostgreSQL connectivity classification
scripts/
  emit-openapi.ts   writes docs/api/openapi.v1.json from the routes (the gate re-runs it)
```

## Run it locally

```bash
# prerequisites: PostgreSQL 17 with the P5-04 migration + P5-08a migration 002 + seed,
# Valkey on localhost:6379, and AUTH_SECRET exported (32+ characters)
DATABASE_URL=postgresql://app_api@127.0.0.1:5432/ih_p505 \
VALKEY_URL=redis://localhost:6379 \
AUTH_DEFAULT_TENANT_ID=01900000-0000-7000-8000-000000000001 \
PORT=3901 node src/serve.ts
```

`DATABASE_URL`, `VALKEY_URL`, `AUTH_SECRET` and `AUTH_DEFAULT_TENANT_ID` are required (the
process exits 1 without them); `TURNSTILE_SITE_KEY` is required in staging and production and
falls back to Cloudflare's published always-pass test key elsewhere. `AUTH_TRUSTED_ORIGINS` is
a comma-separated Origin allow-list and `AUTH_BASE_URL` is the public auth origin; both are
optional locally, and an empty allow-list fails closed.

Valkey inside WSL2 is reached as `localhost:6379` from Windows (the literal `127.0.0.1` is not
forwarded on this machine).

## The contract workflow

```bash
pnpm contracts:build   # routes -> docs/api/openapi.v1.json -> packages/contracts typed client
pnpm contracts:check   # regenerate + oasdiff breaking --fail-on ERR against the published file
```

`contracts:check` fails on a removed path, a removed response field, a narrowed type or a new
required request field inside `/v1`. Additive changes pass. A breaking change belongs in `/v2`
with the deprecation window of `API_CONVENTIONS.md` §1.

## Rules this module keeps

- **One error body.** Every failure — thrown `AppError`, validation failure, unknown route,
  unexpected exception — leaves through `errorResponse`: `{error:{code,message,details?,requestId}}`.
  A 5xx carries the registry's fixed message; no stack, cause or driver text reaches a caller.
- **Auth routes (P5-08a).** Better Auth answers `/v1/auth/*` behind the same middleware; the
  wrapper copies `X-Request-Id` onto the library's own `Response`. A thrown failure becomes the
  §9 envelope, while the library's typed 4xx bodies pass through unchanged — they are its
  client contract, and mapping them onto the registry codes belongs to P5-08b. Better Auth's
  Origin check is pinned on in tests (`advanced.disableOriginCheck: false`) because the
  library otherwise skips it when `NODE_ENV=test`.
- **`X-Request-Id`** is honoured when it is a UUID or ULID, generated otherwise, echoed on every
  response (including errors) and written into the request's log line.
- **Logs** are one JSON line per event with the request id and a path whose token/UUID/ULID
  segments are redacted — a guest link token is never logged.
- **Health.** `/health` touches nothing and answers with the database stopped. `/health/ready`
  checks PostgreSQL, Valkey and the queue, calls no third party, and fails closed: a missing or
  timed-out probe is `down` → 503 `DEPENDENCY_UNAVAILABLE`.
- **Dependencies that fail are 503, not 500.** A refused or terminated PostgreSQL connection is
  classified as a dependency failure (retryable, `Retry-After`), never as `INTERNAL`. The pool
  survives a database restart; the process does not exit.
- **`/healthz`** is M0's probe, kept additive and deliberately outside the contract document.

## Policy engine (P5-09)

- **One declaration, one enforcement point.** The matrix lives in
  `packages/core/src/kernel/security/policy.ts` (roles × actions × ownership `own` /
  `other_tenant` / `other_event`, every cell explicit, deny by default). No route implements a
  permission check: `http/policy-guard.ts` reads the request realm, the session, the actor
  (tenant + workspace roles through `CreateAppOptions.resolvePrincipal`; `serve.ts` passes
  `auth/principal.ts`, which reads `memberships` under RLS) and the ownership lookup, calls
  `can(actor, action, resource, ctx)` and refuses with the registry code — `401 UNAUTHENTICATED`
  (no session), `403 FORBIDDEN` (wrong realm, wrong tenant/event, role denied),
  `401 STEP_UP_REQUIRED` / `403 ACCESS_REASON_REQUIRED` when the rule requires them,
  `404 NOT_FOUND` for an unknown resource and `503 DEPENDENCY_UNAVAILABLE` with no auth handler.
- **Applied today** to `GET /v1/auth/session` (`auth.session.read`, self only) and the
  protected example `GET /v1/events/{eventId}` (`event:read`, workspace owner on their own
  event). `http/route-policies.ts` maps every mounted route to `public` or a declared action;
  `route-policies.test.ts` fails on a route without a policy, and `policy.matrix.test.ts`
  (126 tests, 108 generated combinations) fails on a missing row or a wrong ownership cell.
  `events.suspend` is a declared stub: admin only with step-up + `X-Access-Reason`, denied to
  every system/job actor (L-18); its staff route lands with the events module.
- **Wired in `serve.ts`:** P5-17 wires the example route's event lookup (`eventResource`) to the
  ceremonies repository now that migration 005 grants `events` SELECT to `app_api` under RLS: the
  workspace owner reads their own event (`200 {eventId}`), another host in the same tenant is
  `403 FORBIDDEN`, another tenant is `404 NOT_FOUND`. An app built without a lookup still answers
  `404` to an authenticated caller.

## Feature flags (P5-10)

- **One client, one read path.** `packages/core/src/kernel/flags/` is the OpenFeature-compatible
  provider (`resolveBooleanEvaluation` / `…String…` / `…Number…` / `…Object…`, `ResolutionDetails`,
  the standard reasons and error codes) backed by one SQL read of `feature_flags` + the
  published `flag_versions` row (`createFlagVersionStore`). The snapshot is cached **in-process
  for 15 s** (KERNEL.md §11) on the injected clock; `invalidate()` is the hook for a future
  `flag.changed` invalidation (the Redis layer and the admin write path belong to the
  `features` module).
- **Evaluation order:** tenant override (`rules.tenants[tenantId]`) → percentage rollout
  (bucket = SHA-256 of `flagKey + subjectId`, 0–99; inside the percentage is ON, outside is
  OFF) → the declared default (`feature_flags.default_value`). An unknown flag, a failed store
  read, a missing or non-PUBLISHED version, unparseable rules or a type mismatch resolves to
  the caller's **declared safe value** (`false`, OFF, for kill switches) with
  `reason: 'ERROR'` and an `errorCode` — it never throws.
- **Wired today:** `auth.facebook.enabled` (seeded default `false`, declared safe value
  `false`) gates the Facebook entry of `GET /v1/auth/methods`; a store failure or a missing
  flag client turns only Facebook off, and email+password login keeps working (AU-09).
  **CODE-1 (L-15/X-6):** the seeded default is OFF because no Facebook provider exists yet;
  the admin turns the setting (`auth.facebook_enabled`) and this kill switch on together when
  the provider card lands — so the methods endpoint offers no Facebook by default.
- **Registry + guard:** the flag catalogue, the login-method settings and CODE-1's supported-
  currency allow-list are data in `packages/contracts/src/config-registry.ts`;
  `pnpm config:check` fails on an unregistered flag key, on a registry default that differs
  from `packages/db/scripts/seed.mjs`, and on a literal user-facing string.
- **Wired in `serve.ts`:** `stack.flags` (built by `createRuntimeStack`) is passed to
  `createApp({ flags })`; evaluation failures are logged as `flags.evaluation_failed` with the
  flag key and error code only.

## Supported currencies are configuration (CODE-1 / G-02)

- **No currency list in code.** `packages/core/src/kernel/money.ts` names no currency and no
  default currency (`SUPPORTED_CURRENCIES` is gone; `money()` / `sumMoney()` take the currency
  explicitly). The allowed ISO-4217 alpha-3 codes are the `money.supported_currencies` setting
  in `platform_settings` (`value_type = JSON`), declared as `CURRENCY_SETTINGS` in
  `packages/contracts/src/config-registry.ts` (admin screen `/settings/platform`, step-up,
  seeded default `["INR"]`) and seeded by `packages/db/scripts/seed.mjs`.
- **Read path:** `runtime/currency.ts` `readCurrencyAllowList(settings)` reads the setting via
  `SettingsReader.getJson` and returns the kernel's `CurrencyAllowList`
  (`createCurrencyAllowList`); a missing row uses the registry default, a corrupt value throws
  `TypeError` (500 INTERNAL), never a silently narrowed list. `moneyFromJson(value, allowList)`
  is the wire trust boundary and rejects an unlisted currency with `VALIDATION_FAILED`
  (`details.supported` = the configured list).
- **Proven:** unit `apps/api/src/runtime/currency.test.ts` and integration
  `tests/integration/money-config.integration.test.ts` (real PostgreSQL `platform_settings`:
  seeded `["INR"]`, admin change to `["INR","USD"]` changes the verdict with no code change,
  restored in `finally`).

## Events module — functions (ceremonies), P5-17 "Hello module"

One real R1 concept through the whole machine — contract → policy → repository (RLS) → migration
005 → tests → gates. **The R1 concept:** the event's functions (a wedding's ceremonies: mehendi,
sangeet, wedding, reception) — FR-EVT-03, L-2, MR-04; `ENDPOINT_CATALOGUE_R1` §5 lines 102–104.

| Method + path (canonical) | Policy action | Contract (`packages/contracts/src/schemas/ceremonies.ts`) |
|---|---|---|
| `POST /v1/events/{eventId}/ceremonies` | `event:ceremony.create` | `CreateCeremonyRequest` → `201 Ceremony`; `Idempotency-Key` required (`K`) |
| `PATCH /v1/events/{eventId}/ceremonies/{ceremonyId}` | `event:ceremony.update` | `UpdateCeremonyRequest` → `200 Ceremony`; `If-Match` required |
| `DELETE /v1/events/{eventId}/ceremonies/{ceremonyId}` | `event:ceremony.delete` | `204`; soft delete + guest ticks removed |

- **Policy:** three new actions in `packages/core/src/kernel/security/policy.ts`, every role ×
  ownership cell explicit and deny-by-default; like `event:read`, only the workspace `owner` on
  `own` is allowed (no co-host permission names functions). The generated matrix test now runs
  **216 cells** (6 actions × 12 roles × 3 ownership) plus a ceremony-owner-only invariant.
- **Repository** (`modules/ceremonies/repository.ts`): every query runs as `app_api` inside
  `withTenantTx` (transaction-local `app.tenant_id` / `app.actor_id` / `app.actor_type`) — the
  migration-005 `tenant_isolation` policy is the second line behind the policy engine. The guard's
  ownership lookup loads the parent event (`events` SELECT, tenant-scoped by RLS); PATCH/DELETE
  additionally require the ceremony to exist in that event (uniform 404). Create runs through the
  kernel idempotency store (`idempotency_keys`, scope `events.ceremony.create:user:<id>`), so the
  ceremony row, the `event.updated` outbox row (payload carries the `X-Request-Id`) and the stored
  response commit in one transaction; a replay answers the stored body with
  `Idempotent-Replayed: true`, same key + different body is `409 IDEMPOTENCY_KEY_REUSED`.
- **ETag / If-Match:** `ceremonies` has no `lock_version` column and `schema.prisma` is
  parity-locked, so the version is a strong content hash (SHA-256 over the canonical ceremony
  JSON) returned in `ETag`; a stale `If-Match` is `412 VERSION_MISMATCH` with
  `details.currentVersion`. The PATCH transaction locks the ceremony row (`SELECT … FOR
  UPDATE`) before it computes the current ETag, so two concurrent writers with the same
  `If-Match` serialize — exactly one wins (200) and the other gets `412` (no lost update).
- **DELETE:** soft delete (`deleted_at`, DATA_MODEL §1) and `guest_ceremony_access` ticks for the
  function are removed in the same transaction; a repeat DELETE is `404 NOT_FOUND`.
- **Outbox:** `event.updated` (the events module's declared event family, MODULE_SPECS §9;
  `change: 'ceremony.created'`). No worker job subscribes to `event.updated` yet, so the real
  relay publisher claims the row and records the honest failure (`attempts`, `last_error`
  "has no declared route", `worker_outbox_unrouted_total`, AL-06 lag) — nothing is dropped. The
  integration test shows both that failure and a recording publisher stamping `published_at`
  exactly once.
- **Migration 005** (`packages/db/prisma/migrations/20261214150000_ceremony_rls_grants`): RLS +
  `app_api`-only grants on `events` (SELECT), `venues` (SELECT), `ceremonies`
  (SELECT/INSERT/UPDATE), `guest_ceremony_access` (SELECT/DELETE) — see `packages/db/README.md`.
- **Tests:** `packages/contracts/src/ceremonies.test.ts` (local time + schema shapes),
  `apps/api/src/routes/ceremonies.test.ts` (guard refusals, 400/403/404/412, headers, request id),
  `apps/api/src/policy.matrix.test.ts` (generated matrix + invariant),
  `tests/integration/ceremonies.integration.test.ts` (real PostgreSQL 17.12 + Valkey: create →
  read own → 403/404 cross-scope → 0 rows under RLS → idempotent replay → relay → PATCH If-Match →
  DELETE with ticks removed).
