# Release Process

| | |
|---|---|
| Owner | Agent 12 (process and tooling), Agent 00 (release approval) |
| Status | Draft v0.1 (Bible §20, master prompt §14 Quality Acceptance Criteria, NFR-OP-01) |
| Rule | Deploying is not releasing. Code reaches production behind flags, and exposure is a separate, audited decision (ADR-012). |

## 1. Versioning

| Artefact | Scheme | Notes |
|---|---|---|
| Platform release | `YYYY.MM.N` (for example `2027.01.3`), plus a product milestone label (`R1`, `R2`…) | A git tag on `main`. It lists the image digests and deployment IDs of every deployable. |
| Deployables (web, admin, api, worker) | Git SHA + release tag | The same artefact digest is promoted from staging to production |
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

- [ ] Migration plan: expand steps listed with durations; contract steps scheduled; PITR restore point noted before the production migration.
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
| api, worker | Shift traffic to the previous revision (container platform). For the worker, drain first; jobs are idempotent. | ≤ 5 min |
| web, admin | Instant rollback to the previous deployment (Vercel / OpenNext) | ≤ 2 min |
| Feature exposure | Publish the previous flag version (ADR-012) | ≤ 60 s propagation |
| Database (expand migration) | No rollback needed: old code works with the expanded schema | n/a |
| Database (bad contract migration or data corruption) | Runbook RB-10: stop writers for the affected module, restore the affected tables from PITR into a side database, repair by verified copy-back, reconcile the ledger | RTO per NFR-RC (≤ 1 h) |
| Template publish | Republish the previous template version as default (runbook RB-07) | ≤ 15 min |
| Configuration (prices, commissions) | Publish a new version restoring the previous values. **Historical transactions are unaffected by design** (ADR-008). | ≤ 15 min |

Overall target: rollback of any production change in ≤ 15 min (NFR-OP-01). Automatic rollback triggers are defined in `docs/devops/CI_CD.md` §8.

## 7. Hotfix flow

1. Open a `hotfix/<issue>` branch from the **production release tag**, not from `main` if `main` has unreleased changes.
2. Make the minimal change, with a test reproducing the defect.
3. The required checks run in full. They are never skipped. Hooks and signing are never bypassed.
4. Fast review by the owning agent plus Agent 10 for security fixes.
5. Deploy through `promote.yml` with the canary shortened to 5 min (automatic rollback triggers still active). This is allowed during a change freeze with Agent 00 approval.
6. Merge the hotfix back into `main` immediately, and record it in the release notes and the communication log.
7. **Security hotfixes** follow responsible disclosure: no detail in public changelogs until fixed and deployed. Incident record in `docs/operations/incidents/`.

The **pre-migration hotfix bundle B-02** for the existing Katha app (F-1, S-2, S-3, C-8, S-20, real-money gifts off) follows this same flow once git exists (B-01). The release tag is `katha-hotfix-1`, and typecheck plus the 62 existing tests plus new regression tests are the gate.

## 8. Release cadence

- Staging: continuous, on every merge to `main`.
- Production: weekly release train (Tuesday or Wednesday, mornings IST), plus hotfixes as needed.
- No production releases on peak auspicious dates or the day before them, except hotfixes. The calendar is maintained by Marketing and stored as configuration.
