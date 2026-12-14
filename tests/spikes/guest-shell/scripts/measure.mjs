// Local measurement run for P5-02. It measures what a local workerd can actually
// show — wall time through the Worker and client-observed wall time — and writes
// evidence/measure.json. It does NOT estimate Workers CPU time or edge cache
// behaviour; those are named in REPORT.md as requiring the owner's Cloudflare zone.

import fs from "node:fs/promises";
import path from "node:path";
import {
  createContext,
  randomToken,
  requestGuest,
  sleep,
  SPIKE_ROOT,
  summarize,
} from "../test/lib/harness.mjs";
import { cacheKeyUrl, normalizeLang, parseGuestPath } from "../src/shell.mjs";

function parseTiming(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const [key, value] = part.split("=");
    if (key && value !== undefined) out[key] = Number(value);
  }
  return out;
}

async function main() {
  const result = {
    measuredAt: new Date().toISOString(),
    node: process.version,
    runtime: "workerd via miniflare 4.20260730.0 (local process, in-memory Cache API)",
    note: "Client wall time includes miniflare dispatch/HTTP overhead. x-ih-worker-ms is measured inside the Worker with performance.now(). Neither is Cloudflare billing CPU time.",
  };

  // ---- HIT path: one shell, 40 rotating tokens ----
  {
    const ctx = await createContext();
    try {
      const warm = await requestGuest(ctx, randomToken());
      if (warm.status !== 200) throw new Error(`warm-up failed: ${warm.status}`);
      const tokens = Array.from({ length: 40 }, () => randomToken());
      for (let i = 0; i < 5; i += 1) await requestGuest(ctx, tokens[i % tokens.length]);
      const client = [];
      const worker = [];
      const phases = { map: [], kv: [], cache: [], origin: [], total: [] };
      for (let i = 0; i < 300; i += 1) {
        const r = await requestGuest(ctx, tokens[i % tokens.length]);
        if (r.status !== 200 || r.header("x-ih-cache") !== "HIT") {
          throw new Error(`HIT run saw ${r.status} ${r.header("x-ih-cache")} at ${i}`);
        }
        client.push(r.wallMs);
        worker.push(Number(r.header("x-ih-worker-ms")));
        const timing = parseTiming(r.header("x-ih-timing"));
        for (const key of Object.keys(phases)) {
          if (Number.isFinite(timing[key])) phases[key].push(timing[key]);
        }
      }
      const stats = await ctx.origin.stats();
      result.hit = {
        requests: 300,
        distinctTokens: 40,
        originHits: stats.shellHits,
        clientWallMs: summarize(client),
        workerWallMs: summarize(worker),
        workerClockIntegerOnly: worker.every((v) => Number.isInteger(v)),
        workerPhaseMs: Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, summarize(v)])),
      };
    } finally {
      await ctx.dispose();
    }
  }

  // ---- MISS path: 200 distinct published shells ----
  {
    const slugVersions = {};
    for (let i = 0; i < 200; i += 1) slugVersions[`perf-${i}`] = "1";
    const ctx = await createContext({ slugVersions });
    try {
      const client = [];
      const worker = [];
      for (let i = 0; i < 200; i += 1) {
        const r = await requestGuest(ctx, randomToken(), { slug: `perf-${i}` });
        if (r.status !== 200 || r.header("x-ih-cache") !== "MISS") {
          throw new Error(`MISS run saw ${r.status} ${r.header("x-ih-cache")} at ${i}`);
        }
        client.push(r.wallMs);
        worker.push(Number(r.header("x-ih-worker-ms")));
      }
      const stats = await ctx.origin.stats();
      result.miss = {
        requests: 200,
        originHits: stats.shellHits,
        clientWallMs: summarize(client),
        workerWallMs: summarize(worker),
      };
    } finally {
      await ctx.dispose();
    }
  }

  // ---- STALE path: dead origin, cached shell ----
  {
    const ctx = await createContext({ vars: { SHELL_MAX_AGE_MS: "1000" } });
    try {
      const warm = await requestGuest(ctx, randomToken());
      if (warm.status !== 200) throw new Error("stale warm-up failed");
      await sleep(1150);
      await ctx.origin.setMode("500");
      const first = await requestGuest(ctx, randomToken());
      if (first.header("x-ih-stale") !== "1") throw new Error("stale copy was not served");
      const client = [];
      const worker = [];
      for (let i = 0; i < 100; i += 1) {
        const r = await requestGuest(ctx, randomToken());
        if (r.status !== 200 || r.header("x-ih-stale") !== "1") {
          throw new Error(`STALE run saw ${r.status} stale=${r.header("x-ih-stale")} at ${i}`);
        }
        client.push(r.wallMs);
        worker.push(Number(r.header("x-ih-worker-ms")));
      }
      const stats = await ctx.origin.stats();
      result.stale = {
        requests: 101,
        originHits: stats.shellHits,
        clientWallMs: summarize(client),
        workerWallMs: summarize(worker),
      };
    } finally {
      await ctx.dispose();
    }
  }

  // ---- Pure mapping microbenchmark (host Node, NOT workerd) ----
  {
    const guestPath = `/aarav-weds-meher/${randomToken()}`;
    const iterations = 200_000;
    for (let i = 0; i < 1_000; i += 1) {
      const parsed = parseGuestPath(guestPath);
      normalizeLang("hi");
      cacheKeyUrl(parsed.slug, "3", "hi");
    }
    const started = performance.now();
    let sink = 0;
    for (let i = 0; i < iterations; i += 1) {
      const parsed = parseGuestPath(guestPath);
      const lang = normalizeLang(i % 2 === 0 ? "en" : "hi");
      sink += parsed.ok ? cacheKeyUrl(parsed.slug, "3", lang).length : 0;
    }
    const totalMs = performance.now() - started;
    result.mappingMicrobenchmark = {
      engine: `Node ${process.version} host process (NOT workerd)`,
      iterations,
      totalMs,
      nsPerIteration: (totalMs * 1e6) / iterations,
      sink,
    };
  }

  const evidenceDir = path.join(SPIKE_ROOT, "evidence");
  await fs.mkdir(evidenceDir, { recursive: true });
  await fs.writeFile(path.join(evidenceDir, "measure.json"), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error("measure failed:", err);
  process.exit(1);
});
