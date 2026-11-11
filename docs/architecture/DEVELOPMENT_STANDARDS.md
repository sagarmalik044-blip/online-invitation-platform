# Development Standards

Owner: Agent 02. Status: Proposed (baseline v1.0 candidate, updated for T-029). Applies to every agent and every change from Phase 5 onward. CI enforces whatever can be automated; review enforces the rest.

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
  config/              tsconfig, eslint, prettier, tailwind presets, dependency-cruiser, config-registry check
  core/src/adapters/   provider ports (PaymentProvider, VerificationProvider, ...) and their implementations
infra/                 OpenTofu modules + environments (Oracle, Lightsail, AWS behind the same interfaces)
  compose/             Docker Compose stack for the near-free stage (one ARM VM)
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
- Never `void` a promise or leave it floating (lint: `no-floating-promises`). Background work goes to the queue.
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

- Each app has `src/config.ts`, a zod schema parsed once at startup. **Invalid or missing configuration means the process refuses to start.** Fail closed.
- `NODE_ENV=production` forbids:
  - payment sandbox keys;
  - `DEMO_MODE`;
  - default or placeholder secrets;
  - wildcard CORS.
  A dedicated test enforces each.
- Secrets come from the secrets manager (ADR-013) and are injected as environment variables at runtime. They are never in the repo, images, logs or agent messages. `.env.example` lists names only.
- Business configuration (prices, commissions, shares, fees, tax rules) is **not** environment configuration. It lives in versioned database tables (ADR-008). Environment configuration holds only infrastructure wiring and secrets; everything a person might want to change is admin-managed (§13).

## 8. Money and time

- **Money:** `Money = { amountMinor: bigint, currency: 'INR' | ... }` from `kernel/money`.
  - Operations: `add`, `sub`, `mulBps(bps)` (floor), `allocate(total, bpsShares[])` (floor each share; the remainder goes to the designated remainder account, normally the platform), `format(locale)`.
  - Rates are integer basis points (0-10000).
  - Floats are banned in money code by a lint rule on `kernel/money` imports and `**/modules/{orders,payments,ledger,promotions,gifts,media-sales,commissions,payouts,growth}/**` (`growth` holds host reward credits).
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
| E2E | `tests/e2e` (Playwright) | Journeys UJ-01..06 and UJ-08..12 (`docs/testing/TEST_STRATEGY.md` is authoritative). Mobile emulation and WebKit included. Seeded synthetic data only. |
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
- [ ] Nothing hard-coded (§13): new texts are translation keys, new values and toggles are registered in the config registry with an admin screen, and `pnpm config:check` passes.
- [ ] Container images still build and pass smoke tests on both arm64 and amd64 (§14).
- [ ] Docs updated (module README, API catalogue, `MODULE_SPECS.md`) and changelog entry added.
- [ ] `pnpm lint typecheck test depcruise config:check` all pass locally and in CI.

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
      from: { path: '^packages/core/src/modules/(templates|customization|events|guests|invitations|rsvp|media|social|notifications|influencers|trust-safety|growth)/' },
      to: { path: `^packages/core/src/modules/${MONEY}/` } },
    { name: 'foundation-is-bottom', severity: 'error',
      from: { path: '^packages/core/src/modules/(auth|users|tenants|audit|features|entitlements|privacy|localization)/' },
      to: { path: '^packages/core/src/modules/(?!(auth|users|tenants|audit|features|entitlements|privacy|localization)/)' } },
    { name: 'growth-calls-only-foundation', severity: 'error',
      from: { path: '^packages/core/src/modules/growth/' },
      to: { path: '^packages/core/src/modules/(?!(growth|auth|users|tenants|audit|features|entitlements|privacy|localization)/)' } },
    { name: 'concrete-providers-only-via-adapters', severity: 'error',
      comment: 'Modules use provider ports; concrete SDKs are imported only inside packages/core/src/adapters (R-1, R-3)',
      from: { path: '^packages/core/src/(modules|kernel)/' },
      to: { path: 'node_modules/(cashfree-pg|razorpay|payu-websdk|@aws-sdk/client-ses|resend)/' } },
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

The per-module allow-list in `SYSTEM_ARCHITECTURE.md` §3 is then encoded as additional `allowed` rules once the modules exist. A rule is never loosened without an ADR. The SDK package names in `concrete-providers-only-via-adapters` are placeholders, fixed when the adapters are written.

Rules that dependency-cruiser cannot express are enforced by tests:

- `risk` calls only read interfaces plus `events.suspend`, and a policy test proves that `events.suspend` is denied to every system or job actor (the system never stops an event, L-18).
- `trust-safety` calls only `ai.classifyImage` in `ai`; `localization` never imports `ai` (it uses a job and an event).

## 13. Nothing hard-coded (owner rule R-1)

**Rule.** Every text, offer, price, commission, fee, hook, toggle, threshold, language and provider is changeable, can be switched off, or can be removed from the admin portal or configuration, **without a code change or a deploy** (`OWNER_DECISIONS.md` R-1). Code holds behaviour; values are data.

**Where each kind of value lives:**

| Kind of value | Source of truth | Examples |
|---|---|---|
| On/off behaviour, rollout, kill switches | Feature flags (`features`, ADR-012) | Shagun, gallery uploads, music, reminders, thank-you, co-hosts, payout AUTO mode availability, AI crawler access, each login method, each gateway |
| Money values | Versioned business-config tables of the owning money module (ADR-008); every transaction stores the version it used | Prices and MRP, promotions, coupons, commission rates, payout transfer fee, TDS and GST rules, reward credits |
| Operational settings | Versioned settings owned by the module, edited from admin and read at request time with a short cache (≤ 60 s) | Link lifetime, retention defaults, reminder bounds, soft-limit thresholds and risk weights, gateway routing, Turnstile behaviour, payout mode |
| Content | `localization` (translations) and `growth` (hooks, promo pages); templates and music as data | Every UI string, email and message template, hook text, promo page blocks, legal page versions |
| Languages | `localization.languages` rows | Launch set of 7; new languages added from admin |
| Providers | Provider ports (`packages/core/src/adapters/`) chosen by admin configuration; credentials in the secrets manager | Payment gateways and routing, verification, email, AI models, CSAM hash list |

**Coding rules:**

1. **No literal user-facing text** in code. Components, emails, notifications and error messages use translation keys (`t('rsvp.deadline_passed')`). Error codes carry `userMessageKey` (§5).
2. **No literal business values.** No prices, percentages, fees, limits, durations or thresholds as constants in domain code. Read them through the owning module's config or settings interface. `0` and `1` in arithmetic are fine.
3. **No provider names in domain logic.** Modules call ports; the concrete provider comes from configuration. Adding or switching a provider never changes module code (owner rules R-2, R-3).
4. **Every new feature gets a flag and a kill switch** at birth, registered with its owner and default.
5. **Defaults are seed data, not constants.** Default values (24 h link lifetime, 180 days guest data, 7-day refund, 13 months raw analytics) ship as seed rows in migrations. The only code-level fallback allowed is the flag's safe fallback (off or deny, `KERNEL.md` §11).
6. **Legal floors are validated bounds.** Values with a legal minimum (retention where the law requires erasure, IT Rules SLA timers, TDS) are still configuration, but the admin cannot set them outside the legal bound. The bound cites its legal source, and changing it needs counsel ⚖ and an ADR.
7. **Every change is versioned and audited** with actor, reason and timestamp, and can be rolled back.
8. **Every configurable value has an admin screen** (or a documented admin API) before its feature ships.

**Config registry.** `packages/contracts/src/config-registry.ts` lists every flag key, setting key, translation namespace and provider port with: owner module, type and validation bounds, default seed, admin screen route, and whether a change needs step-up or maker-checker.

**CI checks (`pnpm config:check`, run in CI on every PR):**

| Check | How | Fails when |
|---|---|---|
| Unknown keys | Static scan of `flags.bool/variant(...)`, `settings.get(...)` and `t(...)` calls against the config registry and translation catalogue | A key is used but not registered, or registered without an admin screen |
| Literal user text | ESLint rule `inv/no-literal-ui-text` on JSX text and on `alt`, `title`, `placeholder`, `aria-label` attributes, and on `message`/`subject` fields in notification code | A string literal reaches the UI or a message outside `t()` |
| Literal business values | ESLint rule `inv/no-magic-business-values` on money, promotions, payouts, risk, notifications and events modules: numeric literals other than 0/1, `₹`, `%` and duration literals | A business value is hard-coded. Exceptions need an inline justification and an allow-list entry reviewed by Agent 02. |
| Provider coupling | dependency-cruiser `concrete-providers-only-via-adapters` (§12) | A module imports a provider SDK directly |
| Translation completeness | Every key used in code exists for all 7 launch languages, or has an explicit fallback marker | A launch language is missing a key on a guest-facing page |
| Seeded defaults | Each registry entry has a seed row in migrations | A setting has no default |

A ratchet file records existing exceptions, and the count may only go down.

## 14. Container builds: multi-arch (ARM64 + AMD64)

Production starts on an Oracle Ampere (ARM64) VM, and later stages may run on AMD64 (Lightsail, AWS). The **same images** must run on both, so a move never needs a rebuild (ADR-001 Amendment 2, ADR-013 Amendment 3, `HOSTING_COMPARISON.md` §9.9).

- **One manifest list per image.** Every deployable (web, admin, api, worker) is built with `docker buildx build --platform linux/arm64,linux/amd64` and pushed as a single multi-arch tag. The image is tagged with the git SHA and referenced by digest in deployments.
- **Native builds where possible.** CI builds each architecture on a native runner when one is available, and falls back to QEMU emulation otherwise. Emulated builds are slower but must produce the same result.
- **Base images** are pinned by digest and must publish both architectures. Node and Postgres 17 versions match across environments.
- **Native dependencies are checked for arm64:** sharp (libvips), argon2, the Prisma engines (`binaryTargets` include `linux-arm64-openssl-3.0.x` and the amd64 target), ClamAV, and any image or crypto library. A dependency without an arm64 build is not accepted.
- **Tests on both architectures.** Unit and integration tests run on amd64 in CI. A smoke suite (health, guest-view, a checkout in sandbox, an image ingest and scan) runs against the arm64 image before every release.
- **Scanning and SBOM per architecture.** Container vulnerability scans and SBOMs are produced for each platform in the manifest; a critical finding on either blocks the release.
- **The Compose stack and the OpenTofu modules** reference images by digest only, never by `latest`.
