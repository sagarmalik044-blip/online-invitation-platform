# apps/worker — worker skeleton (P5-07)

One worker process type hosts every queue (QUEUES_AND_JOBS, "Queues, workers and code
location"): BullMQ consumers on Valkey, the transactional-outbox relay, the DLQ handling and
the repeatable-job schedulers. Runtime code is `src/runtime/**` (ih-devops claim); product job
adapters land in `src/jobs/<queue>/<job>.ts` with their module cards and register in
`src/main.ts`.

## What runs

| Piece | File | Contract |
|---|---|---|
| Process entry | `src/main.ts` | `node src/main.ts` (Node 24 type stripping); env parsed once, fails closed |
| Configuration | `config/worker.json` + `src/config/worker-config.ts` | **data, not code** (R-1): queue names, attempts, timeouts, concurrency, cron/every schedules, relay numbers, drain budget |
| Outbox relay | `src/runtime/outbox-relay.ts` | kernel `relayOutboxOnce`: `FOR UPDATE SKIP LOCKED`, publish, stamp `published_at` in one transaction; `jobId = <eventId>.<job>`; poll 250 ms + `LISTEN outbox_new` |
| Queues/workers | `src/runtime/worker-host.ts` | one Worker per queue that has a handler; declared per-job timeout; non-retryable `AppError` → immediate DLQ |
| DLQ | `src/runtime/dlq.ts` + host | `<queue>.dlq`, original payload retained, metric per queue/job/reason |
| Schedulers | `src/runtime/schedulers.ts` | BullMQ job schedulers; Redis leader lock + atomic `upsertJobScheduler` |
| Shutdown | `src/runtime/runtime.ts` + host | stop schedulers/relay → stop intake → drain ≤ configured 30 s (CI_CD §7 step 4 budget: ≤ 60 s) |
| Metrics | `src/runtime/metrics.ts`, `metrics-server.ts` | Prometheus text on `127.0.0.1:WORKER_METRICS_PORT/metrics` (default 9464) |
| Feature flags | `@inv/core` `kernel/flags` wired in `src/runtime/runtime.ts` | OpenFeature-compatible provider over `flag_versions`, 15 s in-process cache; exposed as `runtime.flags` and `JobContext.flags`; failures counted in `worker_flag_evaluation_failed_total` and logged as `flags.evaluation_failed` |
| Product jobs | `src/jobs/<queue>/<job>.ts`, registered in `src/jobs/index.ts` → `main.ts` | **`events.end-scheduler`** (P6-02): cron `*/15`, payload `{asOf}`, PUBLISHED → ENDED when the event's end anchor has passed, appending `event.ended` in the same transaction (`runJobIdempotent`, scope `job:events.events.end-scheduler`). Runs as `app_worker` (migration 006: `SELECT, UPDATE ON events`, `SELECT ON ceremonies`). **`invitations.publish-fanout`** (P6-04): trigger `invitation.version_published`; validates the outbox envelope + payload, reads the `invitation_versions` snapshot as `app_worker` under RLS (migration 007; `SELECT` only), checks it against the payload, then calls the shell-warm hook (P6-08's typed port; the default `NOOP_SHELL_WARM_HOOK` never fakes a warm), idempotent on the outbox event id (scope `job:invitations.invitations.publish-fanout`); a hook failure propagates and retries. Registers no other job; a catalogue job without a handler stays unregistered |

## Catalogue parity

`config/worker.json` carries every queue/job of the job catalogue. A job's name must be
`<queue>.<job>` (schema-enforced), an event route must target a declared queue/job, and a
schedule id must equal its job name. A unit test parses `docs/backend/QUEUES_AND_JOBS.md` and
fails on any drift in name, attempts or timeout — the document stays the source of truth.

Retry policy: exponential **full jitter**, base 2 s, cap 10 min. BullMQ's built-in
exponential has no cap (measured in 6.7.13 `classes/backoffs.js`), so the worker registers a
custom strategy (`src/runtime/backoff.ts`). The one fixed-backoff row (`reconciliation.daily`,
"5 / 30 min") is declared per job.

## Outbox → queue → consumer, exactly once *effect*

- The relay publishes one job per declared subscriber with `jobId = <eventId>.<job>`; the
  event id is the idempotency key of the publish. A crash between publish and COMMIT
  re-delivers the row, and BullMQ's job-id uniqueness turns the second add into a no-op.
- Consumers dedupe with the kernel `consumeEventOnce` (`processed_events` in the consumer's
  own transaction). Duplicate delivery therefore runs the handler again but changes state once.
- An event type with **no route** is not dropped: the publish throws, the row stays
  unpublished with `attempts + 1` / `last_error`, and the outbox lag metrics (AL-06) show it.
  Routes are added with the producing module's event contract; no queue name is guessed.

## DLQ and the alert

`worker_dlq_messages_total{queue,worker_job,reason}` (counter, reason
`retries_exhausted`|`unrecoverable`) and `worker_dlq_depth{queue}` (gauge). The label is
`worker_job` because Prometheus reserves `job` for the scrape target (the metric's own `job`
would be renamed `exported_job`). Counters are pre-initialised at 0 per catalogue job so
`increase()` sees the first arrival (Prometheus takes a series' first sample as its baseline).

Rule: `infra/observability/prometheus/rules/worker.rules.yml` — AL-05, > 0 new DLQ messages
on `webhooks|ledger|payouts`, > 50 in 10 min on other queues (OBSERVABILITY §5). Proven firing
with a real Prometheus 3.16.0 scrape in `tests/fixtures/worker/prometheus-proof.sh`; P5-15
owns the production alerting stack.

## Graceful shutdown

`SIGTERM`/`SIGINT` stop the schedulers and relay, pause fetching, wait for in-flight jobs,
then close metrics/queues/connections. The drain budget is `shutdown.drainTimeoutMs`
(30 000 ms, schema-capped at 60 000). A budget overrun force-closes; unfinished jobs return
through BullMQ's stalled checker and are retried, which is safe because jobs are idempotent.

Proofs:

- `tests/integration/worker.integration.test.ts` — real PostgreSQL 17.12 + Valkey + BullMQ,
  real child worker processes; includes a 30 s burst with a shutdown in the middle.
  Windows cannot deliver a catchable `SIGTERM` to a child (libuv terminates it), so the
  Windows test triggers the **same shutdown entry point** over stdin.
- `tests/fixtures/worker/linux-sigterm-proof.sh` — WSL + Node 24.13.1 (Linux): a real
  `kill -TERM` during the burst, measured exit time and queue accounting.

## Schedulers

All repeatable jobs QUEUES_AND_JOBS names are declared in `config/worker.json` with their
cron/every expression and timezone (Asia/Kolkata for business-day jobs, UTC for technical
ones) plus the admin-set `payouts.build-batch` declaration with no pattern (`enabled: false`).
A declaration is **registered** only when a handler for its job exists in the process; the
boot log and `worker_schedules_declared` / `worker_schedules_registered` show the difference.
The skeleton never runs a fake tick that would make a missed-job alert lie.

Two replicas cannot run one tick twice: a Redis lock (`SET … NX PX`, compare-and-renew,
compare-and-del) elects one scheduler, and `upsertJobScheduler` is a single atomic script
keyed by the scheduler id. The leader registers each executable declaration **once per
leadership term**; a renewal tick only renews the lock (BullMQ's worker creates the next
iteration when it fetches a scheduled job, so a per-second re-upsert adds nothing and races
that update). Losing the lock clears the registered set, so a re-acquire re-registers every
declaration. Leadership loss does not call `removeJobScheduler`: the scheduler is one Redis
object keyed by id, shared by every replica, so a stale leader's remove would delete the new
leader's schedule. Unit proof: `src/runtime/schedulers.test.ts`. The integration test runs
two worker processes with a 1 s fixture schedule, boots both concurrently and counts the
delta over a 7 s window: one leader and one tick per interval.

## Analytics database (ADR-012 Amendment 1)

`analyticsQueues: ["analytics"]` is configuration. The worker opens `ANALYTICS_DATABASE_URL`
only when it is set and passes that pool only to jobs on those queues (`JobContext.analyticsDb`);
every other queue sees `null`. A handler on an analytics queue with no analytics URL fails
the boot closed instead of writing product data into the analytics instance.

## Known baseline gaps (stated, not hidden)

1. **`processed_jobs` table missing.** QUEUES_AND_JOBS names `processed_jobs(job, key)`, but
   it exists in no schema, migration or MODULE_SPECS list. `runJobIdempotent`
   (`src/runtime/idempotent-job.ts`) uses KERNEL.md §4's `idempotency_keys` (scope
   `job:<queue>.<job>`) as the dedupe store. Switch this one helper when the table lands.
2. **`LISTEN outbox_new` has no trigger.** Migration 001 creates no `NOTIFY outbox_new`
   trigger, so the listener is silent today and the 250 ms poll is the wake mechanism. The
   channel is wired so a future trigger speeds it up; correctness does not depend on it.
3. **Product job handlers arrive one by one.** Registered so far: **`events.end-scheduler`**
   (P6-02, `src/jobs/events/end-scheduler.ts`), **`invitations.publish-fanout`** (P6-04,
   `src/jobs/invitations/publish-fanout.ts`) and the five P6-06 handlers
   (`links.generate-bulk`, `links.record-open`, `links.lifetime-transition`,
   `links.lifetime-recompute`, `tokens.reencrypt` under `src/jobs/links/**` and
   `src/jobs/tokens/**`); every other catalogue job stays unregistered until its module card
   adds the adapter under `src/jobs/**`. Until then the boot log's
   `worker_schedules_declared` / `worker_schedules_registered` counts show what is live.
4. **Retry window wording.** Rows that say "up to ~6 h" cannot be produced by the declared
   base 2 s / cap 10 min / attempts: the maximum is ~1.5 h. The declared policy is implemented
   as written; the wording is flagged for ih-architect.
5. **AL-06 threshold wording.** QUEUES_AND_JOBS says 60 s warning / 300 s page;
   OBSERVABILITY says > 2 min. The kernel emits at 60 s (P5-05); the alert rule set is P5-15's.

## Personal-link and token jobs (P6-06)

`registerProductHandlers(registry, { secretBox })` registers five more catalogue jobs
(`worker.json` untouched — every name already existed there):

- **`links.generate-bulk`** (`src/jobs/links/generate-bulk.ts`; queued by the API's
  `POST /events/{eventId}/links:generate` only when more than 500 guests get a link):
  `{eventId, guestIds | "all", requestId}` → inserts `guest_links` rows as `app_worker`
  (22-char base62 token, SHA-256 hash, AES-256-GCM ciphertext with kid + AAD = link id,
  pinned to `invitations.published_version_id`, `created_by` = event owner), `CREATED`
  `link_events` + `link.created` outbox rows, `ON CONFLICT (guest_id) WHERE status='ACTIVE'
  AND kind='GUEST' DO NOTHING` (a racing API call wins safely), skips guests that already
  have an active link, deduplicated by `runJobIdempotent` on `links:<eventId>:<idemKey>`.
  Needs the token key ring; without it the job fails `DEPENDENCY_UNAVAILABLE`.
- **`links.record-open`** (`src/jobs/links/record-open.ts`; route `link.opened`):
  `{linkId, at, uaClass}` → upserts `guest_link_stats` (`first_opened_at`,
  `last_opened_at`, `open_count + 1`, day counter) and appends `link_events`
  `OPENED_FIRST` / `OPENED` / `EXPIRED_OPEN` (`at > live_until`; also appends the unrouted
  `link.expired_open`). Honest limit: the payload has no session id, so the day counter
  counts opens on that UTC date (an upper bound on distinct sessions until P6-08 adds a
  session key).
- **`links.lifetime-transition`** (cron every 5 min; `{windowStart?, windowEnd?}`):
  events whose live boundary fell in the window → one `event.links_ended` outbox row per
  event (no duplicate on a re-run over the same window). The CDN/shell-cache purge of
  QUEUES_AND_JOBS line 132 has no cache to talk to yet (P6-08; OQ-11): logged as
  `cache_purge: not_configured`, nothing faked.
- **`links.lifetime-recompute`** (route `link_lifetime.changed`, `{settingVersionId}`):
  reads the setting version and its previous version, counts per tenant the events whose
  live boundary flips between old and new hours at the tick instant, logs
  `links.lifetime_recompute` + `worker_link_lifetime_recompute_total`. No row changes — the
  resolver computes `live_until` live (L-1). Cache purge: `not_configured` (as above).
- **`tokens.reencrypt`** (`src/jobs/tokens/reencrypt.ts`; `{kidFrom, kidTo, cursor?,
  batchSize?}`): re-encrypts `guest_links.token_ciphertext` from one kid to the next without
  changing the tokens (checks `SHA-256(token) = token_hash` before writing), logs
  `remaining` rows on the old kid (RB-06 step 4). Honest limit: `JobContext` exposes no
  queue handle, so the job processes one batch per invocation and reports `next_cursor`
  instead of self-re-enqueuing; no admin rotation endpoint exists in the P6-06 catalogue
  slice (P6-25 owns it).

Tests: `tests/integration/links.integration.test.ts` runs every handler as `app_worker`
under RLS through the real outbox relay.
