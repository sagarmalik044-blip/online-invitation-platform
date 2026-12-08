// PROOF 2 — a cross-tenant findMany AND a raw SELECT without a WHERE both return 0 rows.
//
// Readings proven here, all against the same data:
//   (a) no tenant context at all  -> findMany() = 0, raw SELECT without WHERE = 0  (fail-closed)
//   (b) context = tenant A        -> findMany() = only A (3); findMany({where:{tenantId:B}}) = 0;
//                                    raw SELECT without WHERE = only A; raw SELECT WHERE tenant_id=B = 0
//   (c) negative controls         -> the same SQL on the unprotected control table returns 5 rows
//                                    (both tenants), and the superuser sees 3 + 2
import { announceServer, makeClient, asTenant, TENANT_A, TENANT_B, check, finish } from "./lib.mjs";

const app = makeClient("app_api", 2);
const admin = makeClient("app_dev", 2);
await announceServer(app, "server");
const name = "PROVE 2 (cross-tenant read attempts)";
console.log(name);

const distribution = async (client) => {
  const rows = await client.$queryRawUnsafe(
    `SELECT tenant_id::text AS tenant_id, count(*)::int AS n FROM guests GROUP BY 1 ORDER BY 1`,
  );
  return rows.map((r) => `${r.tenant_id.slice(0, 8)}=${r.n}`).join(",");
};

try {
  // (a) fail-closed: no transaction, no context -> nothing is visible
  const noCtxFind = await app.guest.findMany();
  const noCtxRaw = await app.$queryRawUnsafe(`SELECT count(*)::int AS n FROM guests`);
  console.log("(a) no context: findMany() rows      =", noCtxFind.length);
  console.log("(a) no context: raw SELECT (no WHERE) =", JSON.stringify(noCtxRaw));
  check("(a) findMany() without context returns 0 rows", noCtxFind.length, 0);
  check("(a) raw SELECT without WHERE returns 0 rows", noCtxRaw[0].n, 0);

  // (b) context = tenant A
  const asA = await asTenant(app, TENANT_A, async (tx) => {
    const all = await tx.guest.findMany();
    const crossTenant = await tx.guest.findMany({ where: { tenantId: TENANT_B } });
    const rawNoWhere = await tx.$queryRawUnsafe(`SELECT count(*)::int AS n FROM guests`);
    const rawCrossWhere = await tx.$queryRawUnsafe(
      `SELECT count(*)::int AS n FROM guests WHERE tenant_id = '${TENANT_B}'::uuid`,
    );
    const rawDist = await tx.$queryRawUnsafe(
      `SELECT tenant_id::text AS tenant_id, count(*)::int AS n FROM guests GROUP BY 1 ORDER BY 1`,
    );
    return { all: all.length, crossTenant: crossTenant.length, rawNoWhere: rawNoWhere[0].n,
             rawCrossWhere: rawCrossWhere[0].n, rawDist: rawDist.map((r) => `${r.tenant_id.slice(0, 8)}=${r.n}`).join(",") };
  });
  console.log("(b) tenant A context: findMany() (no filter)            =", asA.all, "rows; ids:", "(see detail below)");
  console.log("(b) tenant A context: findMany({where:{tenantId: B}})   =", asA.crossTenant, "rows");
  console.log("(b) tenant A context: raw SELECT count(*) no WHERE      =", asA.rawNoWhere);
  console.log("(b) tenant A context: raw SELECT WHERE tenant_id = B     =", asA.rawCrossWhere);
  console.log("(b) tenant A context: raw distribution                   =", asA.rawDist);
  check("(b) findMany() returns only tenant A rows", asA.all, 3);
  check("(b) cross-tenant findMany returns 0 rows", asA.crossTenant, 0);
  check("(b) raw SELECT without WHERE returns only tenant A", asA.rawNoWhere, 3);
  check("(b) raw SELECT for tenant B returns 0 rows", asA.rawCrossWhere, 0);
  check("(b) raw distribution is tenant A only", asA.rawDist.split(",").length, 1);

  // (c) negative controls — the same statements, with the guard absent or bypassed
  const controlAsA = await asTenant(app, TENANT_A, async (tx) => {
    const [row] = await tx.$queryRawUnsafe(`SELECT count(*)::int AS n, count(DISTINCT tenant_id)::int AS t FROM _control_no_rls`);
    return row;
  });
  const superuserAll = await admin.$queryRawUnsafe(`SELECT tenant_id::text AS tenant_id, count(*)::int AS n FROM guests GROUP BY 1 ORDER BY 1`);
  console.log("(c) control table, same context: rows =", controlAsA.n, "tenants =", controlAsA.t);
  console.log("(c) superuser (app_dev) raw distribution =", superuserAll.map((r) => `${r.tenant_id.slice(0, 8)}=${r.n}`).join(","));
  check("(c) unprotected table leaks both tenants (test can fail)", [controlAsA.n, controlAsA.t], [5, 2]);
  check("(c) superuser sees 3 + 2 rows across both tenants", superuserAll.map((r) => r.n).sort(), [2, 3]);

  console.log("raw distribution helper as app_api, no context:", await distribution(app) || "(none)");
} finally {
  await app.$disconnect();
  await admin.$disconnect();
}

finish(name);
