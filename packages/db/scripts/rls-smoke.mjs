#!/usr/bin/env node
/**
 * RLS smoke on the migrated P5-04 database (PostgreSQL 17.12).
 *
 * Reuses the P5-01 proof shape (tests/spikes/prisma-rls) without Prisma: connect as
 * the application role (`app_api`, NOSUPERUSER NOBYPASSRLS, not the table owner),
 * set the tenant context transaction-locally, and assert that a cross-tenant read
 * returns 0 rows and that no context returns 0 rows (fail closed).
 *
 * Run after `prisma migrate deploy` + the dev seed:
 *   DATABASE_URL=postgresql://app_api@127.0.0.1:5432/ih_p504 pnpm --dir packages/db rls:smoke
 *
 * Exit 0 only when every assertion passes. The role must be able to LOG IN in the
 * throwaway environment; the migration itself creates it NOLOGIN on purpose.
 */

import process from 'node:process';
import { Client } from 'pg';

const TENANT_SLUGS = ['dev-agency', 'platform'];
let failures = 0;
let passes = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passes += 1;
    console.log(`PASS  ${label}: got ${JSON.stringify(actual)}`);
  } else {
    failures += 1;
    console.error(
      `FAIL  ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  }
}

async function asTenant(client, tenantId, fn) {
  await client.query('BEGIN');
  try {
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const out = await fn();
    await client.query('COMMIT');
    return out;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required (connection string for app_api on the migrated DB).');
    process.exit(1);
  }

  const client = new Client({ connectionString: url });
  await client.connect();

  const identity = await client.query(
    `SELECT current_user AS role,
            current_setting('server_version') AS server_version,
            (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_super,
            (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypasses_rls`,
  );
  const me = identity.rows[0];
  console.log(`server: PostgreSQL ${me.server_version} | role=${me.role}`);
  check('role is not superuser', me.is_super, false);
  check('role does not have BYPASSRLS', me.bypasses_rls, false);

  const ownership = await client.query(
    `SELECT tablename, tableowner FROM pg_tables
     WHERE schemaname = 'public' AND tablename IN ('workspaces', 'memberships') ORDER BY tablename`,
  );
  check(
    'app role owns no foundation table',
    ownership.rows.map((row) => `${row.tablename}:${row.tableowner === me.role}`).sort(),
    ['memberships:false', 'workspaces:false'],
  );

  // No context: RLS must fail closed on both foundation tables.
  const noContext = await client.query(
    `SELECT (SELECT count(*)::int FROM "workspaces") AS workspaces,
            (SELECT count(*)::int FROM "memberships") AS memberships`,
  );
  check('no context: workspaces read 0 rows', noContext.rows[0].workspaces, 0);
  check('no context: memberships read 0 rows', noContext.rows[0].memberships, 0);

  // tenants has no RLS (SQL draft section 6): it is how the smoke learns the ids.
  const tenants = await client.query(`SELECT id, slug FROM "tenants" ORDER BY slug`);
  check(
    'seed tenants present (readable without RLS)',
    tenants.rows.map((row) => row.slug),
    TENANT_SLUGS,
  );
  const bySlug = new Map(tenants.rows.map((row) => [row.slug, row.id]));
  const platform = bySlug.get('platform');
  const agency = bySlug.get('dev-agency');

  const asPlatform = await asTenant(client, platform, async () => {
    const visible = await client.query(
      `SELECT (SELECT count(*)::int FROM "workspaces") AS workspaces,
              (SELECT count(*)::int FROM "memberships") AS memberships`,
    );
    const cross = await client.query(
      `SELECT count(*)::int AS n FROM "workspaces" WHERE tenant_id = $1`,
      [agency],
    );
    return { visible: visible.rows[0], cross: cross.rows[0].n };
  });
  check('tenant platform: sees its own 1 workspace', asPlatform.visible.workspaces, 1);
  check('tenant platform: sees its own 1 membership', asPlatform.visible.memberships, 1);
  check('tenant platform: cross-tenant workspaces read 0 rows', asPlatform.cross, 0);

  const asAgency = await asTenant(client, agency, async () => {
    const visible = await client.query(
      `SELECT (SELECT count(*)::int FROM "workspaces") AS workspaces,
              (SELECT count(*)::int FROM "memberships") AS memberships`,
    );
    const cross = await client.query(
      `SELECT count(*)::int AS n FROM "workspaces" WHERE tenant_id = $1`,
      [platform],
    );
    return { visible: visible.rows[0], cross: cross.rows[0].n };
  });
  check('tenant dev-agency: sees its own 1 workspace', asAgency.visible.workspaces, 1);
  check('tenant dev-agency: sees its own 2 memberships', asAgency.visible.memberships, 2);
  check('tenant dev-agency: cross-tenant workspaces read 0 rows', asAgency.cross, 0);

  // The staff branch of the same policy (app.staff_cross_tenant) widens the same query
  // to both tenants — proof the zeros above come from the policy, not from empty tables.
  const staffView = await asTenant(client, platform, async () => {
    await client.query("SELECT set_config('app.staff_cross_tenant', 'on', true)");
    const r = await client.query(`SELECT count(*)::int AS n FROM "workspaces"`);
    return r.rows[0].n;
  });
  check('staff cross-tenant flag widens the same query to 2 workspaces', staffView, 2);

  // The context must not survive the transaction (SET LOCAL, P5-01 proof 1).
  const after = await client.query(
    `SELECT current_setting('app.tenant_id', true) AS tenant_setting,
            (SELECT count(*)::int FROM "workspaces") AS workspaces`,
  );
  check('after commit: app.tenant_id is empty', after.rows[0].tenant_setting, '');
  check('after commit: workspaces read 0 rows again', after.rows[0].workspaces, 0);

  await client.end();
  console.log(`\nRLS smoke: ${passes} PASS, ${failures} FAIL`);
  if (failures > 0) process.exit(1);
}

main().catch((error) => {
  console.error(`RLS smoke FAILED: ${error.message}`);
  process.exit(1);
});
