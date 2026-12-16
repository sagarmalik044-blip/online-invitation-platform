# ih-db — journal (append-only)

Newest last. One entry per finished card: card id, what changed, the command that proved it, what is next.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL and AGENT_ACCESS in place. No card run yet.

## 2026-12-08 — t_5b17a8be (M1: Prisma 7 schema from the canonical draft)
- `packages/db/prisma/schema.prisma`: 139 models / 140 enums translated 1:1 from `docs/database/schema.draft.prisma`
  (names, fields, order, types, relations, `@@map` unchanged) + `@map("<snake_case>")` on 1090 camelCase fields;
  Better Auth's 4 tables excluded with a TODO. Body byte-identical to the draft after removing the `@map` tokens.
- `packages/db/scripts/verify-schema-parity.mjs` (guard: draft↔final, DATA_MODEL 143=139+4, SQL guard tables) and a
  rewritten `packages/db/README.md` (local Postgres + Prisma 7 `prisma.config.ts`, migration flow, gaps).
- Proved: `npx prisma@7 validate --schema packages/db/prisma/schema.prisma` → "valid 🚀", exit 0 (CLI 7.10.1);
  parity guard → PARITY PASS (139/139 models, 1961 fields, 1090 @map); `python -I tools/xref_check.py` → PASS,
  0 errors, same 139/140 counts. Guard tested against 3 broken copies — each exit 1.
- Reported, not resolved (no doc edited): DATA_MODEL §6 `guest_link_stats.distinct_sessions_today` vs draft
  `distinctSessionsDay`+`distinctSessionsDate`; DATA_MODEL §3 `products` kind list missing the draft's `BUNDLE`.
- No migration, no database connection, no commit. Next: P5-04/M2 — first foundation migration + guards from
  `docs/database/sql/ledger_and_rls.draft.sql`, then RLS policies and the policy matrix.

## 2026-12-08 — t_e2743c09 (P5-01: Prisma 7 + RLS spike, ADR-005 A1) — **GO**
- `tests/spikes/prisma-rls/` (28 untracked files, no commit): throwaway 4-model schema (tenants→events→guests + `_control_no_rls`),
  `sql/00_role|01_grants|02_rls|03_fixtures.sql`, `src/prove-1-set-local|2-scoping|3-pool.mjs`, `src/lib.mjs`,
  `run-all.sh`, `evidence/*.txt`, `REPORT.md`, `README.md`, `DOWNLOADS.md`, `.gitignore`.
- Two real servers, both user-local, no container, no fake DB: **PG 18.4** in WSL2 (port 5433; ih-chief's
  mid-run decision) and **PG 17.12** on Windows from the EDB zip (port 5432; the card's pin). Same suite on
  both, exit 0 each: prove-1 **7 PASS**, prove-2 **9 PASS**, prove-3 **97 PASS**.
- Key evidence: `SET LOCAL`/`set_config(...,true)` visible inside the Prisma `$transaction`, empty after COMMIT
  on the same backend pid; cross-tenant `findMany` 0 rows; raw `SELECT` without WHERE 0 rows with no context
  and only tenant A's 3 rows with context; negative controls 5 rows / 2 tenants on the unprotected table and
  3+2 as superuser; 6 sequential + 8 sequential + 4 concurrent interleaved transactions, max=1 pool forced
  reuse, two live backends in phase 3, zero bleed.
- **Guard proven by removal**: `ALTER TABLE guests DISABLE ROW LEVEL SECURITY` → prove-2 fails 7 assertions
  (5 rows, 2 tenants), exit 1; `02_rls.sql` re-applied → 9 PASS, exit 0.
- Findings for P5-04: (1) `@prisma/client-runtime-utils` must be a **direct** dependency when the generated
  client uses a custom `output` under pnpm; (2) `db push --skip-generate` is rejected (exit 1);
  (3) `SET LOCAL` only works inside an interactive `$transaction` — autocommit queries get 0 rows (fail-closed),
  so every repo call needs the wrapper; (4) Windows `pg_ctl start` hangs a piped harness unless stdio is
  redirected, and the server dies with its console (0xC0000142).
- Asset: EDB zip 386,250,119 B, sha256 `6ae2465…7b04ef4` = publisher + P5-B, Defender clean, licence
  PostgreSQL License (read from `pgsql/server_license.txt`). Both servers **stopped** after the run; data dirs
  `C:\Users\sagar\ih-data\pg17` and WSL `/home/sagar/ih-pg18-data` remain (restart commands in the README).
- No commit, no product file touched, root `pnpm-lock.yaml` untouched (spike installed with
  `pnpm install --ignore-workspace` and has its own lockfile).
- Next: P5-04 (schema v0 + first migrations) can proceed on the strength of the GO; real policies and the
  `db_resolver`/SECURITY DEFINER path are still unproven (see REPORT §8).

## 2026-12-08 — t_6d82ebc2 (P5-04: migration history, seeds, destructive-change detector)
- Migration 001 `packages/db/prisma/migrations/20261208174948_init/` (4,128 lines; sha256 `bc55580a…`):
  the full 139-model schema per ADR-021 + `CREATE EXTENSION IF NOT EXISTS citext;` + foundation
  roles/grants/RLS (`workspaces`, `memberships`; 12 tables granted; 127 get none). `auth_*` deferred to P5-08.
  `packages/db/prisma.config.ts` (DATABASE_URL + SHADOW_DATABASE_URL from env), package scripts, and
  `postinstall: prisma generate` writing the client to `packages/db/dist/prisma` — the P5-12 scan finding
  settled without weakening a scan.
- Seeds `scripts/seed.mjs` (2 tenants, 3 users @example.invalid, 2 workspaces, 3 memberships, 6 flags,
  16 settings; fixed UUIDs; ON CONFLICT DO NOTHING; refuses NODE_ENV=production): 54 rows, second run 0 inserted.
- Detector `scripts/check-destructive-migrations.mjs` + self-test (8/8): a real planted `DROP COLUMN`
  migration exits 1 with file:line; removed → exit 0.
- Proved on PostgreSQL 17.12 (`C:\Users\sagar\ih-data\pg17`, port 5432, stopped afterwards): deploy on empty
  `ih_p504` exit 0, two further runs no-op; `migrate diff --from-migrations … --to-schema` "No difference
  detected." exit 0 (control from-empty: 4,017 lines); `validate` exit 0; parity PASS; RLS smoke as `app_api`
  15/15 (cross-tenant 0, no-context 0, staff flag widens to 2, setting gone after commit); turbo 14/14
  0 cached; boundary 0; lint/config:check/xref green; frozen install clean. No commit, no merge.
- Findings: ADR-021 says "the other 126 tables" but 139 − 12 = **127** (measured); ADR-012 §2 names
  `flag_assignments_audit`, which is not in the 139-model schema or DATA_MODEL; M1's DATA_MODEL↔draft
  disagreements remain open. Docs: `packages/db/README.md` rewritten, DATA_MODEL got the migration pointer.
- Next: P5-05 (kernel) and P5-06 (API) consume migration 001; P5-08 generates the `auth_*` tables + migration.

## 2026-12-13 — t_7ba673e5 (P5-11: ledger core) — built and verified, blocked on an external test
- Attempt 2 (attempt 1 crashed after writing a draft). New migration
  `packages/db/prisma/migrations/20261213154912_ledger_core/migration.sql`: append-only triggers, deferred
  balance constraint triggers (≥2 lines, Σ DEBIT = Σ CREDIT per currency), `amount_paise > 0`, account-identity
  guard, no-gift-source CHECK, RLS read gate + append policy, grants, `REVOKE ALL ON FUNCTION … FROM PUBLIC`,
  tested down path. New `packages/db/scripts/ledger-smoke.mjs` (64 assertions) and
  `tests/integration/ledger.integration.test.ts` (8 tests, fast-check 4.11.0). Docs: DATA_MODEL §4 ledger RLS
  rows + read-gate note, `packages/db/README.md` ledger section/verified table/open items. Migrations 001/002
  untouched; no commit, no merge.
- Proved on PostgreSQL 17.12 (port 5432, `C:\Users\sagar\ih-data\pg17`): fresh `ih_p511_final` deploy exit 0
  (3 migrations, 144 tables, applied checksum = file sha256 `9cf91939…`), `migrate diff --from-migrations …
  --to-schema` "No difference detected." exit 0, seed 54 rows then 0 inserted; smoke 64 PASS/0 FAIL (unbalanced
  refused at COMMIT `23514` after both INSERTs, UPDATE/DELETE `42501` as `app_api` and `23001` as owner, each
  guard proven by removal, 0 ledger rows as `app_api` in no context and in both seed tenants, finance switch
  widens, RLS-disabled control, reversal 0 → 123456 → 0, whole-ledger trial balance 0); ledger test 8/8; down
  path on `ih_p511_down3` → ledger schema sha256 `ba4fc8d8…` identical to 001-002.
- Gates: turbo typecheck lint test --force 20/20, 0 cached, exit 0; boundary 0 violations (110 modules / 306
  deps); config:check PASS; xref PASS 0 errors; `packages/db test` detector PASS + PARITY PASS (139/139, 1961
  fields, 1090 @map); validate valid; migrate status up to date. `format:check` is red on 5 files owned by other
  cards (not touched here); this card's files pass prettier.
- **Blocker (external):** `test:integration` was 46/46 at 23:17 and 45/46 at 23:32 and 23:38 — always
  `worker.integration.test.ts` "runs each scheduler tick once with two replicas" (11–12 ticks vs bound 9,
  leaders correct A=1/B=0); the worker file alone fails 3/3. That is P5-07 code/test, outside this card's file
  claim and not a check to change → card blocked `needs_input`: accept with the external failure or hold for a
  P5-07 fix card.
- Open items in the README: ledger write gate (no dedicated role; LEDGER §4 invariant 11 ⚖), account-identity
  concurrency (trigger vs `NULLS NOT DISTINCT` index vs ADR-021 empty diff), no BEFORE TRUNCATE trigger (the
  detector flags the token; measured on a probe), and the divergence from SQL draft §6 (RLS read gate) written
  into DATA_MODEL §4 and the migration header.
- Next: ih-chief's answer; if accepted, P5-11 closes and the P5-14a card (devops) is released. Re-run
  `test:integration` before closing.

## 2026-12-14 — t_8d84b512 (DB-4: TRUNCATE-capability detector rule + ADR-005 Amd 2 doc alignment)
- Run #60 crashed (worker_lost EOFError) after writing the rule, fixtures and DATA_MODEL pointer; this run
  re-read everything whole, finished the README line 262 open-item bullet, and re-ran every gate on the final tree.
- `packages/db/scripts/check-destructive-migrations.mjs`: `RULES` adds `GRANT ALL [PRIVILEGES]` on tables
  (`ON TABLE` / `ON ALL TABLES IN SCHEMA` / default table class; non-table classes skipped), explicit
  `GRANT … TRUNCATE`, and `ALTER TABLE … OWNER TO` an application role (`app_api|worker|report|staff|ledger`;
  quoted names fail closed) — ADR-021 Amendment 2 Decision 1; existing rules unchanged.
- `packages/db/scripts/test-destructive-guard.mjs`: one planted fixture per class (exit 1) + negative controls
  (exit 0); original 8 assertions kept — 15/15 PASS.
- Docs: `docs/database/DATA_MODEL.md` §4 sentence and `packages/db/README.md` line 262 now point at ADR-005
  Amendment 2 (read gate = missing-filter guard; no `app_ledger` in R1; `app_staff` future privilege gate;
  `app_ledger` upgrade path); README script rows + lines 113/119 cite the ADRs.
- Proved final tree: `pnpm --dir packages/db check:destructive` exit 0 (3 files); `pnpm --dir packages/db test`
  15/15 + PARITY PASS (143 models, 1961 fields, 1090 @map); planted fixtures exit 1 each (scratch probe);
  `pnpm turbo typecheck lint test --force` 20/20, 0 cached, exit 0; `pnpm boundary` 0 violations (110 modules /
  306 deps); `python -I tools/xref_check.py` PASS 0 errors.
- Not built (not this card): ADR-021 Amd 2 Decision 2's `BEFORE TRUNCATE` exemption and the owed additive ledger
  guards. No commit, no merge, no migration touched.
- Next: later card for Decision 2 exemption + owed guards; staff-console card owns `app_staff` pool / revoke
  `app_api` ledger SELECT.

## 2026-12-14 — t_c0527080 (FIX-AUD1-04: ADR-021 Amd 2 Decision 2 — migration 004 guards + narrow detector exemption)
- Four prior attempts died rate-limited after writing the work; this run re-read every file whole, fixed the
  migration header sentence that wrongly said the word TRUNCATE was absent, prettier-formatted
  `test-destructive-guard.mjs`, corrected the README seed total to **62 rows** (was copied as 54), and re-ran
  every proof itself on fresh `ih_aud104_final` (PostgreSQL 17.12, postmaster PID 22608).
- New migration `packages/db/prisma/migrations/20261214123045_ledger_truncate_guards/migration.sql` (sha256
  `912ddb12…ddccc`): `ledger_entries_no_truncate` / `ledger_journals_no_truncate`
  `BEFORE TRUNCATE … FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete()` (SQL draft §1 lines 59–66) +
  `REVOKE ALL` then the ledger-core grant shape on the two guarded tables (app_api/app_worker SELECT+INSERT,
  app_report SELECT).
- Detector `check-destructive-migrations.mjs` + `test-destructive-guard.mjs`: exempts only
  `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …` with exactly one TRUNCATE token;
  22 assertions (was 15). GRANT ALL probe still exit 1; real history 5 files PASS.
- Proved on fresh `ih_aud104_final`: deploy 0→5 migrations (adds the 5th on the 4 existing), diff empty, seed
  62 rows → 0, ledger smoke 64/0, owner TRUNCATE entries and journals CASCADE refused `23001` "table … is
  append-only (TRUNCATE blocked)", app_api `42501`, privilege matrix shows no UPDATE/DELETE/TRUNCATE/REFERENCES/
  TRIGGER for app roles, prove-by-removal (disable) and down path (drop, rolled-back tx) both give 0 rows
  inside the tx and restore 4 journals / 8 entries with triggers `O`.
- Gates: `pnpm turbo typecheck lint test --force` 20/20, 0 cached; boundary 0 (127/374); config:check PASS;
  xref PASS 0 errors; prisma validate valid; prettier on both scripts passes. README migration table +
  Migration 004 section + DATA_MODEL §4 updated. PG stopped with `pg_ctl stop` (PID 22608); no Valkey listener.
  No commit, no merge.
- Next: AUD1-04 is closed for ih-quality/FIX-AUD1-DOCS review; child FIX-AUD1-01 (ih-devops) is unblocked.
