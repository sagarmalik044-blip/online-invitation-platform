# Cross-cutting Kernel Specification

Owner: Agent 02. The security parts (`policy`, `crypto`) are owned by Agent 10. Status: Proposed. Location: `packages/core/src/kernel/`.

The kernel imports no domain module. Every module and both runtimes (`apps/api`, `apps/worker`) use it.

## 1. Identifiers (`kernel/ids`)

- **Primary keys** are UUIDv7: time-ordered, which is good for B-tree locality, and generated in the application with `uuidv7()`. They are stored as Postgres `uuid`.
- **Public identifiers are separate** from primary keys wherever they are exposed:

| Identifier | Format |
|---|---|
| Event slug (decorative) | kebab-case |
| Order number | `ORD-YYMMDD-XXXXXX`, base32 Crockford |
| Invoice number | Sequential per financial year and GSTIN, generated in-transaction from a counter table |
| Link token | Issued as 22-char base62, 128-bit CSPRNG (ADR-002). The resolver also **accepts** legacy 24-char base64url, 144-bit Katha tokens (ADR-002 Amendment 2). Both are looked up by SHA-256 hash. |

- **Branded types** stop IDs from being mixed: `type EventId = string & { __brand: 'EventId' }`.

## 2. Request context (`kernel/context`)

```ts
interface RequestContext {
  requestId: string;          // from X-Request-Id or generated
  causationId?: string;       // requestId/eventId that caused this job
  traceId: string;            // OpenTelemetry
  realm: 'customer' | 'staff' | 'partner' | 'guest' | 'system';
  actor: Actor;               // see §8
  tenantId: TenantId;         // resolved from the actor or resource; default platform tenant for B2C
  locale: string;
  clock: Clock;
  ipCoarse?: string;          // never the raw IP beyond the rate-limit layer
}
```

- The context is carried with `AsyncLocalStorage` and also passed explicitly to service functions.
- The DB layer opens each transaction with:
  - `SET LOCAL app.tenant_id = $1`
  - `SET LOCAL app.actor_id = $2`
  - `SET LOCAL app.actor_type = $3`

  RLS policies use these settings (ADR-005). The Prisma 7 client extension that does this is validated by a Phase 5 spike.

## 3. Result and AppError (`kernel/result`)

```ts
type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };
interface AppError { code: ErrorCode; httpStatus: number; retryable: boolean; message: string; details?: Record<string, unknown>; cause?: unknown }
```

- The helpers are `ok()`, `err(code, details?)`, `andThen`, `mapErr`, and `unwrapOrThrow` (adapters only).
- `err()` reads `httpStatus`, `retryable` and the i18n key from the registry in `packages/contracts/src/errors.ts`, which keeps error behaviour consistent.

## 4. Idempotency store (`kernel/idempotency`)

```sql
CREATE TABLE idempotency_keys (
  scope          text        NOT NULL,       -- e.g. 'orders.create', 'imports.commit'
  key            text        NOT NULL,       -- client Idempotency-Key or derived key
  actor_id       uuid        NOT NULL,
  request_hash   bytea       NOT NULL,       -- SHA-256 of canonical request body
  status         text        NOT NULL,       -- IN_PROGRESS | COMPLETED | FAILED_RETRYABLE
  response_code  int,
  response_body  jsonb,                      -- stored result (no secrets)
  locked_until   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL,
  PRIMARY KEY (scope, actor_id, key)
);
```

How a call proceeds:

1. **First call:** insert `IN_PROGRESS` with `locked_until = now() + 30s`, run the operation, then store `COMPLETED` with the response.
2. **Same key, same hash, `COMPLETED`:** return the stored response with header `Idempotent-Replayed: true`.
3. **Same key, different hash:** `409 IDEMPOTENCY_KEY_REUSED`.
4. **Same key, `IN_PROGRESS`, lock still held:** `409 IDEMPOTENCY_IN_PROGRESS` with `Retry-After: 2`.
5. **Lock expired:** treated as retryable and taken over.

TTL is 24 h by default and 7 days for money scopes. A retention job purges expired rows.

**Derived keys** are used by internal and job flows that have no client key:

| Source | Derived key |
|---|---|
| Webhooks | provider event ID |
| Payouts | `payout:{payoutId}` (also sent to the provider as `X-Payout-Idempotency`) |
| Ledger | journal key `{sourceType}:{sourceId}:{journalType}` |

## 5. Transactional outbox (`kernel/outbox`)

```sql
CREATE TABLE outbox (
  id            uuid PRIMARY KEY,             -- UUIDv7 = event id
  aggregate     text NOT NULL,                -- 'order', 'guest', ...
  aggregate_id  uuid NOT NULL,
  event_type    text NOT NULL,                -- 'order.paid'
  event_version int  NOT NULL,
  tenant_id     uuid NOT NULL,
  payload       jsonb NOT NULL,               -- validated against packages/contracts schema
  causation_id  text,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz,
  attempts      int NOT NULL DEFAULT 0
);
CREATE INDEX outbox_unpublished ON outbox (occurred_at) WHERE published_at IS NULL;
```

- **Write:** `outbox.add(tx, event)` runs inside the same Prisma transaction as the state change. There is no other way to publish a domain event.
- **Relay** (`apps/worker/src/runtime/outbox-relay`):
  1. Poll `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 500` every 250 ms; Postgres `LISTEN/NOTIFY` wakes it sooner.
  2. Publish to BullMQ topic queues by `event_type`.
  3. Set `published_at`.
  4. Rows older than 7 days and published are archived or purged.
- **Ordering:** guaranteed per `aggregate_id`. The relay publishes in `occurred_at` order per aggregate, and consumers needing strict order use the `group` option keyed by `aggregate_id`. There is no global order.
- **Delivery is at-least-once.** Consumers dedupe through `processed_events (consumer, event_id)` with a primary key, inserted in the consumer's own transaction.
- **Alerts:** an unpublished outbox row older than 60 s, or `attempts > 5`.

## 6. State machine helper (`kernel/state`)

```ts
const OrderSM = defineMachine('order', {
  DRAFT: ['PENDING_PAYMENT', 'CANCELLED'],
  PENDING_PAYMENT: ['PAID', 'EXPIRED', 'CANCELLED'],
  PAID: ['PART_REFUNDED', 'REFUNDED'],
  PART_REFUNDED: ['PART_REFUNDED', 'REFUNDED'],
});
// transition(tx, OrderSM, entity, 'PAID', { reason, actor }) →
//   UPDATE ... SET status=$to, version=version+1 WHERE id=$id AND status=$from AND version=$v
//   (0 rows → CONFLICT); writes audit + history row
```

- Transitions use compare-and-set on `(status, version)` in a single statement.
- Illegal transitions return `STATE_TRANSITION_INVALID`.
- Every machine has a `*_status_history` table (or uses `audit_log` for low-volume entities) recording `from`, `to`, `actor`, `reason`, `at` and `requestId`.
- The machines are declared once in `packages/contracts` so admin UIs can render allowed actions. The canonical list is in ADR-008 §6, plus Event, Invitation, GuestLink, ImportBatch, MediaItem and Template version.

## 7. Money (`kernel/money`)

- The type is `Money { amountMinor: bigint; currency: CurrencyCode }`. Paise for INR.
- `mulBps(m, bps)` returns `floor(amount × bps / 10000)`.
- `allocate(total, [{account, bps}], remainderTo)` floors each share and puts the remainder on `remainderTo`. A property test asserts `Σ shares + remainder = total` for random inputs.
- Tax lines come from `tax_rules` versions. The kernel only provides `applyRateBps` and rounding modes (`FLOOR`, `HALF_UP`), chosen per tax rule.
- JSON serialisation is a string (`"199900"`). JavaScript `number` is never used.

## 8. Clock (`kernel/clock`)

- `interface Clock { now(): Date }`, with `SystemClock` in production and `FixedClock` / `AdvancingClock` in tests.
- Domain code must use `ctx.clock.now()`. Lint bans `new Date()` and `Date.now()` in `packages/core/src/modules/**`.

## 9. Policy engine (`kernel/security/policy`, owner Agent 10)

```ts
type Actor =
  | { type: 'user'; userId: UserId; tenantId: TenantId; workspaceRoles: Record<WorkspaceId, 'owner'|'co_host'|'viewer'> }
  | { type: 'staff'; staffId: UserId; roles: StaffRole[]; mfa: true; stepUpAt?: Date }
  | { type: 'partner'; influencerId: InfluencerId; userId: UserId; payoutsEnabled: boolean }
  | { type: 'guest'; linkId: LinkId; guestId: GuestId; eventId: EventId; capabilities: GuestCapability[] }
  | { type: 'system'; job: string };

interface ResourceRef { type: string; id?: string; tenantId: TenantId; workspaceId?: WorkspaceId; eventId?: EventId; ownerId?: string }

can(actor: Actor, action: `${string}:${string}`, resource: ResourceRef, ctx: RequestContext): Decision
// Decision = { allow: true } | { allow: false; reason: string }
```

- Each module registers rules in its `policy.ts` with `definePolicy('guests', { 'guest:read': rule, ... })`.
- Rules are pure functions of `(actor, resource, ctx)`. No I/O: the resource attributes needed must be loaded first.
- The default is deny. An unknown action means deny plus an error log.
- Staff actions on customer resources need an explicit permission. The rule returns `allow` with `audit: { reason required }`, and the adapter refuses to proceed without `X-Access-Reason`.
- Step-up: actions tagged `sensitive` need `stepUpAt` within 10 minutes (ADR-014 §6).
- Tests: every rule has allow, deny and cross-tenant cases. A generated matrix test enumerates role × action × ownership.

## 10. Resilience helpers (`kernel/resilience`)

| Helper | Behaviour | Defaults |
|---|---|---|
| `withTimeout(fn, ms)` | AbortSignal-based | 5 s for provider calls; 30 s for AI; guest-view upstream budget 300 ms |
| `retry(fn, {attempts, base, max, jitter})` | Exponential backoff with full jitter, retrying only `retryable` errors | 3 attempts, 200 ms base, 5 s cap |
| `circuitBreaker(name, {failureRate, window, cooldown})` | Opens on a 50% failure rate over 20 calls in 30 s, half-opens after 30 s. State is in Redis so all instances share it. | Per external dependency |
| `bulkhead(name, maxConcurrent)` | Caps concurrent calls to one dependency per instance | AI 8, video 4, email 16 |
| `rateLimit(key, class)` | Redis sliding window. The class table is in `API_CONVENTIONS.md` §7. | n/a |

Every breaker state change emits a metric, and an open breaker raises an alert.

## 11. Feature-flag client (`kernel/flags`)

```ts
flags.bool(key: FlagKey, ctx, fallback: boolean): Promise<boolean>
flags.variant<T>(key: FlagKey, ctx, fallback: T): Promise<T>
```

- It implements the OpenFeature provider interface backed by the `features` module.
- Evaluated flag versions are cached in-process for 15 s and in Redis, with pub/sub invalidation on `flag.changed`.
- Targeting inputs are `tenantId`, `userId`, segment, environment and a percentage hash of `flagKey + subjectId`.
- If evaluation fails, the code-declared `fallback` is used (fail-safe). The fallback is always the **safe** value for kill switches.
- Flags never mutate stored records (FR-FF-05). They gate behaviour only.

## 12. Audit client (`kernel/audit` facade → `audit` module)

`audit.record(tx, { action, target, before?, after?, reason?, sensitive? })` writes to the append-only `audit_log` in the caller's transaction.

- `before` and `after` are redacted by field-classification metadata: no secrets, no full phone numbers or emails.
- Sensitive reads (staff viewing guest lists or financial reports) use `audit.recordAccess()` (FR-AUD-03).

## 13. Crypto helpers (`kernel/security/crypto`, owner Agent 10)

- `token.generate(128)`, `token.hash(token)` (SHA-256), and `secretBox.encrypt(plaintext, aad)` / `decrypt` (AES-256-GCM, random 96-bit IV, `kid` prefix, AAD = `linkId`).
- Keys are loaded by `kid` from the secrets manager.
- `password.hash` / `verify` use argon2id, with a legacy scrypt verifier for migrated Katha users (ADR-014 §5).
- All comparisons of secrets use `timingSafeEqual`.
