# Spike: Prisma 7.10.1 + PostgreSQL RLS (ADR-005 A1 / card P5-01)

**Throwaway spike. Not product code.** Nothing here is imported by `apps/` or `packages/`, and no
migration of the real schema was created, edited or applied. The result is written up in
[`REPORT.md`](./REPORT.md); the verdict is **GO** on PostgreSQL 17.12 and 18.4.

What it proves, with assertions that fail the run (`exit 1`) when they do not hold:

| Script | Question it answers |
|---|---|
| `src/prove-1-set-local.mjs` | Does a Prisma 7.10.1 interactive transaction accept `SET LOCAL app.tenant_id` / `app.actor_id`, and do they vanish at COMMIT? |
| `src/prove-2-scoping.mjs` | Does a cross-tenant `findMany` return 0 rows? Does a raw `SELECT` without a `WHERE` return 0 rows with no context / only the current tenant's rows with context? Do the negative controls show the query *can* see other tenants when the guard is absent? |
| `src/prove-3-pool.mjs` | After a transaction ends and the connection goes back to the pool, does a later transaction for another tenant see anything it should not? (pool max 1 forced reuse, pool max 2, and two concurrent transactions on two backends) |

## Prerequisites

- Node **24.13.1** and pnpm **10.29.2** (the repo pins both).
- A **local, throwaway** PostgreSQL. Two were used and both work:
  - **17.12 on Windows** — EDB binaries zip, no service, no admin (the card's pinned version);
  - **18.4 in WSL2** — already installed in the distro (`/usr/lib/postgresql/18`).
- No account, no key, no network database. Never point this at a shared or production server.

## 1. Install the spike's own dependencies

The repo is a pnpm workspace, and `tests/` is deliberately **not** a member. Install standalone so the
root lockfile is never touched:

```bash
cd tests/spikes/prisma-rls
pnpm install --ignore-workspace
```

`package.json` carries `pnpm.onlyBuiltDependencies` for `@prisma/engines` and `prisma`; without it pnpm 10
silently skips their postinstall and the schema engine binary is missing.

## 2. Start a throwaway server

**A. PostgreSQL 17.12 on Windows** (asset + hashes in [`DOWNLOADS.md`](./DOWNLOADS.md)):

```bash
PGBIN=/c/Users/sagar/ih-tools/pgsql/17.12/pgsql/bin
"$PGBIN/initdb" -D "C:/Users/sagar/ih-data/pg17" -U app_dev --auth=trust --encoding=UTF8 --no-locale

# stdio MUST be redirected, or the postgres children keep the pipe open and the caller hangs:
"$PGBIN/pg_ctl" -D "C:/Users/sagar/ih-data/pg17" -l "C:/Users/sagar/ih-data/pg17.log" \
  -o "-p 5432 -c listen_addresses=127.0.0.1" start > /c/Users/sagar/ih-data/pg17-ctl.out 2>&1 < /dev/null

"$PGBIN/createdb" -h 127.0.0.1 -p 5432 -U app_dev ih_rls_spike
"$PGBIN/psql"     -h 127.0.0.1 -p 5432 -U app_dev -d postgres -c "select version();"
```

**B. PostgreSQL 18.4 in WSL2** (no download; already in the distro):

```bash
wsl.exe -e bash -lc '
  /usr/lib/postgresql/18/bin/initdb -D /home/sagar/ih-pg18-data -U app_dev --auth=trust --encoding=UTF8 --no-locale
  install -d -m 700 /home/sagar/ih-pg18-run
  /usr/lib/postgresql/18/bin/pg_ctl -D /home/sagar/ih-pg18-data -l /home/sagar/ih-pg18-data/server.log \
    -o "-p 5433 -c listen_addresses=0.0.0.0 -c unix_socket_directories=/home/sagar/ih-pg18-run" start
  psql -h 127.0.0.1 -p 5433 -U app_dev -d postgres -c "create database ih_rls_spike;"
'
```

`trust` auth on loopback (and, for WSL, the NAT interface to Windows) is acceptable **only** because this
is a single-user throwaway database. Do not reuse this configuration anywhere else.

## 3. Create the schema, the role, the guards and the fixtures

```bash
cd tests/spikes/prisma-rls
export DATABASE_URL="postgresql://app_dev@127.0.0.1:5433/ih_rls_spike"   # 5432 for the Windows server
./node_modules/.bin/prisma db push          # tables only; no migration files
./node_modules/.bin/prisma generate

PGBIN=/c/Users/sagar/ih-tools/pgsql/17.12/pgsql/bin   # or "wsl.exe -e bash -lc 'psql ...'"
"$PGBIN/psql" -h 127.0.0.1 -p 5433 -U app_dev -d ih_rls_spike -v ON_ERROR_STOP=1 \
  -f sql/00_role.sql -f sql/01_grants.sql -f sql/03_fixtures.sql -f sql/02_rls.sql
```

Order matters: fixtures are inserted while the table owner (`app_dev`, a superuser) still bypasses policies;
`02_rls.sql` runs last so nothing is written under the guard.

## 4. Run the proofs

```bash
SPIKE_PORT=5433 ./run-all.sh pg18      # or SPIKE_PORT=5432 ./run-all.sh pg17
echo "exit=$?"                         # 0 = every assertion passed
```

Evidence lands in `evidence/<label>-prove-<n>-*.txt`; the checked-in copies are from the runs written up in
`REPORT.md`.

## 5. Reproduce the "the test fails without the guard" control

```bash
psql -h 127.0.0.1 -p 5433 -U app_dev -d ih_rls_spike -c "ALTER TABLE guests DISABLE ROW LEVEL SECURITY;"
SPIKE_PORT=5433 node src/prove-2-scoping.mjs ; echo "exit=$?"   # expected: 7 FAIL, exit 1
psql ... -f sql/02_rls.sql                                      # restore
SPIKE_PORT=5433 node src/prove-2-scoping.mjs ; echo "exit=$?"   # expected: 9 PASS, exit 0
```

## 6. Tear down

```bash
pg_ctl -D "C:/Users/sagar/ih-data/pg17" stop
wsl.exe -e bash -lc '/usr/lib/postgresql/18/bin/pg_ctl -D /home/sagar/ih-pg18-data stop'
```

Both data dirs are throwaway. Delete them when the spike is retired.

## Files

```
prisma/schema.prisma     tenants -> events -> guests, plus _control_no_rls (negative control)
prisma.config.ts         Prisma 7 config; the URL comes from DATABASE_URL, never from a committed file
sql/00_role.sql          app_api: LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE
sql/01_grants.sql        DML only (the migration role owns the tables, per the draft's §0)
sql/02_rls.sql           app_tenant(), app_staff_cross_tenant(), ENABLE + FORCE RLS, tenant_isolation
sql/03_fixtures.sql      2 tenants; guest counts 3 and 2 so any bleed shows as 5
src/lib.mjs              client factory, asTenant() (SET LOCAL and set_config forms), assertions
src/prove-*.mjs          the three proofs
run-all.sh               runs all three, exits non-zero if any assertion failed
evidence/                pasted proof outputs (pg17, pg18, negative control, DB state)
```

## Rules this spike follows

- No `.env`, no secret, no committed connection string; the URL is passed inline.
- No commit, no merge, no push. No product file changed.
- No check, tolerance or measuring method was weakened: the assertions are stricter than the card's
  wording (they also require the zeros to be *detectable* as zeros when the guard is removed).
