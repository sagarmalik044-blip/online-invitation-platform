# ADR-021: Migration history baseline for the product database

- Status: **Accepted** — a bot-level technical ruling, **not an owner decision** (see "Authority").
- Date: 2026-12-08
- Deciders: ih-architect (baseline keeper), under the delegation recorded as OD-27. Requested by ih-db on card `t_6d82ebc2` (P5-04); ruling asked and recorded through card `t_fd21439f`.
- Read together with: ADR-001 (Prisma on PostgreSQL), ADR-005 §4 and Amendment 1 (RLS, spike first), ADR-012 Amendment 1 (separate analytics database), Bible §8 and §25.1.

## Context

M1 (`dda6e18`) committed `docs/database/schema.draft.prisma` and its translation for the product: `packages/db/prisma/schema.prisma`, 139 models and 140 enums, guarded by `packages/db/scripts/verify-schema-parity.mjs`. **No migration exists yet.**

Row P5-04 of `docs/orchestration/PHASE5-READINESS.md` was written before that commit, when the tree held only `schema.draft.prisma`. It asks for "foundation tables only" **and** for `prisma migrate diff` to be empty — two things that cannot both be true once the full schema is in the tree. Migration history is a one-way door (once applied, entries are not edited), so ih-db stopped and asked for a ruling instead of choosing.

Two options were put to the baseline keeper (ih-db's comment on `t_6d82ebc2`, 2026-12-08):

- **(a)** start the history on the full 139-model schema;
- **(b)** a foundation-only first migration, with a second, hand-maintained foundation schema, and the remaining tables kept as an un-migrated draft.

Measured for this decision on 2026-12-08 (Prisma CLI **7.10.1**, run from `tests/spikes/prisma-rls`, the directory that carries a `prisma.config.ts`):

| Measurement | Result |
|---|---|
| `grep -c '^model '` / `'^enum '` on `packages/db/prisma/schema.prisma` | **139 models, 140 enums** |
| `prisma migrate diff --from-empty --to-schema packages/db/prisma/schema.prisma --script` | exit 0, **4,017 lines, 139 `CREATE TABLE`, 140 `CREATE TYPE`, 0 `CREATE EXTENSION`**, 16 lines naming `CITEXT` |
| the same command run from the repository root (no `prisma.config.ts` loaded) | exit 0, **0 bytes of output, empty stderr** |
| `--to-schema-datamodel` (the flag the P5-04 card names) | exit 1: "`--to-schema-datamodel` was removed. Please use `--[from/to]-schema` instead." |
| `auth_*` models in `schema.prisma` | none; `verify-schema-parity.mjs` (lines 206–208) **fails** if one is hand-written into it |

## Decision

1. **Option (a): the migration history starts on the full 139-model schema.** Migration 001 is the generator's output for `schema.prisma`, with `CREATE EXTENSION IF NOT EXISTS citext;` prepended (SQL draft §0 — the generator emits `CITEXT` columns and no extension), plus the grants and RLS of point 3.
2. **The four Better Auth tables are deferred to P5-08.** `auth_session`, `auth_account`, `auth_verification` and `auth_two_factor` are **not** created in migration 001. P5-08 generates them with the Better Auth CLI, merges the generated models into `schema.prisma`, and commits their migration in the same card, so that `migrate diff --from-migrations … --to-schema` is empty again **with** the models present. This supersedes the "users + the 4 Better Auth tables" line of the P5-04 card.
3. **Grant rule for migration 001.** Privileges go only to the foundation tables that Phase 5 code uses: `tenants`, `workspaces`, `memberships`, `users`, `platform_settings` and `platform_setting_versions`, `feature_flags` and `flag_versions`, `audit_log`, `outbox_events`, `idempotency_keys`, `processed_events`. Each follows SQL draft §6: `ENABLE`/`FORCE ROW LEVEL SECURITY` plus the `tenant_isolation` policy where §6 lists the table (in this set: `workspaces` and `memberships`), and role grants where §6 protects a table by grants (`audit_log`, `outbox_events`, `idempotency_keys`, `processed_events`, `platform_settings` writes). The other 127 tables are created with **no grant to `app_api`, `app_worker` or `app_report`**; their RLS and grants arrive with the module card that first uses them. No app role ever receives `BYPASSRLS` or table ownership.
4. **No structural hand-edit in migration 001 beyond the extension.** The §7 partitioning of `audit_log` and `link_events` (`analytics_events` belongs to the analytics instance, ADR-012 Amendment 1) is a named follow-up and must land while those tables are still empty. Any hand-edit that changes a table's shape (primary key, partitioning, generated column) must be measured against `migrate diff` before it is kept; if it makes the diff non-empty, it does not go in.
5. **The P5-04 acceptance keeps its meaning.** `migrate diff --from-migrations … --to-schema` must be **empty**, not "explained". The flag rename (`--to-schema`) and the `prisma.config.ts` condition are corrections to *how* the same check is run, not a relaxation: an empty diff counts as evidence only next to a from-empty run that produced 4,017 lines under the same settings.

## Why not option (b)

- It needs a second, hand-maintained schema file that is a subset of `schema.prisma`: two sources of truth for the same tables, against the purpose of `verify-schema-parity.mjs`.
- It leaves `migrate diff --from-migrations … --to-schema` non-empty **by design** until the last table is migrated, so "the schema was edited without a migration" and "these tables are deliberately not migrated yet" become indistinguishable. The one automatic drift detector would be off for the whole of Phases 5–6, and a check is never weakened to fit code.
- Its advertised benefit — keeping the un-migrated draft free to change — does not exist: the baseline was frozen at Phase 3 (Bible §25.1) and Bible §8 already requires expand/contract for every later change.

## Consequences

- 127 tables that no Phase 5 card uses become migration history immediately. Every later correction to them is an expand/contract migration (Bible §8), and the destructive-change detector applies to it.
- `analytics_events` and `referral_clicks` are created in the OLTP database by migration 001, although ADR-012 Amendment 1 keeps analytics in a separate database. This is recorded as a **known deviation**: the tables carry no grants in OLTP, and the analytics instance gets its own history in a later card. Raised through ih-chief.
- RLS for the guest, media, gift and financial tables is **not** written in P5-04. ADR-005 §4 stays true in operation because those tables are unreachable: no grant, no path. Their module cards add RLS and grants together.
- P5-08 must also settle how `verify-schema-parity.mjs` treats the four generated models — it fails on them today. That is a change to a check and is **not** made here; it needs its own recorded decision, with evidence that the 139 draft models are still verified.

## Authority and how this can change

This is a **bot-level technical ruling, not an owner decision**. OD-27 delegates "the tooling and the best technical approach" to ih-chief; ih-chief created card `t_fd21439f` and made P5-04 wait on the baseline keeper's recorded ruling. It finalises no link format, money flow or provider (R-4 untouched) and changes nothing a host or guest sees, so it is not an owner question.

Reopening, and only this way:

1. `migrate deploy` of the full schema fails on PostgreSQL 17.12 for a reason that cannot be fixed inside migration 001 → stop, comment, re-open with the exact error. **Never** fall back to option (b) silently.
2. ih-chief or the owner decides otherwise → recorded as a new ADR that supersedes this one, never by editing this text (the rule in `docs/decisions/README.md`).

## Evidence

All commands were run on 2026-12-08 in `C:\Users\sagar\Downloads\New folder` with the pinned Prisma CLI 7.10.1 from the P5-01 spike install; nothing was installed, committed or merged for this ruling.

- `tests/spikes/prisma-rls/node_modules/.bin/prisma migrate diff --from-empty --to-schema "C:/Users/sagar/Downloads/New folder/packages/db/prisma/schema.prisma" --script` → 4,017 lines; `grep -c 'CREATE TABLE'` 139, `grep -c 'CREATE TYPE'` 140, `grep -c 'CREATE EXTENSION'` 0.
- The same command from the repository root → exit 0, 0 bytes stdout, 0 bytes stderr (reproduced twice).
- `--to-schema-datamodel` → exit 1 with the removal message quoted above.
- `node packages/db/scripts/verify-schema-parity.mjs` behaviour at lines 206–208 read from the file (not executed for this ruling).
- The 4,017-line figure and the "diff proposes `DROP TABLE auth_*`" consequence were first reported by ih-db on `t_6d82ebc2`; the line and table counts were re-measured here and agree. The `DROP TABLE` consequence is **reasoned** from "the schema has no `auth_*` model", not run.

## Errata (DOC-1, 2026-12-09)

- Decision point 3 and the first Consequences bullet said **126** tables without a grant; both now read **127**. Arithmetic, not a decision: 139 models − the 12 foundation tables named in point 3 = 127. Measured by P5-04 on migration 001: **140 tables in `public` = 139 models + `_prisma_migrations`** (`packages/db/README.md` §"Verified on PostgreSQL 17.12"). The grant rule, its reasoning and every other word of point 3 are unchanged; card DOC-1 `t_4232b571` asked for the count correction. `docs/database/DATA_MODEL.md` line 18 already said 127 and needed no change.

## Amendment 1: grants and RLS for the four Better Auth tables (technical ruling under OD-27, 2026-12-13)

- Status: **Accepted as an amendment to this ADR** — a bot-level technical ruling under the OD-27 delegation, **not an owner decision**.
- Requested by: card AR-2 `t_6c4da6fb` (raised by ih-api on P5-08b, which is blocked on it). The measured facts below come from P5-08a's closing comment and P5-08b's run 45 on PostgreSQL 17.12, and were re-measured for this ruling where stated.
- Read together with: ADR-005 §1, §4 and §6; ADR-014 §1–2 and Amendment 2; ADR-004; Bible §8, §13, §21 and A-5; `docs/database/DATA_MODEL.md` §1; `docs/backend/MODULE_SPECS.md` §1.

### Context

**What exists.** Migration 002 (`packages/db/prisma/migrations/20261209195422_better_auth_tables/migration.sql`, header lines 6–11) created the four tables **without any grant, RLS or foreign key** and reserved this decision for the baseline keeper. ADR-021 point 3 says the non-foundation tables' grants "arrive with the module card that first uses them"; P5-08 is that card.

**Measured on 2026-12-13** (read-only probe of the live PostgreSQL 17.12 cluster; no writes, no DDL):

| Database | `app_api` on the four tables | `app_worker`, `app_report` | RLS / forced |
|---|---|---|---|
| `ih_p505` (the dev database with migrations 001 and 002 applied) | **no privilege on any of the 16 table×verb pairs** (`has_table_privilege` all false) | none | off / off |
| `ih_p508b_e2e` (P5-08b's scratch database) | SELECT, INSERT, UPDATE, DELETE on all four — P5-08b's own fixture grant | none | off / off |

The table owner is `app_dev` (the local schema-owner role) in both databases, not `app_api`, `app_worker` or `app_report`. P5-08b's E2E is green only because it applies that fixture after proving the negative direction (`insert into auth_session` → SQLSTATE `42501`, `tests/integration/auth-flows.integration.test.ts`). The production grant has never existed.

**What the library actually issues** (Better Auth **1.7.30**, read for this ruling from the installed package, `dist/db/internal-adapter.mjs`):
- `auth_session`: INSERT (`token: generateId(32)`, line 343); SELECT by token (416–423) and by user (432–495); UPDATE (`updateSession`, 496–533); DELETE (sign-out 535–566; all sessions of a user 584–606).
- `auth_account`: INSERT (`linkAccount`, 674–680); SELECT (723–773); UPDATE (`updatePassword` 707–722, `updateAccount` 775–780); DELETE (`deleteAccount` 578–583, `deleteAccounts` 567–572).
- `auth_verification`: INSERT (781–796); SELECT (798–852); DELETE and single-use consume (853–861, 881–959). **No UPDATE exists.**
- `auth_two_factor`: no operation in the current runtime. `apps/api/src/auth/options.ts` mounts only the `magicLink` plugin (lines 180–192); `apps/api/scripts/better-auth.config.ts` generates the table for the staff realm.

### Decision 1 — which role gets which privilege

| Table | `app_api` (API pool) | `app_worker` (background jobs) | `app_report` (reporting) |
|---|---|---|---|
| `auth_session` | SELECT, INSERT, UPDATE, DELETE | — | — |
| `auth_account` | SELECT, INSERT, UPDATE, DELETE | — | — |
| `auth_verification` | SELECT, INSERT, DELETE | — | — |
| `auth_two_factor` | — until the staff-MFA card (statement in Decision 4) | — | — |

- **`app_api` is the only writer and reader.** The API pool is `DATABASE_URL` with the `app_api` role (`apps/api/README.md` line 32); `apps/api/src/serve.ts` opens the auth pool from the same URL (lines 54–62) and `apps/api/src/auth/server.ts` hands it to Better Auth (lines 58–70). The auth module owns all four tables (`docs/backend/MODULE_SPECS.md` lines 28 and 513).
- **Verb by verb, measured vs required.** P5-08b measures session SELECT/INSERT and DELETE (sign-out), account SELECT/INSERT, and verification INSERT/SELECT/DELETE. The other granted verbs are required by the same module's R1 flows and by the users deletion workflow, but are **not** exercised by P5-08b's short E2E: session UPDATE (the 24 h refresh), account UPDATE (password change, OAuth token refresh) and account DELETE (unlink, account deletion — UJ-12; migration 002's header makes the users deletion workflow delete these rows in the same transaction). They are granted once, with the module, so the next auth card does not need a second grant migration; if a flow is dropped, a later migration narrows the verb.
- **`auth_two_factor` gets no grant in migration 003.** Its first writer is the staff realm's MFA card (ADR-014 §2; the table exists from migration 002 so that card adds no fifth table). Granting TOTP secrets and backup codes to the API role before any code reads them is exactly the "grant more than the flows need" this card forbids; the ready-to-run statement is in Decision 4 so that card needs no new ruling.
- **`app_worker` and `app_report` get nothing.** No worker job reads or writes an `auth_*` table today (no reference under `apps/worker/`), and reporting never receives credential, OAuth-token or MFA rows (`packages/db/README.md`, grants table: `app_report` is read-only without users/PII). The background-job role is `app_worker` (migration 001 role block; `docs/database/OPERATIONS.md` §9); a future session-pruning job adds `DELETE` on `auth_session` and `auth_verification` in its own card.

**Rejected:** (a) `GRANT ALL` to all three roles, or copying P5-08b's fixture verbatim — the fixture also granted UPDATE on `auth_verification` and all four verbs on `auth_two_factor`, neither of which any shipped flow uses; (b) granting the worker "for future jobs" — ADR-021 point 3 grants at first use, and a job that does not exist cannot be least-privilege; (c) a dedicated `app_auth` role now — it would need a second pool and a second connection path in `apps/api` that no card has, while module isolation inside one process is enforced by the dependency-cruiser boundary (ADR-004), not by roles; it becomes worth doing only if auth storage moves to its own process.

### Decision 2 — no RLS, stated as an exception

**None of the four tables gets RLS.** The exception is explicit, with its reasons:

1. **The `tenant_isolation` model cannot apply.** None of the four has a `tenant_id` column (migration 002 DDL), and the SQL draft's RLS section covers tenant-scoped tables; the same file records the rule for tables without `tenant_id`: they "are protected by role grants instead" (`docs/database/sql/ledger_and_rls.draft.sql` lines 755–756). ADR-005 §4's RLS scope is "the guest, media, gift and financial tables", not auth storage; `DATA_MODEL.md` §1 already marks these four "restricted role".
2. **Lookup precedes the context.** A sign-in request carries only the cookie; the library reads `auth_session` **by token** (`internal-adapter.mjs` 416–423). With `FORCE ROW LEVEL SECURITY` and a tenant policy, `app_tenant()` is NULL before sign-in, the lookup returns 0 rows, and every sign-in fails — the same **effect** as the `42501` P5-08b measured, reached one layer up and harder to notice because it returns no error.
3. **A user-keyed policy is circular.** The row is what tells the server which user it belongs to, so `USING (user_id = app_user())` can only pass after the row has been read. A `SECURITY DEFINER` resolver would move the same read into a function owned by a privileged role and granted to `app_api`: it adds a definer surface, it does not remove the capability.
4. **`USING (true)` is theatre.** It would make `relrowsecurity` look true and protect nothing; this ADR does not record a control that does not exist.

**What protects the rows instead** (privilege scope + query shape, as the SQL draft's rule says):

- **Privilege scope:** only `app_api` holds any privilege; `app_worker` and `app_report` hold none; none of the three owns the tables or has `BYPASSRLS`, `SUPERUSER`, `CREATEDB` or `CREATEROLE` (migration 001 role block; measured owner `app_dev`, the schema-owner role). No other deployable can reach them.
- **Query shape:** the only session read is by the unique `token` (`auth_session_token_key`); accounts and verifications are read by `user_id`/`identifier` from an authenticated flow; no endpoint lists or enumerates sessions or accounts. P5-08b exercises signup → login → protected call → logout → replay and a single-use magic link, with no cross-user read.
- **Token and cookie:** a 32-character random token (`generateId(32)`), unique-indexed, carried in the `__Host-ws_session` cookie (HttpOnly, Secure, SameSite=Lax, no `Domain`) and **signed** with `AUTH_SECRET` (`cookies/index.mjs` 169–178). The database stores the token itself, not a hash — the Errata below corrects the one document that said otherwise.
- **Module boundary:** ADR-004 and Bible §21 forbid cross-module table access; only the auth module queries these tables. **Honest caveat:** every module in `apps/api` uses the same `app_api` role, so this boundary is enforced by the dependency-cruiser rule and review, not by the database. If a second service ever needs auth storage, the grant is the control that must change — not a policy added now.
- **Residual risk, stated:** a compromised `apps/api` process, a SQL-injection bug inside it, or any reader with `app_api`'s credentials can read any auth row, including live session tokens — and the token is a bearer credential, so a database backup carries the remaining session lifetime. A policy keyed on a value that the same process sets would not stop that. The mitigations are ASVS L2, parameterised queries through Kysely, error bodies with no driver text (`apps/api/README.md`), Valkey rate limits (SC-12) and session revocation on password change (SC-15). Hashing session tokens at rest would be a code change in the auth module (the library looks rows up by the token), not a grant change, and is outside this ruling.

**Rejected:** (a) a tenant policy — no column, and it breaks pre-auth lookup; (b) a user-keyed policy — circular, or a definer function that reintroduces the capability; (c) `USING (true)` policies — a false claim; (d) copying the guest-link resolver pattern — a definer function is justified where a lookup must bypass RLS on *other* tables before a tenant is known; here there are no other tables and no RLS to bypass, so it would add surface for nothing.

### Decision 3 — `users.tenant_id = PLATFORM` stays; no real tenant for the customer realm in R1

**It stays.** ADR-005 §1: "A seed creates one default platform tenant for all B2C customers. B2B tenants are added later without a schema change." Bible A-5: "'Tenant' means a B2B workspace (planner or agency) in a later release. B2C hosts share the default tenant." OD-18 puts B2B/white-label in **R4** (Bible §3 and §25.4; `BLOCKERS.md` OD-18), and `docs/backend/MODULE_SPECS.md` line 58 scopes the tenants module to "R1 (default tenant, personal workspace, co-hosts); R4 (B2B, white-label)". `apps/api/src/auth/model.ts` (lines 20–23 and 52–61) makes the default tenant an `input: false` field with `defaultValue` = the deployment's tenant, so a client cannot choose one, and P5-08b measured `users.tenant_id = PLATFORM` on the row it created.

**The customer realm never gets a real tenant id in R1.** A real tenant id appears only when a B2B/white-label tenant is created under OD-18 (R4) and a workspace or membership belongs to it. Until then the B2C host's isolation unit is the **personal workspace**, not the tenant.

**Consequence, stated plainly:** the `tenant_isolation` policy separates the PLATFORM tenant's rows from a future BUSINESS tenant's rows; it does **not** separate one B2C host from another. Host-to-host separation is the policy layer plus workspace-scoped queries (ADR-005 §3) and the IDOR/cross-event tests (ADR-005 §6). That is the baseline's known shape (A-5), not a change made by this amendment.

**Rejected:** giving each B2C host a real tenant in R1. It would change ADR-005 §1 and OD-18, and it is a tenancy promise the owner has not made; if it is ever wanted it is a new ADR after an owner decision. **No owner decision is missing for the four answers of this amendment;** nothing here changes what a host or guest sees, money, legal, consent or a threshold.

### Decision 4 — what migration 003 contains, statement by statement

Grants only. No table shape, column, index, foreign key or RLS change, so `migrate diff --from-migrations … --to-schema` stays empty (ADR-021 point 5) and migration 002 remains untouched (applied history is never edited).

```sql
-- Migration 003 — grants for the Better Auth tables (ADR-021 Amendment 1, card AR-2).
-- No RLS: the exception and its reasons are in the ADR. No FK: users is parity-locked and
-- the users deletion workflow deletes these rows in the same transaction (migration 002 header).

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_session" TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_account" TO app_api;
GRANT SELECT, INSERT, DELETE ON TABLE "auth_verification" TO app_api;

-- auth_two_factor: intentionally no grant here. The two-factor plugin is not mounted
-- (apps/api/src/auth/options.ts mounts only magicLink). The staff-realm MFA card runs:
--   GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_two_factor" TO app_api;
```

There is **no** statement for `app_worker` or `app_report`, **no** `GRANT ALL`, **no** sequence grant (all ids are UUIDs) and **no** `UPDATE` on `auth_verification`.

**Acceptance for the card that writes it:** `psql` as `app_api` shows exactly the three grant sets above and still `42501` on `auth_two_factor`; P5-08b's E2E is re-run against a database migrated with 003, with the **positive** path taking its privilege from the migration (no fixture `GRANT`) and the **negative** probe kept real on a table 003 deliberately leaves ungranted (`app_api` on `auth_two_factor`), so no check is weakened — both directions are still asserted. Also: `prisma migrate diff --from-migrations … --to-schema` is empty; the destructive-change detector exits 0; `\dp` shows nothing for `app_worker`/`app_report`.

**Rejected:** granting `auth_two_factor` now (over-grant on an unused secret store); adding a foreign key to `users` in 003 (the schema is parity-locked, and a shape change would break the empty-diff acceptance; the users deletion workflow owns the cleanup); adding RLS in the same migration (Decision 2).

### Errata (2026-12-13)

- **`DATA_MODEL.md` §1, the four-table row.** It said "Session token hashed". Measured false for `auth_session`: Better Auth 1.7.30 stores `token: generateId(32)` and looks it up by equality; the hashed single-use token is the **verification** value (`storeToken: 'hashed'`, `apps/api/src/auth/options.ts` line 186). The cell is corrected in the same change, so the protection line matches the code. No decision changed.
- **Counts.** P5-08a added the four models to `packages/db/prisma/schema.prisma`; the current schema is **143 models / 140 enums** (`node packages/db/scripts/verify-schema-parity.mjs` → PARITY PASS, 2026-12-13), while point 1's "139-model schema" describes migration 001's baseline. Nothing in this amendment relies on the old count.

### Evidence

- Read-only PG probe (2026-12-13): `ih_p505` — all 16 `has_table_privilege('app_api', …)` false, `app_worker`/`app_report` false, `relrowsecurity = false`, `relforcerowsecurity = false`, owner `app_dev`; `ih_p508b_e2e` — `app_api` true on all 16 (the fixture), the other roles false, RLS off, owner `app_dev`. No writes, no DDL.
- P5-08b's E2E source lines quoted above (`tests/integration/auth-flows.integration.test.ts`).
- Better Auth 1.7.30 `dist/db/internal-adapter.mjs` and `dist/cookies/index.mjs`, read from the installed package under `node_modules/.pnpm/better-auth@1.7.30_…`.
- `python -I tools/xref_check.py` → PASS, 0 errors after the edits (the pre-existing WARN/INFO are unchanged).
- **Not run here:** migration 003 (documents only, per the card) and the E2E against it. The acceptance above belongs to the card that writes 003.

### Authority and how this can change

A bot-level technical ruling under OD-27 (permissions, tooling, best technical approach), **not an owner decision**. It changes no feature, price, money flow, provider, legal or consent wording, or threshold. It can change only by a new ADR that supersedes it (never by editing this text), by an owner or chief decision recorded as such, or by a measured failure of the grant set — in which case: stop, comment, re-open with the exact error, and never widen the grant silently.

## Amendment 2: TRUNCATE capability and the destructive-change detector (technical ruling under OD-27, 2026-12-13)

- Status: **Accepted as an amendment to this ADR** — a bot-level technical ruling under the OD-27 delegation, **not an owner decision**.
- Requested by: card AR-3 `t_f2f74284` (raised by ih-db on P5-11 `t_7ba673e5`).
- Read together with: ADR-021 points 1, 3, 4 and 5; ADR-008 Decision 1; `docs/database/sql/ledger_and_rls.draft.sql` §1; `packages/db/scripts/check-destructive-migrations.mjs`; `packages/db/scripts/test-destructive-guard.mjs`; `.github/workflows/ci.yml` lines 330–331.

### Context

The ledger is append-only by row triggers, and `TRUNCATE` bypasses row triggers. `app_api`, `app_worker` and `app_report` hold no `TRUNCATE` privilege (P5-11 measured `42501` and `has_table_privilege` false), but the table owner can truncate today: the migration's `REVOKE` covers only the application roles and there is no `BEFORE TRUNCATE` trigger. SQL draft §1 lines 59–66 defines the two missing guards; P5-11 deliberately did not create them, because the token `TRUNCATE` inside `CREATE TRIGGER … BEFORE TRUNCATE` trips the destructive-change detector (measured on a probe: exit 1, quoted in `packages/db/README.md`). The detector's rule list (lines 209–245) fails on an executable `TRUNCATE` token but not on a grant that *confers* the same capability. Measured for this ruling on three scratch probe migrations (Evidence): the guard form fails (exit 1), `TRUNCATE TABLE` fails (exit 1), and a file with `GRANT ALL ON TABLE … TO app_api`, `GRANT ALL ON ALL TABLES IN SCHEMA public TO app_worker` and `ALTER TABLE … OWNER TO app_api` **passes** (exit 0).

### Decision 1 — the detector must fail on a TRUNCATE-capable grant

- **Ruling: yes, it must.** A role that can `TRUNCATE` can empty the books without firing one append-only row trigger, so ADR-008 Decision 1's "immutable" is only as strong as the weakest statement in the migration that hands the capability out. The destructive-change detector must fail on any migration statement that confers table `TRUNCATE` capability, even when the word is absent: `GRANT ALL [PRIVILEGES]` (table privileges include `TRUNCATE` — both the `ON TABLE` and the `ON ALL TABLES IN SCHEMA` forms), `GRANT … TRUNCATE …`, and `ALTER TABLE … OWNER TO` an application role (ownership includes it). The existing `TRUNCATE` token rule stays.
- **File:** the rule goes in `packages/db/scripts/check-destructive-migrations.mjs` (`RULES`, lines 209–245) — not in the SQL draft and not in a comment. Its proof goes in `packages/db/scripts/test-destructive-guard.mjs` (each class planted, must exit 1; the existing 8 assertions stay), and it runs through `pnpm --dir packages/db check:destructive` and `pnpm --dir packages/db test`; CI already calls the first (`.github/workflows/ci.yml` lines 330–331).
- **On the current history the rule adds no finding:** migrations 001 and 002, the ledger-core migration and ADR-021 Amendment 1's three GRANTs contain no `GRANT ALL`, no `GRANT … TRUNCATE` and no `OWNER TO app_*` (measured; see Evidence). It strengthens the check; no tolerance or measuring method moves.
- **Rejected:** (a) a trigger as the only defence — the question is precisely that `TRUNCATE` bypasses row triggers; (b) relying on "the app roles were never granted it" — true today, and exactly what one future `GRANT ALL` would silently change; (c) extending the detector to role membership or cluster-level grants — those are not migration statements, and a role carrying the privilege must already have been created by a statement this rule set would flag.

### Decision 2 — a BEFORE TRUNCATE guard is not a destructive statement; the owed ledger guards need that rule

- **Ruling: the detector may exempt exactly one form** once Decision 1 lands: `CREATE [CONSTRAINT] TRIGGER … BEFORE … TRUNCATE … EXECUTE FUNCTION …`, the statement that *installs* protection. Every other executable appearance of the word still fails, and the capability rule above is new — so, net, the check gets stronger and nothing is loosened for a real destruction. P5-11's probe (exit 1 on the guard) is the false positive this fixes.
- **The two guards are owed, not waived.** A later additive migration (a new file; `20261213154912_ledger_core` is history and is never edited) adds SQL draft §1's `ledger_journals_no_truncate` and `ledger_entries_no_truncate`, so the table owner and migration role cannot truncate the books either, and ADR-008 Decision 1's trigger claim becomes true for `TRUNCATE` as well. That card lands after this detector rule and its test, so the guard can be written without silencing the check.
- **Rejected:** (a) writing the triggers into the ledger-core migration — an applied migration is never edited (ADR-021 point 1; `packages/db/README.md` "Rules for the next editor"); (b) deleting the `TRUNCATE` word rule — that would let a real `TRUNCATE` through; (c) leaving the guards out — the table owner can truncate today, and "append-only" would be false exactly where a mistake costs the most.

### What this does not decide

No owner decision is missing: this changes no feature, price, money flow, legal or consent wording, or threshold. It does not create the `app_ledger` role (ADR-005 Amendment 2) and does not itself write the detector rule or the guards — those are the follow-up card's build, and this amendment is the decision that card needs. Nothing in the current migration history is edited, and P5-11's already-applied ledger-core migration is untouched.

### Evidence

- Detector rule list at lines 209–245; `maskSql()` (lines 88–181) masks comments, strings and quoted identifiers, so a comment naming a grant is not a finding. (Read whole at the ruling: 237 lines; 316 after DB-4 and FIX-AUD1-04's detector edits.)
- Baseline on the repository history: `node packages/db/scripts/check-destructive-migrations.mjs` → "destructive-change detector: 3 migration file(s)" / "PASS - no destructive statement in the migration history", exit 0.
- Three scratch probes under the profile's scratch dir (no file inside the repository), each run with the real script:
  - `CREATE TRIGGER probe_no_truncate BEFORE TRUNCATE ON ledger_entries FOR EACH STATEMENT EXECUTE FUNCTION forbid_update_delete();` → exit 1, `probe-a/0001/migration.sql:3: TRUNCATE`.
  - `TRUNCATE TABLE "ledger_entries";` → exit 1, `probe-c/0001/migration.sql:2: TRUNCATE`.
  - `GRANT ALL ON TABLE "ledger_entries" TO app_api; GRANT ALL ON ALL TABLES IN SCHEMA public TO app_worker; ALTER TABLE "ledger_entries" OWNER TO app_api;` → **PASS, exit 0** (the false negative).
- Grep of `packages/db/prisma/migrations/` for `GRANT ALL`, `GRANT … TRUNCATE` and `OWNER TO app_` → no match.
- `python -I tools/xref_check.py` → PASS, 0 errors after the edits.
