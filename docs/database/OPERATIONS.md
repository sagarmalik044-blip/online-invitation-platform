# Database Operations

Owner: Agent 06 (with Agent 12 for platform automation). Status: DRAFT for the baseline v1.0 freeze. Targets come from `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md` (NFR-LT, NFR-RC, NFR-SC), ADR-009, ADR-012 Amendment 2 and ADR-013 Amendment 3.

**Stage covered here:** near-free production on one Oracle Cloud Always Free VM (OD-20 final, `docs/devops/HOSTING_COMPARISON.md` §9.10). Section 9 describes the topology, and section 10 the upgrade path to managed HA Postgres. Sections 1-8 apply at every stage.

## 1. Indexing strategy

1. **Every list or filter query has an index whose leading column is `tenant_id`** (or the scoping parent, such as `event_id`), followed by the filter and sort columns. Cursor pagination uses `(scope, created_at, id)` or `(scope, id)`, because UUIDv7 IDs are time-ordered.
2. **Hot path lookups are single unique-index probes.** These are `guest_links.token_hash`, `coupons.code`, `idempotency_keys(scope, key)`, `webhook_events(provider, provider_event_id)` and `platform_settings.key`.
3. **Partial indexes** encode business invariants and keep indexes small. Examples:
   - one active link per guest;
   - one open payout request;
   - one ACTIVE and one COOLING UPI payee per workspace;
   - one open risk case per subject;
   - one open influencer verification;
   - `outbox_events WHERE published_at IS NULL`.
4. **Large append-only tables** (`analytics_events`, `link_events`, `audit_log`, `risk_signals`) use BRIN on time plus one or two B-tree indexes per access pattern. No wide composite indexes.
5. **Search:** a `pg_trgm` GIN index on `guests.display_name` and template names. A separate search engine is only for the marketplace at scale (registry C126, P2).
6. **New indexes** on populated tables are created with `CREATE INDEX CONCURRENTLY` in their own migration.
7. **Quarterly review** with `pg_stat_user_indexes`: drop unused indexes (zero scans over 90 days, excluding uniqueness and invariant indexes).

## 2. Query budgets

| Path | DB time budget (p95) | Rule |
|---|---|---|
| Guest link resolve + guest-view (NFR-LT-02, 150 ms end to end) | ≤ 10 ms total, ≤ 3 queries | `resolve_guest_link()` computes `live_until` from the event and the live link-lifetime setting in the same query (one extra PK probe on `platform_settings`). Then guest + ticked ceremonies + RSVP state. The published invitation version is served from cache (Valkey/CDN), not the database. |
| RSVP submit (NFR-LT-03) | ≤ 25 ms | One transaction: insert RSVP, flip `is_current`, outbox row |
| Quote / coupon apply (NFR-LT-04) | ≤ 30 ms | Price version + promotion + usage counters; no table scans |
| Order creation (NFR-LT-05) | ≤ 50 ms | Includes the redemption reservation under row lock |
| Dashboard lists (NFR-LT-06) | ≤ 50 ms per page | Paginated (default 50, max 200); counts from rollups or estimates, never `count(*)` on large tables in a request |
| Risk scoring (async, worker) | ≤ 20 ms per signal | Insert the signal, upsert `risk_scores`. Never on the host's request path: host links are never delayed (L-18). |

Enforcement:

- **CI:** integration tests run `EXPLAIN (FORMAT JSON)` on a registered set of critical queries against seeded data, and fail on sequential scans of tables over 10k rows.
- **Production:** `auto_explain` logs plans for statements over 200 ms. A p95 regression above 20% opens a ticket.

## 3. Connections and pooling

**Who connects.** Only `api`, `worker`, the migration job, pgBackRest and the monitoring agent connect to Postgres. The two Next.js apps call the API and never hold database credentials.

**Pooler.** PgBouncer runs in transaction mode as a container on the same Docker network. Prisma 7 uses the `@prisma/adapter-pg` driver adapter, with a small pool per process.

**Connection limits on the single VM** (OLTP instance; memory budget about 3 GB, `HOSTING_COMPARISON.md` §9.10.3):

| Setting / client | Value | Why |
|---|---|---|
| Postgres `max_connections` | 60 | Each backend costs memory; 60 leaves room for `work_mem` on 2 cores |
| `superuser_reserved_connections` | 3 | Break-glass access |
| PgBouncer `default_pool_size` / `max_client_conn` | 20 / 200 | 20 server connections serve every app client |
| PgBouncer `reserve_pool_size` | 5 (after 3 s) | Absorbs short bursts |
| `api` Prisma pool | 10 | Behind PgBouncer |
| `worker` Prisma pool | 5 | Concurrency 1 for CPU-heavy jobs (image scan, sharp) so API p95 stays ≤ 150 ms |
| Direct (non-pooled) slots | migrations 2, pgBackRest 2, monitoring 2, retention / restore checks 2 | Long jobs bypass the pooler |
| Analytics instance `max_connections` | 30 | Ingestion worker 5, rollup job 2, admin reads 5 |

Rule: the pooled total plus the direct slots stays below `max_connections` minus 20% headroom. A CI check sums the configured pools.

**Postgres memory and WAL settings** for the OLTP instance (12 GB VM, 3 GB budget; tune after LT-01 on this exact VM):

- `shared_buffers = 768MB`, `effective_cache_size = 2GB`, `work_mem = 8MB`, `maintenance_work_mem = 256MB`.
- `wal_level = logical` from day one, so the move to managed Postgres needs no restart (section 10). `max_wal_senders = 5`, `max_replication_slots = 5`, `max_slot_wal_keep_size = 10GB`, which caps WAL kept for a stuck slot.
- `archive_mode = on`, `archive_command = 'pgbackrest --stanza=ih archive-push %p'`, `archive_timeout = 30s` (OD-25).

**RLS context must be transaction-local.** It is always set with `set_config(..., true)` inside the transaction (SQL file section 0). Session-level settings are forbidden, because a transaction-mode pooler would leak them to another client. A lint rule plus a test assert this.

**Timeouts:**

- Request paths: `statement_timeout = 5s`, `idle_in_transaction_session_timeout = 10s`.
- Migrations, backfills, reconciliation and retention use a **direct** connection with `statement_timeout` set per job.

**Read replicas** only when measured (NFR-SC-04), and only from M1-HA onward. Candidates are admin analytics rollups and exports. Never money writes, and never read-your-write paths.

## 4. Partitioning

| Table | When | Scheme | Drop or detach |
|---|---|---|---|
| `analytics_events` | From day 1 (analytics instance) | Monthly RANGE on `occurred_at` | After `retention.analytics_raw_months` (default 13) |
| `link_events` | From day 1 | Monthly | Personal rows deleted by retention per event. Partitions older than the maximum RC-GUEST bound (`retention.guest_days_after_event` max + longest event) are dropped. |
| `audit_log` | From day 1 | Monthly | `retention_class = LOG` rows after 1 year. `AUDIT_FIN` rows are copied to `audit_log_fin` (yearly partitions, kept 8 years) by the maintenance job before the monthly partition is dropped. |
| `media_access_log`, `referral_clicks` | When the module ships | Monthly | 1 year / analytics setting |
| `risk_signals` | When volume exceeds 10 M rows | Monthly | After 1 year, except signals linked to an actioned case (copied to the case evidence first) |
| Any other table | Only when > 100 M rows, or > 50 GB, or when vacuum can no longer keep up | Decided by ADR | n/a |

The daily `partitions.maintain` job creates partitions 3 months ahead. It alerts if the next month's partition is missing, since inserts would fail otherwise.

## 5. Retention jobs (ADR-009, L-23)

**Defaults, admin-changeable within legal bounds.** Durations are read from `platform_settings` at the start of every run, never from code:

| Setting | Default | Bound |
|---|---|---|
| `retention.guest_days_after_event` | 180 days | Floor ⚖ (counsel); max 730 |
| `retention.analytics_raw_months` | 13 months | Floor ⚖; max 25 |
| `retention.log_min_days` | 365 | Min 365 (DPDP Rule 8(3)) |

A CHECK constraint rejects values outside the stored bounds (SQL section 9). Changes go through maker-checker.

**A shortened window never deletes on the same night.** The new value has `effective_at = now() + apply_delay_hours` (seeded as 168 h for the retention keys). The approver first sees the job's `--dry-run` counts. Each run records the values it used in `retention_runs.settings_snapshot`.

The `retention` worker queue runs nightly in Asia/Kolkata off-peak hours (02:00-04:00 IST, before the restore test). Each class runs as batched, idempotent deletes or updates (≤ 5,000 rows per batch) and writes a `retention_runs` row with counts.

| Class | Job | Action |
|---|---|---|
| RC-GUEST | `retention.guests` | For events with `retention_anchor_at + retention.guest_days_after_event` (or the host-extended date) in the past: <ul><li>minimise the guest row: keep `first_name`; null `last_name`, `phone_e164`, `email`, `notes` and `tags`; set `minimised_at`;</li><li>delete personal `link_events`, `share_messages`, RSVP messages, `name_transliterations`, `reminder_schedules` and `thank_you_dispatches`;</li><li>delete `shagun_ledger` rows (totals without names stay in rollups);</li><li>null `guest_links.token_ciphertext`; the hash row stays so the promo page still shows (BR-71).</li></ul>Aggregates in rollups stay. |
| RC-IMPORT | `retention.imports` | Delete `import_rows` and the source object for batches past `expires_at` or 7 days after commit or reject; set `source_deleted_at`. |
| RC-MEDIA | `retention.media` (R2) | Delete the stored photos (the compressed photo is the only stored copy, L-24; no camera original is kept) and their derivatives past retention (30-day warning sent first, BR-61); CDN purge. Keep the moderation and report records under RC-UGC-HOLD. `moderation_scans` with verdict PASS go with the media item. |
| RC-UGC-HOLD | `retention.preservation` | Delete preserved takedown material after 180 days unless `legal_hold`. |
| RC-ANALYTICS | `partitions.maintain` (analytics instance) | Drop partitions older than `retention.analytics_raw_months`. |
| RC-LOG | `partitions.maintain` + `retention.logs` | Delete or drop after `retention.log_min_days` (≥ 1 year). This covers `risk_signals`, `risk_scores` and closed, non-actioned `risk_cases`. Consent records are kept ≥ 1 year after withdrawal. |
| RC-FIN / RC-AUDIT-FIN | none (kept) | After account erasure, pseudonymise: replace user display fields with a stable pseudonym; money rows untouched. `influencer_verifications` and `verification_evidence` keep the ciphertext for the TDS period ⚖, never the plain PAN. |
| RC-TECH | `retention.tech` | Delete: <ul><li>`idempotency_keys` past `expires_at`;</li><li>`processed_events` older than 30 days;</li><li>published `outbox_events` older than 7 days;</li><li>`provider_health` older than 90 days;</li><li>`membership_invites` not ACCEPTED, 30 days after expiry or revocation (a nightly step first sets PENDING invites past `expires_at` to EXPIRED).</li></ul> |
| Erasure requests | `privacy.erase` (event-driven) | Same actions as RC-GUEST, applied immediately to one subject through `erase_personal_rows()` (owned by `db_erasure`). |

Every job supports `--dry-run`, logs counts (not values), alerts on failure, and never runs more than one instance at a time (advisory lock).

## 6. Backup, PITR and restore tests

**Tool:** pgBackRest on the VM, configured for the OLTP instance (stanza `ih`) and the analytics instance (stanza `ih-analytics`).

| Item | Setting |
|---|---|
| WAL archiving | `archive_timeout = 30s` with `archive-async=y`: a WAL segment is pushed at least every 30 s, so the **RPO stays within 1 minute, strict** (NFR-RC-01, OD-25). |
| Repositories | **Two encrypted repositories in India** (`repo1-cipher-type = aes-256-cbc`, a separate passphrase for each repo, kept in Doppler). <ul><li>`repo1`: OCI Object Storage in the home region (Mumbai or Hyderabad).</li><li>`repo2`: S3 `ap-south-1` in a **separate AWS account**, with versioning and a deny-delete policy for the app's IAM user.</li></ul> R2 and B2 are not used for database backups (no India jurisdiction). |
| Full / differential | Full weekly (Sunday 03:00 IST), differential daily (03:00 IST), to both repos. |
| PITR window | `repo1-retention-full = 2` (≈ 14 days), `repo2-retention-full = 5` (≈ 35 days). |
| Analytics instance | Daily full or differential to `repo2` only, with no 60 s archiving. Analytics data is rebuildable from rollups, and this keeps WAL traffic and OCI request counts low. |
| Ledger journal | The outbox ships ledger postings to S3 `ap-south-1` with Object Lock every ≤ 30 s (`HOSTING_COMPARISON.md` §6.3). |
| Object storage | Photos in R2 with versioning on `originals` and lifecycle rules (ADR-010). Under L-24 the `originals` bucket holds the stored compressed photo, not a camera original. |
| Watch item | OCI's free tier allows 50k requests a month. WAL at 1 per minute is about 43k PUTs. Alert at 40k; overage is billed on the Pay-As-You-Go account. |

**Nightly automated restore test** (04:00 IST, after retention):

1. Start an ephemeral `postgres:17` container on the VM with hard limits: `cpus: 0.5`, `memory: 1.5g`, `nice`/`ionice` idle class. Production stays first.
2. `pgbackrest restore` into it. Alternate the repos: odd days `repo1`, even days `repo2`. The target time is a random point in the last 24 h.
3. Run the integrity suite:
   - ledger trial balance = 0;
   - Σ PAID orders = Σ ledger capture credits;
   - no journal with a gift source;
   - FK/CHECK validation on a sample (`ALTER TABLE … VALIDATE CONSTRAINT`);
   - row counts against production at the restore point (± in-flight);
   - 20 sampled guest tokens resolve through `resolve_guest_link()`.
4. Record the duration, the result and the repo in `docs/operations/DRILL_LOG.md` (automated entry). Destroy the container and its volume.
5. **Alert on failure or on duration > 60 min.** A failed test pages the on-call pair (owner + one person) and blocks the next release.
6. **Capacity trigger:** when the database is larger than 25% of free disk, or the test takes over 45 min, the test moves to a separate small VM.

**Quarterly drill** (and before every major migration, NFR-RC-05):

- a timed full rebuild from IaC on a fresh Oracle VM, **and** on Lightsail M1 from the `repo2` copy, to prove the off-provider path;
- target RTO ≤ 1-2 h at this stage (the owner's accepted risk until M1-HA).

## 7. Monitoring

- **Statement stats:** `pg_stat_statements` enabled; a top-20 statements report weekly. `auto_explain.log_min_duration = 200ms`.
- **Alerts** (Grafana Cloud Free / Better Stack, paging to the on-call pair):

| Signal | Threshold |
|---|---|
| p95 query latency on the hot-path set | > 2× budget for 10 min |
| Connection saturation (Postgres or PgBouncer) | > 80% |
| WAL archive lag (`pg_stat_archiver` last success) | > 120 s |
| Last successful backup, per repo | > 26 h |
| Nightly restore test | Failed, or not run |
| Replication slot WAL retained | > 5 GB |
| Deadlocks | > 0 per 5 min |
| Long transactions | > 60 s |
| Autovacuum | Falling behind (dead tuples > 20% on hot tables) |
| Disk (VM block volume) | > 70% (warn), > 85% (page) |
| Container memory (Postgres) | > 80% of its limit |
| Next-month partitions | Missing |
| Integrity job | Any row returned |
| Ledger trial balance | ≠ 0 |
| Kill-switch review | `provider_configs.kill_switch_review_due_at` passed without review |

- **Autovacuum tuning** for high-churn tables (`idempotency_keys`, `outbox_events`, `promotion_usage`, `guest_link_stats`, `risk_scores`): lower `autovacuum_vacuum_scale_factor` (0.02) per table.
- **Nightly integrity job** (read-only queries; each must return zero rows):
  - same-tenant check on optional FKs (ceremony–venue, guest–group);
  - orphaned `link_events`;
  - entitlements without a PAID source order;
  - `promotion_usage` counters ≠ redemption counts;
  - PAID orders without a capture journal;
  - published invitations whose links pin a missing version;
  - events SUSPENDED without a matching `risk_cases.action_by` or staff audit entry;
  - `host_upi_payees` ACTIVE without a verified name.

## 8. Seeding policy

| Environment | Seeds |
|---|---|
| Local / dev | `pnpm db:seed:dev` creates synthetic hosts, events and guests (fake names, `+91 9xxxxxxxxx` test-range numbers). **Credentials are randomly generated per run** and written to the git-ignored `.env.local` / `seed-output.local.json`. Never printed to the console, never fixed in code. |
| Test (CI) | Factories per test; ephemeral database per run (Testcontainers on `postgres:17`) |
| Staging | Synthetic dataset at realistic volume (for example 2,000 events, 300k guests) for performance tests. **No production data, ever.** |
| Production | Reference data only, via idempotent migration-time seeds: <ul><li>the PLATFORM tenant, categories and event types;</li><li>the ledger chart of accounts, platform and influencer accounts only;</li><li>tax rules (CA-approved values);</li><li>the initial feature flags (all off) and privacy notices;</li><li>the 7 launch languages (en, hi, mr, gu, bn, ta, te);</li><li>`platform_settings` with the defaults in DATA_MODEL §11;</li><li>`provider_configs`: Cashfree PRIMARY, Razorpay SECONDARY warm, PayU DISABLED until a signed 0% quote exists;</li><li>the six growth hook placements (DRAFT) and one default POST_EVENT promo page (DRAFT).</li></ul>No users and no demo events. |

## 9. Near-free production stage: Postgres on one Oracle VM

**Scope:** OD-20 final and ADR-013 Amendment 3. One Oracle Cloud Always Free Ampere A1 VM (2 OCPU / 12 GB, 200 GB block, Pay-As-You-Go account, Mumbai or Hyderabad home region) runs everything under Docker Compose. **Accepted risk until M1-HA:** a VM failure stops RSVP, payments and the dashboard for 1-2 h, while cached guest pages stay up.

| Component | Container | Notes |
|---|---|---|
| OLTP database | `postgres:17` (self-managed), port not published | Data on a dedicated block-volume mount. Image pinned by digest; minor upgrades monthly. |
| Analytics database | Second `postgres:17` instance, **a separate database on the same VM** (ADR-012 Amendment 2) | Own data directory, port, roles and memory limit (`mem_limit: 1g`, `shared_buffers = 256MB`). An ingestion spike cannot exhaust OLTP connections or buffers. Holds `analytics_events`, `rollup_*` and `referral_clicks`. Becomes a separate instance at M1-HA. |
| Pooler | `pgbouncer` | Transaction mode; app users only |
| Backups | `pgbackrest` | Section 6 |
| Exporter | `postgres_exporter` | To Grafana Cloud |

**Security baseline (unchanged at this stage):**

- No database port is exposed; access is only on the Docker network and through Cloudflare Tunnel or Access for SSH.
- TLS between containers is not needed on the private bridge, but `scram-sha-256` is required in `pg_hba.conf`.
- Roles: `migrator` owns the schema; `app_api`, `app_worker`, `app_report` and `app_staff` have DML only and no BYPASSRLS. `db_resolver` and `db_erasure` are NOLOGIN function owners.
- Secrets come from Doppler at container start; nothing is stored on disk in plain text.
- The block volume is encrypted by OCI; backups are encrypted by pgBackRest.

**Self-managed duties:**

- OS and Postgres minor patches monthly;
- `VACUUM` and `ANALYZE` monitoring;
- disk growth review weekly;
- the quarterly rebuild drill.

The owner and one more person are on call (L-22).

**Memory budget:** OLTP about 3 GB, analytics about 1 GB, PgBouncer and pgBackRest about 0.2 GB, inside the ≈ 9 GB plan of `HOSTING_COMPARISON.md` §9.10.3. That plan must add the analytics instance's 1 GB; this is flagged to Agent 12.

## 10. Upgrade path to managed HA Postgres

**Triggers** are those of `HOSTING_COMPARISON.md` §9.10.7, any one of:

- the first outage longer than 1 h;
- any Oracle capacity, reclamation or suspension notice;
- CPU above 60%, memory above 80% or disk above 70%;
- guest-view p95 above 120 ms;
- more than about 1,000 events a month, or the first wedding season.

**Target:** managed Postgres 17 with HA and PITR. RDS PostgreSQL 17 Multi-AZ is the safe default, because Lightsail lists PG up to 16 only. The analytics database becomes its own instance.

**What makes the move cheap (built in from day one):**

1. `wal_level = logical` is already set, so creating a publication needs no restart.
2. Every table has a primary key; partitioned tables publish with `publish_via_partition_root = true`.
3. No superuser dependency:
   - erasure uses the `db_erasure` definer role, not `session_replication_role`;
   - the guest-link resolver uses `db_resolver` with its own RLS policy, not BYPASSRLS;
   - extensions are limited to `citext`, `pg_trgm` and `btree_gist`, which every managed provider offers.
4. No sequences hold business numbering. IDs are UUIDv7, and invoice numbers come from the `invoice_number_counters` table, so there is nothing to resync except Prisma's migration table.
5. Live settings and the link lifetime are table data, so they move with the data.

**Runbook** (`HOSTING_COMPARISON.md` §6.4 applies; timed rehearsal twice in staging):

1. Build the target with IaC. Run `prisma migrate deploy` and the raw SQL files, then freeze DDL.
2. `CREATE PUBLICATION ih_all FOR ALL TABLES WITH (publish_via_partition_root = true)` on the source. Create the subscription with `copy_data = true` on the target, connected over a private tunnel (WireGuard or SSH) with TLS.
3. Watch the lag and the slot's retained WAL (alert > 5 GB).
4. **Verify:**
   - row counts per table;
   - ledger trial balance and the integrity suite on the target;
   - hashed samples;
   - 24-48 h of `db.shadowRead`.
5. **Cut over** with `db.writePause`:
   - host writes return `503 Retry-After`, RSVP writes queue, and guest pages serve from cache;
   - wait for zero lag, then drop the subscription;
   - switch the Doppler secret and do a rolling restart;
   - run smoke tests, then lift the pause.

   Target: 2-5 minutes.
6. Keep the Oracle database read-only as a fallback for 7 days (reverse subscription optional). Then enable provider PITR, run a restore drill on the target, keep the Oracle VM as a cold spare, and update `RUNBOOKS.md`.
7. The analytics database moves the same way, or is rebuilt from rollups plus the last daily backup.

**After the move:** pgBackRest is retired for the OLTP instance, replaced by provider PITR (RPO ≤ 5 min) plus the 30 s ledger journal to S3. The weekly encrypted logical dump to the separate AWS account continues (NFR-RC-06). The nightly restore test switches to restoring the provider snapshot into a scratch instance.
