# ih-devops — journal (append-only)

Newest last. One entry per finished card: card id, what changed, the command that proved it, what is next.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL and AGENT_ACCESS in place. No card run yet.

## 2026-12-08 — t_880297b9 P5-B local environment probe
- Read-only probe complete; nothing installed, no config changed, no service started/stopped, no commit.
- Measured: Node v24.13.1, npm 11.8.0, pnpm 10.29.2, Python 3.14.9 / py 3.12.1, git 2.56.1, rg 15.2.0; psql/postgres, docker, jq, make/gcc missing. WSL2 Ubuntu installed/stopped; 16 GB RAM; C: 128 GB free.
- Postgres 17.12 user-local via EDB binaries zip (368.4 MiB, SHA-256 6ae24657…04ef4) is viable without admin; not executed (card read-only).
- Phase 5 readiness: Prisma 7.10.1 + adapter-pg needs PG; edge cache real test needs owner Cloudflare; queue needs Memurai/Valkey; auth email/password needs PG, Facebook needs owner app.
- Next: spike cards after chief/owner go-ahead. No repo files changed; no commits.

## 2026-12-08 — t_880297b9 addendum (what is inside WSL2)
- Stale cron `SHURU` notice: the card was already completed by run 4 (20:31). Re-ran the read-only pass and posted
  one `ADDENDUM` comment with the one thing the report lacked — the WSL2 distro's contents, measured with `wsl -e bash -lc`.
- Measured: Ubuntu 26.04 LTS · PostgreSQL 18.4 + `initdb`/`pg_ctl` at `/usr/lib/postgresql/18/bin` · Redis 8.0.5 ·
  `dockerd` present but `/var/run/docker.sock` absent and no systemd · passwordless `sudo` · Node 22.22.3 (below the
  repo's `node >=24 <25`) · 16 CPUs, 7 GB RAM, 874 GB free.
- Consequence for the spikes: DB + queue need 0 bytes of download via WSL; still unverified at start (read-only card).
- Open for ih-architect/ih-chief, not decided by me: `ENVIRONMENTS.md` targets PostgreSQL 17, WSL ships 18.4 — pin 17 or amend.
- Nothing installed, no config changed, no service started, no commit.

## 2026-12-08 — t_d9d61c4e P5-03 monorepo scaffold
- Added over M0 in the main checkout (HEAD dda6e18), no commit: `turbo.json` pipeline; per-package
  `typecheck`/`lint`/`test` scripts with root `pnpm turbo typecheck lint test` entry point;
  `dependency-cruiser.cjs` (`no-prototype-imports`, ADR-001 rules 1–2, no cycles/unresolvable;
  `pnpm boundary`); `config:check` stub in `tooling/config-check` + `ENV_KEYS` in `@inv/config`;
  exact pins turbo 2.11.14 / dependency-cruiser 18.9.0 / globals 17.15.0 with licence,
  integrity and Defender evidence in `tooling/DOWNLOADS.md`.
- Baseline disclosure: M0's root `pnpm -w lint` was red (117 errors) on P5-01's spike and on
  `packages/db/scripts/verify-schema-parity.mjs` for missing Node globals; fixed by
  `languageOptions.globals = globals.node` and ignoring `tests/spikes/**` (throwaway, own
  lockfile, generated client). No product file was put out of lint scope.
- Proved: `pnpm install --frozen-lockfile` ×2 clean, lockfile sha256 `0351d79e…c0e8c9` stable;
  turbo 9/9 `0 cached` 4.44s; depcruise probe 1 violation exit 1 → probe removed → 0 violations
  exit 0; config:check probe exit 1 → removed → PASS; prototype worktree `70c89ea`
  `pnpm --dir prototype/web build` PASS (`✓ built in 890ms`) and `checks.mjs` 10/10 (JS 198.0 KB);
  `python -I tools/xref_check.py` PASS 0 errors, 5 WARN/13 INFO (unchanged).
- Configured only: `no-app-to-db-or-core`, `core-modules-import-through-index-only` (packages not
  built yet), turbo `build`/`dev` (no package has them yet). Observed not changed: PHASE5-READINESS
  §3 rule 1 says `tests` is the third workspace glob; the owner-committed M0 has `tooling/*`.
  F-016 for this workspace: PATH resolves node v24.13.1 and pnpm 10.29.2 first.
- Next: P5-12 (child t_aa94c942) released by completion; CI is P5-13. Nothing committed.

## 2026-12-08 — t_733cb906 P5-02 guest-shell edge-cache spike (local part)
- Built `tests/spikes/guest-shell/` (throwaway, not product code): Worker maps `/{slug}/{token}` ->
  `/_shell/{slug}/v{n}?lang={locale}` from KV (reserved slugs rejected), token-free cache key,
  Cookie/Referer/Authorization stripped, Worker-level stale-if-error with a one-window backoff,
  structured token-free logging. Runs under Miniflare/workerd (tests + measure) and `wrangler dev --local`.
- Proved: `pnpm test` 24/24 pass (7 pure + 11 Worker + 6 mutation); the same 11 Worker scenarios against
  `test/fixtures/worker-token-key.mjs` give 10/11 expected failures, exit 1; `pnpm negative` 6/6
  DETECTED; `pnpm smoke:wrangler` ready 3,626 ms, MISS->HIT->STALE with origin 5xx, 0 tokens in the
  application log; `wrangler deploy --dry-run` 10.53 KiB / gzip 3.30 KiB, exit 0.
- Local numbers (`evidence/measure.json`): HIT 300 req / 40 tokens / 1 origin fetch, client p95 5.12 ms,
  Worker p95 3 ms; MISS 200 req, client p95 10.72 ms; STALE 101 req / 2 origin fetches, client p95
  5.31 ms; workerd clock 1 ms; host-Node mapping 499.9 ns/iter. No CPU number claimed.
- Not provable locally, stated not estimated: Workers billing CPU, real edge cache + platform
  stale-if-error at a PoP, KV propagation, pre-warm/purge, edge access-log redaction — owner Cloudflare
  A3 + OQ-05 domains.
- Finding: the local `wrangler dev` access line echoes the guest path (token); the application log is
  token-free. P5-13/P5-14/P5-15 must keep access logs out of app logs and verify redaction.
- Nothing committed/deployed; `git status --short prototype/` 0 lines; spike installed with
  `pnpm install --ignore-workspace`, root lockfile untouched. Pinned wrangler 4.171.1 / miniflare
  4.20260730.0, licences read, Defender clean, hashes in `DOWNLOADS.md`.
- Next: real-edge run when A3 + OQ-05 are answered; CI wiring for the spike is P5-13's, not this card's.

## 2026-12-08 — t_62acf5d5 P5-13a CI pipeline + security gates (local half)
- Authored `.github/workflows/ci.yml` with all 13 `CI_CD.md` §2 stages (setup, static, unit+property, authz,
  integration, migration-check, security, build, contract, component+visual, image-build, arm64-smoke,
  lighthouse+e2e) + a `changes` path-filter helper. **Authored, not executed (no GitHub repo, A1/OQ-11).**
  actionlint 1.7.12 exit 0; the same binary on a broken fixture exit 1 (validator proven).
- Installed and pinned four CI tools outside the repo (`C:/Users/sagar/ih-tools/`): gitleaks 8.30.1 (MIT),
  Semgrep 1.188.0 (LGPL-2.1-or-later, py3.12 venv), OSV-Scanner 2.7.1 (Apache-2.0), actionlint 1.7.12 (MIT).
  SHA-256 verified against the publishers' checksums/digests; Defender scan clean on each; rows 5–8 in
  `tooling/DOWNLOADS.md`.
- Proved red→green for every provable gate: gitleaks planted `ghp_` PAT exit 1 → clean exit 0 (one narrow
  `gitleaks:allow` on a fabricated fixture token in the P5-02 spike); Semgrep planted `eval()` exit 1 →
  product scope exit 0; contract typecheck breaking `commit`→`sha` exit 2 → exit 0; boundary planted
  prototype import exit 1 → 0 violations; migration detector planted DROP COLUMN exit 1 → exit 0;
  licence gate GPL fixture exit 1 → 14 expressions/542 packages PASS.
- Real SCA findings (gate RED, not hidden): `effect` 3.20.0 high 8.7 (GHSA-7589-6fvf-x4pw) via
  `prisma > @prisma/config`, fixed ≥3.22.1; `glob` 7.2.3 moderate 6.3 via `@lhci/cli > chrome-launcher >
  rimraf`, fixed 14.0.6. `osv-scanner` and `pnpm audit --audit-level=high` both exit 1, same 2. No dep
  bump (ADR-001 → Renovate); follow-up card needed.
- Ran locally: frozen install; turbo typecheck lint test `--force` 14/14 0 cached; boundary 0; config:check
  PASS; xref PASS; test:unit 6/6; integration 2/2 on PostgreSQL 17.12 (started + stopped); prisma validate;
  migrate diff "No difference detected."; turbo build exit 0 (0 tasks). Prettier was red on 51 files: 41
  were `tests/spikes/**` (added to `.prettierignore`, same scope ESLint already ignores) and 10 product/test
  files got prettier-only formatting; final `format:check` exit 0.
- Not run, stated: component/visual, e2e, a11y, lighthouse (one-browser-run rule — S6 t_329098f5 held the
  lane; P5-12 evidence stands); image-build + arm64 smoke (no Docker, no Dockerfiles, P5-06 routes missing).
- Named gaps: openapi-diff (P5-06), authz matrix (P5-09), custom Semgrep `javascript:` rule, OSV
  new-vs-main baseline + action SHA pins (need A1), GitHub required checks/environments (owner).
- Nothing committed/merged/pushed; `git status --short prototype/` 0 lines; PostgreSQL stopped after the run.

## 2026-12-09 — t_31354acc P5-07 worker skeleton (BullMQ, outbox relay, DLQ, 60 s drain, schedulers)
- Built `apps/worker` (`@inv/worker`): process entry, data catalogue `config/worker.json` (27 queues / 69 jobs / 23 schedule
  declarations / 15 event routes, transcribed from `QUEUES_AND_JOBS.md`), outbox relay over kernel `relayOutboxOnce`
  (`jobId=<eventId>.<job>`, poll 250 ms + LISTEN), BullMQ workers with declared timeouts, DLQ `<queue>.dlq` + metrics,
  scheduler manager (Redis leader lock + atomic `upsertJobScheduler`), graceful shutdown, Prometheus `/metrics` on loopback.
- Contracts: job envelope + outbox payload (`packages/contracts/src/schemas/jobs.ts`); `ANALYTICS_DATABASE_URL` +
  `WORKER_METRICS_PORT` in `@inv/config` (9 keys); ADR-012 A1 enforced structurally (`analyticsQueues` → only those
  handlers get `analyticsDb`; boot fails closed without the URL).
- Proved on real PostgreSQL 17.12 + Valkey 9.0.6 + BullMQ, separate worker processes:
  round-trip outbox→queue→consumer (`{"completed":1,...}`), crash-between-publish-and-mark replay (still 1 job, 1 effect),
  duplicate delivery (2 handler runs, 1 effect, 1 `processed_events`), poison retries→DLQ (attemptsMade 5,
  `DEPENDENCY_UNAVAILABLE`; non-retryable attemptsMade 1) + `worker_dlq_*` metrics + real Prometheus 3.16.0 AL-05
  firing (`WorkerDlqMoneyQueue`, state "firing", value 1.04), Linux SIGTERM during a 30 s burst: exit 1 506 ms,
  34 completed + 166 waiting = 200/200, active 0, forced false; Windows same entry point over stdin 1 404 ms.
  Schedulers: two replicas → one leader, 8 ticks/7 s at 1 s (not 16).
- Gates: turbo typecheck lint test --force 20/20 0 cached; boundary 0 (94 modules/271 deps); config:check PASS;
  xref PASS; format:check PASS; contracts:check PASS (oasdiff "No changes detected"); actionlint exit 0;
  unit 22 files/110 tests. Evidence `ih-worktrees\p5-07-evidence\`.
- CI gauntlet fixed for my own P5-13a file: integration job migrate+seed+VALKEY_URL; contract job contracts:build/check
  with pinned oasdiff 1.42.0 (linux sha256) + generated-drift check. Prometheus 3.16.0 and Linux Node 24.13.1 pinned
  in `tooling/DOWNLOADS.md` rows 20–21 (licence read, sha256, Defender clean).
- Gaps flagged, not hidden: `processed_jobs` table absent (job dedupe = KERNEL §4 `idempotency_keys`), no `outbox_new`
  trigger in migration 001 (poll is the real wake), retry rows "~6 h" impossible under base 2 s/cap 10 min,
  AL-06 60 s vs 2 min doc conflict, no product handlers yet (skeleton mode, schedules wait for handler).
- Nothing committed/merged/pushed; PostgreSQL + WSL Valkey stopped after the runs; `ih_p507` left migrated+seeded.

## 2026-12-09 — t_19d57704 CI-2 integration job: database, migrate, seed, test (proof)
- `.github/workflows/ci.yml` integration job already carried postgres:17 + valkey:8 services and
  migrate → seed → `pnpm test:integration` (P5-07 landed that while closing its own gap). Added what a
  clean runner still needs, each proved by a red run first: (a) `ALTER ROLE app_api LOGIN` after the seed —
  the migration creates app_api NOLOGIN by design (`migration.sql:4047-4053`, "each environment grants
  LOGIN") and the kernel RLS test connects as app_api; measured without it `error: role "app_api" is not
  permitted to log in` (1 failed | 9 passed, exit 1), with it 10/10; app_dev cannot stand in (superuser
  bypasses RLS). (b) `APP_API_DATABASE_URL` on the test step — `kernel.integration.test.ts:41` defaults to
  app_api@…/ih_p505, which does not exist on a fresh runner; measured with a missing app_api DB
  `database "ih_no_such_database" does not exist` (1 failed | 9 passed, exit 1). (c) `set -euo pipefail`
  on the migrate+seed step (runner default `bash -e`; stricter).
- Negative proof (empty `ih_ci_negative`, migrate skipped): seed step → `dev seed FAILED: relation
  "tenants" does not exist`, exit 1; the old test step alone → Test Files 4 failed (4), Tests 1 failed |
  1 passed | 19 skipped (21), exit 1; unreachable server → `P1001`, exit 1. Measured surprise: Prisma
  7.10.1 `migrate deploy` **auto-creates** a missing database when the role has CREATEDB and then
  migrates it (dropped the accidental `ih_ci_missing_db`).
- Positive proof: fresh `ih_ci_local` migrate+seed OK (2 tenants / 3 users / 2 workspaces / 3 memberships /
  6+6 flags / 16+16 settings) but the suite 20/21 — the only failure is P5-12's `db.integration.test.ts:35`
  hard-coding `current_database='ih_test'` (not my file, not changed; the CI service DB is ih_test).
  Fresh `ih_test` (CI-identical; the pre-existing empty one renamed aside and restored): migrate applied,
  same seed counts, grant, `pnpm test:integration` → Test Files 4 passed (4), Tests 21 passed (21),
  exit 0, 50.89 s. The card's "12/12" is P5-05's suite; it is 21 tests now (P5-06/P5-07 added).
- Cleanup: `ih_ci_local`, `ih_ci_negative` and the fresh `ih_test` dropped; original empty `ih_test`
  restored (0 public tables); DB list identical to the start; `app_api` LOGIN true as before; PostgreSQL
  and WSL Valkey stopped. actionlint 1.7.12 exit 0; prettier check PASS. Evidence
  `C:/Users/sagar/Downloads/ih-worktrees/ci-2-evidence/`. Nothing committed/merged/pushed; GitHub-side
  (required checks, SHA pins, hosted-image behaviour) stays with the owner, OQ-11.

## 2026-12-14 — t_92d7cb7d P5-14a environments + IaC skeleton (local half)
- Completed `infra/` after the crashed attempt's partial files: 8 modules — `dns_edge` (zone data, DNS,
  zone settings, AI-crawler block, guest rate limit, `/_shell/` cache, Access apps; +`manage_rulesets`),
  `tunnel`, `vm_host` (oci_a1 | lightsail_vm, no ingress rule / no public port), `compose_stack`,
  `postgres_selfhost` (OLTP + separate analytics config ADR-012 A1 + pg_hba + pgbackrest repo1/repo2,
  archive_timeout 30 OD-25), `backup_repos` (OCI repo1 + S3 repo2 prod-only, versioning, TLS-only),
  `object_storage` (3 R2 buckets, quarantine expiry, media custom domain), `secrets` (15-name contract +
  Doppler store gated by `manage_doppler=false` until A6). `envs/staging` + `envs/prod` wire all 8 with a
  local backend; prod owns shared-zone settings. `*.tfvars.example` names only; credentials are sensitive
  variables with no defaults. `infra/README.md` rewritten; `tooling/DOWNLOADS.md` rows 22–27.
- Proved: `tofu version` → OpenTofu v1.13.11 (windows_amd64); `tofu fmt -check -recursive infra/` exit 0;
  `tofu validate` exit 0 in both envs (after fixing OCI v9 block-vs-attribute schema errors and template
  var names); planted undefined module output → validate exit 1, planted unformatted file → fmt exit 3,
  both reverted → green; credential grep (private-key blocks, token prefixes, literal-on-credential-field,
  40+ char literals) → 0 hits (one path-in-comment hit in P5-07's observability file); `git check-ignore`
  covers .terraform/.state/.generated/*.tfvars; no state dir exists (no plan/apply).
- Pinned OpenTofu 1.13.11: zip sha256 `69c12bbd…82f0` == release SHA256SUMS, exe `684235b9…eb22` ==
  installed; MPL-2.0; Defender clean on zip/exe and on all 5 provider binaries (cloudflare 5.30.0,
  oci 9.15.0, aws 6.75.0, doppler 1.24.0, local 2.9.1). Providers installed from registry.opentofu.org
  (signed), locked in both envs' `.terraform.lock.hcl`. MpCmdRun needs native backslash paths on this host
  (forward slashes → 0x80508023).
- Not run / not claimed: plan, apply, DNS, Tunnel, R2, Doppler, deploy, restore. Owner inputs open:
  OQ-05 (domains), OQ-11 (accounts), OCI region choice, Lightsail bundle size, backup targets (no OQ id),
  Access IdP/emails, SSH public key, 15 secret values. Nothing committed/merged; `apps/`/`packages/` untouched.


## 2026-12-14 — t_ae6f4c6b AUD1-01 contract gate vs published baseline (+ AUD1-03 dump.rdb, AUD1-06 authz echo)
- check.mjs now resolves the baseline from git: --baseline → --baseline-ref → main → origin/main → HEAD → working-tree
  fallback (loud warning + sha256, exit 2 when --baseline-ref misses). Strictness unchanged (oasdiff breaking --fail-on ERR).
- ci.yml contract job: contracts:check BEFORE contracts:build + fetch-depth: 0 on checkout; authz echo updated to the real
  policy.matrix.test.ts (packages/core/src/kernel/security/policy.ts exists).
- dump.rdb deleted + ignored with the valkey cwd-guard note; tooling/README.md documents the gate.
- Proved in the real checkout: code-plant (ReadyResponse.checks removed → exit 1 response-required-property-removed),
  additive (exit 0), no change (exit 0), schema reverted byte-identical (1795 B), doc sha256 00e11e65… unchanged.
- Ref path proven in a throwaway fixture repo (scratch/aud1-01-refproof, its own git init/commit): default main resolution
  labels main @ 53a06b86d664 (blob b33bb636747c); breaking→1, additive→0, identical→0, missing ref→2.
- Gates: actionlint 0, boundary 0 (127/375), config:check PASS, prettier/eslint clean on my files. Pre-existing red: full
  format:check on apps/api/src/http/rate-limit.* (not mine). No commit/merge/push.
- KEY FACT for P5-07b and successors: main/HEAD have NO committed copy of docs/api/openapi.v1.json yet (Phase 5 uncommitted,
  HEAD dda6e18) — the git-ref baseline only engages once the owner commits; until then the gate prints the working-tree
  fallback warning and still catches code-vs-tree breaks.

## 2026-12-14 — t_80f64718 P5-07b scheduler tick duplication: cause = test window; leader registers once per term
- Cause (named from measurements, not theory): **not duplicate ticks — the old test's window**. Run-58 evidence: repro logs
  11/12/12/12 rows; probe.json A ready +4832 ms → B ready (gap 4.5 s), window_ms 11651, 12 rows, BullMQ job ids
  `repeat:seo.build-sitemaps:<millis>` spaced exactly 1000 ms (1 tick/s). Old test booted A to ready, then B, slept 7 s and
  counted every row with no baseline → "7 s" was ~11.65 s. Fresh throwaway probe (deleted): gap 1101 ms → old placement
  = 9 rows/8.16 s, corrected placement (both ready → end) = 7 rows/7.06 s, slot gaps 1000 ms, leaders A=1 B=0.
- Test edit from crashed run 58 kept per ih-chief AUD1-02 ruling (recorded tooling): `Promise.all` boots both replicas
  (`worker.integration.test.ts:504`), baseline counted after both ready (510–512); bound ≤ 9 at line 531 unchanged.
- Code fix `apps/worker/src/runtime/schedulers.ts`: leader registers each executable declaration **once per leadership
  term** (`registered` Set, cleared on leadership loss, re-registers once on re-acquire) instead of `upsertJobScheduler`
  on every tick; renewal tick only renews the lock. No `removeJobScheduler` on loss — scheduler is one shared Redis object
  keyed by id and `removeJobScheduler-3.lua` deletes the next delayed job, so a stale leader's remove would delete the new
  leader's schedule. New unit test `schedulers.test.ts` (3): 1 upsert over 6 ticks, follower 0, lost→reacquired 2.
- Proof after fix: worker file alone 3× green (rows=7 baseline 1 each; leaders A=1/B=0, A=0/B=1, A=0/B=1; 4/4 tests);
  full `pnpm test:integration` 9 files / 55 tests pass 79.64 s; `turbo typecheck lint test --force` 20/20 0 cached
  (@inv/worker 8 files / 29 tests); boundary 0 (128 modules / 382 deps); config:check PASS; prettier/eslint clean.
- PG 17.12 (pid 27612) and WSL Valkey 9.0.6 (pid 46) started for the runs, stopped by PID (`pg_ctl stop`,
  `valkey-cli shutdown nosave`). Evidence `ih-worktrees/p5-07b-evidence/`. No commit/merge; probe file deleted.

## 2026-12-15 — t_d9915c6a CI-1: first GitHub Actions run red — static prettier, integration env names, semgrep secrets (all fixed, nothing committed)
- static: `prettier --write apps/api/src/http/rate-limit.{ts,test.ts}` (the 2 files from run 49512536666);
  `pnpm format:check` exit 0 (this also closes AUD1-01's pre-existing red note).
- integration: reproduced RED with the old 3-var env block on real PG 17.12 (EDB Windows, fresh
  scratch cluster, trust, `initdb -U app_dev`) + Valkey 9.0.6 (WSL) after the workflow's exact
  migrate:deploy + seed + `ALTER ROLE app_api LOGIN` via prisma db execute: 5 files fail /
  `database "ih_p505" does not exist`, `2 failed | 34 passed | 30 skipped (66)`. With ADMIN_DATABASE_URL +
  APP_DATABASE_URL added to the integration step env (tests untouched): **11 files / 66 tests pass,
  exit 0, 68.29 s**. ci.yml diff = +4 lines (2 env + 2 comment) at the integration step. actionlint 1.7.12 exit 0.
- security: pinned semgrep 1.188.0 exact CI command → 2 findings
  (`apps/api/scripts/better-auth-probe{,2}.mjs` dummy 32-hex `secret`), per ih-chief's note deleted both
  probe scripts (git grep: no references); re-run → 0 findings / 213 rules / 154 targets, exit 0.
- Gates after fixes: `turbo lint typecheck` 14/14 exit 0 (api+tests cache-miss re-ran), `test:unit`
  33 files / 452 tests exit 0, format:check 0, actionlint 0. PG stopped via pg_ctl; Valkey shutdown
  nosave; scratch pgdata left for the 24 h prune. Evidence `ih-worktrees/ci-1-evidence/`.
- FLAGGED to ih-chief (comment 205): the security job's steps AFTER semgrep were skipped in the failed
  run and are red when measured now — `pnpm audit --audit-level=high` exit 1 (17 findings: 2 critical +
  9 high better-auth/oidc via DEV-only @better-auth/cli@1.4.21, lodash ≤4.17.23, drizzle-orm <0.45.2,
  effect ≤3.22.0 via prisma>@prisma/config) and `pnpm license:check` exit 1 (3 expressions outside the
  allowlist: rc `(BSD-2-Clause OR MIT OR Apache-2.0)`, expand-template `(MIT OR WTFPL)`, caniuse-lite
  CC-BY-4.0). Not weakened, not changed — dep bumps are Renovate/ADR-001, licence review needs a card.

## 2026-12-15 — t_8b28d8da CI-2 second pass: gitleaks 7 findings allowlisted narrowly + pnpm audit 17 → 0 (nothing committed)
- gitleaks 8.30.1 local, exact CI command `detect --source . --redact --verbose`: BEFORE exit 1, 7 findings / 49 commits:
  deleted probe scripts (commit 3b36862 only) `0123456789abcdef0123456789abcdef` in probe.mjs:6 and probe2.mjs:9;
  4 × tests/integration/{auth,auth-flows,ceremonies,policy}.integration.test.ts `integration-test-secret-0123456789abcdef`;
  infra/modules/compose_stack/variables.tf:41 `valkey = "valkey/valkey:8-REPLACE_WITH_PINNED_DIGEST"` (image-name keyword false positive).
  New `.gitleaks.toml`: `[extend] useDefault = true` (no rule disabled) + 3 global allowlists `condition="AND"` path regex +
  exact line regex. AFTER exit 0, 49 commits, no leaks found. Fixture negative control: 4 planted findings → exit 1 (incl.
  fabricated high-entropy ghp_ inside an allowlisted path on another line; path alone does not skip the file).
- pnpm audit BEFORE 17 advisories (2 critical · 11 high · 3 moderate · 1 low), all with patched versions: better-auth 12
  (via apps__api>@better-auth/cli>better-auth 1.4.21), lodash 2 (4.17.21), drizzle-orm 1 (0.41.0), effect 1 (3.20.0),
  glob 1 (7.2.3). FIX: root package.json — `@lhci/cli` 0.16.1→0.17.0 (drops chrome-launcher 0.13.4>rimraf 3.0.2>glob 7.2.3;
  chrome-launcher 1.2.3 only; lighthouse 13.6.0→13.8.0) and pnpm.overrides `@better-auth/cli>better-auth` 1.7.30,
  `>@better-auth/core` 1.7.30, `>@better-auth/telemetry` 1.7.30, `>@better-auth/utils` 0.5.2, `>drizzle-orm` 0.45.4,
  `@prisma/config>effect` 3.22.6, `lodash` 4.18.1; apps/api/package.json `@better-auth/cli` 1.4.21→1.5.0-beta.13 (stable
  1.4.x imports getMigrations from better-auth/db, moved to better-auth/db/migration in ≥1.7); apps/api/scripts/
  generate-auth-schema.ts comment lines 21–25 only (CLI pin note). AFTER `pnpm audit --audit-level=high` exit 0 "No known
  vulnerabilities found"; `pnpm install --frozen-lockfile` exit 0; CLI generator script exit 0 (90 lines, 5 models).
- Gates: clean detached worktree at HEAD 9716844 + only this card's files → `pnpm turbo typecheck lint test --force`
  20/20, 0 cached, exit 0 (47.8 s); boundary 0 (135 modules/417 deps); config:check PASS; xref PASS 0 errors; audit 0;
  gitleaks 0; worktree removed. Shared tree: boundary 0 (178/556), config:check PASS, integration on real PG 17.12 +
  Valkey 9.0.6 11 files / 66 tests pass 91.9 s, frozen install 0.
- Shared-tree reds NOT this card: another card's UNTRACKED `packages/core/src/modules/import-extract` (2 failing @inv/core
  tests; @inv/worker typecheck TS2724 in pdf.ts), 3 xref errors in untracked OCR docs, 16 prettier files (import-extract +
  tests/golden). pnpm-lock also carries that card's packages/core deps + template-runtime importer. Flagged to ih-chief.
- Still red after audit (security job step 10): `pnpm license:check` exit 1, 3 expressions (rc, expand-template,
  caniuse-lite) — pre-existing, flagged in CI-1, not changed (licence review). No commit, no push.
  Evidence `ih-worktrees/ci-2-fix-evidence/`.

## 2026-12-15 — t_eec1d884 CI-3: licence gate red → green (3 expressions reviewed + allowlisted with reason; nothing committed)
- `pnpm license:check` BEFORE exit 1 (648 packages): DENY `(BSD-2-Clause OR MIT OR Apache-2.0)` rc@1.2.8;
  DENY `(MIT OR WTFPL)` expand-template@2.0.3; DENY `CC-BY-4.0` caniuse-lite@1.0.30001832.
- REVIEW (`pnpm why <pkg> -r --json`): rc + expand-template = 36 unique paths each, every one through
  `better-sqlite3@12.11.1 -> prebuild-install@7.1.3 -> ...`; better-sqlite3 is an optional peer of prisma@7.10.1
  (pulled via @prisma/client in @inv/db/@inv/api + better-auth/drizzle-orm peer chains); prebuild-install runs only in
  better-sqlite3's `install` script (never in app code). rc ships LICENSE.BSD/.MIT/.APACHE2 → choose MIT;
  expand-template LICENSE is MIT (expression MIT OR WTFPL) → choose MIT. caniuse-lite = 16 unique paths, ALL
  devDependencies: @inv/api -> @better-auth/cli@1.5.0-beta.13 -> @babel/core@7.29.17 ->
  @babel/helper-compilation-targets -> browserslist@4.29.6 -> caniuse-lite; CC-BY-4.0 attribution (Ben Briggs /
  caniuse.com), build/codegen-time only, not shipped.
- CHANGE: `tooling/license-check/check.mjs` ALLOWED map +3 exact normalised keys with reason + path comments
  (`(BSD-2-CLAUSE OR MIT OR APACHE-2.0)`, `(MIT OR WTFPL)`, `CC-BY-4.0`), header note updated; no generic OR rule.
- PROVED: `pnpm license:check` AFTER exit 0 — 17 expressions / 648 packages PASS. Fixture path (`--input`; no repo
  fixtures exist): GPL-3.0-only → exit 1 DENY, three-expression fixture → exit 0, empty {} → exit 2 refusing to pass
  blind. `prettier --check` + `eslint` on check.mjs exit 0. Evidence `ih-worktrees/ci-3-evidence/`.
- Shared tree: `tooling/DOWNLOADS.md` was modified at 19:55 local by another card during this run (not touched by me).
  No commit, no push; only tooling/license-check/ touched. Next: security job step 10 should now pass in CI.

## 2026-12-15/16 — t_d1f99678 AUD3-FIX-A: clean gates on main @ 21eb821 (AUD3-01 lint, AUD3-02 format 25, AUD3-03 fresh-clone OCR tests)
- AUD3-02: `prettier --write` on 20 EXT-1 files (14 import-extract incl. ocr-worker.mjs + 6 golden .gt.json); 4 template-runtime
  files already clean via the approved TPL-ENGINE-5 remainder; 25th file `story.all-sections.html` fixed at source by
  AUD3-FIX-C1 (`render-story.mjs` + `story.test.ts` format via repo Prettier config, 18,989 B sha256 9168f5ec…, no
  `.prettierignore` change). Live + snapshot `pnpm format:check` exit 0.
- AUD3-01: no edit by me — committed partial snapshot had `let staged`/`staged?.`; approved remainder in tree has
  `const staged`/`staged.` (asset-intake.ts sha256 701c1155…a4c1); @inv/template-runtime:lint green.
- AUD3-03: new `tooling/ocr-tools/setup.mjs` (7 tessdata_best packs from pinned commit e12c65a9…, 7 sha256 pins +
  `configs/tsv`; idempotent, fail-closed, `--check`); ci.yml unit job installs poppler-utils + builds Tesseract 5.4.0
  from the pinned source tarball (sha256 30ceffd9…) → /usr/local/bin + runs setup.mjs (timeout 15→25); manifest
  `tooling/DOWNLOADS.md` rows 32–34; `tooling/README.md` row; `docs/ai/IMPORT-EXTRACT.md` §5 + import-extract README
  note. Tests untouched, none skipped.
- Proof on clean snapshot `ih-worktrees/aud3-fix-a-snapshot2` (main 21eb821 + working tree, 1200 files, 20:03Z, offline
  frozen install): format:check 0; `pnpm turbo typecheck lint test --force --concurrency=4` 23/23, 0 cached, 1m56.9s;
  `pnpm --dir packages/core test` 14/14 files / 108 tests (env.test.ts added by C2 `t_7813e682`); `pnpm test:unit`
  63 files / 1022 tests; boundary 0, config:check PASS, license PASS, db PARITY PASS. xref FAIL 3 errors, all foreign
  `apps/api/README.md:18-19` (P6-02; flagged on t_8ab1f8fc + its review); clean HEAD xref PASS; snapshot minus that
  README PASS 0 errors. Evidence `ih-worktrees/aud3-fix-a-evidence/` (00–23).
- WSL Ubuntu 26.04 validation of the CI recipe: built Tesseract 5.4.0 from the pinned tarball (65 s on 16 cores),
  `node tooling/ocr-tools/setup.mjs` verified 7 packs → `pnpm --dir packages/core test` 14/14 108 tests and
  `pnpm test:unit` 63/1022 pass with pdftoppm 26.01.0. CI job itself not run on GitHub; GitHub ubuntu-latest ships
  poppler 24.04 (accuracy gate passed on both 24.04.0 Windows and 26.01.0 WSL).
- Shared tree: C1/C2 wrote in the same checkout during this run — coordinated by card comments (I formatted the 20
  import-extract/golden files at 00:55 before C2 claimed at 01:04; C1 fixed the fixture without touching
  `.prettierignore`). No commit/merge/push. Next: ih-quality review; after owner commit re-run the gates on the commit;
  P6-02 README fix pending (xref then PASS).

