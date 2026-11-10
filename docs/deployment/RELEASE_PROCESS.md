# Release Process

| | |
|---|---|
| Owner | Agent 12 (process and tooling), Agent 00 (release approval) |
| Status | Draft v0.2 (T-029, 2026-11-10; Bible §20, master prompt §14 Quality Acceptance Criteria, NFR-OP-01, ADR-013 Amendment 3) |
| Rule | Deploying is not releasing. Code reaches production behind flags, and exposure is a separate, audited decision (ADR-012). |
| Stage | Production starts on the **near-free stage**: one Oracle Always Free A1 VM (arm64) with Docker Compose behind Cloudflare Pro and Tunnel (`docs/devops/INFRASTRUCTURE.md`). Real users and real money arrive only after the go-live gate in §9 is signed. |

## 1. Versioning

| Artefact | Scheme | Notes |
|---|---|---|
| Platform release | `YYYY.MM.N` (for example `2027.01.3`), plus a product milestone label (`R1`, `R2`…) | A git tag on `main`. It lists the image digests and deployment IDs of every deployable. |
| Deployables (web, admin, api, worker) | Git SHA + release tag | One multi-arch manifest (arm64 + amd64) per deployable. The same digest is promoted from staging (amd64) to production (arm64) and to the Lightsail fallback. |
| `packages/contracts` (API + events) | SemVer. Major = new `/vN` API or event version; minor = additive; patch = docs/fix | A breaking change inside a major is blocked by CI (`CI_CD.md` §2) |
| Template packages | SemVer per template (ADR-003) | Published versions are immutable |
| Database schema | Prisma migration sequence | Migrations are tagged `expand` or `contract` in their name and header comment |

## 2. Changelog

- Use Changesets (or an equivalent): each PR that changes behaviour adds a changeset with the affected deployable(s), the type (feature, fix, security, migration, config) and a user-facing note where relevant.
- The release job compiles `CHANGELOG.md` per deployable plus a release note in `docs/deployment/releases/{tag}.md` containing:
  - changes;
  - migrations (expand / contract, expected duration, lock profile);
  - new flags and their default state;
  - configuration or secret changes;
  - risk rating;
  - rollback plan;
  - links to test evidence.
- Customer-visible changes (pricing display, policies, consent text) are flagged for the business owner. Public promises such as "no subscriptions" are not changed without notice (BRD CF-09).

## 3. Backward-compatibility rules (independent deploys)

Each deployable can be deployed or rolled back on its own. These rules make that safe:

1. **API ↔ frontends.** `api@N` serves `web@N-1`/`admin@N-1` and `web@N`/`admin@N` correctly. New API fields are optional for old clients. Removing a field or endpoint requires that no supported client uses it (tracked by request-logging of the client version header `X-Client-Version`) **and** a deprecation period of ≥ 1 release.
2. **API/worker ↔ database.** Code version N runs against schema N-1 and N. That is why migrations follow expand/contract (§5).
3. **Events (outbox / queue).** Consumers accept event versions N-1 and N. Producers emit the old version until all consumers have upgraded. Event payloads carry `type` and `version`.
4. **Worker ↔ jobs in flight.** A new worker must process jobs enqueued by the old version (job payload versioning). A job whose format changes gets a new job name.
5. **Cache keys** include a schema or version segment, so a rollback never reads incompatible cached data.
6. **Feature flags** default to off for new behaviour, so a rollback of the flag is instant and does not need a deploy.
7. **Guest links** (ADR-002) are never broken by any release. The resolver contract is frozen, and changes need a new ADR.

## 4. Release readiness checklist

The checklist is copied into each release note and signed. A feature or module ships only when **all** applicable items pass (master prompt §14).

**Per feature or module in the release:**

- [ ] 1. **Functional verification:** acceptance-matrix rows pass (`docs/testing/ACCEPTANCE_MATRIX_R1.md`), with evidence links.
- [ ] 2. **Integration verification:** cross-module flows pass; integration review logged in `docs/orchestration/INTEGRATION_STATUS.md`.
- [ ] 3. **Data integrity verification:** constraints, idempotency, ledger balance and reconciliation fixtures pass; migration rehearsed on staging.
- [ ] 4. **Security verification:** authorization matrix passes; SAST/SCA/container scan clean, or exceptions recorded; Agent 10 sign-off for auth, links, payments, uploads and guest data.
- [ ] 5. **Responsive verification:** viewports 320-2560 px; mandatory device-matrix cells pass.
- [ ] 6. **Performance verification:** Lighthouse budgets pass; relevant k6 profiles pass; no regression > 10% on guest-path p95.
- [ ] 7. **Error-state verification:** dependency-down, timeout, duplicate and invalid-input paths tested; friendly states present.
- [ ] 8. **Documentation verification:** module README, contracts, runbooks, ADR updates and changelog done.
- [ ] 9. **Regression verification:** full E2E and visual regression green; no untested P1 FR; quarantined tests ≤ 2%.

**Module completion (Bible §19 Definition of Done):**

- [ ] Implementation exists.
- [ ] APIs integrated.
- [ ] Tests pass.
- [ ] Authorization verified.
- [ ] Failure cases handled.
- [ ] Monitoring and alerts defined.
- [ ] Docs updated.
- [ ] Integration review approved by Agent 00.

**Release-level:**

- [ ] Migration plan: expand steps listed with durations; contract steps scheduled; the pgBackRest restore point `release-<tag>` is created and archived before the production migration (`CI_CD.md` §7).
- [ ] Images: both architectures scanned; arm64 smoke passed; signatures verified.
- [ ] Backups healthy: last archived WAL < 2 min old on both repositories; last nightly restore test green.
- [ ] VM headroom: available memory ≥ 1.5 GB and disk < 70% (the blue/green deploy needs room for a second colour).
- [ ] New flags listed with owners, default states and removal tickets.
- [ ] Config and secret changes applied to production and validated (the boot check passes in staging with production-shaped config).
- [ ] Rollback plan written per deployable (§6) and owners on call.
- [ ] Error budget allows a release (`docs/devops/OBSERVABILITY.md` §4).
- [ ] Not inside a change-freeze window (peak auspicious dates), unless it is a hotfix.
- [ ] Customer communication prepared, if the change is customer-visible.
- [ ] Approvals: Agent 00; Agent 10 when security-gated; the business-owner delegate when customer-visible.

## 5. Expand/contract migration procedure

Owner: Agent 06. Executor: the CI migration job.

| Step | Action | Release |
|---|---|---|
| 1. Expand | Add new tables, columns (nullable or with defaults), indexes (`CREATE INDEX CONCURRENTLY` via a raw SQL migration) and new enum values. Never drop or rename. | Release N |
| 2. Dual write | Code writes both old and new shapes. Reads stay on the old shape. | Release N |
| 3. Backfill | An idempotent, batched worker job (bounded batch size, throttled, resumable, progress metric). Verify counts and checksums. | Between N and N+1 |
| 4. Switch reads | Code reads the new shape (behind a flag if risky). The old shape is still written. | Release N+1 |
| 5. Stop old writes | Remove dual write. | Release N+1 or N+2 |
| 6. Contract | Drop the old columns or tables. Needs the `migration:contract` label, Agent 06 approval, a fresh PITR point and confirmation that no deployed version reads the old shape. | Release N+2 or later |

**Rules:**

- `lock_timeout` 5 s and a statement timeout on every migration.
- Long locks are prohibited on hot tables (`guests`, `guest_links`, `rsvps`, `orders`, `ledger_*`).
- **The ledger tables never get destructive migrations.** New fields are additive.
- Financial history is never rewritten.

## 6. Rollback procedures

| Deployable | Mechanism | Target time |
|---|---|---|
| api | Switch the proxy upstream back to the previous colour on the VM, or start the previous digest kept on the VM (`deploy.sh rollback api`) | ≤ 2 min (colour still running) / ≤ 5 min |
| worker | Drain, then start the previous digest; jobs are idempotent | ≤ 5 min |
| web, admin | As api (`deploy.sh rollback web`, `deploy.sh rollback admin`) | ≤ 2 min / ≤ 5 min |
| Feature exposure | Publish the previous flag version (ADR-012) | ≤ 60 s propagation |
| Database (expand migration) | No rollback needed: old code works with the expanded schema | n/a |
| Database (bad contract migration or data corruption) | Runbook RB-10: stop writers for the affected module, restore by pgBackRest PITR into the recovery environment (RB-16 (B)), repair by verified copy-back, reconcile the ledger | RTO per NFR-RC (≤ 1 h) |
| Template publish | Republish the previous template version as default (runbook RB-07) | ≤ 15 min |
| Configuration (prices, commissions) | Publish a new version restoring the previous values. **Historical transactions are unaffected by design** (ADR-008). | ≤ 15 min |

Overall target: rollback of any production change in ≤ 15 min (NFR-OP-01). Automatic rollback triggers are defined in `docs/devops/CI_CD.md` §8.

## 7. Hotfix flow

1. Open a `hotfix/<issue>` branch from the **production release tag**, not from `main` if `main` has unreleased changes.
2. Make the minimal change, with a test reproducing the defect.
3. The required checks run in full. They are never skipped. Hooks and signing are never bypassed.
4. Fast review by the owning agent plus Agent 10 for security fixes.
5. Deploy through `promote.yml` with the canary shortened to 5 min (automatic rollback triggers and the backup-freshness pre-flight still active). This is allowed during a change freeze with Agent 00 approval.
6. Merge the hotfix back into `main` immediately, and record it in the release notes and the communication log.
7. **Security hotfixes** follow responsible disclosure: no detail in public changelogs until fixed and deployed. Incident record in `docs/operations/incidents/`.


## 8. Release cadence

- Staging: continuous, on every merge to `main`.
- Production: weekly release train (Tuesday or Wednesday, mornings IST), plus hotfixes as needed.
- No production releases on peak auspicious dates or the day before them, except hotfixes. The calendar is maintained by Marketing and stored as configuration.
- No production deploys during the nightly restore-test window (02:30-05:00 IST) or the planned OS-reboot window.

## 9. Near-free stage and the go-live gate

**The stage.** Production starts near-free (OD-20 final, ADR-013 Amendment 3): one Oracle Always Free Ampere A1 VM (Pay-As-You-Go tenancy, Mumbai or Hyderabad) running web, admin, api, worker, Valkey, Postgres 17 and the analytics database in Docker Compose; Cloudflare Pro in front with Tunnel; R2 for photos; pgBackRest every 60 s to two encrypted India repositories; a nightly restore test; IaC that rebuilds on Oracle or Lightsail. The owner accepts that a VM failure can stop RSVP, payments and the dashboard for 1-2 h while cached guest pages stay up. Upgrade triggers and moves: `docs/devops/INFRASTRUCTURE.md` §8.

**Go-live gate.** HOSTING_COMPARISON §9.9.2, applied to the near-free stage as §9.10.6 requires (every item except HA and warm DR). **All items must be true before real users or real money.** The signed copy goes in `docs/deployment/releases/go-live.md`.

| # | Item | Evidence | Sign-off |
|---|---|---|---|
| G-1 | **Production accounts:** Oracle tenancy upgraded to Pay-As-You-Go with budget alerts at ₹1; Cloudflare Pro on `invitationhub.store`; a separate AWS account for backup repo2; MFA on every console; two admins (owner + one person) on every account with a sealed break-glass procedure. Production built fresh from IaC; no data or secrets carried over from staging. | Account checklist, IaC apply log | 12, owner |
| G-2 | **Near-free safeguards:** Tunnel only, no open inbound ports (external port scan clean); SSH only through Cloudflare Access with MFA; container CPU and memory limits applied; disk alerts at 70%; worker CPU cap. | Port scan, compose config, alert test | 12, 10 |
| G-3 | **Backups and restore drill:** both pgBackRest repositories encrypted and receiving WAL every 60 s; 7 consecutive green nightly restore tests; one timed full restore on the exact production VM; X-6 PITR drill passed; one rebuild on Lightsail from repo2 (cross-architecture restore proven, or the B3 fallback accepted by the owner); RB-11 rebuild timed at ≤ 2 h. | `DRILL_LOG.md` rows | 12, 06, 08 |
| G-4 | **Load test on the exact VM:** X-5 burst (300 opens in 2 minutes) and LT-NF at the design rate (125 opens/s) pass on this VM shape with the §9.9.4 targets (`docs/testing/PERFORMANCE_AND_LOAD_TESTS.md` §3a); the measured ceiling is recorded. If the design rate is not met, an upgrade (RB-12) happens before go-live. | k6 reports | 12, 11 |
| G-5 | **Monitoring and paging:** dashboards and alerts AL-01..AL-33 live; a test P1 page acknowledged by **both** on-call people (owner + one person); status page live off the VM; heartbeat monitor live; runbooks RB-01..RB-16 written and RB-11, RB-13, RB-15, RB-16 rehearsed. | Paging test record, `DRILL_LOG.md` | 12, owner |
| G-6 | **Security:** security review gate passed (NFR-SE-09: auth, tokens, payments, uploads, guest data); **external penetration test** to OWASP ASVS L2 with no open high or critical findings; CVE scans clean on both architectures; production secrets newly generated; MFA and least-privilege review done. | Agent 10 sign-off, pen-test report | 10 |
| G-7 | **Payments:** KYC complete with Cashfree and Razorpay (PayU only if a signed 0% quote exists); live keys only in production secrets; webhook signatures verified for each gateway; one-click switch, automatic failover and kill switch tested (sandboxes in staging, then one low-value live order per gateway in production, refunded); reconciliation tested end to end per gateway; payout provider KYC and one influencer payout proof bundle verified; GST invoice issued correctly. | Payment test record | 08, 11 |
| G-8 | **Open vendor checks closed:** Cloudflare serve-stale with the origin unreachable, and the guest-shell cache scope decision (`INFRASTRUCTURE.md` §2); paging tool can reach both people by phone or push; Oracle Pay-As-You-Go idle-reclamation position; OCI overage prices; ClamAV and other third-party images on arm64. | Notes in `HOSTING_COMPARISON.md` follow-up | 12, 02 |
| G-9 | **Owner acceptance:** the accepted risk (ADR-013 A3) and the upgrade triggers acknowledged; Oracle terms for commercial use reviewed (?). | Signed record | owner, 00 |
| G-10 | **R1 exit:** X-1..X-7 pass (`docs/testing/ACCEPTANCE_MATRIX_R1.md`). | Evidence links | 11, 00 |
