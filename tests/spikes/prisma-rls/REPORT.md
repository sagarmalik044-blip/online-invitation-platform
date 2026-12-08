# P5-01 — Prisma 7 + RLS spike (ADR-005 A1): go/no-go report

| | |
|---|---|
| Card | `t_e2743c09` (P5-01), owner `ih-db` |
| Written | 2026-12-08, 15:58 UTC (21:28 IST) |
| Repository state | branch `main` @ `70c89ea`, no commit made |
| Spike location | `tests/spikes/prisma-rls/` — throwaway, **not** product code, **not** a migration of the real schema |
| Verdict | **GO** — Prisma 7.10.1 + PostgreSQL RLS holds for all three required behaviours, on **PostgreSQL 17.12 and 18.4** |
| Timebox | 2 days allowed; used ~30 min of wall clock (card claimed 20:57 IST, last proof 21:27 IST) |

## 0. Answer to the card, in one line

Prisma 7.10.1 can open a transaction, set `app.tenant_id` / `app.actor_id` transaction-locally, and a
cross-tenant `findMany` **and** a raw `SELECT` without a `WHERE` both return **0 rows**; nothing bleeds
between interleaved tenants on a reused pooled connection. **GO for ADR-005 §4.**

This is a **spike result**, not an owner decision. ADR-005 stays Accepted and unchanged; nothing here edits
an ADR or `OWNER_DECISIONS.md`.

---

## 1. What was proven, and on what

Two real PostgreSQL servers were used, both user-local, no Windows service, no admin rights, no container,
no fake database:

| # | Server | Where | Port | Role the app connects as |
|---|---|---|---|---|
| A (primary, per ih-chief's mid-run decision) | **PostgreSQL 18.4** (`Ubuntu 18.4-0ubuntu0.26.04.1`) | WSL2 Ubuntu 26.04, data dir `/home/sagar/ih-pg18-data` | `5433` | `app_api` (NOSUPERUSER, NOBYPASSRLS) |
| B (the card's pinned version) | **PostgreSQL 17.12** (`x86_64-windows`, msvc-19.44) | Windows, EDB binaries zip, data dir `C:\Users\sagar\ih-data\pg17` | `5432` | `app_api` (NOSUPERUSER, NOBYPASSRLS) |

Client stack, identical for both: **Node v24.13.1**, **prisma 7.10.1** (Query Compiler enabled),
**@prisma/client 7.10.1**, **@prisma/adapter-pg 7.10.1**, **pg 8.23.1**.

Schema under test (`tests/spikes/prisma-rls/prisma/schema.prisma`): `tenants` → `events` → `guests`
(real snake_case column names) plus one deliberately unprotected table `_control_no_rls`. RLS is
`ENABLE` + **`FORCE`** on `events` and `guests`, with the policy from
`docs/database/sql/ledger_and_rls.draft.sql` §6, narrowed to these two tables:

```sql
CREATE POLICY tenant_isolation ON guests
  USING (tenant_id = app_tenant() OR app_staff_cross_tenant())
  WITH CHECK (tenant_id = app_tenant() OR app_staff_cross_tenant());
```

`tenants` carries **no** RLS — matching the draft's table list, which does not include it.

---

## 2. PROOF 1 — Prisma 7.10.1 opens a transaction and sets `app.tenant_id` / `app.actor_id` with `SET LOCAL`

Command: `SPIKE_PORT=5433 ./run-all.sh pg18` → `node src/prove-1-set-local.mjs`
Full evidence file: `tests/spikes/prisma-rls/evidence/pg18-prove-1-set-local.txt`

```text
server: PostgreSQL 18.4 (Ubuntu 18.4-0ubuntu0.26.04.1) | user=app_api db=ih_rls_spike port=5433
PROVE 1 (SET LOCAL inside a Prisma transaction)
node v24.13.1; @prisma/client 7.10.1
inside  : SELECT current_setting(...) -> {"tenant_id":"11111111-1111-7111-8111-111111111111","actor_id":"33333333-3333-7333-8333-333333333333","pid":164,"guests":3}
PASS  inside tx: app.tenant_id: got "11111111-1111-7111-8111-111111111111", expected "11111111-1111-7111-8111-111111111111"
PASS  inside tx: app.actor_id: got "33333333-3333-7333-8333-333333333333", expected "33333333-3333-7333-8333-333333333333"
PASS  inside tx: guests visible for tenant A: got 3, expected 3
after   : SELECT current_setting(...) -> {"tenant_id":"","actor_id":"","pid":164}
after   : guest.count() with no context -> 0
PASS  after commit: app.tenant_id does not survive: got "empty", expected "empty"
PASS  after commit: app.actor_id does not survive: got "empty", expected "empty"
PASS  after commit: 0 rows without context: got 0, expected 0
set_config(..., true) -> {"tenant_id":"11111111-1111-7111-8111-111111111111","guests":3}
PASS  set_config form also scopes the transaction: got 3, expected 3
backend pid reused across the calls: inside=164 after=164

PROVE 1 (SET LOCAL inside a Prisma transaction): all assertions passed
```
**7 PASS, 0 FAIL, exit 0.**

Read it line by line:
- Inside the `$transaction`, `SET LOCAL app.tenant_id = '<uuid>'` and `SET LOCAL app.actor_id = '<uuid>'`
  are visible to `current_setting()`, and the tenant sees its own 3 guests.
- **After COMMIT, on the same backend pid (164 → 164), both settings read as the empty string** and an
  uncontextualised `guest.count()` returns 0. That is the property the whole design rests on: the context
  cannot outlive the transaction.
- The parameterised form the runtime will actually use — `set_config('app.tenant_id', $1, true)` — behaves
  identically (3 guests).

## 3. PROOF 2 — a cross-tenant `findMany` and a raw `SELECT` without a `WHERE` both return 0 rows

Command: `node src/prove-2-scoping.mjs` (same suite).
Full evidence file: `tests/spikes/prisma-rls/evidence/pg18-prove-2-scoping.txt`

```text
server: PostgreSQL 18.4 (Ubuntu 18.4-0ubuntu0.26.04.1) | user=app_api db=ih_rls_spike port=5433
PROVE 2 (cross-tenant read attempts)
(a) no context: findMany() rows      = 0
(a) no context: raw SELECT (no WHERE) = [{"n":0}]
PASS  (a) findMany() without context returns 0 rows: got 0, expected 0
PASS  (a) raw SELECT without WHERE returns 0 rows: got 0, expected 0
(b) tenant A context: findMany() (no filter)            = 3 rows; ids: (see detail below)
(b) tenant A context: findMany({where:{tenantId: B}})   = 0 rows
(b) tenant A context: raw SELECT count(*) no WHERE      = 3
(b) tenant A context: raw SELECT WHERE tenant_id = B     = 0
(b) tenant A context: raw distribution                   = 11111111=3
PASS  (b) findMany() returns only tenant A rows: got 3, expected 3
PASS  (b) cross-tenant findMany returns 0 rows: got 0, expected 0
PASS  (b) raw SELECT without WHERE returns only tenant A: got 3, expected 3
PASS  (b) raw SELECT for tenant B returns 0 rows: got 0, expected 0
PASS  (b) raw distribution is tenant A only: got 1, expected 1
(c) control table, same context: rows = 5 tenants = 2
(c) superuser (app_dev) raw distribution = 11111111=3,22222222=2
PASS  (c) unprotected table leaks both tenants (test can fail): got [5,2], expected [5,2]
PASS  (c) superuser sees 3 + 2 rows across both tenants: got [2,3], expected [2,3]
raw distribution helper as app_api, no context: (none)

PROVE 2 (cross-tenant read attempts): all assertions passed
```
**9 PASS, 0 FAIL, exit 0.**

Three readings are covered, because "returns 0 rows" is only meaningful with the right context:
- **(a) fail-closed.** With no transaction at all (Prisma autocommit), `findMany()` returns **0** rows and a
  raw `SELECT count(*) FROM guests` with **no WHERE clause** returns **0**. A forgotten tenant filter
  fails closed, not open.
- **(b) scoped.** With tenant A's context: `findMany()` returns exactly A's 3 rows; the **cross-tenant**
  `findMany({ where: { tenantId: B } })` returns **0**; the raw `SELECT` for tenant B returns **0**; the raw
  `SELECT` without a `WHERE` returns only A's rows (distribution `11111111=3`, one tenant, not two).
- **(c) negative controls, so the zeros are not an empty-table artefact.** The same SQL on the unprotected
  `_control_no_rls` table returns **5 rows across 2 tenants**, and the superuser (`app_dev`) sees
  `3 + 2` real rows. The data exists; only the guard is what hides it.

## 4. PROOF 3 — no tenant bleed after the connection returns to the pool

Command: `node src/prove-3-pool.mjs`, three phases (pool max 1 forced reuse, pool max 2 interleaved,
and two genuinely concurrent transactions).
Full evidence file: `tests/spikes/prisma-rls/evidence/pg18-prove-3-pool.txt` (128 lines, 97 assertions)

Summary lines, pasted verbatim:

```text
phase max=1: backend pids used = [168] (1 distinct)
phase max=1: sum of in-transaction guest counts = {"11111111":9,"22222222":6}
phase max=1: distinct "after commit" row counts = [0]
phase max=2: backend pids used = [169] (1 distinct)
phase max=2: sum of in-transaction guest counts = {"11111111":12,"22222222":8}
phase max=2: distinct "after commit" row counts = [0]
parallel: backend pids used = [170, 171] (2 distinct)
PASS  phase max=1 really reused one backend: got 1, expected 1

iteration table (phase, i, tenant, tx pid, guests, events, after pid, after setting, after rows)
  1 |  0 | 11111111 | 168 | 3 | 1 | 168 | "" | 0
  1 |  1 | 22222222 | 168 | 2 | 1 | 168 | "" | 0
  1 |  2 | 11111111 | 168 | 3 | 1 | 168 | "" | 0
  1 |  3 | 22222222 | 168 | 2 | 1 | 168 | "" | 0
  1 |  4 | 11111111 | 168 | 3 | 1 | 168 | "" | 0
  1 |  5 | 22222222 | 168 | 2 | 1 | 168 | "" | 0
  2 |  0 | 11111111 | 169 | 3 | 1 | 169 | "" | 0
  2 |  1 | 22222222 | 169 | 2 | 1 | 169 | "" | 0
  2 |  2 | 11111111 | 169 | 3 | 1 | 169 | "" | 0
  2 |  3 | 22222222 | 169 | 2 | 1 | 169 | "" | 0
  2 |  4 | 11111111 | 169 | 3 | 1 | 169 | "" | 0
  2 |  5 | 22222222 | 169 | 2 | 1 | 169 | "" | 0
  2 |  6 | 11111111 | 169 | 3 | 1 | 169 | "" | 0
  2 |  7 | 22222222 | 169 | 2 | 1 | 169 | "" | 0

PROVE 3 (pool bleed, interleaved tenants): all assertions passed
```
**97 PASS, 0 FAIL, exit 0.**

What the table shows, and why phase 1 is the strict one:
- **Phase 1 (pool max = 1)** forces every iteration onto **one** physical backend (pid 168). Six
  interleaved transactions A,B,A,B,A,B each see exactly their own counts (3/1 then 2/1), the
  uncontextualised read straight after each commit returns **0 rows**, and `current_setting` is `""`.
  A session-scoped `SET` would have bled here; `SET LOCAL` cannot.
- **Phase 2 (pool max = 2)** repeats with 8 interleaved iterations. Because the loop awaits each
  transaction before the next, the pool served them all from one backend (pid 169) — recorded as it is,
  not dressed up. The counts stay correct.
- **Phase 3 (parallel)** is the case phase 2 does not reach: two transactions alive **at the same time**
  on **two different backends** (pids 170 and 171, alternating between rounds). A sees 3 guests / 1 event,
  B sees 2 guests / 1 event, in all four rounds, with no cross-contamination.

## 5. The guard has a test that fails without it

Same script, same data, with RLS switched off on `guests` as a real negative control:

```text
$ psql ... -c 'ALTER TABLE guests DISABLE ROW LEVEL SECURITY;'
ALTER TABLE
$ SPIKE_PORT=5433 node src/prove-2-scoping.mjs
FAIL  (a) findMany() without context returns 0 rows: got 5, expected 0
FAIL  (a) raw SELECT without WHERE returns 0 rows: got 5, expected 0
FAIL  (b) findMany() returns only tenant A rows: got 5, expected 3
FAIL  (b) cross-tenant findMany returns 0 rows: got 2, expected 0
FAIL  (b) raw SELECT without WHERE returns only tenant A: got 5, expected 3
FAIL  (b) raw SELECT for tenant B returns 0 rows: got 2, expected 0
FAIL  (b) raw distribution is tenant A only: got 2, expected 1
PROVE 2 (cross-tenant read attempts): 7 assertion(s) FAILED   ← exit 1
```
Evidence: `evidence/negative-control-rls-disabled.txt`. Then `sql/02_rls.sql` was re-applied and the same
script passed again (`evidence/pg18-prove-2-restored.txt`, 9 PASS, exit 0). So the assertions are not
tautological: they detect a missing guard.

## 6. The card's pinned version: PostgreSQL 17.12, same suite, same result

ih-chief's mid-run decision was to use the WSL2 PostgreSQL 18 and not the EDB zip. That note arrived
**after** the zip had already been downloaded (47 s, verified, scanned — §7), and the card body pins 17.12,
so the same suite was run a second time against a user-local **17.12** cluster on Windows rather than leave
the version question open.

Commands (before the 17.12 install Windows had no `psql`; afterwards the 17.12 steps used the Windows
`psql.exe` from the extracted archive, and the 18.4 steps went through `wsl.exe -e bash -lc`):

```text
initdb -D "C:/Users/sagar/ih-data/pg17" -U app_dev --auth=trust --encoding=UTF8 --no-locale
pg_ctl  -D "C:/Users/sagar/ih-data/pg17" -l "C:/Users/sagar/ih-data/pg17.log" \
        -o "-p 5432 -c listen_addresses=127.0.0.1" start
createdb -h 127.0.0.1 -p 5432 -U app_dev ih_rls_spike
DATABASE_URL=postgresql://app_dev@127.0.0.1:5432/ih_rls_spike prisma db push
psql -p 5432 -f sql/00_role.sql -f sql/01_grants.sql -f sql/03_fixtures.sql -f sql/02_rls.sql
SPIKE_PORT=5432 ./run-all.sh pg17
```

Result, pasted from `evidence/pg17-*.txt`:

```text
server: PostgreSQL 17.12 | user=app_api db=ih_rls_spike port=5432
PROVE 1 (SET LOCAL inside a Prisma transaction): all assertions passed      (7 PASS, exit 0)

server: PostgreSQL 17.12 | user=app_api db=ih_rls_spike port=5432
PROVE 2 (cross-tenant read attempts): all assertions passed                 (9 PASS, exit 0)

server: PostgreSQL 17.12 | user=app_api db=ih_rls_spike port=5432
phase max=1: backend pids used = [33876] (1 distinct)
phase max=2: backend pids used = [12160] (1 distinct)
parallel: backend pids used = [36792, 38600] (2 distinct)
PROVE 3 (pool bleed, interleaved tenants): all assertions passed            (97 PASS, exit 0)
```

DB state verified identical on both servers (`evidence/db-state-pg17.txt`, `evidence/db-state-pg18.txt`):
`events`/`guests` `rls_enabled=t, rls_forced=t`, `_control_no_rls`/`tenants` `f`, `app_api`
`rolsuper=f, rolbypassrls=f`, rows `3 + 2`.

**No version-specific RLS feature is involved.** The proof uses only `ENABLE`/`FORCE ROW LEVEL SECURITY`,
`CREATE POLICY`, `current_setting()` and `set_config(..., true)` — all present since PostgreSQL 9.5/9.6
(the draft's own §0 comment says it needs no superuser and nothing version-specific). Therefore the "does
it work on 17" question does not rest on a 17-only feature here; **the final word on 17 stays with
P5-04's `postgres:17` migration run**, which will exercise the real policies rather than this narrowed copy.

## 7. The database install (licence, pin, scan, manifest)

| Step | Evidence |
|---|---|
| Source | EDB `https://get.enterprisedb.com/postgresql/postgresql-17.12-3-windows-x64-binaries.zip`, the artifact P5-B measured |
| Version pinned | `postgres (PostgreSQL) 17.12`, `initdb (PostgreSQL) 17.12` (printed by the extracted binaries) |
| Published hash | EDB's `.sha256` fetched: `6ae2465747d38647b156ad2465b16a3e463e88e4b22bd8e154333144c7b04ef4` — matches P5-B's recorded value |
| Downloaded file | **386,250,119 bytes** (identical to P5-B's recorded size), `sha256sum` = `6ae2465747d38647b156ad2465b16a3e463e88e4b22bd8e154333144c7b04ef4` — matches |
| Windows Defender | `MpCmdRun.exe -Scan -ScanType 3 -File <zip>` → "found no threats", exit 0 |
| Licence read | `pgsql/server_license.txt` inside the zip: **PostgreSQL License** ("liberal Open Source license, similar to the BSD or MIT licenses… Permission to use, copy, modify, and distribute this software… without fee" ) — permissive, no account, no fee |
| Manifest row | `tests/spikes/prisma-rls/DOWNLOADS.md` |
| Admin rights / service | none: `initdb` + `pg_ctl` as user `sagar`, data in `C:\Users\sagar\ih-data\pg17`, `listen_addresses=127.0.0.1`, no Windows service, no `postgres` OS account |

The WSL2 server needed no download: PostgreSQL 18.4 is already installed in the distro
(`/usr/lib/postgresql/18`). Its own `initdb` data dir is `/home/sagar/ih-pg18-data`, socket dir
`/home/sagar/ih-pg18-run`, port `5433`, `listen_addresses=0.0.0.0` (reachable from Windows, verified by the
`server:` line in every proof). Both clusters use `trust` auth on a loopback/NAT interface only — a
throwaway local database, never shared.

## 8. Deviations, and the things that are NOT proven

1. **Version deviation from `PHASE5-READINESS.md`** (which pins PostgreSQL 17 / `postgres:17`): the primary
   run is on **18.4** per ih-chief's decision. Mitigated by running the card's **17.12** as a second
   environment with identical results. P5-04's `postgres:17` run remains the authority for the real
   migrations.
2. **Not tested through PgBouncer.** ADR/`OPERATIONS.md` §3 runs PgBouncer in transaction mode;
   transaction-local settings are the compatible choice, but this spike connected directly. Unproven.
3. **Not tested against the real 139-model schema or the real policies.** This is a narrowed copy of
   `sql/ledger_and_rls.draft.sql` §6 with two tables. Table-count and policy-count behaviour on the real
   migration is P5-04's card.
4. **Not tested: `app.staff_cross_tenant` on a real staff path, `db_resolver`, `SECURITY DEFINER`
   resolution, partitions, or connection-pool exhaustion.** Out of scope for this spike; named so nobody
   reads the GO as covering them.
5. **`prisma db push` was used, not `prisma migrate`.** For a throwaway DB that is deliberate; no migration
   file of the real schema was created, edited or applied.
6. **Timing/performance was not measured.** This card answers correctness only.

## 9. Verified vs written down

**Verified (command run, output pasted in this file and stored under `evidence/`):**
- Prisma 7.10.1 + adapter-pg opens an interactive transaction; `SET LOCAL` of `app.tenant_id` and
  `app.actor_id` is visible inside and **gone after commit** (proof 1, 7 assertions).
- `findMany()` and a raw `SELECT` without `WHERE` return **0 rows** with no context; a cross-tenant
  `findMany` returns **0 rows**; a raw `SELECT` without `WHERE` under tenant A returns only A's rows
  (proof 2, 9 assertions), with negative controls showing the same query returns 5 rows across 2 tenants
  when the guard is absent (7 assertions fail, exit 1).
- No bleed across 6 sequential + 8 sequential + 4 concurrent interleaved transactions (proof 3,
  97 assertions), including two live backends in flight.
- The whole suite passes on PostgreSQL **18.4** and **17.12**; DB state (`rls_enabled`, `rls_forced`,
  role attributes, row counts) verified on both.
- The EDB 17.12 zip's size and SHA-256 match the published values and P5-B's measurement; Defender reports
  no threats; the licence inside the archive is the PostgreSQL License.

**Written down only (not verified here):**
- That the real 139-model schema behaves the same under `prisma migrate` (P5-04).
- PgBouncer transaction-mode behaviour.
- The `db_resolver` / `SECURITY DEFINER` path from the draft (§6) — not implemented in this spike.
- Any claim about production throughput, latency or connection counts.

## 10. Files this card created

Inside the repository (all untracked; **no commit**):

```
tests/spikes/prisma-rls/README.md                     how to reproduce, port by port
tests/spikes/prisma-rls/REPORT.md                     this report
tests/spikes/prisma-rls/DOWNLOADS.md                  download manifest row (licence, pin, hash, scan)
tests/spikes/prisma-rls/package.json                  prisma 7.10.1, @prisma/client 7.10.1,
                                                      @prisma/adapter-pg 7.10.1, pg 8.23.1,
                                                      @prisma/client-runtime-utils 7.10.1
tests/spikes/prisma-rls/pnpm-lock.yaml                this spike's own lockfile (root lockfile untouched)
tests/spikes/prisma-rls/prisma.config.ts              Prisma 7 config (URL from env, never committed)
tests/spikes/prisma-rls/prisma/schema.prisma          throwaway 4-model schema
tests/spikes/prisma-rls/sql/00_role.sql               app_api role: NOSUPERUSER NOBYPASSRLS
tests/spikes/prisma-rls/sql/01_grants.sql             DML grants only
tests/spikes/prisma-rls/sql/02_rls.sql                ENABLE + FORCE RLS + tenant_isolation policy
tests/spikes/prisma-rls/sql/03_fixtures.sql           2 tenants, 2 events, 5 guests (3 + 2)
tests/spikes/prisma-rls/src/lib.mjs                   client factory, asTenant(), assertions
tests/spikes/prisma-rls/src/prove-1-set-local.mjs     proof 1
tests/spikes/prisma-rls/src/prove-2-scoping.mjs       proof 2 (+ negative controls)
tests/spikes/prisma-rls/src/prove-3-pool.mjs          proof 3 (sequential, interleaved, parallel)
tests/spikes/prisma-rls/src/generated/prisma/**       generated client (gitignored, not product code)
tests/spikes/prisma-rls/run-all.sh                    runs the three proofs, non-zero exit on failure
tests/spikes/prisma-rls/evidence/pg18-prove-1-set-local.txt
tests/spikes/prisma-rls/evidence/pg18-prove-2-scoping.txt
tests/spikes/prisma-rls/evidence/pg18-prove-3-pool.txt
tests/spikes/prisma-rls/evidence/negative-control-rls-disabled.txt
tests/spikes/prisma-rls/evidence/pg18-prove-2-restored.txt
tests/spikes/prisma-rls/evidence/prisma-db-push-skip-generate.txt
tests/spikes/prisma-rls/evidence/db-state-pg17.txt
tests/spikes/prisma-rls/evidence/db-state-pg18.txt
tests/spikes/prisma-rls/.gitignore                     ignores node_modules/ and src/generated/
```

Outside the repository (throwaway local infrastructure, not product assets):

```
C:\Users\sagar\ih-tools\installers\postgresql-17.12-3-windows-x64-binaries.zip (+ .sha256)
C:\Users\sagar\ih-tools\pgsql\17.12\pgsql\...          extracted 17.12 binaries
C:\Users\sagar\ih-data\pg17\...                       17.12 cluster (data dir)
C:\Users\sagar\ih-data\pg17.log, pg17-ctl.out         server log / startup output
WSL: /home/sagar/ih-pg18-data/...                    18.4 cluster (data dir)
WSL: /home/sagar/ih-pg18-initdb.log                   initdb output
WSL: /home/sagar/ih-pg18-run/                         unix socket dir
WSL: /home/sagar/ih-pgdata-aborted-1/                 first initdb attempt (empty dir, aborted)
```

Not touched: `prototype/`, `apps/`, `packages/`, the root `pnpm-lock.yaml` (mtime unchanged at 20:30; the
spike installed with `pnpm install --ignore-workspace` and has its own lockfile).

## 11. Findings worth carrying into P5-04

1. **`@prisma/client-runtime-utils` must be a direct dependency** when the generated client is emitted to a
   custom `output` under pnpm's isolated `node_modules`. Without it, `import` of the generated client dies
   with `Cannot find module '@prisma/client-runtime-utils'`. One line in `packages/db/package.json`.
2. **Prisma 7 CLI rejects `db push --skip-generate`**: `! unknown or unexpected option: --skip-generate`,
   **exit 1** (`evidence/prisma-db-push-skip-generate.txt`) — do not script that flag. Plain `db push`
   regenerates the client, which is harmless here.
3. **`SET LOCAL` must live inside an interactive `$transaction`.** Prisma's autocommit queries run on a
   pooled connection with no context and therefore return 0 rows — correct fail-closed behaviour, but it
   means every repository call needs the transaction wrapper, not just the "sensitive" ones.
4. **Windows `pg_ctl start` hangs a piped harness** because the postgres children inherit the pipe; redirect
   stdio to a file (`pg_ctl ... > ctl.out 2>&1 < /dev/null`) and it returns in seconds. Also, when the
   launching console dies, the server dies with it (`0xC0000142`) — start it detached.
5. **A negative control is cheap and decisive.** The `_control_no_rls` table plus the "disable RLS, watch
   7 assertions fail" run took minutes and converts "we saw zeros" into "the guard is why we saw zeros".
