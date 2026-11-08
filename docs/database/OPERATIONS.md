# Database Operations

Owner: Agent 06 (with Agent 12 for platform automation). Status: DRAFT. Targets come from `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md` (NFR-LT, NFR-RC, NFR-SC) and ADR-009.

## 1. Indexing strategy

1. **Every list or filter query has an index whose leading column is `tenant_id`** (or the scoping parent, such as `event_id`), followed by the filter and sort columns. Cursor pagination uses `(scope, created_at, id)` or `(scope, id)`, because UUIDv7 IDs are time-ordered.
2. **Hot path lookups are single unique-index probes.** These are `guest_links.token_hash`, `coupons.code`, `idempotency_keys(scope, key)` and `webhook_events(provider, provider_event_id)`.
3. **Partial indexes** encode business invariants (one active link, one open payout request) and keep indexes small (`outbox_events WHERE published_at IS NULL`).
4. **Large append-only tables** (`analytics_events`, `link_events`, `audit_log`) use BRIN on time plus one or two B-tree indexes per access pattern. No wide composite indexes.
5. **Search:** a `pg_trgm` GIN index on `guests.display_name` and template names. A separate search engine is only for the marketplace at scale (registry C126, P2).
6. **New indexes** on populated tables are created with `CREATE INDEX CONCURRENTLY` in their own migration.
7. **Quarterly review** with `pg_stat_user_indexes`: drop unused indexes (zero scans over 90 days, excluding uniqueness and invariant indexes).

## 2. Query budgets

| Path | DB time budget (p95) | Rule |
|---|---|---|
| Guest link resolve + guest-view (NFR-LT-02, 150 ms end to end) | ≤ 10 ms total, ≤ 3 queries | `resolve_guest_link()` + guest/ceremonies + RSVP state. The published invitation version is served from cache (Redis/CDN), not the database. |
| RSVP submit (NFR-LT-03) | ≤ 25 ms | One transaction: insert RSVP, flip `is_current`, outbox row |
| Quote / coupon apply (NFR-LT-04) | ≤ 30 ms | Price version + promotion + usage counters; no table scans |
| Order creation (NFR-LT-05) | ≤ 50 ms | Includes the redemption reservation under row lock |
| Dashboard lists (NFR-LT-06) | ≤ 50 ms per page | Paginated (default 50, max 200); counts from rollups or estimates, never `count(*)` on large tables in a request |

Enforcement:

- **CI:** integration tests run `EXPLAIN (FORMAT JSON)` on a registered set of critical queries against seeded data, and fail on sequential scans of tables over 10k rows.
- **Production:** `auto_explain` logs plans for statements over 200 ms. A p95 regression above 20% opens a ticket.

## 3. Connections and pooling

- **Pooler.** PgBouncer in transaction mode, or the managed equivalent (Supabase Supavisor, Neon pooler). Prisma 7 uses the `@prisma/adapter-pg` driver adapter, with a per-instance pool of 5-10 connections. API and worker each get a separate pool size; the total must stay below the database's `max_connections` limit minus 20% headroom.
- **RLS context must be transaction-local.** It is always set with `set_config(..., true)` inside the transaction (SQL file section 0). Session-level settings are forbidden, because a transaction-mode pooler would leak them to another client. A lint rule plus a test assert this.
- **Long jobs:**
  - Migrations, backfills and reconciliation use a **direct** (non-pooled) connection with `statement_timeout` set per job.
  - Request paths use `statement_timeout = 5s` and `idle_in_transaction_session_timeout = 10s`.
- **Read replicas** only when measured (NFR-SC-04). Candidates are admin analytics rollups and exports. Never money writes, and never read-your-write paths.

## 4. Partitioning

| Table | When | Scheme | Drop or detach |
|---|---|---|---|
| `analytics_events` | From day 1 | Monthly RANGE on `occurred_at` | After 13 months (RC-ANALYTICS) |
| `link_events` | From day 1 | Monthly | Personal rows deleted by retention per event. Partitions older than the longest possible RC-GUEST window (event end + 2 years, BR-60 maximum extension) are dropped. |
| `audit_log` | From day 1 | Monthly | `retention_class = LOG` rows after 1 year. `AUDIT_FIN` rows are copied to `audit_log_fin` (yearly partitions, kept 8 years) by the maintenance job before the monthly partition is dropped. |
| `media_access_log`, `referral_clicks` | When the module ships | Monthly | 1 year / 13 months |
| Any other table | Only when > 100 M rows, or > 50 GB, or when vacuum can no longer keep up | Decided by ADR | n/a |

The daily `partitions.maintain` job creates partitions 3 months ahead. It alerts if the next month's partition is missing, since inserts would fail otherwise.

## 5. Retention jobs (ADR-009)

The `retention` worker queue runs nightly in Asia/Kolkata off-peak hours (02:00-05:00 IST). Each class runs as batched, idempotent deletes or updates (≤ 5,000 rows per batch) and writes a `retention_runs` row with counts.

| Class | Job | Action |
|---|---|---|
| RC-GUEST | `retention.guests` | For events with `retention_anchor_at + 180 days` (or the host-extended date) in the past: minimise the guest row (keep `first_name`; null `last_name`, `phone_e164`, `email`, `notes`, `tags`; set `minimised_at`); delete personal `link_events`, `share_messages` and RSVP messages; null `guest_links.token_ciphertext` (the hash row stays so the friendly page still shows, BR-71). Aggregates in rollups stay. |
| RC-IMPORT | `retention.imports` | Delete `import_rows` and the source object for batches past `expires_at` or 7 days after commit or reject; set `source_deleted_at`. |
| RC-MEDIA | `retention.media` (R2) | Delete originals and derivatives past retention (30-day warning sent first, BR-61); CDN purge; keep the moderation and report records under RC-UGC-HOLD. |
| RC-UGC-HOLD | `retention.preservation` | Delete preserved takedown material after 180 days unless `legal_hold`. |
| RC-ANALYTICS | `partitions.maintain` | Drop partitions older than 13 months. |
| RC-LOG | `partitions.maintain` + `retention.logs` | Delete or drop after ≥ 1 year (DPDP Rule 8(3)); consent records are kept ≥ 1 year after withdrawal. |
| RC-FIN / RC-AUDIT-FIN | none (kept) | After account erasure, pseudonymise: replace user display fields with a stable pseudonym; money rows untouched. |
| RC-TECH | `retention.tech` | Delete `idempotency_keys` past `expires_at`, `processed_events` older than 30 days, and published `outbox_events` older than 7 days. |
| Erasure requests | `privacy.erase` (event-driven) | Same actions as RC-GUEST, applied immediately to one subject; the "remove me" request adds a `suppression_entries` row first. |

Every job supports `--dry-run`, logs counts (not values), alerts on failure, and never runs more than one instance at a time (advisory lock).

## 6. Backup, PITR and restore drills

| Item | Setting |
|---|---|
| Continuous archiving / PITR | Enabled; WAL retention 7-35 days (provider max). Meets RPO ≤ 1 min for financial data (NFR-RC-01) and ≤ 5 min for events and guests (NFR-RC-02). |
| Snapshots | Daily, kept 35 days |
| Logical backup | Weekly `pg_dump -Fc`, encrypted (age/KMS), copied to a **separate account and region** (NFR-RC-06), kept 12 weeks |
| Object storage | Versioning on `originals`; lifecycle rules; replication for paid media (ADR-010) |

**Restore drill** (quarterly, and before every major migration; NFR-RC-05):

1. Pick a random timestamp in the last 7 days. Restore PITR into an isolated staging instance and time it. Target RTO ≤ 1 h.
2. Run the integrity suite:
   - FK/CHECK validation (`ALTER TABLE … VALIDATE CONSTRAINT` on a sample);
   - ledger trial balance = 0;
   - Σ PAID orders = Σ ledger capture credits;
   - row counts against the source at that timestamp (± in-flight);
   - 20 sampled guest tokens resolve.
3. Restore the latest weekly logical backup into a second instance and run the same suite.
4. Record the duration, the result and any deviations in `docs/operations/DRILL_LOG.md`. A failed drill blocks the next release.

## 7. Monitoring

- **Statement stats:** `pg_stat_statements` enabled; a top-20 statements report weekly. `auto_explain.log_min_duration = 200ms`.
- **Alerts:**

| Signal | Threshold |
|---|---|
| p95 query latency on the hot-path set | > 2× budget for 10 min |
| Connection saturation | > 80% |
| Replication or PITR lag | > 60 s |
| Deadlocks | > 0 per 5 min |
| Long transactions | > 60 s |
| Autovacuum | Falling behind (dead tuples > 20% on hot tables) |
| Disk | > 75% |
| Next-month partitions | Missing |
| Integrity job | Any row returned |
| Ledger trial balance | ≠ 0 |

- **Autovacuum tuning** for high-churn tables (`idempotency_keys`, `outbox_events`, `promotion_usage`, `guest_link_stats`): lower `autovacuum_vacuum_scale_factor` (0.02) per table.
- **Nightly integrity job** (read-only queries; each must return zero rows):
  - same-tenant check on optional FKs (ceremony–venue, guest–group);
  - orphaned `link_events`;
  - entitlements without a PAID source order;
  - `promotion_usage` counters ≠ redemption counts;
  - PAID orders without a capture journal;
  - published invitations whose links pin a missing version.

## 8. Seeding policy

| Environment | Seeds |
|---|---|
| Local / dev | `pnpm db:seed:dev` creates synthetic hosts, events and guests (fake names, `+91 9xxxxxxxxx` test-range numbers). **Credentials are randomly generated per run** and written to the git-ignored `.env.local` / `seed-output.local.json`. Never printed to the console, never fixed in code (fixes S-20). |
| Test (CI) | Factories per test; ephemeral database per run (Testcontainers) |
| Staging | Synthetic dataset at realistic volume (for example 2,000 events, 300k guests) for performance tests. **No production data, ever.** |
| Production | Reference data only, via idempotent migration-time seeds: the PLATFORM tenant, categories, ledger chart of accounts, tax rules (CA-approved values), the initial feature flags (all off) and privacy notices. No users, no demo events. The old `SEED_DEMO` switch is removed. |
