# @inv/db — Prisma 7 schema, migration history, RLS and seeds

Status: **P6-02** (card `t_8ab1f8fc`) on top of P5-17, P5-11, P5-08c's migration 003 and
FIX-AUD1-04's migration 004. Migration 001 (the whole schema), 002 (Better Auth tables), the
**ledger-core migration**, migration 003 `20261214105435_auth_grants` (ADR-021 Amendment 1),
**migration 004** `20261214123045_ledger_truncate_guards` (ADR-021 Amendment 2 Decision 2),
**migration 005** `20261214150000_ceremony_rls_grants` (P5-17: RLS + grants for the events
module's functions slice — `events`, `venues`, `ceremonies`, `guest_ceremony_access`) and
**migration 006** `20261215180500_events_core_grants` (P6-02: the events core —
`events`/`venues` INSERT+UPDATE, `event_types` SELECT, `event_slug_history` RLS + grants,
`app_worker` SELECT+UPDATE on `events` + SELECT on `ceremonies` for `events.end-scheduler`) and
**migration 007** `20261216120000_invitation_studio_grants` (P6-04: the studio backend —
`invitations`/`invitation_drafts`/`invitation_versions`/`entitlements` RLS + grants,
`templates`/`template_versions` SELECT, `app_worker` SELECT on `invitation_versions`) and
**migration 008** `20261216180000_guests_core_grants` (P6-05: guests core —
`guests`/`guest_groups` RLS + grants, `guest_ceremony_access` INSERT, the partial unique
index `guests_event_phone_unique`) exist
(numbering is by timestamp; ADR-021 Amendment 1 calls the *auth-grants* migration "003", so refer
to the ledger-core one by its full name). The history was applied to PostgreSQL **17.12** and
proves the ledger, auth grants, the TRUNCATE guards and the ceremony-module RLS/grants on a real
server. Seeds, the destructive-change detector, the RLS smoke and the ledger smoke are in place.
The schema is the M1 translation of `docs/database/schema.draft.prisma` (139 models / 140 enums)
plus the four Better Auth models P5-08a added (143 models / 140 enums), and
`verify-schema-parity.mjs` is still green.

| File | What it is |
|---|---|
| `prisma/schema.prisma` | Canonical Prisma 7 schema: 143 models (139 draft + 4 Better Auth), 140 enums. The generator writes its client to `dist/prisma` (build output, gitignored). |
| `prisma/migrations/20261208174948_init/migration.sql` | **Migration 001** — the whole schema (ADR-021). 4,128 lines: 4,016 generated + the two allowed hand-edits. sha256 `bc55580ac8f2148ef2577ca6ef89ba6daa18e6f37ee19365cfad9a6e3a6c6e11`. |
| `prisma/migrations/20261209195422_better_auth_tables/migration.sql` | **Migration 002** — the four Better Auth tables (P5-08a, ADR-021 point 2), generated, no grants. |
| `prisma/migrations/20261213154912_ledger_core/migration.sql` | **The ledger-core migration** (P5-11): append-only triggers, the deferred balance trigger, amount/identity/gift guards, the RLS read gate and the ledger grants. Hand-written; down path in its header. Its timestamp makes it the third entry in today's history; use the full name, because ADR-021 Amendment 1 uses "migration 003" for the auth-grants migration. |
| `prisma/migrations/20261214105435_auth_grants/migration.sql` | **Migration 003** (P5-08c, ADR-021 Amendment 1): grants only — `app_api` SELECT/INSERT/UPDATE/DELETE on `auth_session` and `auth_account`, SELECT/INSERT/DELETE on `auth_verification`; no grant to `auth_two_factor`, `app_worker` or `app_report`; no RLS. |
| `prisma/migrations/20261214123045_ledger_truncate_guards/migration.sql` | **Migration 004** (FIX-AUD1-04, ADR-021 Amendment 2 Decision 2): the two `BEFORE TRUNCATE` ledger guards `ledger_entries_no_truncate` and `ledger_journals_no_truncate` (SQL draft §1 lines 59–66) plus the ADR-005 Amendment 2 Decision 2 grant shape on the two guarded tables (`REVOKE ALL`, then `app_api`/`app_worker` SELECT+INSERT, `app_report` SELECT). Hand-written, additive; down path in its header. |
| `prisma/migrations/20261214150000_ceremony_rls_grants/migration.sql` | **Migration 005** (P5-17 "Hello module"): RLS (`ENABLE` + `FORCE`, SQL draft §6 `tenant_isolation` policy) on `events`, `venues`, `ceremonies`, `guest_ceremony_access`; `app_api`-only grants — `events` SELECT, `venues` SELECT, `ceremonies` SELECT/INSERT/UPDATE, `guest_ceremony_access` SELECT/DELETE. Hand-written, additive; no table-shape change; down path in its header. |
| `prisma/migrations/20261215180500_events_core_grants/migration.sql` | **Migration 006** (P6-02 events core): `event_slug_history` RLS (`ENABLE` + `FORCE`, `tenant_isolation`) + `app_api` SELECT/INSERT; `app_api` `events` INSERT+UPDATE, `venues` INSERT+UPDATE, `event_types` SELECT (reference, no RLS); `app_worker` `events` SELECT+UPDATE and `ceremonies` SELECT for `events.end-scheduler`. Hand-written, additive; no table-shape change; down path in its header. sha256 `c7076dc4e43099e654c27ff7b624643256912a61d105eb6fc6cc736709e4ac23`. |
| `prisma/migrations/20261216120000_invitation_studio_grants/migration.sql` | **Migration 007** (P6-04 studio backend): RLS (`ENABLE` + `FORCE`, `tenant_isolation`) on `invitations`, `invitation_drafts`, `invitation_versions`, `entitlements`; `app_api` — `invitations` SELECT/INSERT/UPDATE, `invitation_drafts` SELECT/INSERT/UPDATE, `invitation_versions` **SELECT, INSERT only** (immutable by privilege), `entitlements` SELECT only, `templates` + `template_versions` SELECT only; `app_worker` SELECT on `invitation_versions` for `invitations.publish-fanout`; `app_report` nothing. Hand-written, additive; no table-shape change; down path in its header. sha256 `efe336653ac913fd180e0afb0b23a71986c3ee653ef314b6484fd590c4f2bb58`. |
| `prisma/migrations/20261216180000_guests_core_grants/migration.sql` | **Migration 008** (P6-05 guests core): RLS (`ENABLE` + `FORCE`, `tenant_isolation`) on `guests`, `guest_groups`; `app_api` — `guests` SELECT/INSERT/UPDATE (no DELETE: soft delete), `guest_groups` SELECT/INSERT, `guest_ceremony_access` INSERT (SELECT/DELETE from 005); the SQL draft §5 partial unique index `guests_event_phone_unique ON guests (event_id, phone_e164) WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL`; `app_worker`/`app_report` nothing. Hand-written, additive; down path in its header. sha256 `7395df592a30ed79a670c8e39fe93b69ffd77645bff85d915ce3833b304f801d`. |
| `prisma/migrations/20261216210000_links_tokens_resolver/migration.sql` | **Migration 009** (P6-06 personal links): `link_events` converted to monthly range partitions (partitioned parent + attach of the empty legacy table + 2026_12…2027_03 + `ensure_month_partition()`; no `DROP TABLE`), partial unique index `guest_links_one_active_per_guest`, RLS (`ENABLE` + `FORCE`, `tenant_isolation`) on `guest_links`, `guest_link_stats`, `link_events`; `app_api` — `guest_links` SELECT/INSERT/UPDATE, `guest_link_stats` SELECT/INSERT/UPDATE, `link_events` SELECT/INSERT; `app_worker` — the same three plus SELECT on `guests` and `invitations` (links.generate-bulk); `db_resolver` NOLOGIN role + `resolve_guest_link()` SECURITY DEFINER (fixed `search_path = public`, no dynamic SQL, EXECUTE only `app_api`) and its helpers; `app_report` nothing. Hand-written, additive; down path in its header. |
| `prisma/migrations/migration_lock.toml` | Prisma provider lock (`postgresql`). |
| `prisma.config.ts` | Prisma 7 config. `DATABASE_URL` and (for `migrate diff --from-migrations`) `SHADOW_DATABASE_URL` come from the environment. **Only loads when the CLI resolves from this package.** |
| `scripts/verify-schema-parity.mjs` | M1 parity guard (draft ↔ final ↔ DATA_MODEL ↔ SQL guard tables). |
| `scripts/seed.mjs` | Deterministic, idempotent development seed (two tenants, three users, workspaces, memberships, flags, settings). |
| `scripts/rls-smoke.mjs` | Real `app_api` RLS proof on the migrated database. |
| `scripts/ledger-smoke.mjs` | Real ledger proof (P5-11): balanced commit, unbalanced refused at COMMIT, append-only by grant and by trigger, 0 rows as `app_api`, reversal restores the balance, and each guard proven by removal (trigger disabled → the bad write commits; trigger back → refused). |
| `scripts/check-destructive-migrations.mjs` | Fails a migration containing `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DROP SCHEMA/DATABASE`, `ALTER COLUMN … TYPE`, or any statement that confers table `TRUNCATE` capability even when the word is absent (`GRANT ALL` on tables, `GRANT … TRUNCATE`, `ALTER TABLE … OWNER TO` an application role — ADR-021 Amendment 2). The one exemption (Amendment 2 Decision 2) is the `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …` guard form; every other `TRUNCATE` token still fails. |
| `scripts/test-destructive-guard.mjs` | The detector's own test: each destructive class is planted and must exit 1, including the TRUNCATE-capability classes of ADR-021 Amendment 2, while comments/strings, named-verb grants, `REVOKE` and non-table `GRANT ALL` must not. Also proves the Decision 2 exemption is exactly the guard form: `BEFORE TRUNCATE … EXECUTE FUNCTION` exits 0, while an `AFTER TRUNCATE` trigger, a real `TRUNCATE` beside a guard, `TRUNCATE` in a function body, `CREATE OR REPLACE TRIGGER` and `EXECUTE PROCEDURE` exit 1. Wired into `pnpm test`. |
| `src/client.ts`, `src/index.ts` | P5-12's thin `pg` baseline, unchanged. The generated Prisma client is not imported yet; P5-06 replaces the thin client behind the same shape. |

## Migration 001 — what it is, exactly (ADR-021)

- **The full 139-model schema**, generated with `prisma migrate diff --from-empty --to-schema
  prisma/schema.prisma --script` under Prisma CLI **7.10.1** (4,017 lines on stdout; 139
  `CREATE TABLE`, 140 `CREATE TYPE`, 0 `CREATE EXTENSION`).
- **Hand-edit 1:** `CREATE EXTENSION IF NOT EXISTS citext;` prepended (the generator emits
  `CITEXT` columns and never creates the extension).
- **Hand-edit 2:** the foundation access-control section appended: the `app_api`, `app_worker`
  and `app_report` roles (NOLOGIN, NOSUPERUSER, NOBYPASSRLS, NOCREATEDB, NOCREATEROLE),
  `app_tenant()` / `app_staff_cross_tenant()`, `ENABLE` + `FORCE ROW LEVEL SECURITY` with the
  `tenant_isolation` policy on **`workspaces` and `memberships`**, and grants on the **12
  foundation tables only**.
- **No other structural edit.** No partitioning, no triggers, no CHECKs, no extensions other
  than `citext` (those are the SQL draft's §1–§9 objects and arrive with the module cards).
- **Reversibility: explicitly irreversible.** This is the initial baseline and it has no down
  migration: at baseline the database holds no product data, so the restore path is a fresh
  database plus a replay of this file from version control. Every later migration must follow
  expand/contract with its own tested restore path; an applied migration is never edited.
- **The four Better Auth tables are NOT here.** `auth_session`, `auth_account`,
  `auth_verification`, `auth_two_factor` arrive with the Better Auth CLI in **P5-08**
  (ADR-021 point 2); `verify-schema-parity.mjs` rejects hand-written ones.

### Grants and RLS actually applied

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `tenants` | SELECT, INSERT, UPDATE | SELECT | SELECT | no (policy layer) |
| `workspaces` | SELECT, INSERT, UPDATE | SELECT | SELECT | **ENABLE + FORCE** |
| `memberships` | SELECT, INSERT, UPDATE | SELECT | SELECT | **ENABLE + FORCE** |
| `users` | SELECT, INSERT, UPDATE | SELECT | — | no (auth realm) |
| `platform_settings`, `platform_setting_versions` | SELECT | SELECT | SELECT | no (staff-only writes later) |
| `feature_flags`, `flag_versions` | SELECT, INSERT, UPDATE | SELECT | SELECT | no |
| `audit_log` | SELECT, INSERT (append-only: no UPDATE/DELETE) | SELECT, INSERT | — | no (grant-protected) |
| `outbox_events` | SELECT, INSERT, UPDATE | SELECT, INSERT, UPDATE | — | no (grant-protected) |
| `idempotency_keys` | SELECT, INSERT, UPDATE, DELETE | SELECT, INSERT, UPDATE, DELETE | — | no (grant-protected) |
| `processed_events` | SELECT, INSERT | SELECT, INSERT | — | no (grant-protected) |

Every other table gets **no grant** to an application role, no RLS and no ownership. It is
created and unreachable until the module card that first uses it adds its RLS and grants.
No application role has `SUPERUSER`, `BYPASSRLS`, `CREATEDB` or `CREATEROLE`. On this cluster
`app_api` already existed from the P5-01 spike with LOGIN (still `rolsuper=f`, `rolbypassrls=f`),
so migration 001's `IF NOT EXISTS` skipped it; the create-NOLOGIN path ran for `app_worker` and
`app_report`, both measured `rolcanlogin=f rolsuper=f rolbypassrls=f rolcreatedb=f
rolcreaterole=f`.

## The ledger-core migration (P5-11) — `20261213154912_ledger_core`

Card `t_7ba673e5`. The three ledger tables (`ledger_accounts`, `ledger_journals`,
`ledger_entries`) were created by migration 001; this hand-written migration adds the guarantees
Prisma cannot express, from `docs/database/sql/ledger_and_rls.draft.sql` §1:

- **Append-only.** `BEFORE UPDATE OR DELETE` triggers on `ledger_journals` and `ledger_entries`
  raise `restrict_violation` (23001) for every role, the table owner included. No application
  role receives `UPDATE` or `DELETE`; measured `has_table_privilege(...) = false`.
- **Deferred balance.** A `DEFERRABLE INITIALLY DEFERRED` constraint trigger runs at **COMMIT**,
  on both `ledger_entries` (after each line) and `ledger_journals` (after the journal row): a
  journal must have **≥ 2 entries** and **Σ DEBIT = Σ CREDIT per currency**. A balanced journal
  can therefore be built row by row inside one transaction; an unbalanced one is refused at
  COMMIT, never at INSERT, and a journal committed with no lines is refused too.
- **The guard is `SECURITY DEFINER`** (owner = the migration role) with a pinned `search_path`,
  because the application roles may only INSERT (RLS gives them no read policy); the function
  must read the journal as the owner. Proven by removal: the same function without
  `SECURITY DEFINER` refuses a *balanced* journal ("must have at least 2 entries (has 0)").
- **Row guards:** `amount_paise > 0`, the account-identity guard (one row per
  `(code, owner_type, owner_id, currency)`, `NULLS NOT DISTINCT` semantics) and
  `ledger_journals_no_gift_source` (`source_type` cannot be a gift/shaqun source, OD-04).
  The identity guard is a **trigger**, not the SQL draft's unique index: Prisma 7 cannot
  express `NULLS NOT DISTINCT`, and the raw index makes `prisma migrate diff --from-migrations`
  non-empty (measured; it proposes removing the index), which ADR-021 point 5 forbids. The
  trigger catches every sequential duplicate — proven as `app_api` (23505) — but cannot stop
  two *concurrent* first-time inserts of the same account; that needs a recorded decision
  (open item below).
- **RLS read gate.** The ledger has **no `tenant_id`** (DATA_MODEL §4: platform books, column
  RLS = "restricted role"), so tenant isolation cannot be written as `tenant_id = app_tenant()`.
  The gate is instead: a host-tenant `app_api` session reads **0 rows**; the finance switch
  `app.staff_cross_tenant = 'on'` (the same mechanism P5-04's foundation policies use, set
  transaction-locally by the staff realm and audit-logged by the API) widens the same query; the
  read-only `app_report` role reads for reporting. RLS is `ENABLE`, not `FORCE` (the balance
  function must read as the owner); `app_api` is not the owner, not `SUPERUSER` and not
  `BYPASSRLS`, so it cannot bypass the policy — measured, including a control with RLS disabled.
  **Honest limit:** `app.staff_cross_tenant` is a session GUC, and an `app_api` session can set
  it itself (the integration test does exactly that to read the books). The gate therefore
  enforces "no unconditional read", not "only a privileged process may read": the real control
  is the API setting the switch only for an authorised staff/finance request, the same model as
  P5-04's foundation policies (ADR-005 §4). A privilege-level gate is the separate `app_staff`
  role — recorded in ADR-005 Amendment 2, which also rejects a definer resolver.
  This differs from `ledger_and_rls.draft.sql` §6, which lists `ledger_*` as "protected by role
  grants instead" (no RLS, because there is no `tenant_id`): grant-only protection cannot return
  0 rows to a role that holds `SELECT`, which the card requires, so the migration adds this read
  gate on top; the grants themselves stay minimal (`SELECT`, `INSERT`; no `UPDATE`/`DELETE`/
  `TRUNCATE`). Writes stay open to `app_api`/`app_worker` (there is no tenant column to scope
  them) — decided in ADR-005 Amendment 2, see the write-gate entry below.
- **Function hardening.** `EXECUTE` on `forbid_update_delete`, `assert_journal_balanced` and
  `assert_ledger_account_identity` is revoked from `PUBLIC`; the smoke asserts
  `has_function_privilege('app_api', 'assert_journal_balanced()', 'EXECUTE') = false`. They are
  trigger-only (a direct call raises `0A000`), and triggers fire as the table owner.
- **No `BEFORE TRUNCATE` trigger in the ledger-core migration itself.** That file is history and
  is never edited. Application roles have no `TRUNCATE` privilege, and an owner-level guard puts
  the token `TRUNCATE` into an executable statement, which the P5-04 destructive-change detector
  flagged at the time (measured on a probe: a `CREATE TRIGGER … BEFORE TRUNCATE …` file → exit 1).
  ADR-021 Amendment 2 Decision 2 ruled the exemption and the owed guards; they are **migration
  004** (`20261214123045_ledger_truncate_guards`) — see below.

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `ledger_accounts` | SELECT, INSERT | SELECT, INSERT | SELECT | **ENABLE** (finance read + append policies) |
| `ledger_journals` | SELECT, INSERT | SELECT, INSERT | SELECT | **ENABLE** (finance read + append policies) |
| `ledger_entries` | SELECT, INSERT | SELECT, INSERT | SELECT | **ENABLE** (finance read + append policies) |

`account_daily_balances` (the derived reporting rollup) still has **no grant**: it is rebuilt by a
reporting job that does not exist yet, and ADR-021's rule gives it its grants with that card.

The migration's header carries the exact **down path** (drop the policies, triggers, functions and
constraints, revoke the grants, disable RLS). It was executed on a scratch database
(`ih_p511_down3`); afterwards `pg_dump --schema-only --table='ledger_*'` matches a database that
only has migrations 001-002 — both dumps normalize to sha256
`ba4fc8d8e485cd89008f851b1655901997c50f932c27e6f939624de6bc8eec26` once pg_dump 17.12's random
`\restrict` / `\unrestrict` token lines are removed.

### Verified on PostgreSQL 17.12 (P5-11 acceptance)

| Check | Result |
|---|---|
| fresh database `ih_p511_final`, `pnpm --dir packages/db migrate:deploy` | exit 0, all **3** migrations applied (`init`, `better_auth_tables`, `ledger_core`), 144 tables in `public`, applied checksum = the file's sha256 |
| `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` | **`No difference detected.` exit 0** |
| `scripts/seed.mjs` on the fresh database, twice | 54 rows then **0 inserted** |
| `scripts/ledger-smoke.mjs` as `app_dev` + `app_api` | **64 PASS, 0 FAIL** — balanced commit; unbalanced refused **at COMMIT** (`23514`, after both INSERTs were accepted); 1-line and 0-line journals refused; gift source and zero amount refused; UPDATE/DELETE/TRUNCATE as `app_api` `42501`; UPDATE/DELETE as owner `23001`; **each guard proven by removal** (balance triggers disabled → the unbalanced journal commits; append-only triggers disabled → the owner can delete; both restored → refused again); 0 ledger rows as `app_api` with no context and in both seed tenants; the finance switch widens to every row; RLS-disabled control returns rows and the restore returns 0; guard-without-`SECURITY DEFINER` refuses a balanced journal and the restored guard commits it; reversal returns the payable to its exact prior balance; whole-ledger trial balance 0 |
| `tests/integration/ledger.integration.test.ts` (fast-check 4.11.0) | **8/8 tests** — 20 random balanced splits sum to zero and commit; 20 random single-sided sets refused at COMMIT with `23514` and 0 rows stored; 10 random reversals restore the exact prior balance |
| down path on `ih_p511_down3` | executed, ledger schema identical to 001-002 (sha256 above) |

## Migration 003 — auth grants (P5-08c) — `20261214105435_auth_grants`

Card `t_870e9433`, ADR-021 Amendment 1 Decision 4. Grants only — no table shape, FK or RLS:

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `auth_session` | SELECT, INSERT, UPDATE, DELETE | — | — | no |
| `auth_account` | SELECT, INSERT, UPDATE, DELETE | — | — | no |
| `auth_verification` | SELECT, INSERT, DELETE (no UPDATE) | — | — | no |
| `auth_two_factor` | — (staff-MFA card) | — | — | no |

Applied on `ih_p505` on top of 001, 002 and the ledger-core migration: `app_api` insert into
`auth_session` went from `42501` to success, and `auth_two_factor` stays `42501` (the control).
`prisma migrate diff --from-migrations … --to-schema` → `No difference detected.`; the auth E2E
(`tests/integration/auth-flows.integration.test.ts`) runs on `ih_p505` with no fixture `GRANT`
(12/12, P5-08c). No RLS on the four tables, with the reasons in ADR-021 Amendment 1 Decision 2.

## Migration 004 — ledger TRUNCATE guards (FIX-AUD1-04) — `20261214123045_ledger_truncate_guards`

Card `t_c0527080` (AUDIT-1 finding AUD1-04), ADR-021 Amendment 2 Decision 2, SQL draft §1
lines 59–66. Additive, hand-written; migrations 001–003 are untouched.

- **The two guards.** `ledger_entries_no_truncate` on `ledger_entries` and
  `ledger_journals_no_truncate` on `ledger_journals`, both
  `BEFORE TRUNCATE … FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete()` — the
  existing function from the ledger-core migration raises `restrict_violation` (**23001**)
  `table <name> is append-only (TRUNCATE blocked)`. `TRUNCATE` bypasses the append-only row
  triggers, so before this migration the table owner (`app_dev`, the migration role) could
  empty the books; now the owner is refused by the trigger too.
- **Grant shape (ADR-005 Amendment 2 Decision 2).** On the two guarded tables the migration
  runs `REVOKE ALL` for `app_api`, `app_worker` and `app_report`, then re-grants exactly the
  ruled shape: `SELECT, INSERT` to `app_api` and `app_worker`, `SELECT` to `app_report`.
  No application role holds `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES` or `TRIGGER`
  (`has_table_privilege` measured). The grant statements do not spell `TRUNCATE` (they use
  `REVOKE ALL` then the exact re-grants): the detector's Decision 2 exemption covers only
  the `CREATE TRIGGER … BEFORE TRUNCATE` statements.
- **Detector exemption (Decision 2, narrow).** `check-destructive-migrations.mjs` exempts the
  generic `TRUNCATE` word rule only for a statement matching
  `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …` (exactly one
  `TRUNCATE` token, fail closed on `CREATE OR REPLACE TRIGGER` and `EXECUTE PROCEDURE`).
  Every other `TRUNCATE` token still fails — `TRUNCATE TABLE`, an `AFTER TRUNCATE` trigger,
  a `TRUNCATE` statement beside a guard, dynamic SQL in a function body — and the
  `GRANT ALL` / `GRANT … TRUNCATE` / `OWNER TO app_*` capability rules are unchanged
  (planted `GRANT ALL ON TABLE "ledger_entries" TO app_api;` probe → exit 1).
- **Down path** (header): `DROP TRIGGER ledger_entries_no_truncate ON ledger_entries;` and
  `DROP TRIGGER ledger_journals_no_truncate ON ledger_journals;`. The grant statements
  re-apply the ledger-core migration section 5 shape verbatim, so the down path leaves it
  as it was. Proven in rolled-back transactions on the fresh database: with both triggers
  `DISABLE`d, `TRUNCATE ledger_journals CASCADE` succeeds inside the tx (0 journals /
  0 entries); with both triggers `DROP`ped, owner `TRUNCATE ledger_entries` succeeds
  (0 entries inside the tx); after ROLLBACK the 4 journals / 8 entries and both enabled
  triggers are back and the owner `TRUNCATE ledger_entries` is refused again (`23001`).

### Verified on PostgreSQL 17.12 (FIX-AUD1-04 acceptance)

| Check | Result |
|---|---|
| fresh database `ih_aud104_final`, `pnpm --dir packages/db migrate:deploy` | exit 0, all **5** migrations applied: `init`, `better_auth_tables`, `ledger_core`, `auth_grants`, `ledger_truncate_guards`; applied checksum = the file's sha256 (`ledger_truncate_guards`: `912ddb12448f132d30d6d6c6e0c0322c7da38c90b0439b1c274c20c69a7ddccc`) |
| `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` | **`No difference detected.` exit 0** |
| `scripts/seed.mjs` on the fresh database, twice | **62 rows** (2+3+2+3+7+7+19+19) then **0 inserted** |
| `scripts/ledger-smoke.mjs` as `app_dev` + `app_api` | **64 PASS, 0 FAIL** (unchanged — the migration adds no row/balance guard to that script) |
| owner `TRUNCATE ledger_entries` | refused **`23001`** `table ledger_entries is append-only (TRUNCATE blocked)` (trigger `ledger_entries_no_truncate`), rows unchanged (`journals=4 entries=8` before and after) |
| owner `TRUNCATE ledger_journals CASCADE` | refused **`23001`** `table ledger_journals is append-only (TRUNCATE blocked)` (trigger `ledger_journals_no_truncate`); plain `TRUNCATE ledger_journals` without CASCADE is refused earlier by PostgreSQL's FK check (`0A000`, `ledger_entries` references `ledger_journals`) |
| `app_api` `TRUNCATE ledger_entries` / `ledger_journals` | **`42501`** `permission denied for table …`; full `has_table_privilege` matrix on the ledger tables: `app_api`/`app_worker` SELECT+INSERT `t`, UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER `f`; `app_report` SELECT `t`, rest `f` |
| prove-by-removal (rolled-back tx) | both triggers `DISABLE`d, `TRUNCATE ledger_journals CASCADE` succeeds inside the tx (0 journals / 0 entries); ROLLBACK → 4 journals / 8 entries back, both `tgenabled='O'`, owner `TRUNCATE ledger_entries` refused again (`23001`) |
| down path in a rolled-back tx | both triggers `DROP`ped, owner `TRUNCATE ledger_entries` succeeds (0 entries inside the tx); ROLLBACK → 4 journals / 8 entries back, both triggers restored (`O`) |
| `pnpm --dir packages/db check:destructive` | **PASS**, 5 migration files, exit 0 |
| `pnpm --dir packages/db test` | destructive-guard **22 assertions** all pass + **PARITY PASS** (143 models / 140 enums) |
| planted `GRANT ALL ON TABLE "ledger_entries" TO app_api;` probe | **exit 1**, `GRANT ALL on a table (confers TRUNCATE)` |
| tree gates | `pnpm turbo typecheck lint test --force` **20/20, 0 cached**, exit 0; `pnpm boundary` 0 violations (127 modules / 374 deps); `pnpm config:check` PASS; `python -I tools/xref_check.py` PASS 0 errors; `pnpm --dir packages/db prisma:validate` valid |

## Migration 005 — ceremony module RLS + grants (P5-17) — `20261214150000_ceremony_rls_grants`

Card `t_7f881e3e` (P5-17 "Hello module": the event's functions — ceremonies; ENDPOINT_CATALOGUE_R1
§5 lines 102–104; FR-EVT-03; L-2). Additive, hand-written; migrations 001–004 are untouched (the
tables were created by migration 001 — ADR-021 point 3: their RLS and grants arrive with the module
card that first uses them).

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `events` | SELECT | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `venues` | SELECT | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `ceremonies` | SELECT, INSERT, UPDATE | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `guest_ceremony_access` | SELECT, DELETE | — | — | **ENABLE + FORCE** (`tenant_isolation`) |

- **Policy** is the SQL draft §6 text verbatim and the P5-04 foundation shape:
  `USING (tenant_id = app_tenant() OR app_staff_cross_tenant())` / same `WITH CHECK`.
- **Why each table**: `events` SELECT is the policy guard's ownership lookup (the parent event
  decides `own` / `other_event`); `venues` SELECT is the same-event/tenant check of an optional
  `venue.venueId` (DATA_MODEL §5: "same-tenant check in service" — the bare FK would accept another
  tenant's venue); `ceremonies` SELECT/INSERT/UPDATE is create / edit / soft delete (`deleted_at`,
  DATA_MODEL §1 — the API never hard-deletes); `guest_ceremony_access` DELETE removes the guest
  ticks when a function is removed (ENDPOINT_CATALOGUE_R1 §5), with SELECT required by PostgreSQL
  for the DELETE's WHERE clause.
- **`app_worker` / `app_report` get nothing**: no Phase 5 worker job or report reads these tables
  (ADR-021 point 3, least privilege). No TRUNCATE/REFERENCES/TRIGGER privilege anywhere.
- **Verified on PostgreSQL 17.12 (P5-17)**: fresh DB `ih_p517_fresh` → all six migrations applied
  (001–005), `prisma migrate diff --from-migrations … --to-schema` → `No difference detected.`,
  seed loads (2/3/2/3/7/7/19/19 rows, second run 0 inserted); `ih_p505` and `ih_test` on 001–005 +
  seed. `tests/integration/ceremonies.integration.test.ts` **8/8** on `ih_p505` as `app_api`:
  no context → 0 rows on all four tables; AGENCY tenant → 0; PLATFORM tenant → its rows; staff
  switch (`app.staff_cross_tenant='on'`) widens the same query (control); grant matrix measured
  with `has_table_privilege`; cross-tenant HTTP is 404 / same-tenant other host 403 FORBIDDEN.
  Down path is in the migration header.

## Migration 006 — events core RLS + grants (P6-02) — `20261215180500_events_core_grants`

Card `t_8ab1f8fc` (P6-02 events core; ENDPOINT_CATALOGUE_R1 §5 lines 94–105; FR-EVT-01..04,
06..07; L-1; OD-01c). Additive, hand-written; migrations 001–005 untouched; no table-shape
change (`migrate diff` empty). `event_slug_history` gets its RLS policy; `events`, `venues`
and `ceremonies` keep migration 005's policy.

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `events` | SELECT (005), **INSERT, UPDATE** | **SELECT, UPDATE** | — | **ENABLE + FORCE** (005) |
| `venues` | SELECT (005), **INSERT, UPDATE** | — | — | **ENABLE + FORCE** (005) |
| `event_types` (reference) | **SELECT** | — | — | no (DATA_MODEL §5: taxonomy) |
| `event_slug_history` | **SELECT, INSERT** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `ceremonies` | SELECT, INSERT, UPDATE (005) | **SELECT** | — | **ENABLE + FORCE** (005) |

- **Why each grant:** `events` INSERT/UPDATE — create (DRAFT), edit, archive (`deleted_at`
  soft delete), the end-scheduler's PUBLISHED → ENDED; no DELETE. `venues` INSERT/UPDATE —
  `PATCH /events/{id}` venue upsert and `venue: null` soft delete. `event_types` SELECT — the
  `type` slug resolves on create/edit and the response joins it; the taxonomy is seeded
  (idempotently) by `scripts/seed.mjs`, never written by the API. `event_slug_history`
  SELECT/INSERT — a slug rename appends the old slug (BR-71 family); rows are never updated or
  deleted, so no UPDATE/DELETE grant.
- **`app_worker` (the one exception to app_api-only):** ADR-021 point 3 — the grants arrive
  with the module card that first uses the table, and this card's `events.end-scheduler`
  handler runs as the background-job role. It gets exactly what the handler reads and writes:
  `SELECT, UPDATE ON events` and `SELECT ON ceremonies` (the end anchor is the last
  ceremony's end — the COALESCE of the SQL draft's `resolve_guest_link()`). Nothing on
  `venues`, `event_types`, `event_slug_history`. `tenants` SELECT and `outbox_events`
  INSERT/UPDATE are migration 001's. `app_report` gets nothing.
- **Seed:** `event_types` taxonomy — 8 rows (wedding, birthday, anniversary,
  baby-announcement, engagement, party, religious-cultural, other), fixed ids
  `…0901`–`…0908`, `default_features_minor` true for birthday and baby-announcement, second
  run inserts 0.
- **Verified on PostgreSQL 17.12 (P6-02):** fresh DB `ih_p602_fresh` — 7 migrations
  (001–006) applied, 144 tables, checksum = file sha256, `migrate diff --from-migrations …` →
  `No difference detected.`, seed 8 `event_types` inserted (2nd run 0); `rls:smoke` 15/15;
  `ih_p505` on 001–006 + seed. `tests/integration/events.integration.test.ts` 16/16: RLS 0
  rows without context / AGENCY tenant on events, venues and slug history (event_types
  readable — no RLS), staff switch widens, `WITH CHECK` refuses a cross-tenant INSERT as
  `app_api` (`42501`), the grant matrix above measured with `has_table_privilege`, the
  scheduler runs under `SET ROLE app_worker` and its RLS is bound by the tenant. Down path is
  in the migration header.

## Commands (run from `packages/db`, never the repo root)

The Prisma 7 CLI only loads `prisma.config.ts` when `prisma` resolves from this package. From
the repository root the same command prints **nothing** and exits 0 (ADR-021's silent trap).

```console
$ export DATABASE_URL='postgresql://<role>@127.0.0.1:5432/<db>'
$ export SHADOW_DATABASE_URL='postgresql://<role>@127.0.0.1:5432/<throwaway-shadow-db>'   # migrate diff only

$ pnpm --dir packages/db exec prisma validate
$ pnpm --dir packages/db migrate:deploy       # prisma migrate deploy
$ pnpm --dir packages/db migrate:diff         # from-migrations -> to-schema, --exit-code
$ pnpm --dir packages/db seed                 # deterministic dev seed (owner role)
$ pnpm --dir packages/db rls:smoke            # connect as app_api
$ pnpm --dir packages/db ledger:smoke         # DATABASE_URL + APP_API_DATABASE_URL
$ pnpm --dir packages/db check:destructive    # scans prisma/migrations/*/migration.sql
$ pnpm --dir packages/db test                 # detector test + parity guard
```

`migrate diff --from-migrations` replays the history into an empty shadow database, so
`SHADOW_DATABASE_URL` is required by the pinned CLI (measured: without it, exit 1 with
"You must set `datasource.shadowDatabaseUrl`…"). Use a throwaway database, never a shared one.

The migration creates the three application roles **NOLOGIN**. A throwaway environment that
wants to run the RLS smoke grants login explicitly (cluster-level, not a migration):
`ALTER ROLE app_api LOGIN;` — credentials/LOGIN are provisioning's job (P5-14).

## Verified on PostgreSQL 17.12 (P5-04 acceptance, run 2026-12-08)

Server: `PostgreSQL 17.12` (P5-01's EDB binaries, data dir `C:\Users\sagar\ih-data\pg17`,
started for this card on port 5432).

| Check | Result |
|---|---|
| `prisma migrate deploy` on **empty** `ih_p504` | exit 0, `20261208174948_init` applied |
| same command a second/third time | exit 0, `No pending migrations to apply.` |
| tables after deploy | **140** in `public` = 139 models + `_prisma_migrations` |
| `prisma migrate diff --from-migrations … --to-schema prisma/schema.prisma --exit-code` | **`No difference detected.` exit 0** (empty script is the 31-byte `-- This is an empty migration.` marker) |
| control `--from-empty … --script` under the same config | exit 0, **4,017 lines** (139 `CREATE TABLE`, 140 `CREATE TYPE`) — matches ADR-021 |
| `prisma validate` | `The schema … is valid 🚀`, exit 0 |
| `node packages/db/scripts/verify-schema-parity.mjs` | **PARITY PASS** (139/139, 1961 fields, 1090 `@map`) |
| detector, planted `ALTER TABLE "users" DROP COLUMN "phone_e164";` | **exit 1**, `…:3: DROP COLUMN …`; probe removed → exit 0 |
| detector self-test (`scripts/test-destructive-guard.mjs`) | 8/8 assertions (DROP COLUMN, DROP TABLE, TYPE, TRUNCATE, dynamic SQL; comments/strings clean) |
| `scripts/seed.mjs` run twice | 54 rows then **0 inserted**, same output |
| `scripts/rls-smoke.mjs` as `app_api` | **15 PASS, 0 FAIL**: no context → 0 rows; own tenant → 1 workspace; cross-tenant → 0; staff flag → 2; after commit setting `""` and 0 rows |
| `pnpm turbo typecheck lint test --force` | **14/14 successful, 0 cached**, exit 0 |
| `pnpm boundary` | **0 violations**, 22 modules / 28 dependencies, exit 0 |
| `pnpm lint` (root, includes `eslint .`) | exit 0 |
| `pnpm config:check` | PASS, 9 source files, 0 keyed reads |

## Deterministic dev seed

`scripts/seed.mjs` creates, with fixed UUIDs and timestamp `2026-01-01T00:00:00Z`:

- two tenants: `platform` (`PLATFORM`) and `dev-agency` (`BUSINESS`);
- three users with `@example.invalid` addresses (no real person; no phone numbers);
- one workspace per tenant, three memberships;
- **seven** BOOLEAN kill-switch flags: the six from ADR-012 §6 (payments, gifts, AI, uploads,
  3D on; platform WhatsApp API off) plus P5-10's `auth.facebook.enabled` (default off since
  CODE-1 / L-15 / X-6 — no Facebook provider exists yet; safe value off), each with a
  published version 1;
- the 16 `platform_settings` keys from `DATA_MODEL.md` §11 whose default is a concrete value
  plus P5-10's three login-method toggles (`auth.email_password_enabled` and
  `auth.magic_link_enabled` on; `auth.facebook_enabled` off until the Facebook provider
  exists; `auth.google_enabled` was already seeded off) and CODE-1's
  `money.supported_currencies` (`type: JSON`, value `["INR"]`, owner `payments`) — **20
  rows**, each with version 1. Keys whose default is "owner to set" are deliberately not
  seeded. New rows are appended at the end of each array so the existing fixed IDs do not
  shift.

It refuses `NODE_ENV=production`, never logs the connection string (host/database only), and
uses `ON CONFLICT (id) DO NOTHING` so a second run inserts nothing. Run it as the owner role,
not as an application role (RLS would fail closed). Synthetic data only — it must never be
run against staging or production.

## The generated Prisma client and the P5-03 scans

The generator output moved from `src/generated/prisma` to **`dist/prisma`** (`package.json`
`postinstall`: `prisma generate`). `dist/` is build output and is already outside every source
scan: `eslint.config.mjs` ignores `**/dist/**`, `dependency-cruiser.cjs` excludes `dist`, and
`tooling/config-check` walks only `apps/*/src` and `packages/*/src`. No scan rule was relaxed.
Proof: the gates above were run **with** the generated client on disk in `dist/prisma`
(`config:check` scanned 9 source files and found 0 reads; boundary 22 modules; lint exit 0).
The client is never hand-edited and is gitignored; if it is missing, `prisma generate` recreates
it.

## Rules for the next editor

- **An applied migration is never edited.** History is a one-way door (ADR-021). A correction
  is a new expand/contract migration: additive first, backfill, switch, then a later cleanup.
- Run `pnpm --dir packages/db check:destructive` before proposing a migration. A destructive
  statement fails the gate; the only way through is a reviewed, recorded decision, not a
  weaker check. The only `TRUNCATE` exemption is the ADR-021 Amendment 2 Decision 2 guard form
  (`CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … ON … EXECUTE FUNCTION …`); do not widen it.
- A red `verify-schema-parity.mjs` means **stop**: the schema no longer matches the draft and
  must not be migrated.
- `prisma format` would realign `schema.prisma` and is not run on this file.
- Never commit `.env`, a connection string or a `*.db` file.

## Open items and known deviations (not fixed by P5-04)

- **Better Auth's four tables** — P5-08 generates them and commits their migration; the parity
  guard's treatment of the generated models is P5-08's recorded decision.
- **Partitioning of `audit_log` and `link_events`** is a named follow-up (ADR-021 point 4); it
  must land while those tables are empty. `analytics_events` and `referral_clicks` are created
  in OLTP by migration 001 although ADR-012 Amendment 1 keeps analytics in a separate
  database — a known deviation recorded in ADR-021; they carry **no grants** here.
- **SQL guards §2–§5 and §7–§9** (versioned-row freezes, exclusion constraints, CHECKs, partial
  unique indexes, partitioning, invoice counter) are **not** in migration 001, and §6 is present
  only as the two foundation policies plus the session-context helpers — the guest-link resolver,
  the staff/restricted roles and the RLS of every other table arrive with the module card that
  first uses them. **§1 (the ledger guards) landed in the ledger-core migration** (P5-11) — see
  the section above.
- **Ledger write gate (P5-11)** — decided in **ADR-005 Amendment 2** (2026-12-13): read gate kept as a missing-filter guard; no `app_ledger` role in R1; `app_staff` is the future privilege gate; `app_ledger` is the recorded upgrade path.
- **Ledger account identity hardening (P5-11).** SQL draft §1's
  `UNIQUE (code, owner_type, owner_id, currency) NULLS NOT DISTINCT` cannot be created today:
  Prisma 7 cannot express `NULLS NOT DISTINCT` and a raw index makes the ADR-021 point 5
  empty-diff acceptance fail (measured, pasted in the card). The sequential guard is a trigger
  (`ledger_accounts_identity_guard`); a concurrency-safe unique index needs a recorded
  decision — ADR-021 amendment or a schema/parity change — and must not be smuggled in as a
  "non-empty diff explained".
- **ADR-012 §2** names a `flag_assignments_audit` table that does not exist in the 139-model
  schema or in `DATA_MODEL.md`; audit of flag changes is in `audit_log` (Bible §22). Recorded
  for ih-architect; not added here (never invent a table).
- **ADR-021's count "the other 126 tables"** is off by one: 139 models − 12 foundation tables =
  **127** tables with no grant. The rule is right, the number is not; measured on this
  migration.
- **PgBouncer transaction mode** is still untested with the real policies (P5-01 §8).
- The M1 draft ↔ `DATA_MODEL.md` disagreements (`guest_link_stats` counters; `ProductKind`
  `BUNDLE`) remain open; the schema follows the draft.

## Migration 007 — invitation studio RLS + grants (P6-04) — `20261216120000_invitation_studio_grants`

Card `t_96df9f21` (P6-04 studio backend; ENDPOINT_CATALOGUE_R1 §6 lines 111–116; FR-CUST-01,
03, 04, 05, 09; FR-REN-07; DATA_MODEL §5). Additive, hand-written; migrations 001–006
untouched; no table-shape change (`migrate diff --from-migrations … --to-schema` → `No
difference detected.` on a fresh DB 001→007). sha256 `efe336653ac913fd180e0afb0b23a71986c3ee653ef314b6484fd590c4f2bb58`.

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `invitations` | **SELECT, INSERT, UPDATE** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `invitation_drafts` | **SELECT, INSERT, UPDATE** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `invitation_versions` | **SELECT, INSERT only** | **SELECT** | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `entitlements` | **SELECT only** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `templates` | **SELECT only** | — | — | no (tenant-less catalogue) |
| `template_versions` | **SELECT only** | — | — | no (tenant-less catalogue) |

- **Why each grant:** `invitations` INSERT/UPDATE — the create transaction binds the invitation
  on `POST /v1/events` with `templateId?`; publish sets `published_version_id` /
  `entitlement_id` / `lock_version`; unpublish clears `published_version_id`; soft delete
  (`deleted_at`) — no DELETE. `invitation_drafts` SELECT/INSERT/UPDATE — the working copy
  (create = empty `{}` `"rev-0"`, save, restore, publish sets `base_version_id`); no DELETE.
  `invitation_versions` SELECT/INSERT only — published snapshots are **immutable by
  privilege**: an UPDATE or DELETE as `app_api` fails `42501` (proven in the P6-04 integration
  test); the draft-SQL immutability trigger is not in migration 001 and arrives with the
  retention card (P6-32). `entitlements` SELECT only — publish reads the event's
  `TEMPLATE_LICENSE` through the entitlements module service (ADR-004 §3); the writes belong
  to P6-13 (`order.paid`). `templates` / `template_versions` SELECT only — the pinned
  template version's `manifest` + `data_schema` for `@inv/template-runtime` validation; the
  templates module (P6-28) owns writes. `app_worker` SELECT on `invitation_versions` — the
  `invitations.publish-fanout` handler checks the snapshot against the outbox payload under
  RLS; nothing else. `app_report` nothing.
- **Verified on PostgreSQL 17.12 (P6-04):** fresh `ih_p604_fresh` 001→007 (8 migrations, 144
  tables, 007 checksum = file sha256), seed, `rls:smoke`; `tests/integration/invitations.integration.test.ts`
  measures no-context 0 rows / AGENCY tenant 0 platform rows / PLATFORM its rows / staff switch
  widens / WITH CHECK 42501 / the full privilege matrix / `invitation_versions` UPDATE and
  DELETE → 42501. Down path is in the migration header.

## Migration 008 — guests core: RLS + grants + phone unique index (P6-05) — `20261216180000_guests_core_grants`

Card `t_22d7ac9a` (P6-05 guests core: manual CRUD, E.164 phone, dedupe, soft delete, per-guest
ceremony ticks; ENDPOINT_CATALOGUE_R1 §7 lines 125–131; FR-GST-01, 06..09; L-2; DATA_MODEL §6).
Additive, hand-written; migrations 001–007 untouched; RLS, grants and the SQL draft §5 partial
unique index `guests_event_phone_unique` (no table-shape change: `migrate diff` empty).
sha256 `7395df592a30ed79a670c8e39fe93b69ffd77645bff85d915ce3833b304f801d`.

| Table | `app_api` | `app_worker` | `app_report` | RLS |
|---|---|---|---|---|
| `guests` | **SELECT, INSERT, UPDATE** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `guest_groups` | **SELECT, INSERT** | — | — | **ENABLE + FORCE** (`tenant_isolation`) |
| `guest_ceremony_access` | SELECT, DELETE (005) + **INSERT** | — | — | **ENABLE + FORCE** (005) |

- **Why each grant:** `guests` SELECT/INSERT/UPDATE — list, create, edit and soft delete
  (`deleted_at` + `status REMOVED`, DATA_MODEL §1); the API never hard-deletes, so no DELETE.
  `guest_groups` SELECT/INSERT — find-or-create the guest's group by `(event_id, name)`
  (`UNIQUE(event_id, name)`); the catalogue has no group rename/delete endpoint, so no
  UPDATE/DELETE. `guest_ceremony_access` INSERT — per-guest ticks (L-2); SELECT and DELETE
  arrived with migration 005 (ceremony removal removes the ticks) and its RLS is already on,
  so no policy is created again. `app_worker` / `app_report` get nothing (the `guest.added` /
  `guest.updated` routes target `localization.transliterate`, whose handler lands with P6-22
  and brings its own grants).
- **Partial unique index (SQL draft §5 lines 584–586; DATA_MODEL §6; FR-GST-07):**
  `guests_event_phone_unique ON guests (event_id, phone_e164) WHERE phone_e164 IS NOT NULL AND
  deleted_at IS NULL` — the database guarantee for phone dedupe across every writer (the API,
  P6-23's import, future jobs); NULL phones never collide and a soft-deleted guest's phone is
  reusable. `prisma migrate diff --from-migrations … --to-schema` stays empty: measured with
  the pinned Prisma 7.10.1, a raw partial index prints `-- This is an empty migration.`
  (exit 0) because Prisma does not model partial indexes, while the same method detects the
  plain-index (`-- DropIndex …`) and extra-column (`-- AlterTable … DROP COLUMN …`) controls.
  P5-11's non-empty diff was the **non-partial** `NULLS NOT DISTINCT` unique index on
  `ledger_accounts` ("The ledger-core migration" above), not a partial index. The guests
  repository still takes `pg_advisory_xact_lock` + SELECT per `(event_id, phone_e164)` for
  the normal 409 path and maps SQLSTATE 23505 on this index to the same
  `409 DUPLICATE {field:'phone', existingGuestId}` inside the transaction.
- **Verified on PostgreSQL 17.12 (P6-05):** fresh `ih_p605_fresh` 001→008 (9 migrations, 144
  tables, 008 checksum = file sha256), seed 7 flags / 20 settings / 8 event_types (second run
  idempotent), `prisma migrate diff --from-migrations … --to-schema` → `No difference
  detected.`; `tests/integration/guests.integration.test.ts` (17 tests on `ih_p505` 001–008)
  measures the index definition exact, `app_api` direct duplicate INSERT → 23505 on
  `guests_event_phone_unique`, NULL + soft-deleted rows unconstrained, two concurrent creates
  → one 201 + one 409, a non-locking writer's 23505 → 409 with the existing id, no-context 0
  rows / AGENCY tenant 0 rows / PLATFORM its rows / staff switch widens / WITH CHECK 42501 /
  `app_api` DELETE on `guests` → 42501 / the full privilege matrix / RLS ENABLE + FORCE + one
  policy per table. Down path is in the migration header.

## Migration 009 — invitations links: partitions, resolver, RLS + grants (P6-06) — `20261216210000_links_tokens_resolver`

Card `t_c9450d23` (P6-06 personal links; ENDPOINT_CATALOGUE_R1 §9–§10; ADR-002 §1, §5;
ADR-021 point 4; SQL draft §5–§7). Additive, hand-written; migrations 001–008 untouched.
`prisma migrate diff --from-migrations … --to-schema` stays empty (`No difference detected.`):
measured with the pinned Prisma 7.10.1, a partitioned `link_events` (parent + monthly
partitions + the legacy partition) prints `-- This is an empty migration.` because Prisma
does not model partition children. `check:destructive` PASS (no `DROP TABLE`).

- **`link_events` monthly partition DDL (ADR-021 point 4 — owed while the table is empty).**
  PostgreSQL has no `ALTER TABLE … PARTITION BY`, and create-new + copy + `DROP TABLE` is
  refused by the destructive-change detector. The migration converts without any DROP:
  rename `link_events` → `link_events_legacy` (and its two indexes), create the partitioned
  parent with the exact migration-001 column list and `PRIMARY KEY (occurred_at, id)`,
  `ATTACH PARTITION link_events_legacy FOR VALUES FROM (MINVALUE) TO ('2026-12-01')` (empty,
  no grants of its own, unreachable by any application role), create partitions `2026_12`,
  `2027_01`, `2027_02`, `2027_03`, recreate `link_events_link_id_occurred_at_idx` on the
  parent, and define `ensure_month_partition(table, month)` (SQL draft §7 verbatim, EXECUTE
  revoked from PUBLIC; the future `partitions.maintain` job is not in P6-06 — inserts outside
  the created months fail loudly).
- **Resolver — SECURITY DEFINER rules (SQL draft §6).** `resolve_guest_link(token_hash)` is
  owned by the NOLOGIN `db_resolver` role (`NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`;
  SELECT only on `guest_links`, `events`, `ceremonies`, `platform_settings` + `resolver_read`
  policies), has `SET search_path = public`, contains no dynamic SQL, returns only the 8
  resolve columns (`link_id, tenant_id, event_id, guest_id, status, event_status, live_until,
  pinned_invitation_version_id`), and EXECUTE is granted to `app_api` only (PUBLIC and
  `app_worker`/`app_report` refused). `live_until` is computed live (L-1): end of the local
  event day (last live ceremony end → `retention_anchor_at` → `ends_at` → `starts_at`, event
  timezone) + N hours (event override else `events.link_lifetime_hours_after_event_day` else
  24). The ceremony subquery is the one deliberate extension of the draft SQL: P6-02 measured
  that the ceremonies module does not write `events.retention_anchor_at`, and DATA_MODEL §5
  says "the day the last ceremony ends" — it keeps the resolver and `GET
  /events/{eventId}/link-lifetime` on the same anchor.
- **Partial unique index (SQL draft §5):** `guest_links_one_active_per_guest ON guest_links
  (guest_id) WHERE status = 'ACTIVE' AND kind = 'GUEST'`.
- **RLS:** `ENABLE` + `FORCE`, `tenant_isolation` (`tenant_id = app_tenant() OR
  app_staff_cross_tenant()`) on `guest_links`, `guest_link_stats`, `link_events` (on the
  partitioned parent; the legacy partition has no grants).
- **Grants:** `app_api` — `guest_links` SELECT/INSERT/UPDATE, `guest_link_stats`
  SELECT/INSERT/UPDATE, `link_events` SELECT/INSERT (no DELETE on `guest_links` — rows are
  kept, BR-71 — no UPDATE/DELETE on `link_events`). `app_worker` — the same three verbs plus
  `guests` SELECT and `invitations` SELECT (the `links.generate-bulk` job pins the published
  version and reads guest ids; `links.record-open` writes `link_events` + `guest_link_stats`;
  `tokens.reencrypt` updates `guest_links` ciphertexts). `app_report` nothing. No TRUNCATE,
  REFERENCES or TRIGGER for any application role.
- **Verified on PostgreSQL 17.12 (P6-06):** fresh DB 001→009, `migrate diff` `No difference
  detected.` (exit 0), seed idempotent, `rls:smoke` 15 PASS / 0 FAIL;
  `tests/integration/links.integration.test.ts` (19 tests) measures the partitions
  (`2026_12 … 2027_03` + legacy) and the month-partition insert (`tableoid =
  link_events_2026_12`) + out-of-range failure + `ensure_month_partition()`, the definer
  owner/flags/search_path/columns/EXECUTE matrix (worker → 42501), the index definition, the
  RLS flags and the full grant matrix, the resolver 200/410/404 paths, the live lifetime
  flip with no event write, the outbox events and the four link/token worker jobs.
  Down path is in the migration header.
