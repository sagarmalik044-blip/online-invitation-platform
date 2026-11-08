# Development Standards

Owner: Agent 02. Status: Proposed (baseline v0.9). Applies to every agent and every change from Phase 5 onward. CI enforces whatever can be automated; review enforces the rest.

## 1. Repository layout

```
apps/
  web/                 Next.js customer website + guest runtime (guest origin)
    app/(marketing)/ app/(market)/ app/(host)/dashboard/ app/(host)/studio/ app/(guest)/i/[token]/
    app/api/v1/[...path]/route.ts     BFF proxy to apps/api (no logic)
  admin/               Next.js staff console + partner portal
    app/(staff)/admin/ app/(partner)/partner/ app/api/v1/[...path]/route.ts
  api/
    src/server.ts      Hono app; mounts /v1 routers, auth, webhooks, health
    src/routes/<module>.ts   thin HTTP adapters: parse → policy → module call → map result
  worker/
    src/runtime/       queue bootstrap, schedulers, outbox relay (owner: Agent 12)
    src/jobs/<queue>/<job>.ts   thin job adapters calling module functions
packages/
  core/src/kernel/     cross-cutting kernel (KERNEL.md)
  core/src/modules/<module>/   see §2
  db/                  prisma/schema.prisma, prisma/migrations/, seeds/, rls/
  contracts/           zod schemas, error registry, event contracts, OpenAPI build, typed client
  ui/                  tokens (Agent 03) + components (Agent 04)
  template-runtime/    template schema, validator, renderer, section registry
  analytics-client/    consent-aware event SDK
  config/              tsconfig, eslint, prettier, tailwind presets, dependency-cruiser
infra/                 Terraform/OpenTofu modules + environments
tests/                 e2e (Playwright), contract, load (k6), fixtures
docs/                  see MASTER_BUILD_BIBLE.md document map
```

## 2. Module folder contract

```
packages/core/src/modules/<module>/
  index.ts        Public surface: exported service functions + public types ONLY
  contracts.ts    zod input/output schemas (re-exported into packages/contracts)
  events.ts       Event names + payload schemas published; list of consumed events
  policy.ts       Authorization rules for this module's resources (allow + deny cases)
  service.ts      Business logic (pure where possible; side effects via repo/kernel)
  repo.ts         Data access to THIS module's tables only (Prisma client injected)
  config.ts       Module configuration schema (zod) + defaults
  errors.ts       Module error codes (registered in packages/contracts/src/errors)
  *.test.ts       Unit tests next to code; integration tests in __it__/
  README.md       Responsibility, owned tables, events, config, failure modes, owner agent
```

Rules:

1. Other modules import **only** `@core/modules/<module>` (resolving to `index.ts`).
2. `repo.ts` may reference only tables listed as owned in `docs/backend/MODULE_SPECS.md`.
3. Functions take an explicit `ctx: RequestContext` (actor, tenant, requestId, clock). There are no ambient globals.
4. Every exported mutating function that can be retried takes an `idempotencyKey` or is naturally idempotent, and documents which.

## 3. Naming

| Thing | Convention | Example |
|---|---|---|
| Packages | `@inv/<name>` | `@inv/contracts` |
| Modules / folders | kebab-case | `media-sales` |
| Files | kebab-case `.ts` / `.tsx`; React components PascalCase export | `guest-list.tsx` → `GuestList` |
| DB tables / columns | snake_case, plural tables | `guest_links.token_hash` |
| Prisma models | PascalCase singular with `@@map` | `GuestLink` |
| Enums | SCREAMING_SNAKE values | `PENDING_PAYMENT` |
| Domain events | `<entity>.<past_tense_verb>`, versioned payload | `order.paid` v1 |
| Error codes | `<DOMAIN>_<REASON>` | `RSVP_DEADLINE_PASSED` |
| Feature flags | `<area>.<feature>` | `gifts.upi_direct` |
| Queues / jobs | `<queue>` / `<queue>.<job>` | `media` / `media.ingest` |
| API paths | plural nouns, kebab-case | `/v1/events/{eventId}/share-batches` |
| Env vars | SCREAMING_SNAKE, prefixed per app where specific | `API_DATABASE_URL` |

## 4. TypeScript rules

- `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`.
- No `any`. `unknown` plus a zod parse at every trust boundary: HTTP input, webhook payloads, queue payloads, env, JSON columns, AI output.
- No default exports, except for Next.js route files.
- No `enum` keyword. Use `as const` objects or Prisma enums.
- Never `void` a promise or leave it floating (lint: `no-floating-promises`). Background work goes to the queue (this fixes the dropped RSVP email in Katha).
- Dates are `Date` (UTC) in the domain. Strings are used only at boundaries, ISO 8601 with offset.
- Money is never a `number` in domain code. See §8.

## 5. Errors and results

- Domain functions return `Result<T, AppError>` for **expected** failures (validation, policy deny, conflict, not found, business rule). Unexpected failures throw and are caught by the HTTP and job adapters as `INTERNAL`.
- `AppError = { code, httpStatus, retryable, message, details?, cause? }`. `message` is safe to show the user. `details` never contains secrets or other people's PII.
- **Error-code registry**: `packages/contracts/src/errors.ts`. Each entry:

```ts
RSVP_DEADLINE_PASSED: {
  httpStatus: 409,
  retryable: false,
  userMessageKey: 'rsvp.deadline_passed',   // i18n catalogue key
  owner: 'rsvp',
  since: 'v1',
}
```

  Codes are never renamed or reused. A deprecated code stays in the registry marked `deprecated: 'v2'`.
- HTTP mapping is in `API_CONVENTIONS.md` §5.

## 6. Logging and tracing

- Structured JSON (pino) to stdout, and OpenTelemetry traces and metrics through the OTLP exporter.
- **Required fields:**
  - `ts`, `level`, `service`, `env`, `version`;
  - `requestId`, `traceId`, `spanId`;
  - `tenantId`;
  - `actorType` (`user|staff|partner|guest|system`) and `actorId` (hashed for guests);
  - `module`, `op`, `durationMs`, `outcome`, `errorCode`.
- **Never log:**
  - tokens (guest link tokens, session IDs, API keys);
  - passwords or OTPs;
  - full phone numbers or emails (log `phone_last4` or a hash);
  - payment payloads beyond provider IDs and amounts;
  - AI prompts or outputs that contain guest PII.
  A redaction middleware enforces this, and a test asserts it.
- Every log line inside a request or job carries the propagated `requestId`. Jobs carry the `requestId` of the request that enqueued them as `causationId`.

## 7. Configuration and secrets

- Each app has `src/config.ts`, a zod schema parsed once at startup. **Invalid or missing configuration means the process refuses to start.** Fail closed. This fixes Katha findings S-2 and S-9.
- `NODE_ENV=production` forbids:
  - payment sandbox keys;
  - `DEMO_MODE`;
  - default or placeholder secrets;
  - wildcard CORS.
  A dedicated test enforces each.
- Secrets come from the secrets manager (ADR-013) and are injected as environment variables at runtime. They are never in the repo, images, logs or agent messages. `.env.example` lists names only.
- Business configuration (prices, commissions, shares, tax rules) is **not** environment configuration. It lives in versioned database tables (ADR-008).

## 8. Money and time

- **Money:** `Money = { amountMinor: bigint, currency: 'INR' | ... }` from `kernel/money`.
  - Operations: `add`, `sub`, `mulBps(bps)` (floor), `allocate(total, bpsShares[])` (floor each share; the remainder goes to the designated remainder account, normally the platform), `format(locale)`.
  - Rates are integer basis points (0-10000).
  - Floats are banned in money code by a lint rule on `kernel/money` imports and `**/modules/{orders,payments,ledger,promotions,gifts,media-sales,commissions,payouts}/**`.
- **Time:** store UTC (`timestamptz`), and store an IANA timezone on the event.
  - Convert only for display or for building local schedules.
  - Use `kernel/clock` (`now()`) everywhere, never `new Date()` in domain code, so tests can freeze time.
  - Deadlines are compared in UTC.

## 9. Testing conventions per layer

| Layer | Where | Rules |
|---|---|---|
| Unit | `*.test.ts` beside code | Pure logic, fake clock, no network. Money/rules code needs ≥ 95% branch coverage and property tests (`fast-check`) for allocation and stacking. |
| Integration | `__it__/*.it.test.ts` | Testcontainers Postgres + Redis, real migrations, real RLS. One test per repository method and per policy branch (allow + deny + cross-tenant). |
| Contract | `tests/contract` | The OpenAPI diff against `main` must be additive within `/v1`. The typed client compiles against the spec. |
| Event contract | `packages/contracts` tests | Every published event payload validates. Consumers are tested against the contract fixtures. |
| E2E | `tests/e2e` (Playwright) | Journeys UJ-01..05 and UJ-09..12. Mobile emulation and WebKit included. Seeded synthetic data only. |
| Load | `tests/load` (k6) | Profiles LT-01..06 (NFR-SC-06). Results are committed as reports. |
| Accessibility | Playwright + axe | Zero serious or critical violations on gated routes. |

Test data is synthetic. Production data never goes into tests or lower environments.

## 10. Pull request checklist

- [ ] The ticket ID (`T-xxx`) and FR/NFR IDs are in the title or body.
- [ ] Only files owned by the author agent changed, or a coordination ticket is linked.
- [ ] Contracts changed? Additive only, or a new version plus migration plan. Agent 02 has reviewed.
- [ ] Migration? Expand/contract step identified, rollback/restore noted, Agent 06 has reviewed.
- [ ] Money touched? Agent 08 reviewed. Idempotency and ledger journal covered by tests.
- [ ] Auth, links, uploads, guest data or payments touched? Agent 10 reviewed.
- [ ] Policy allow/deny tests added, including cross-tenant.
- [ ] Failure paths handled and tested. No floating promises.
- [ ] Logs carry no PII or secrets. Metrics and alerts added for new jobs and endpoints.
- [ ] Docs updated (module README, API catalogue, `MODULE_SPECS.md`) and changelog entry added.
- [ ] `pnpm lint typecheck test depcruise` all pass locally and in CI.

## 11. Agent hand-off report template

```
Ticket: T-xxx     Agent: NN     Date: YYYY-MM-DD
Summary: one or two sentences.
Files changed: path list (grouped by package)
Contracts: none | <name> v<n> (additive | new version)
Migrations: none | <name> (expand | contract), restore plan: ...
Tests run: command → result (pass/fail counts); coverage for money/rules code
Manual verification: what was checked, where (env, device)
Known limitations: ...
Unresolved issues / risks: ...
Follow-up tickets proposed: T-... (owner)
```

The orchestrator appends a one-line summary of each hand-off to `docs/orchestration/AGENT_COMMUNICATION_LOG.md`.

## 12. dependency-cruiser rule set (intended configuration)

```js
// packages/config/dependency-cruiser.cjs
const MONEY = '(orders|payments|ledger|promotions|gifts|media-sales|affiliates|commissions|payouts)';
module.exports = {
  forbidden: [
    { name: 'no-module-internals', severity: 'error',
      comment: 'Import other modules only through their index.ts',
      from: { path: '^packages/core/src/modules/([^/]+)/' },
      to: { path: '^packages/core/src/modules/([^/]+)/(?!index\\.ts$)', pathNot: '^packages/core/src/modules/$1/' } },
    { name: 'ai-never-touches-money', severity: 'error',
      from: { path: '^packages/core/src/modules/ai/' },
      to: { path: `^packages/core/src/modules/${MONEY}/` } },
    { name: 'product-core-never-imports-money', severity: 'error',
      from: { path: '^packages/core/src/modules/(templates|customization|events|guests|invitations|rsvp|media|social|notifications|influencers)/' },
      to: { path: `^packages/core/src/modules/${MONEY}/` } },
    { name: 'foundation-is-bottom', severity: 'error',
      from: { path: '^packages/core/src/modules/(auth|users|tenants|audit|features|entitlements|privacy)/' },
      to: { path: '^packages/core/src/modules/(?!(auth|users|tenants|audit|features|entitlements|privacy)/)' } },
    { name: 'ledger-calls-nothing', severity: 'error',
      from: { path: '^packages/core/src/modules/ledger/' },
      to: { path: '^packages/core/src/modules/(?!ledger/)' } },
    { name: 'kernel-is-leaf', severity: 'error',
      from: { path: '^packages/core/src/kernel/' }, to: { path: '^packages/core/src/modules/' } },
    { name: 'frontends-never-touch-core-or-db', severity: 'error',
      from: { path: '^apps/(web|admin)/' }, to: { path: '^packages/(core|db)/' } },
    { name: 'only-core-touches-db', severity: 'error',
      from: { pathNot: '^packages/(core|db)/' }, to: { path: '^packages/db/' } },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: { tsConfig: { fileName: 'tsconfig.base.json' }, doNotFollow: { path: 'node_modules' } },
};
```

The per-module allow-list in `SYSTEM_ARCHITECTURE.md` §3 is then encoded as additional `allowed` rules once the modules exist. A rule is never loosened without an ADR.
