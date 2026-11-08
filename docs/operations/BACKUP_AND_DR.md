# Backup and Disaster Recovery

| | |
|---|---|
| Owner | Agent 12 (execution). Agent 06 (database restore validation). Agent 08 (ledger verification). |
| Status | Draft v0.1 (Bible §24, NFR-RC-01..06, ADR-009 retention, ADR-013 hosting) |
| Rule | A backup that has never been restored does not count. Every backup class has a scheduled, timed restore test recorded in `DRILL_LOG.md`. |

## 1. Recovery objectives per data class

| Class | Data | RPO | RTO | Source |
|---|---|---|---|---|
| C1 Financial | Orders, payments, refunds, ledger, commissions, payouts, invoices, webhook inbox | ≤ 1 min | ≤ 1 h | NFR-RC-01 |
| C2 Core event data | Events, invitations and versions, guests, links, RSVPs, blessings, check-ins, consent records, audit log | ≤ 5 min | ≤ 1 h | NFR-RC-02 |
| C3 Media | Originals, derivatives, template assets | ≤ 24 h (versioned storage) | ≤ 4 h | NFR-RC-03 |
| C4 Analytics | Raw analytics events, rollups | ≤ 24 h (loss tolerable) | ≤ 24 h | NFR-RC-04 |
| C5 Configuration | IaC, app config, flags and business configuration (in the DB, so covered by C1/C2), secrets | IaC: git. Secrets: the manager's own backup and versioning. | ≤ 2 h to rebuild an environment | Bible §24 |

**Provider check before choosing (blocking for C1).** Confirm that the managed Postgres provider's WAL archiving or PITR granularity actually achieves RPO ≤ 1 min, and record the evidence here. If it does not, choose a provider or tier that does (ADR-013), or accept a documented higher RPO with owner sign-off.

## 2. Backup inventory and schedule

| # | What | Method | Frequency | Retention | Encryption | Location |
|---|---|---|---|---|---|---|
| B1 | PostgreSQL (all databases) | Provider PITR (continuous WAL archiving) | Continuous | 7-14 days of PITR window (per provider tier) | Provider-managed at rest | Primary region (Mumbai) |
| B2 | PostgreSQL | Provider daily snapshots | Daily | 35 days | Provider-managed | Primary region |
| B3 | PostgreSQL | Logical backup (`pg_dump -Fc` per database), via a scheduled job | Weekly (daily for 14 days before peak-season dates) | 13 weeks; monthly copies for 13 months | **Client-side encrypted** (age/GPG with a key held outside the primary account) before upload | **Separate account and provider**, in an India region (payment data stays in India, T-007) |
| B4 | Object storage `originals` + template assets | Bucket versioning + cross-region replication | Continuous | Non-current versions 30 days; deletes recoverable for 30 days | Server-side encryption | Primary + replica region |
| B5 | Object storage `derivatives` | Not backed up; regenerated from originals | n/a | n/a | n/a | n/a |
| B6 | Analytics raw partitions (if in a separate DB) | Snapshots only | Daily | 7 days | Provider-managed | Primary region |
| B7 | Logs archive | Object-storage lifecycle | Continuous | 13 months (ADR-009, observability §6) | Server-side encryption | Primary region, separate bucket |
| B8 | IaC + app config | Git (remote + mirror) | On commit | Forever | n/a | Git host + mirror |
| B9 | Secrets | Secrets-manager versioning + an encrypted export of the key ring (sealed, two-person access) | On change | All versions | Manager + offline sealed copy | Manager + offline |

**Retention vs erasure (ADR-009).**

- Deleted personal data persists in backups only until the backup ages out: 35 days for snapshots, 13 months for monthly logical copies.
- If a restore brings deleted records back, the deletion log is replayed after the restore. This is a required step in RB-01.
- The privacy notice states this backup retention (Agent 10).

## 3. Verification

| Check | Frequency | Pass criteria |
|---|---|---|
| Backup job success (B2, B3, B4 replication) | Each run (AL-14 on failure) | Job succeeded; size within ±20% of trend; checksum stored |
| Automated restore test of the latest B3 into a scratch DB | Weekly | Restore completes; schema matches; row counts within the expected delta; ledger balance query returns 0 imbalanced journals |
| PITR restore drill (B1) | Quarterly + before R1 exit (X-6) | Restore to a chosen timestamp ≤ RTO; verification script passes; time recorded |
| Media restore (B4) | Quarterly | A random sample of 100 deleted and overwritten objects is recovered |
| Full environment rebuild from IaC + backups | Semi-annually | Staging rebuilt from scratch within the C5 RTO |
| Key-ring recovery (B9) | Annually | Sealed copy decrypts; two-person procedure works |

## 4. DR scenarios

| ID | Scenario | Detection | Response | Runbook |
|---|---|---|---|---|
| DR-01 | Accidental deletion (event, guests, media) by a user or staff | Support ticket, audit log | Soft delete first (restore in-app). Hard-deleted or out-of-window data comes back by selective PITR restore. | RB-01 |
| DR-02 | Data corruption from a bad migration or bug | Integrity checks, reconciliation, user reports | Stop writers, PITR to the recovery environment, selective repair, reconcile | RB-10 |
| DR-03 | Database primary failure | Provider HA, AL-12 | Managed failover, then verify | RB-02 |
| DR-04 | Region outage (Mumbai) | Provider status, synthetic probes | Guest shells from the CDN. Option-B warm standby in a second Indian region, if adopted. Otherwise wait and communicate. RPO is the replica lag. | RB-02 |
| DR-05 | Object-storage provider outage | AL-13 / probes | Guest pages show posters and text. Uploads queued. Serve from the replica if configured. | RB-05 |
| DR-06 | Payment provider outage | AL-09 | Checkout kill switch; refetch and reconcile after recovery | RB-05 / RB-04 |
| DR-07 | AI or messaging or video provider outage | AL-13 | Degrade per Bible §7.4 | RB-05 |
| DR-08 | Leaked token-encryption key / database exfiltration | Security signals, AL-20 | Key rotation; possible link regeneration; breach process (72 h) | RB-06 + security breach runbook |
| DR-09 | Ransomware or compromised cloud account | Security alerts, provider notices | Revoke credentials (OIDC roles, keys). Restore from the **off-account** B3 copy and B9 sealed keys into a clean account using IaC. | This document §5 + security runbook |
| DR-10 | Bad template publish | Reports, render failures | Rollback version | RB-07 |
| DR-11 | Bad deploy | Rollback triggers | Revision rollback | RB-08 |

## 5. Clean-room recovery (DR-09, worst case)

1. Declare an incident and freeze all changes. Revoke the CI OIDC trust and all provider API keys.
2. Create a new cloud account and project from IaC (`infra/envs/prod-recovery`).
3. Restore the latest verified B3 logical backup (decrypted with the offline key), then apply WAL or PITR where the old account is still trustworthy. Otherwise accept the B3 RPO, with an owner decision.
4. Restore media from the replica or the off-account copy.
5. Re-issue all secrets. Rotate webhook secrets with the payment provider. Rotate the token-encryption key ring (RB-06).
6. Re-fetch provider events (payments, refunds, payouts) since the backup time, and reconcile.
7. Repoint DNS (Cloudflare) to the new origins after verification.
8. Notify per the breach process if personal data may have been accessed.

## 6. Drill procedure

1. **Plan:** scenario, target timestamp, success criteria, participants (on-call + Agent 06 + Agent 08 for financial data), and the recovery environment (isolated, access-restricted, destroyed afterwards).
2. **Execute:** follow the runbook exactly as written and time each step. Deviations are runbook defects.
3. **Verify** with the verification script:
   - schema version;
   - row counts per table vs the source at the target time;
   - ledger balance;
   - sample guest-link resolution;
   - media sample.
4. **Record** in `DRILL_LOG.md`: date, scenario, RPO achieved, RTO achieved, pass/fail, issues, tickets.
5. **Clean up:** destroy the recovery environment and its credentials. Confirm destruction in the log.
6. **Improve:** runbook fixes go in within 5 working days.

**Minimum schedule:**

- PITR drill: quarterly.
- B3 restore: automated weekly.
- Full rebuild: semi-annually.
- R1 exit X-6 before launch.
