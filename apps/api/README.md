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
  routes/events.ts  POST/GET /v1/events, GET/PATCH /v1/events/{eventId},
                    POST /v1/events/{eventId}/archive, GET /v1/events/{eventId}/link-lifetime,
                    GET /v1/events/{eventId}/calendar.ics — the P6-02 events core (policy
                    `event:create|read|update|archive`); replaced routes/events-example.ts
  routes/ceremonies.ts      POST /v1/events/{eventId}/ceremonies and PATCH/DELETE
                    /v1/events/{eventId}/ceremonies/{ceremonyId} — the P5-17 "Hello module"
                    (policy `event:ceremony.create|update|delete`)
  routes/me.ts      GET/PATCH /v1/me — the caller's own profile (P6-01; policy `user:read` /
                    `user:update`, self only)
  routes/invitations.ts  GET/PUT /v1/events/{eventId}/invitation/draft,
                    GET /v1/events/{eventId}/invitation/revisions,
                    POST /v1/events/{eventId}/invitation/revisions/{revisionId}/restore,
                    POST /v1/events/{eventId}/invitation/publish,
                    POST /v1/events/{eventId}/invitation/unpublish — the P6-04 studio backend
                    (policy `invitation:read|edit|publish|unpublish`)
  routes/guests.ts  GET/POST /v1/events/{eventId}/guests,
                    PATCH/DELETE /v1/events/{eventId}/guests/{guestId},
                    POST /v1/events/{eventId}/guests:bulk-delete,
                    PUT /v1/events/{eventId}/guests/{guestId}/ceremonies,
                    POST /v1/events/{eventId}/guests:set-ceremonies — the P6-05 guests core
                    (policy `guest:read|create|update|delete|ceremony.set`)
  modules/events/repository.ts  the events-core repository: RLS tenant context per transaction
                    (`withTenantTx`), idempotent create, `lock_version` If-Match (row lock +
                    bump), slug history, venue upsert/clear, link lifetime in SQL, calendar
                    data; `modules/events/ics.ts` the pure RFC 5545 builder. P6-04 adds the
                    events module's publish-state read and the DRAFT → PUBLISHED transition
                    the customization module calls inside its publish transaction
  modules/customization/repository.ts  P6-04 studio repository: RLS tenant context,
                    `withIdempotency` on publish/restore, draft ETag `"rev-<lock_version>"`
                    If-Match with `SELECT … FOR UPDATE`, template `data_schema` validation via
                    `@inv/template-runtime`, external-link allow-list check, immutable
                    `invitation_versions`, `invitation.version_published` / `invitation.unpublished`
                    outbox rows; `modules/customization/links.ts` the external-link walk
  modules/entitlements/service.ts  P6-04 `checkTemplateLicense`: the entitlements module's
                    read service publish calls (ADR-004 §3 — no cross-module join; policy
                    `entitlement:check`, entitlement SELECT only)
  modules/trust-safety/links.ts  P6-04 `loadExternalLinkAllowList` + `checkLink` against
                    `trust_safety.external_link_allowlist` (FR-CUST-11 allow-list half)
  template-runtime-react-dom-server.d.ts  type-only shim so the API project can compile
                    `@inv/template-runtime`'s barrel (its server entry imports react-dom/server)
  modules/ceremonies/repository.ts  the ceremonies repository: RLS tenant context per transaction
                    (`withTenantTx`), idempotent create (`idempotency_keys`), outbox append in
                    the same transaction, soft delete + guest-tick removal, ETag content hash
  modules/guests/repository.ts  P6-05 guests repository: RLS tenant context per transaction,
                    `withIdempotency` on create / bulk delete / bulk ticks, E.164 phone
                    normalisation (`modules/guests/phone.ts`, libphonenumber-js region IN),
                    duplicate detection (advisory lock on (event_id, phone_e164) + name+group),
                    content-hash ETag + If-Match with `SELECT … FOR UPDATE OF g`, soft delete,
                    complete tick-set replace / bulk add-remove, outbox
                    `guest.added|updated|removed|access_changed`
  modules/tenants/provisioning.ts  P6-01 host onboarding: PLATFORM tenant → PERSONAL workspace
                    → OWNER membership, idempotent and race-safe on the user row
  modules/users/repository.ts  the users module's own-profile repository (`GET`/`PATCH /v1/me`)
  auth/             Better Auth options/model/server, password, mailer, and `principal.ts`
                    (the DB-backed policy actor resolver: memberships under RLS; provisions a
                    host on the first authenticated request when no OWNER membership exists yet)
  runtime/          the stack (PostgreSQL/Valkey/BullMQ), settings reader, readiness probes,
                    PostgreSQL connectivity classification
scripts/
  emit-openapi.ts   writes docs/api/openapi.v1.json from the routes (the gate re-runs it)
  backfill-host-provisioning.ts  P6-01 one-time backfill for pre-existing PLATFORM-tenant users
                    (same `ensureHostProvisioned` function; idempotent, prints counts only)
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
  A Hono `HTTPException` thrown by the request-body parsers is mapped to its registry code
  (`400` bad JSON → `VALIDATION_FAILED`, `413` → `PAYLOAD_TOO_LARGE`, `415` non-JSON /
  untyped body → `UNSUPPORTED_MEDIA_TYPE`) instead of falling through to `500 INTERNAL`
  (P6-01R §D4); any other `HTTPException` status stays `INTERNAL`.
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
- **Applied today** to `GET /v1/auth/session` (`auth.session.read`, self only), `GET`/`PATCH
  /v1/me` (P6-01: `user:read` / `user:update`, self only), the seven events-core routes
  (P6-02: `event:create` on the caller's personal workspace; `event:read` on the collection
  and on `GET /v1/events/{eventId}`, `/link-lifetime`, `/calendar.ics`; `event:update` on
  PATCH; `event:archive` on `/archive`), the three ceremony routes (P5-17:
  `event:ceremony.create|update|delete`) and the six studio routes (P6-04: `invitation:read` on
  `GET …/invitation/draft` and `GET …/invitation/revisions`; `invitation:edit` on `PUT
  …/invitation/draft` and `POST …/invitation/revisions/{revisionId}/restore`;
  `invitation:publish` on `POST …/invitation/publish`; `invitation:unpublish` on
  `POST …/invitation/unpublish`).
  `http/route-policies.ts` maps every mounted route to `public` or a declared action;
  `route-policies.test.ts` fails on a route without a policy, and `policy.matrix.test.ts`
  (635 tests, **612 generated combinations** — 17 actions × 12 roles × 3 ownership) fails on a
  missing row or a wrong ownership cell. `events.suspend` (admin only with step-up +
  `X-Access-Reason`, denied to every system/job actor — L-18), `workspace:manage` (P6-01,
  workspace owner on their own workspace, for the P6-17 co-host cards) and `entitlement:check`
  (P6-04, the internal entitlement check publish calls — never a route) are declared stubs:
  their routes land with their modules.
- **Wired in `serve.ts`:** the events repository (P6-02, migration 006 grants under RLS) owns
  the `GET /v1/events/{eventId}` lookup now — the workspace owner reads their own event
  (`200` full event + readiness checklist), another host in the same tenant is `403 FORBIDDEN`,
  another tenant is `404 NOT_FOUND` (RLS returns 0 rows). An app built without an `events`
  repository resolves every event to `404` to an authenticated caller.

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

## Tenants + users profile (P6-01): host onboarding and `GET`/`PATCH /v1/me`

Every signed-up host gets the default PLATFORM tenant (their `users.tenant_id`, set at sign-up),
a personal workspace (`workspaces.kind = 'PERSONAL'`, `owner_user_id = the host`) and an `OWNER`
membership, so the policy engine can resolve `own` for every host route. **No migration** — the
four tables are migration-001 foundation tables already granted and RLS-protected.

| Method + path (canonical) | Policy action | Contract (`packages/contracts/src/schemas/users.ts`) |
|---|---|---|
| `GET /v1/me` | `user:read` (self only) | → `200 UserProfile` `{userId, email, emailVerified, name, phone, locale}` |
| `PATCH /v1/me` | `user:update` (self only) | `{name?, phone?, locale?}` → `200 UserProfile`; naturally idempotent (`N`); `phone: null` clears |

- **Provisioning** (`modules/tenants/provisioning.ts`, `ensureHostProvisioned`): one transaction
  that locks the user's row (`SELECT … FOR UPDATE`) — two concurrent calls (sign-up hook racing
  the first authenticated request) serialise on it, so the check-then-insert creates exactly one
  workspace and one membership — sets `app.tenant_id` / `app.actor_id` / `app.actor_type`
  transaction-locally (the `tenant_isolation` policy's `WITH CHECK` binds the INSERTs) and
  creates only what is missing (workspace first, then the OWNER membership with `event_id NULL`).
  Only users whose home tenant is `AUTH_DEFAULT_TENANT_ID` (the PLATFORM tenant) are provisioned;
  a B2B tenant user gets `null` — nothing is invented for a non-self-service host.
  **P6-01R §D1–D3 hardening:** onboarding creates and never undoes a deliberate state — a
  revoked OWNER membership (`revoked_at IS NOT NULL`, P6-17 / P6-25 own revocation) and a
  soft-deleted personal workspace are never re-created (the provisioner returns `null`; the
  resolver does not even call it for such an actor). `users.status` is checked (P6-01R §D2;
  FR-USER-04): `SUSPENDED` and `DELETED` (like `deleted_at IS NOT NULL`) are never provisioned,
  a suspended session is refused with `403 ACCOUNT_SUSPENDED`, a gone/deleted account is `401
  UNAUTHENTICATED`; `PENDING_DELETION` is the FR-USER-06 grace window and still works. Ineligible
  callers leave through a lock-free `SELECT` on `users` — no transaction, no row lock; only a
  provisioning candidate takes the `FOR UPDATE` transaction (re-checked after the lock).
  Three call sites, all idempotent: (1) the Better Auth `databaseHooks.user.create.after` hook
  (`auth/options.ts`, wired in `serve.ts`; its failure is logged `tenants.provision_failed`
  and never changes the generic 202 sign-up answer, ADR-014 §4); (2) the first authenticated
  request — `auth/principal.ts` reads the account row and the host's memberships (joined to
  live workspaces) in one read-only transaction and calls the provisioner only when the user
  is in the platform tenant, has no active personal-OWNER membership AND no personal workspace
  row has ever existed (a revoked owner, a deleted workspace, a B2B or co-host-only actor
  never enters the provisioner's write transaction); memberships are re-read after it, and an
  ordinary request costs the same single membership query as before; (3) the one-time backfill
  script `apps/api/scripts/backfill-host-provisioning.ts` for users that existed before P6-01
  (runs as `app_api`, loops every live PLATFORM-tenant user, prints counts only, re-running
  inserts nothing:
  `DATABASE_URL=… AUTH_DEFAULT_TENANT_ID=… node apps/api/scripts/backfill-host-provisioning.ts`).
- **No migration — measured state (migration 001):** `workspaces` and `memberships` are
  `ENABLE` + `FORCE ROW LEVEL SECURITY` with the `tenant_isolation` policy
  (`USING`/`WITH CHECK`: `tenant_id = app_tenant() OR app_staff_cross_tenant()`); `tenants` and
  `users` have **no RLS** (ADR-021 Amendment 1 Decision 3 — policy layer + grants); `app_api`
  holds `SELECT, INSERT, UPDATE` on all four (`tenants`, `workspaces`, `memberships`, `users`).
  The integration test re-measures all of it from `pg_class`, `pg_policies` and
  `information_schema.role_table_grants` and proves the `WITH CHECK` refuses an INSERT with a
  missing or mismatched `app.tenant_id` (`42501`).
- **Users repository** (`modules/users/repository.ts`): every statement filters
  `id = actor.userId AND tenant_id = actor.tenantId`; a session whose user row is gone is
  `401 UNAUTHENTICATED`; a `phone_e164` already held by another account is `409 DUPLICATE` with
  `details.field = "phone"` (unique index `users_phone_e164_key`); `updated_at` comes from the
  injected kernel clock. `email` is read-only here (a change needs verification, FR-USER-01);
  unknown body fields are rejected (`strictObject`).
- **Policy:** `user:read`, `user:update` (both `selfOnly: true` — every authenticated role on
  its own profile only; guest/system denied in every ownership) and `workspace:manage` (owner on
  their own workspace; declared stub, no route yet — P6-17) in
  `packages/core/src/kernel/security/policy.ts`. The guard's default self resource is used, so
  no route handler checks a permission. The matrix test now generates **324 cells**
  (9 actions × 12 roles × 3 ownership) plus P6-01 invariants.
- **Tests:** `packages/contracts/src/users.test.ts` (profile + patch body shapes),
  `apps/api/src/routes/me.test.ts` (guard refusals, 400/401/403/409/415/503, request id,
  malformed/missing/non-JSON bodies), `apps/api/src/auth/principal.test.ts` (scripted pool:
  SUSPENDED/DELETED status, revoked owner, deleted workspace, B2B, never-onboarded host),
  `apps/api/src/http/errors.test.ts` (Hono `HTTPException` → registry codes),
  `apps/api/src/policy.matrix.test.ts` (generated cells + P6-01 invariants),
  `tests/integration/tenants-provisioning.integration.test.ts` (real PostgreSQL 17.12 +
  Valkey: grants/RLS measured, sign-up hook provisioning as `app_api` under RLS, idempotent
  repeat / duplicate sign-up / three concurrent provisions, failing hook → first `/v1/me`
  provisions, a second host in the PLATFORM tenant sees none of the first host's workspace
  (own role map only, 403 on the first host's event), another tenant 404 NOT_FOUND and RLS
  0 rows, B2B user not provisioned, `/v1/me` GET/PATCH/409/400/401/403, backfill script
  idempotent; P6-01R: revoked OWNER and soft-deleted workspace never re-created, SUSPENDED →
  403 ACCOUNT_SUSPENDED / DELETED → 401 / PENDING_DELETION works, a held `FOR UPDATE` lock on
  a non-provisioned actor's `users` row does not block `GET /v1/me`, malformed/non-JSON
  `PATCH /v1/me` bodies → 400/415).

## Events core (P6-02)

Card `t_8ab1f8fc`. The workspace owner creates, reads, edits and archives events; event types
are the seeded `event_types` reference table; the host link lifetime is computed live (L-1);
the calendar is RFC 5545 (FR-EVT-06); old slugs are kept in `event_slug_history` (BR-71
family). Ceremonies (P5-17) are reused untouched.

| Method + path (canonical) | Policy action | Contract (`packages/contracts/src/schemas/events.ts`) |
|---|---|---|
| `POST /v1/events` | `event:create` (workspace owner on the personal workspace) | `{type, title, slug, startsAt{local,timeZone}, childEvent, parentalConsent?}` → `201 Event`; `Idempotency-Key` required (`K`); `ETag` = `"<lockVersion>"` |
| `GET /v1/events` | `event:read` | `?filter[status]&limit&cursor` → `200 {data[], page{nextCursor, hasMore}}`; only the workspaces where the caller is OWNER; newest first; limit 50 / max 200; undeclared params 400 |
| `GET /v1/events/{eventId}` | `event:read` | → `200 EventDetail` = event + `readiness{items[{key:'venue'|'ceremonies', done}], ready}`; `ETag` |
| `PATCH /v1/events/{eventId}` | `event:update` | partial `{type?, title?, slug?, startsAt?, endsAt?, childEvent?, parentalConsent?, venue?}`; `If-Match` required; `venue: null` clears; `mapsUrl` https only |
| `POST /v1/events/{eventId}/archive` | `event:archive` | → `200 Event` (ARCHIVED); naturally idempotent (`N`); SUSPENDED → `409 STATE_TRANSITION_INVALID` |
| `GET /v1/events/{eventId}/link-lifetime` | `event:read` | → `200 {linksEndAt}` computed at request time |
| `GET /v1/events/{eventId}/calendar.ics` | `event:read` | → `200 text/calendar; charset=utf-8` (one VEVENT per function; the event itself when it has none); `Cache-Control: private, no-store` |

- **Migration 006** (`packages/db/prisma/migrations/20261215180500_events_core_grants`):
  `event_slug_history` ENABLE + FORCE RLS + `tenant_isolation` policy (events, venues,
  ceremonies already from 005); `app_api` grants — `events` INSERT, UPDATE on top of 005's
  SELECT; `venues` INSERT, UPDATE; `event_types` SELECT only (no RLS — reference table);
  `event_slug_history` SELECT, INSERT only. `app_worker` gets exactly the events.end-scheduler
  verbs: `SELECT, UPDATE ON events` and `SELECT ON ceremonies` (the last-ceremony anchor);
  `app_report` nothing. No DELETE anywhere; the destructive-change detector stays green;
  `migrate diff --from-migrations … --to-schema` empty (fresh DB 001→006 verified).
- **`type` is the `event_types.slug`** (wedding, birthday, anniversary, baby-announcement,
  engagement, party, religious-cultural, other — seeded by `packages/db/scripts/seed.mjs`,
  idempotent, `default_features_minor` true for birthday and baby-announcement). The service
  resolves an ACTIVE row; unknown → `400 VALIDATION_FAILED` field `type`.
  `childEvent` / `parentalConsent` follow ADR-009 Amendment 2: `childEvent: true` requires
  `parentalConsent: true` at the edge; `features_minor = childEvent || type.default_features_minor`.
- **Optimistic concurrency:** `ETag` = `"<events.lock_version>"`; PATCH locks the row
  (`SELECT … FOR UPDATE`), compares `If-Match`, bumps `lock_version` — a stale value is
  `412 VERSION_MISMATCH` with `details.currentVersion`; two concurrent writers with the same
  `If-Match` serialise on the row lock (one 200, one 412 — proven 5 rounds on real PostgreSQL).
  Archive bumps `lock_version` too; archiving an already-ARCHIVED event answers 200 unchanged.
  `EVENT_LIFECYCLE_MACHINE` (`modules/events/repository.ts`, `defineMachine`): DRAFT →
  PUBLISHED/ARCHIVED/SUSPENDED; PUBLISHED → ENDED/ARCHIVED/SUSPENDED; ENDED → ARCHIVED/SUSPENDED;
  ARCHIVED and SUSPENDED terminal here (publish is P6-04; SUSPENDED / reinstate are the staff
  path, L-18).
- **Slug history (BR-71 family):** a slug change inserts the old slug into
  `event_slug_history` in the same transaction; a slug that is another event's current slug or
  any retired slug is `409 DUPLICATE {field:'slug'}` — a retired slug stays reserved so the
  old URL keeps redirecting.
- **Outbox (MODULE_SPECS §9):** `event.created` on create (in the idempotency transaction),
  `event.updated` on PATCH, `event.archived` on archive. None of the three has a declared
  route today → the relay records the honest unrouted failure (`attempts`, `last_error`,
  `worker_outbox_unrouted_total`) and never drops the row (P5-17 behaviour kept).
  `event.ended` (the end-scheduler) IS routed to `notifications.thank-you-plan`.
- **Link lifetime (L-1):** read at request time; nothing stored, nothing cached.
  `linksEndAt` = end of the local event day (the day the last ceremony ends, in
  `events.timezone`; anchor = live `max(coalesce(ceremony.ends_at, ceremony.starts_at))`,
  else `retention_anchor_at`, `ends_at`, `starts_at`) + N hours where N =
  `events.link_lifetime_override_hours` (admin-only) else the live setting
  `events.link_lifetime_hours_after_event_day` (default 24). The integration test changes
  the setting, adds a late ceremony and sets the override — the answer moves each time.
- **ICS:** `modules/events/ics.ts` is pure (UTC `DTSTART`/`DTEND` = the exact instant; the
  zone travels in `X-WR-TIMEZONE`; RFC 5545 text escaping and 75-octet folding; CRLF). The
  16-test integration file pins an exact golden file from fixed fixture ids and a fixed clock.
- **What PATCH does NOT accept yet (honest scope):** the catalogue row also names `hosts`,
  `contacts`, `privacy (publicLink, passcode)` and `RSVP settings`. The invitation/privacy/RSVP
  columns live on `invitations`, which is not granted until P6-04 (migration 007); hosts and
  contacts have no table in the schema at all. Those optional fields are added additively by
  the cards that own their tables; unknown fields are rejected (`strictObject`). `templateId?`
  on `POST /events` is the same case (`invitations.template_id`, P6-04).
- **Readiness checklist:** no baseline document fixes its item list; P6-02 derives `items[]`
  from the data this module owns (`venue`, `ceremonies`) and `ready = every item done`; later
  cards extend the list additively.
- **Tests:** `packages/contracts/src/events.test.ts` (local time + timeZone, https mapsUrl,
  slug rules, childEvent/parentalConsent, partial PATCH, list query, response shapes),
  `apps/api/src/modules/events/ics.test.ts` (golden + escaping + folding),
  `apps/api/src/routes/events.test.ts` (400/401/403/404/412 + per-route behaviour with a fake
  repository), `apps/api/src/policy.matrix.test.ts` (432 generated cells + P6-02 invariant),
  `tests/integration/events.integration.test.ts` (16 tests on real PostgreSQL 17.12 + Valkey:
  seed idempotent, create idempotent replay, lock_version lost-update 5 rounds, cross-tenant
  404/403 + RLS 0 rows + privilege matrix + WITH CHECK 42501, link-lifetime live changes, ICS
  golden, archive, slug history, `events.end-scheduler` as `app_worker` + relay route).

## Studio backend (P6-04)

Card `t_96df9f21`. The host edits an invitation draft validated against the pinned template
version's `data_schema` (If-Match, autosave), lists and restores revisions, publishes an
immutable `invitation_versions` row (outbox `invitation.version_published`) and unpublishes.
Publish requires the event's `TEMPLATE_LICENSE` entitlement (`403 ENTITLEMENT_REQUIRED`); the
tests insert a fixture entitlement row until P6-13 grants it on `order.paid`.

| Method + path (canonical) | Policy action | Contract (`packages/contracts/src/schemas/invitations.ts`) |
|---|---|---|
| `GET /v1/events/{eventId}/invitation/draft` | `invitation:read` | → `200 {invitationId, draftVersion, templateVersionId, variation, content, assets[], etag}`; `ETag` = `"rev-<draftVersion>"`; 404 when the event has no invitation |
| `PUT /v1/events/{eventId}/invitation/draft` | `invitation:edit` | full draft (`schemaVersion`/`templateId` present) or host-content patch (`hostContentPatchSchema`); `If-Match` required (`412 VERSION_MISMATCH` + `details.currentVersion`); engine validation failure → `400 VALIDATION_FAILED` (`details.fields[]`); link outside the allow-list → `422 LINK_NOT_ALLOWED` (`details.links[]`) |
| `GET /v1/events/{eventId}/invitation/revisions` | `invitation:read` | `?limit&cursor` → `200 {data[], page}` newest first — PUBLISHED versions + the current DRAFT |
| `POST /v1/events/{eventId}/invitation/revisions/{revisionId}/restore` | `invitation:edit` | `Idempotency-Key` (`K`); → `200` draft (new revision, `ETag`); unknown revision 404; restoring the current draft answers it unchanged |
| `POST /v1/events/{eventId}/invitation/publish` | `invitation:publish` | `Idempotency-Key` (`K`); `{acknowledgeLinksSent?}` → `200 {invitationVersionId, versionNo, diffSummary{previousVersionId, changedPaths, linksWarning, acknowledgeLinksSent}}`; `403 ENTITLEMENT_REQUIRED`; `422 PUBLISH_VALIDATION_FAILED`; `409 STATE_TRANSITION_INVALID`; replay `Idempotent-Replayed: true` |
| `POST /v1/events/{eventId}/invitation/unpublish` | `invitation:unpublish` | naturally idempotent (`N`); → `200 InvitationState` (`publishedVersionId: null`) |

- **Migration 007** (`packages/db/prisma/migrations/20261216120000_invitation_studio_grants`):
  ENABLE + FORCE RLS + `tenant_isolation` on `invitations`, `invitation_drafts`,
  `invitation_versions` and `entitlements`; `app_api` — `invitations` SELECT/INSERT/UPDATE,
  `invitation_drafts` SELECT/INSERT/UPDATE, `invitation_versions` **SELECT, INSERT only**
  (immutable by privilege: UPDATE/DELETE → 42501), `entitlements` SELECT only (ADR-004 §3: read
  through the entitlements module service), `templates` + `template_versions` SELECT only (the
  pinned version's manifest + data_schema for the engine validator). `app_worker` gets
  `SELECT ON invitation_versions` for `invitations.publish-fanout`; `app_report` nothing. No
  DELETE anywhere; `migrate diff --from-migrations … --to-schema` empty (fresh DB 001→007).
- **The draft.** `POST /v1/events` with the additive `templateId?` binds the `invitations` row
  and an empty `invitation_drafts` row (`content {}`, `lock_version 0`, `"rev-0"`) in the
  create transaction (the events module calls the customization service — no cross-module
  table write). `PUT` accepts the catalogue's full draft (`schemaVersion`/`templateId` present)
  and the engine's `hostContentPatchSchema` patch; both validate through
  `@inv/template-runtime` (`createHostDraft` / `applyHostEdit` → `validateHostContent`) against
  the pinned template version's `data_schema` + manifest. External links in any string are
  checked against `trust_safety.external_link_allowlist` at save and at publish; a missing
  setting means an empty allow-list (fail closed). FR-CUST-11's URL-reputation check arrives
  with P6-27 (recorded on the card).
- **Optimistic concurrency.** `ETag` = the engine's `etagForRevision(lock_version)` —
  `"rev-<n>"`. Every write locks the invitation then the draft (`SELECT … FOR UPDATE`), compares
  `If-Match`, bumps `lock_version`; two writers with the same `If-Match` serialise — one 200,
  one 412 with `details.currentVersion` (proven 5 rounds on real PostgreSQL).
- **Revisions (honest reading).** The schema has no `invitation_revisions` table (MODULE_SPECS
  §10 errata: "revisions are `invitation_drafts` and `invitation_versions`"). The revision
  history is the current draft row (`kind: 'DRAFT'`) plus every immutable published version
  (`kind: 'PUBLISHED'`). `restore` from a published version copies its content into the draft
  and bumps the draft revision (new ETag, `base_version_id` = that version); the snapshot is
  never mutated. Per-save checkpoint snapshots (FR-CUST-04 "each save = revision", config
  "last 100 checkpoints") would need a new table — recorded on the card as a gap for
  ih-architect; nothing invented.
- **Publish** runs in one `withIdempotency` transaction: entitlement check (`entitlement:check`
  inside the transaction → `403 ENTITLEMENT_REQUIRED`) → engine validation → external-link
  re-check → event DRAFT → PUBLISHED (the events module's `transitionEventToPublishedInTx`) →
  immutable `invitation_versions` row (`version_no = max + 1` under the invitation lock,
  `content_hash` = SHA-256 of the canonical content) → `invitations.published_version_id` +
  `entitlement_id` + `lock_version` → `invitation.version_published` outbox row (payload:
  `invitationVersionPublishedPayloadSchema` — ids, hash, event title, couple names,
  external links). A replay returns the stored body; the same key on another event or with
  another body is `409 IDEMPOTENCY_KEY_REUSED` (the event id is part of the hashed request).
  `diffSummary` compares against the previous version (`changedPaths` dotted paths; arrays
  compare wholesale); a republish sets `linksWarning: true` and echoes `acknowledgeLinksSent`.
  `restored_from_version_id` is set when the draft was restored from a version other than the
  previously published one.
- **Unpublish** clears `published_version_id`, bumps `invitations.lock_version` once and
  appends `invitation.unpublished` only when there was a published version; a repeat call is a
  no-op. `invitation.unpublished` has no declared relay route yet → the relay records the
  honest unrouted failure, never drops the row.
- **Worker:** `apps/worker/src/jobs/invitations/publish-fanout.ts` — registered as
  `invitations.publish-fanout` (route `invitation.version_published` already in worker.json).
  Validates the outbox envelope + payload, reads the snapshot as `app_worker` under RLS,
  checks it against the payload, then calls the **shell-warm hook** (the typed port P6-08
  supplies; the default `NOOP_SHELL_WARM_HOOK` never fakes a warm). Idempotent on the outbox
  event id (`runJobIdempotent`); a hook failure propagates and retries.
- **Tests:** `packages/contracts/src/invitations.test.ts`,
  `apps/api/src/modules/customization/links.test.ts`,
  `apps/api/src/modules/trust-safety/links.test.ts`,
  `apps/api/src/routes/invitations.test.ts` (19 route tests with a fake repository),
  `apps/worker/src/jobs/invitations/publish-fanout.test.ts`,
  `apps/api/src/policy.matrix.test.ts` (17 actions → 612 generated cells + invariants),
  `tests/integration/invitations.integration.test.ts` (11 tests on real PostgreSQL 17.12 +
  Valkey with the P6-03 fixture template package: bind on create, fixture data_schema 400,
  LINK_NOT_ALLOWED fail-closed + allow-list, revision bump, 5-round lost-update 200/412,
  entitlement 403 + fixture entitlement publish + replay + reuse 409, republish diff, restore
  flow, revisions cursor, unpublish idempotent, publish validation 422 + ARCHIVED 409, RLS +
  privilege matrix + immutable versions + WITH CHECK 42501, fanout relay + handler +
  shell-warm hook idempotency + retry).
- **Curio:** `apps/api` imports `@inv/template-runtime`'s barrel; its server entry imports
  `react-dom/server`, whose ambient declaration lives only inside the template-runtime
  tsconfig — `apps/api/src/template-runtime-react-dom-server.d.ts` is the type-only shim so
  the API typecheck compiles (the API never calls it).

## Guests core (P6-05)

Card `t_22d7ac9a`. The host adds, edits and soft-deletes guests (single and bulk); the phone is
normalised to E.164 with `libphonenumber-js` (default region IN, never a model — ADR-011 §2);
duplicate detection returns the existing guest id; the guest list carries no token fields;
per-guest function ticks are set one guest at a time or in bulk; groups are found-or-created
by name in `guest_groups`. Transliteration (§7 GET/PUT) arrives with P6-22, import with P6-23,
and there is no single-guest GET in the catalogue (G8 — list + PATCH only).

| Method + path (canonical) | Policy action | Contract (`packages/contracts/src/schemas/guests.ts`) |
|---|---|---|
| `GET /v1/events/{eventId}/guests` | `guest:read` | `?q&filter[status]&filter[group]&filter[ceremony]&sort&limit&cursor` → `{data[], page}`; sorted by `name` (`-name`, `createdAt`, `-createdAt` allowed); keyset cursor; soft-deleted guests excluded; no token/link field on `Guest` |
| `POST /v1/events/{eventId}/guests` | `guest:create` | `{name, phone?, email?, group?, ceremonyIds?[], notes?}` → `201` guest + `ETag`; `Idempotency-Key` (`K`); invalid phone → `400 VALIDATION_FAILED` field `phone`; duplicate phone or name+group → `409 DUPLICATE` with `details: {field, existingGuestId}` |
| `PATCH /v1/events/{eventId}/guests/{guestId}` | `guest:update` | partial `{name?, phone?, email?, group?, notes?}` (`null` clears); `If-Match` required on the content-hash `ETag` → `412 VERSION_MISMATCH` + `details.currentVersion`; duplicates `409 DUPLICATE` |
| `DELETE /v1/events/{eventId}/guests/{guestId}` | `guest:delete` | soft delete: `deleted_at` + `status REMOVED`, ticks removed, `guest.removed` outbox row; `204`; repeat/unknown `404` |
| `POST /v1/events/{eventId}/guests:bulk-delete` | `guest:delete` | `{guestIds[]}` → `{deleted}`; `Idempotency-Key` (`K`); unknown/already-deleted ids skipped and not counted |
| `PUT /v1/events/{eventId}/guests/{guestId}/ceremonies` | `guest:ceremony.set` | `{ceremonyIds[]}` → `{guestId, ceremonyIds}` — complete tick-set replace (`L-2`), naturally idempotent; unknown ceremony → `400` field `ceremonyIds` |
| `POST /v1/events/{eventId}/guests:set-ceremonies` | `guest:ceremony.set` | `{guestIds[], add[], remove[]}` → `{updated}` (guests whose ticks changed); `Idempotency-Key` (`K`); add ∩ remove → `400` |

- **Migration 008** (`packages/db/prisma/migrations/20261216180000_guests_core_grants`, sha256
  `7395df59…801d`): ENABLE + FORCE RLS + `tenant_isolation` on `guests` and `guest_groups`;
  `app_api` — `guests` SELECT/INSERT/UPDATE (no DELETE: soft delete), `guest_groups`
  SELECT/INSERT (no rename/delete endpoint), `guest_ceremony_access` **INSERT** (SELECT/DELETE
  from migration 005; its RLS is already on); plus the SQL draft §5 partial unique index
  `guests_event_phone_unique ON guests (event_id, phone_e164) WHERE phone_e164 IS NOT NULL
  AND deleted_at IS NULL`. `app_worker` / `app_report` get nothing.
  `migrate diff --from-migrations … --to-schema` empty (fresh DB 001→008; measured with the
  pinned Prisma 7.10.1: a raw partial index prints `-- This is an empty migration.`, exit 0 —
  Prisma does not model partial indexes, while its plain-index and extra-column controls are
  detected by the same method).
- **Phone (FR-GST-06).** `modules/guests/phone.ts`: `normalisePhoneToE164(raw)` →
  `parsePhoneNumberFromString(raw, 'IN')`, valid only, returns `parsed.number`; an invalid
  number is `400 VALIDATION_FAILED` on `phone`. `DEFAULT_PHONE_REGION = 'IN'` is the
  MODULE_SPECS §11 config value (no `guests.default_country` platform_settings row exists in
  the seeded registry; none invented).
- **Dedupe (FR-GST-07).** Backed by the migration-008 partial unique index
  `guests_event_phone_unique (event_id, phone_e164) WHERE phone_e164 IS NOT NULL AND
  deleted_at IS NULL` (SQL draft §5 lines 584–586; DATA_MODEL §6) — the database guarantee
  for every writer, including P6-23's import (ADR-011 §4) and any future job. The repository
  takes `pg_advisory_xact_lock(hashtextextended('guests.phone:<event>:<e164>'))` and SELECTs
  the existing non-deleted row first, so the normal path answers
  `409 DUPLICATE {field:'phone', existingGuestId}` without touching the constraint; the
  INSERT/UPDATE runs under a `SAVEPOINT` and a SQLSTATE 23505 on `guests_event_phone_unique`
  is mapped in the same transaction to the same 409 (it reads the conflicting non-deleted
  row). The same normalised `display_name` in the same group answers
  `{field:'name', existingGuestId}`. NULL phones never collide and a soft-deleted guest's
  phone is reusable — the index predicate. (Prisma 7.10.1 does not model partial indexes;
  measured: adding this raw index keeps `prisma migrate diff --from-migrations … --to-schema`
  empty, exit 0. P5-11's non-empty diff was the non-partial `NULLS NOT DISTINCT` unique
  index on `ledger_accounts`, `packages/db/README.md`.)
- **ETag / If-Match (P5-17 strategy).** `guests` has no `lock_version`: `ETag` =
  `"<sha256 of canonical JSON of the Guest>"`. PATCH locks the row (`SELECT … FOR UPDATE OF g`)
  before comparing the hash; two concurrent PATCHes with the same `If-Match` serialise — one
  200, one 412 with `details.currentVersion` (5 rounds on real PostgreSQL).
- **Outbox (MODULE_SPECS §11).** `guest.added` on create, `guest.updated` on PATCH (with
  `changedFields`), `guest.removed` on delete / bulk delete, `guest.access_changed` on tick
  writes — all IDs only, appended in the same transaction. `guest.added` / `guest.updated`
  route to `localization.transliterate` (P6-22); `guest.removed` (the P6-06 link-revoke input)
  and `guest.access_changed` have no declared route yet → the relay records the honest
  unrouted failure, never drops the row.
- **Policy.** Five actions `guest:read|create|update|delete|ceremony.set` declared in
  `packages/core/src/kernel/security/policy.ts`; owner × own is the single allow cell (co-host
  `guests.view`/`guests.edit` waits for P6-17's engine extension; staff read-with-reason waits
  for P6-25). Matrix: **22 actions → 792 generated cells**; 7 routes in `route-policies.ts`.
- **Tests:** `apps/api/src/modules/guests/phone.test.ts` (E.164 table cases),
  `packages/contracts/src/guests.test.ts`, `apps/api/src/routes/guests.test.ts` (route tests
  with a fake repository, incl. the `guests:bulk-delete` / `guests:set-ceremonies` custom-method
  paths), `apps/api/src/policy.matrix.test.ts` (792 cells + guest invariant),
  `tests/integration/guests.integration.test.ts` (17 tests on real PostgreSQL 17.12 + Valkey:
  create + outbox + relay, replay/reuse, invalid-phone table, duplicate phone/name, the
  partial unique index definition + `app_api` direct duplicate INSERT → 23505 + NULL and
  soft-deleted rows unconstrained, two concurrent creates of one phone → one 201 + one 409,
  a writer outside the advisory lock winning the race → the loser's 23505 mapped to 409 with
  the existing id, list q/filters/sort/cursor + no token fields, PATCH If-Match + 5-round
  race, tick replace, bulk ticks, soft delete + phone reuse, bulk delete, cross-tenant 404 /
  other-host 403 / 401 across all seven routes, RLS 0 rows + staff switch + WITH CHECK 42501
  + grant matrix).

## Personal links, public link and resolver (P6-06)

`ENDPOINT_CATALOGUE_R1` §9 lines 153–158 and §10 line 171; PHASE6-PLAN §P6-06; FR-INV-01..04,
07, 10; BR-70…78; ADR-002 §1, §5; DATA_MODEL §6. Seven routes in `src/routes/links.ts`:

- `POST /v1/events/{eventId}/links:generate` (K) — `{guestIds?}` → `201 {generated}`; more than
  500 targets → `202 {generated: 0, jobId}` enqueuing `links.generate-bulk` on the `links`
  queue (`jobId = links.generate-bulk.<Idempotency-Key>`, envelope
  `{jobVersion:1, tenantId, causationId: requestId, idempotencyKey: links:<eventId>:<key>,
  data: {eventId, guestIds | "all", requestId}}`). Guests with an ACTIVE link are skipped;
  every link pins the event's current `invitations.published_version_id` (no published version
  → `409 STATE_TRANSITION_INVALID {reason:'INVITATION_NOT_PUBLISHED'}`); a suspended/archived
  event → `409` (`EVENT_SUSPENDED` / `EVENT_ARCHIVED`). Idempotent replay returns the stored
  body (`Idempotent-Replayed: true`).
- `GET /v1/events/{eventId}/guests/{guestId}/link` — `{linkId, url, state, createdAt,
  invitationVersionId}`: the guest's latest GUEST link, token decrypted from
  `token_ciphertext` (AES-256-GCM, AAD = link id, `kid` prefix) and the read **access-logged**
  (`link_events` `PREVIEW_FETCHED` with `meta.by = 'host'` + a `link.url_read` log line with
  the link id and request id — never the token). `url` =
  `https://invite.invitationhub.store/{event-slug}/{token}` (ADR-002 Amendment 4).
- `POST /v1/events/{eventId}/guests/{guestId}/link/revoke` (N) — `{linkId, state: REVOKED,
  revokedAt}`; idempotent on an already revoked link; `link.revoked` outbox + `link_events`
  `REVOKED`.
- `POST /v1/events/{eventId}/guests/{guestId}/link/regenerate` (K) — new ACTIVE link pinned
  to the current published version; the old row becomes `SUPERSEDED` (`superseded_by_id`,
  `revoked_reason = REGENERATED`) in the same transaction; `link.superseded` + `link.created`
  outbox rows.
- `GET` / `PUT /v1/events/{eventId}/public-link` — `{url, enabled}` / `{enabled}`: one ACTIVE
  PUBLIC `guest_links` row per event (`guest_id` NULL); URL
  `https://invite.invitationhub.store/e/{token}` (the `/e/[publicCode]` route of
  FRONTEND_ARCHITECTURE §2.3); disabling revokes it (`HOST_DISABLED`); naturally idempotent.
- `GET /v1/internal/links/{token}/resolve` — service realm only. 200 ACTIVE with exactly
  `{state, eventId, invitationVersionId, og{firstName, eventTitle, imageUrl, brandLine},
  locale, promoPageKey}`; 410 variants for the other states (`REVOKED → LINK_REVOKED`,
  `SUPERSEDED → LINK_SUPERSEDED`, `ENDED → LINK_EXPIRED` with `details.promoPageKey`,
  `SUSPENDED → EVENT_ENDED`, archived event → `ENDED`); unknown **and malformed** tokens →
  the uniform `404 NOT_FOUND` (hash → one `resolve_guest_link()` call → one fixed follow-up
  query: same query count and identical body). An ACTIVE or ENDED known link appends
  `link.opened` to the outbox for `links.record-open`.

**Tokens & storage** — `packages/core/src/kernel/security/crypto.ts`:
`generateCapabilityToken()` (128 CSPRNG bits → 22-char base62), `hashCapabilityToken()`
(SHA-256, the only lookup form), `createSecretBox()` (AES-256-GCM, random 96-bit IV, `kid`
prefix `v1:<kid>:<iv|tag|ct>`, AAD = guest_link id, SC-42; key ring from
`TOKEN_ENCRYPTION_KEYS` + `TOKEN_ENCRYPTION_ACTIVE_KID` — the process-side form of RUNBOOKS
RB-06's `TOKEN_KEY_<kid>`; `serve.ts` fails closed when the ring is missing or malformed).

**Lifetime (L-1)** is computed live by the migration-009 SQL function
`resolve_guest_link(token_hash)` (SECURITY DEFINER owned by NOLOGIN `db_resolver`, fixed
`search_path = public`, no dynamic SQL, EXECUTE only `app_api`): end of the local event day
(last ceremony end, event timezone) + N hours (event override else the live setting
`events.link_lifetime_hours_after_event_day` else 24). Nothing is stored; changing the
settings row flips the resolver answer with no event write (integration-proven).

**Policy** — seven actions declared in `policy.ts`: `link:generate`, `link:read`,
`link:revoke`, `link:regenerate`, `public_link:read`, `public_link:update` (workspace owner ×
`own` only; co-host `links.share` waits P6-17 G7) and `link.resolve` (`system` actor only —
the kernel has no service actor; `src/http/service-guard.ts` checks the interim bearer
credential `INTERNAL_SERVICE_TOKEN` and then calls `can()`, G1 seam). Matrix: 29 actions →
**1044 generated cells**.

**Migration 009** `20261216210000_links_tokens_resolver` (details in `packages/db/README.md`):
`link_events` converted to monthly range partitions without any `DROP TABLE` (rename +
create partitioned parent + ATTACH the empty legacy table as the pre-2026-12 partition +
2026_12…2027_03 + `ensure_month_partition()`), partial unique index
`guest_links_one_active_per_guest`, RLS ENABLE+FORCE on `guest_links` / `guest_link_stats` /
`link_events`, the `app_api` / `app_worker` grants, and the resolver role + function.
`python -I tools/xref_check.py` stays at 0 errors.

**Guest delete** (`modules/guests/repository.ts`): a soft-deleted guest's ACTIVE link is
revoked in the same transaction (`revoked_reason = GUEST_REMOVED`, `link_events` `REVOKED`,
`link.revoked` outbox).

**Tests:** `apps/api/src/routes/links.test.ts` (route + service-guard tests with a fake
repository), `packages/contracts/src/links.test.ts`, `packages/core/src/kernel/security/
crypto.test.ts`, `apps/api/src/policy.matrix.test.ts` (+7 actions, link invariants),
`tests/integration/links.integration.test.ts` (19 tests on real PostgreSQL 17.12 + Valkey —
token format/hash-only storage, partition insert + out-of-range failure, definer rules,
grant matrix, RLS/42501, generate sync/replay/409, >500 async + `links.generate-bulk` as
`app_worker`, partial unique 23505, host link URL + access log + absent from lists,
resolver 200/410/404 + uniform body/query count/timing, live lifetime flip with no event
write, public link, guest delete revoke, revoke/regenerate, `links.record-open` via the relay
(OPENED_FIRST/OPENED/EXPIRED_OPEN + stats), `links.lifetime-transition`,
`links.lifetime-recompute`, `tokens.reencrypt`).
