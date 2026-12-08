// PROOF 3 — no tenant bleed after the connection returns to the pool.
//
// Phase 1: pool max = 1, so every iteration is forced onto the same physical backend.
//          Loop tenants interleaved A,B,A,B,A,B; inside each transaction the counts must
//          match that tenant; after each commit an uncontextualised read must be 0 and
//          current_setting must be empty. The backend pid is printed to show reuse.
// Phase 2: pool max = 2, 8 interleaved iterations; the pids show which backend served
//          each transaction, and every count must still be correct.
import { announceServer, makeClient, asTenant, TENANT_A, TENANT_B, num, check, finish } from "./lib.mjs";

const name = "PROVE 3 (pool bleed, interleaved tenants)";
console.log(name);
{
  const probe = makeClient("app_api", 1);
  await announceServer(probe, "server");
  await probe.$disconnect();
}

const EXPECT = { [TENANT_A]: { guests: 3, events: 1 }, [TENANT_B]: { guests: 2, events: 1 } };
const rows = [];

async function runPhase(poolMax, iterations) {
  const client = makeClient("app_api", poolMax);
  const seen = { [TENANT_A]: 0, [TENANT_B]: 0 };
  const pids = new Set();
  const noCtxCounts = new Set();
  try {
    for (let i = 0; i < iterations; i++) {
      const tenant = i % 2 === 0 ? TENANT_A : TENANT_B;
      const inside = await asTenant(client, tenant, async (tx) => {
        const [row] = await tx.$queryRawUnsafe(`SELECT pg_backend_pid() AS pid, current_setting('app.tenant_id', true) AS t`);
        return { pid: num(row.pid), setting: row.t, guests: await tx.guest.count(), events: await tx.event.count(),
                 ids: (await tx.guest.findMany({ select: { tenantId: true } })).map((g) => g.tenantId) };
      });
      // the same client, without a transaction: this is the "back in the pool" read
      const [after] = await client.$queryRawUnsafe(
        `SELECT pg_backend_pid() AS pid, current_setting('app.tenant_id', true) AS t, (SELECT count(*) FROM guests)::int AS n`,
      );
      pids.add(inside.pid);
      noCtxCounts.add(after.n);
      rows.push({ phase: poolMax, i, tenant: tenant.slice(0, 8), pid: inside.pid, guests: inside.guests,
                  events: inside.events, afterPid: num(after.pid), afterSetting: after.t, afterRows: after.n });
      seen[tenant] += inside.guests;
      check(`phase max=${poolMax} iter ${i} (${tenant.slice(0, 8)}) guests`, inside.guests, EXPECT[tenant].guests);
      check(`phase max=${poolMax} iter ${i} (${tenant.slice(0, 8)}) events`, inside.events, EXPECT[tenant].events);
      check(`phase max=${poolMax} iter ${i} rows carry only the current tenant`,
        [...new Set(inside.ids)], [tenant]);
      check(`phase max=${poolMax} iter ${i} after commit: 0 rows without context`, after.n, 0);
      check(`phase max=${poolMax} iter ${i} after commit: setting cleared`,
        after.t === tenant ? "LEAKED" : "cleared", "cleared");
      check(`phase max=${poolMax} iter ${i} same backend for tx and uncontextualised read`, num(after.pid) === inside.pid, true);
    }
    console.log(`phase max=${poolMax}: backend pids used = [${[...pids].join(", ")}] (${pids.size} distinct)`);
    console.log(`phase max=${poolMax}: sum of in-transaction guest counts = ${JSON.stringify(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k.slice(0, 8), v])))}`);
    console.log(`phase max=${poolMax}: distinct "after commit" row counts = ${JSON.stringify([...noCtxCounts])}`);
    return pids.size;
  } finally {
    await client.$disconnect();
  }
}

const distinct1 = await runPhase(1, 6);
const distinct2 = await runPhase(2, 8);

// Phase 3: two transactions alive at the same time, on two different pooled connections.
// This is the case a stale session-level SET would break; the counts must stay correct.
async function runParallel(poolMax, rounds) {
  const client = makeClient("app_api", poolMax);
  const pids = new Set();
  try {
    for (let i = 0; i < rounds; i++) {
      const pair = await Promise.all([
        asTenant(client, TENANT_A, async (tx) => {
          const [r] = await tx.$queryRawUnsafe(`SELECT pg_backend_pid() AS pid`);
          return { pid: num(r.pid), guests: await tx.guest.count(), events: await tx.event.count() };
        }),
        asTenant(client, TENANT_B, async (tx) => {
          const [r] = await tx.$queryRawUnsafe(`SELECT pg_backend_pid() AS pid`);
          return { pid: num(r.pid), guests: await tx.guest.count(), events: await tx.event.count() };
        }),
      ]);
      pids.add(pair[0].pid);
      pids.add(pair[1].pid);
      console.log(`parallel round ${i}: A pid=${pair[0].pid} guests=${pair[0].guests} events=${pair[0].events} | B pid=${pair[1].pid} guests=${pair[1].guests} events=${pair[1].events}`);
      check(`parallel round ${i}: A sees 3/1`, [pair[0].guests, pair[0].events], [3, 1]);
      check(`parallel round ${i}: B sees 2/1`, [pair[1].guests, pair[1].events], [2, 1]);
      check(`parallel round ${i}: two distinct backends in flight`, pair[0].pid !== pair[1].pid, true);
    }
    console.log(`parallel: backend pids used = [${[...pids].join(", ")}] (${pids.size} distinct)`);
  } finally {
    await client.$disconnect();
  }
}
await runParallel(2, 4);

console.log("\niteration table (phase, i, tenant, tx pid, guests, events, after pid, after setting, after rows)");
for (const r of rows) {
  console.log(`  ${r.phase} | ${String(r.i).padStart(2)} | ${r.tenant} | ${r.pid} | ${r.guests} | ${r.events} | ${r.afterPid} | "${r.afterSetting}" | ${r.afterRows}`);
}

check("phase max=1 really reused one backend", distinct1, 1);
finish(name);
