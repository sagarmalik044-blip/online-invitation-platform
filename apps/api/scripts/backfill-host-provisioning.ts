#!/usr/bin/env node
/**
 * P6-01 — one-time backfill for hosts that existed before the tenants module provisioned
 * workspaces (ENDPOINT_CATALOGUE_R1 §2 has no provisioning endpoint; PHASE6-PLAN G2).
 *
 * The same idempotent function `serve.ts` runs on sign-up and on the first authenticated
 * request (`apps/api/src/modules/tenants/provisioning.ts`): for every live user of the
 * default PLATFORM tenant it ensures
 *
 *   PLATFORM tenant → PERSONAL workspace (owner = the user) → OWNER membership
 *
 * creating only what is missing. Re-running inserts nothing (idempotent). It talks to
 * PostgreSQL as the `app_api` role — `users` SELECT and the RLS-protected `workspaces` /
 * `memberships` INSERTs are migration-001 grants, no owner role and no migration needed.
 * B2B (non-PLATFORM) users are not touched.
 *
 * Usage (the same two variables `serve.ts` needs for auth):
 *   DATABASE_URL=postgresql://app_api@127.0.0.1:5432/ih_p505 \
 *   AUTH_DEFAULT_TENANT_ID=01900000-0000-7000-8000-000000000001 \
 *   node apps/api/scripts/backfill-host-provisioning.ts
 *
 * Output is counts only — no email, name or phone is printed.
 */
import process from 'node:process';
import { SystemClock, fromPgPool } from '@inv/core';
import { Pool } from 'pg';
import { createHostProvisioner } from '../src/modules/tenants/provisioning.ts';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  const platformTenantId = process.env.AUTH_DEFAULT_TENANT_ID;
  if (url === undefined || url.length === 0) {
    console.error('DATABASE_URL is required (the app_api role connection string).');
    process.exit(1);
  }
  if (platformTenantId === undefined || platformTenantId.length === 0) {
    console.error('AUTH_DEFAULT_TENANT_ID is required (the seeded PLATFORM tenant).');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: url, max: 2 });
  pool.on('error', (error: Error) => {
    console.error(`pool error: ${error.message}`);
  });

  try {
    const provisioner = createHostProvisioner(fromPgPool(pool), {
      clock: new SystemClock(),
      platformTenantId,
    });

    // `users` carries no RLS (migration 001); app_api holds SELECT on it.
    const result = await pool.query<{ id: string }>(
      `SELECT id
         FROM users
        WHERE tenant_id = $1 AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC`,
      [platformTenantId],
    );

    let createdWorkspaces = 0;
    let createdMemberships = 0;
    let alreadyProvisioned = 0;
    let skipped = 0;
    for (const row of result.rows) {
      const outcome = await provisioner.ensureHostProvisioned({ userId: row.id });
      if (outcome === null) {
        skipped += 1;
        continue;
      }
      if (outcome.workspaceCreated) createdWorkspaces += 1;
      if (outcome.membershipCreated) createdMemberships += 1;
      if (!outcome.workspaceCreated && !outcome.membershipCreated) alreadyProvisioned += 1;
    }

    const parsed = new URL(url);
    console.log(
      `backfill host provisioning -> ${parsed.hostname}${parsed.pathname} (PLATFORM tenant ${platformTenantId})`,
    );
    console.log(`  users scanned        ${result.rows.length}`);
    console.log(`  workspaces created   ${createdWorkspaces}`);
    console.log(`  memberships created  ${createdMemberships}`);
    console.log(`  already provisioned  ${alreadyProvisioned}`);
    console.log(`  skipped              ${skipped}`);
    console.log('backfill OK (idempotent: re-run to see 0 created)');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(`backfill FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
