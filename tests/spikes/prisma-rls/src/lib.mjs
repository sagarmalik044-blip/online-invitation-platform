// SPIKE ONLY — shared plumbing for the four proofs.
import { PrismaClient } from "./generated/prisma/index.js";
import { PrismaPg } from "@prisma/adapter-pg";

export const TENANT_A = "11111111-1111-7111-8111-111111111111"; // 3 guests, 1 event
export const TENANT_B = "22222222-2222-7222-8222-222222222222"; // 2 guests, 1 event
export const ACTOR_ID = "33333333-3333-7333-8333-333333333333";
export const DB_NAME = process.env.SPIKE_DB || "ih_rls_spike";
export const DB_PORT = process.env.SPIKE_PORT || "5433";
export const DB_HOST = process.env.SPIKE_HOST || "127.0.0.1";

export function connectionString(user) {
  return `postgresql://${user}@${DB_HOST}:${DB_PORT}/${DB_NAME}`;
}

/**
 * One Prisma client per role. `poolMax` is handed to the pg pool underneath the
 * driver adapter, so the pool-bleed proof can force a single reused connection.
 */
export function makeClient(user, poolMax = 10) {
  const adapter = new PrismaPg({ connectionString: connectionString(user), max: poolMax });
  return new PrismaClient({ adapter });
}

/**
 * Runs `fn` inside one interactive transaction after setting the transaction-local
 * context exactly as docs/database/sql/ledger_and_rls.draft.sql §0 prescribes.
 * `SET LOCAL` is the literal form the card names; set_config(..., true) is the
 * parameterised equivalent used by the runtime path.
 */
export async function asTenant(client, tenantId, fn, actorId = ACTOR_ID, mode = "setlocal") {
  return client.$transaction(
    async (tx) => {
      if (mode === "setlocal") {
        await tx.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tenantId}'`);
        await tx.$executeRawUnsafe(`SET LOCAL app.actor_id = '${actorId}'`);
      } else {
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true),
                                    set_config('app.actor_id', ${actorId}, true)`;
      }
      return fn(tx);
    },
    { timeout: 15_000 },
  );
}

export function num(v) {
  return typeof v === "bigint" ? Number(v) : v;
}

/** Prints the server this run actually talks to — evidence must name the version. */
export async function announceServer(client, label) {
  const [row] = await client.$queryRawUnsafe(
    `SELECT version() AS v, current_user AS u, current_database() AS d, inet_server_port() AS p`,
  );
  console.log(`${label}: ${row.v.split(" on ")[0]} | user=${row.u} db=${row.d} port=${num(row.p)}`);
  return row;
}

let failures = 0;
export function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  return ok;
}

export function finish(name) {
  if (failures > 0) {
    console.log(`\n${name}: ${failures} assertion(s) FAILED`);
    process.exitCode = 1;
  } else {
    console.log(`\n${name}: all assertions passed`);
  }
}
