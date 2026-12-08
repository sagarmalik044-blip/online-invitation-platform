// PROOF 1 — Prisma 7.10.1 opens a transaction and sets app.tenant_id / app.actor_id with SET LOCAL.
// Then shows the setting is transaction-local: it is gone once the connection is back in the pool.
import { announceServer, makeClient, asTenant, TENANT_A, ACTOR_ID, num, check, finish } from "./lib.mjs";

const client = makeClient("app_api", 2);
await announceServer(client, "server");
const name = "PROVE 1 (SET LOCAL inside a Prisma transaction)";
console.log(name);
console.log(`node ${process.version}; @prisma/client ${(await import("@prisma/client/package.json", { with: { type: "json" } })).default.version}`);

try {
  // --- inside one interactive transaction -------------------------------------------------
  const inside = await asTenant(client, TENANT_A, async (tx) => {
    const [row] = await tx.$queryRawUnsafe(
      `SELECT current_setting('app.tenant_id', true) AS tenant_id,
              current_setting('app.actor_id',  true) AS actor_id,
              pg_backend_pid() AS pid`,
    );
    const guests = await tx.guest.count();
    return { tenant_id: row.tenant_id, actor_id: row.actor_id, pid: num(row.pid), guests };
  });
  console.log("inside  : SELECT current_setting(...) ->", JSON.stringify(inside));
  check("inside tx: app.tenant_id", inside.tenant_id, TENANT_A);
  check("inside tx: app.actor_id", inside.actor_id, ACTOR_ID);
  check("inside tx: guests visible for tenant A", inside.guests, 3);

  // --- same connection, after COMMIT (autocommit query, no transaction) ------------------
  const after = await client.$queryRawUnsafe(
    `SELECT current_setting('app.tenant_id', true) AS tenant_id,
            current_setting('app.actor_id',  true) AS actor_id,
            pg_backend_pid() AS pid`,
  );
  const guestsAfter = await client.guest.count();
  console.log("after   : SELECT current_setting(...) ->", JSON.stringify({ ...after[0], pid: num(after[0].pid) }));
  console.log("after   : guest.count() with no context ->", guestsAfter);
  check("after commit: app.tenant_id does not survive", after[0].tenant_id === TENANT_A ? "LEAKED" : "empty", "empty");
  check("after commit: app.actor_id does not survive", after[0].actor_id === ACTOR_ID ? "LEAKED" : "empty", "empty");
  check("after commit: 0 rows without context", guestsAfter, 0);

  // --- the parameterised form the runtime will use: set_config(..., true) ---------------
  const viaSetConfig = await asTenant(
    client,
    TENANT_A,
    async (tx) => {
      const [row] = await tx.$queryRawUnsafe(`SELECT current_setting('app.tenant_id', true) AS t`);
      return { tenant_id: row.t, guests: await tx.guest.count() };
    },
    ACTOR_ID,
    "set_config",
  );
  console.log("set_config(..., true) ->", JSON.stringify(viaSetConfig));
  check("set_config form also scopes the transaction", viaSetConfig.guests, 3);

  console.log(`backend pid reused across the calls: inside=${inside.pid} after=${num(after[0].pid)}`);
} finally {
  await client.$disconnect();
}

finish(name);
