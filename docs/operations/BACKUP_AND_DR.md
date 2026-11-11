# Backup and Disaster Recovery

| | |
|---|---|
| Owner | Agent 12 (execution). Agent 06 (database restore validation). Agent 08 (ledger verification). |
| Status | Draft v0.2 (T-029, 2026-11-10; Bible §24, NFR-RC-01..06, ADR-009 retention, ADR-013 Amendment 3, HOSTING_COMPARISON §9.10) |
| Rule | A backup that has never been restored does not count. Every backup class has a scheduled, timed restore test, and the database is restore-tested **every night**. |

## 1. Recovery objectives per data class

| Class | Data | RPO | RTO (near-free stage) | RTO (from M1-HA) | Source |
|---|---|---|---|---|---|
| C1 Financial | Orders, payments, refunds, ledger, commissions, payouts, invoices, webhook inbox, shagun ledger, influencer verification evidence | ≤ 1 min strict (OD-25; WAL archived every 30 s to two repos) | Logical incident: ≤ 1 h. **VM loss: 1-2 h (accepted, ADR-013 A3).** | ≤ 1 h | NFR-RC-01 |
| C2 Core event data | Events, invitations and versions, guests, links, RSVPs, blessings, consent records, risk cases, audit log | ≤ 1 min strict (OD-25) | As C1 | ≤ 1 h | NFR-RC-02 |
| C3 Media (photos) | Originals, template assets (derivatives are regenerated) | ≤ 24 h (nightly originals copy) | ≤ 4 h | ≤ 4 h | NFR-RC-03 |
| C4 Analytics | Raw analytics events, rollups | ≤ 24 h (loss tolerable) | ≤ 24 h | ≤ 24 h | NFR-RC-04 |
| C5 Configuration | IaC, compose files, app config, flags and business configuration (in the DB, so C1/C2), secrets | IaC: git. Secrets: Doppler versioning + sealed copy. | ≤ 2 h to rebuild an environment | ≤ 2 h | Bible §24 |

**RPO evidence for C1 and C2.** `archive_timeout = 30s` bounds the age of unarchived WAL to about half a minute [HOSTING_COMPARISON S47]; push time adds seconds, so the measured RPO stays within the 1-minute target (OD-25). The nightly restore test measures the real RPO every night (§4) and fails above 60 s. The 30 s cycle roughly doubles OCI requests compared with 60 s; the 50k free requests a month are still enough at launch volume (overage price: ?).

## 2. Backup inventory and schedule

| # | What | Method | Frequency | Retention | Encryption | Location |
|---|---|---|---|---|---|---|
| B1 | PostgreSQL OLTP: WAL | pgBackRest `archive-push` (async) to **both** repositories | Continuous; a segment at least every 30 s (OD-25) | PITR window: 14 days (repo1), 35 days (repo2) | pgBackRest `aes-256-cbc`, a different passphrase per repo | repo1 OCI + repo2 S3 |
| B2 | PostgreSQL OLTP: base backups | pgBackRest full + differential | Full weekly (Sunday 02:00 IST); differential daily (02:00 IST) | repo1: 2 fulls; repo2: 5 fulls | As B1 | repo1 + repo2 |
| B3 | PostgreSQL OLTP: logical dump | `pg_dump -Fc`, client-side encrypted (age, key held offline) | Nightly 01:30 IST | 30 daily + 13 monthly | Client-side | repo2 account, separate bucket prefix |
| B4 | Analytics database | `pg_dump -Fc`, client-side encrypted | Nightly | 7 daily | Client-side | repo2 account |
| B5 | R2 `originals` + template assets | rclone copy to S3 `ap-south-1` (backup account); deletions applied after 30 days | Nightly | Deleted objects kept 30 days | S3 server-side | S3 Mumbai |
| B6 | R2 `derivatives` | Not backed up; regenerated from originals | n/a | n/a | n/a | n/a |
| B7 | R2 `preservation-vault` (takedown evidence) | Included in B5 with its own prefix; Object Lock where supported (?) | Nightly | 180 days, longer under legal hold | S3 server-side | S3 Mumbai |
| B8 | Valkey | AOF `everysec` on the data volume; **not backed up off the VM**. Jobs are rebuilt from the outbox. | n/a | n/a | Volume encryption | VM |
| B9 | Logs archive | Collector → object-storage lifecycle | Continuous | 13 months | Server-side | OCI Object Storage, home region |
| B10 | IaC, compose files, app config | Git (remote + mirror) | On commit | Forever | n/a | Git host + mirror |
| B11 | Secrets | Doppler versioning + a sealed, encrypted export of the token key ring, pgBackRest passphrases and the B3 age key (two-person access) | On change | All versions | Doppler + offline sealed copy | Doppler + offline |

**Locations and residency.** repo1 is OCI Object Storage in the Oracle home region (Mumbai or Hyderabad), in its own compartment with its own IAM policy. repo2 is S3 `ap-south-1` in a **separate AWS account**. Both are in India, as payment data requires. Neither R2 nor Backblaze B2 is used for database backups (no India location).

**Cost note.** HOSTING_COMPARISON §9.10.5 prices the two repositories at about $1-2 a month at Launch volume. The OCI free tier gives 20 GB and 50k requests a month; WAL at one segment a minute is about 43k PUTs. B5 (originals copy) is not in the §9.10.5 total: about $5 a month at 200 GB (§9.4).

**Retention vs erasure (ADR-009).**

- Deleted personal data persists in backups only until the backup ages out: 35 days for repo2 base backups and WAL, 13 months for monthly logical copies.
- If a restore brings deleted records back, the deletion log is replayed after the restore (RB-01, RB-16).
- The privacy notice states this backup retention (Agent 10).

## 3. pgBackRest design (30 s, two encrypted India repositories)

**`postgresql.conf` (OLTP):**

```
wal_level = logical            # ready for logical replication to M1-HA without a restart
archive_mode = on
archive_command = 'pgbackrest --stanza=main archive-push %p'
archive_timeout = 30
max_wal_senders = 10
max_replication_slots = 10
```

**`pgbackrest.conf` (outline; values in IaC, secrets from Doppler):**

```
[global]
repo1-type=s3                                  # OCI Object Storage, S3-compatible endpoint
repo1-s3-endpoint=<namespace>.compat.objectstorage.<home-region>.oraclecloud.com
repo1-s3-region=<home-region>                  # ap-hyderabad-1 or ap-mumbai-1
repo1-s3-uri-style=path
repo1-path=/pgbackrest
repo1-cipher-type=aes-256-cbc
repo1-retention-full=2

repo2-type=s3                                  # S3 Mumbai, separate AWS account
repo2-s3-endpoint=s3.ap-south-1.amazonaws.com
repo2-s3-region=ap-south-1
repo2-path=/pgbackrest
repo2-cipher-type=aes-256-cbc
repo2-retention-full=5

archive-async=y
spool-path=/data/pgbackrest/spool
archive-push-queue-max=20GiB
process-max=2
compress-type=zst
start-fast=y

[main]
pg1-path=/var/lib/postgresql/data
```

**Rules:**

- **Two passphrases**, one per repository, stored in Doppler and in the sealed offline copy. Losing a passphrase makes that repository unreadable.
- **Least-privilege credentials:** each repository key can reach only its own bucket. The repo2 bucket has versioning with 14 days of non-current versions, so a stolen VM credential cannot erase history (compatibility of S3 Object Lock with `expire`: ?).
- **One repository down:** WAL accumulates in the local spool and `pg_wal` until it recovers. `archive-push-queue-max` (20 GiB) protects the disk: when it is reached, pgBackRest drops the queued WAL and that period has no PITR. AL-26 pages long before that (last archived WAL > 3 min). The exact behaviour with one of two repositories down is verified in a drill (?).
- **Cross-architecture:** production backups are arm64. Restoring them on the amd64 Lightsail fallback is not a documented PostgreSQL guarantee (?); the quarterly Lightsail drill proves it, and B3 is the architecture-independent fallback.
- **New timeline:** after any restore that promotes, run `pgbackrest check` and take a new full backup within 1 h.

## 4. Verification and restore drills

**Data residency:** every restore test and drill runs in India, on the VM or on a temporary VM in Mumbai. Restored production data never goes to CI runners, staging or developer machines.

| Check | Frequency | Pass criteria | Alert |
|---|---|---|---|
| WAL archive freshness, both repos | Continuous | Last archived WAL < 3 min old | AL-26 |
| Backup job success (B2, B3, B4, B5) | Each run | Succeeded; size within ±20% of trend | AL-14 |
| `pgbackrest check` and `pgbackrest verify`, both repos | Nightly | No errors | AL-14 |
| **Nightly automated restore test** | Nightly 02:30 IST, alternating repo1 and repo2 | See below | AL-27 |
| Off-VM restore on Lightsail Mumbai (amd64) from repo2, plus B3 into a vanilla `postgres:17` | Monthly | Restore completes; `pg_amcheck` clean; ledger balance 0; time recorded | `DRILL_LOG.md` |
| PITR drill to a chosen timestamp with selective repair (RB-16 (B), RB-01) | Quarterly + before go-live (X-6) | Restore ≤ 1 h; verification script passes | `DRILL_LOG.md` |
| VM rebuild drill from zero, timed (RB-11), on Oracle **and** on Lightsail | Quarterly + before go-live | Service restored ≤ 2 h on each | `DRILL_LOG.md` |
| Media restore (B5) | Quarterly | A random sample of 100 deleted and overwritten originals recovered | `DRILL_LOG.md` |
| Full environment rebuild from IaC + backups | Semi-annually | Rebuilt within the C5 RTO | `DRILL_LOG.md` |
| Key-ring and passphrase recovery (B11) | Annually | Sealed copy decrypts; two-person procedure works | `DRILL_LOG.md` |

**Nightly restore test (on the VM):**

1. Runs as the `restore-test` Compose profile in the low-traffic window: CPU capped at 0.5, memory at 1.5 GB, its own scratch directory on the data volume, no network except the repository endpoint. Skipped (and alerted) if available memory is below 1.6 GB (its own 1.5 GB cap plus margin; `INFRASTRUCTURE.md` §4 leaves about 1.9 GB).
2. Restores the latest backup plus WAL from the night's repository to *now − 5 min* (`--type=time`).
3. Checks:
   - recovery completes and the instance promotes;
   - `pg_amcheck` on the ledger, orders, payments, guests, links and RSVPs tables;
   - the ledger balance query returns 0 imbalanced journals;
   - row counts on hot tables within ±1% of production at the target time;
   - **RPO measured:** newest `ledger_entries.created_at` and `rsvps.created_at` within 60 s of the target time (OD-25, strict).
4. Records duration, repository, RPO and result as metrics (dashboard 2) and destroys the scratch data.
5. A failure, a skipped run or an RPO above 60 s raises AL-27 (P1).

The monthly off-VM restore covers what the nightly test cannot: survival of the backups without the Oracle account, and the amd64 path.

## 5. DR scenarios

| ID | Scenario | Detection | Response | Runbook |
|---|---|---|---|---|
| DR-01 | Accidental deletion (event, guests, photos) by a user or staff | Support ticket, audit log | Soft delete first (restore in-app). Hard-deleted or out-of-window data comes back by selective PITR restore. | RB-01, RB-16 |
| DR-02 | Data corruption from a bad migration or bug | Integrity checks, reconciliation, user reports | Stop writers, PITR to the recovery environment (release restore point), selective repair, reconcile | RB-10 |
| DR-03 | Postgres failure on a healthy VM | AL-12, container health | Restart; crash recovery; in-place restore if the data directory is corrupt | RB-02, RB-16 |
| DR-04 | **VM loss** (host failure, OOM loop, disk loss) | AL-29 | Rebuild on Oracle from IaC; restore from repo1 if the volume is lost. Guest pages from cache. RTO 1-2 h. | RB-11 |
| DR-05 | Oracle home-region outage, or "out of host capacity" during a rebuild | Provider status, AL-29, failed `tofu apply` | Rebuild on Lightsail Mumbai from repo2 (≈ 2 h, L) | RB-11 step 2 |
| DR-06 | Oracle account suspended, terminated or the VM reclaimed | AL-30, provider notice | As DR-05; then RB-12 (c) | RB-11, RB-12 |
| DR-07 | R2 outage | AL-13 / probes | Guest pages show text and design without photos; uploads queued. Originals are safe in B5. | RB-05 |
| DR-08 | Payment gateway outage | AL-09, AL-21 | Automatic failover to the warm gateway; refetch and reconcile after recovery | RB-13, RB-04 |
| DR-09 | Email, AI, Facebook Login or verification-provider outage | AL-13 | Degrade per RB-05 (image uploads fail closed) | RB-05 |
| DR-10 | Leaked token-encryption key / database exfiltration | Security signals, AL-20 | Key rotation; possible link regeneration; breach process (72 h) | RB-06 + security breach runbook |
| DR-11 | Ransomware or compromised cloud account | Security alerts, provider notices | Clean-room recovery (§6) | §6 + security runbook |
| DR-12 | Bad template publish | Reports, render failures | Roll back the version | RB-07 |
| DR-13 | Bad deploy | Rollback triggers | Switch back to the previous colour | RB-08 |
| DR-14 | Cloudflare global outage | Probes from Better Stack | No low-cost mitigation; status page off Cloudflare | RB-02 |
| DR-15 | Mass link abuse, token enumeration or mass-send spam (Bible §24) | AL-10, AL-16, AL-32 | Bot-speed blocks and rate limits; revoke and regenerate the affected links; admin stop of the event if needed (L-18) | RB-09 |

## 6. Clean-room recovery (DR-11, worst case)

1. Declare an incident and freeze all changes. Revoke CI access (Cloudflare Access service token, OIDC trusts), all provider API keys and the Tunnel credentials.
2. Decide the target: a new OCI tenancy or Lightsail (`envs/prod-rebuild-lightsail`), built from IaC by the owner and the second admin.
3. Restore from **repo2** (separate AWS account) with the passphrase from the sealed copy. If repo2 is also suspect, restore the latest verified B3 logical dump (offline key) and accept the B3 RPO, with an owner decision.
4. Restore photos from B5 into new R2 buckets.
5. Re-issue all secrets. Rotate webhook secrets with every gateway and the payout provider. Rotate the token-encryption key ring (RB-06).
6. Re-fetch payments, refunds and payouts from every gateway since the backup time, and reconcile.
7. Point the Tunnel and DNS (Cloudflare) at the new origin after verification.
8. Notify per the breach process if personal data may have been accessed.

## 7. Drill procedure

1. **Plan:** scenario, target timestamp, repository, target platform (Oracle or Lightsail), success criteria, participants (on-call + Agent 06 + Agent 08 for financial data), and the recovery environment (isolated, access-restricted, in India, destroyed afterwards).
2. **Execute:** follow the runbook exactly as written and time each step. Deviations are runbook defects.
3. **Verify** with the verification script:
   - schema version;
   - row counts per table vs the source at the target time;
   - ledger balance;
   - sample guest-link resolution;
   - photo sample.
4. **Record** in `DRILL_LOG.md`: date, scenario, platform, repository, RPO achieved, RTO achieved, pass/fail, issues, tickets.
5. **Clean up:** destroy the recovery environment and its credentials. Confirm destruction in the log.
6. **Improve:** runbook fixes go in within 5 working days.

**Minimum schedule:**

- Restore test: automated nightly (§4).
- Off-VM restore (Lightsail, B3): monthly.
- PITR drill and VM rebuild drills (Oracle and Lightsail): quarterly.
- Full rebuild: semi-annually.
- Before go-live: X-6 plus a timed restore and rebuild on the exact production VM (`docs/deployment/RELEASE_PROCESS.md` §9).
