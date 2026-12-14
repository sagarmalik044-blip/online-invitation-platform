// Shared harness for the guest-shell spike tests and measurements. Not product code.

import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Miniflare } from "miniflare";
import { startOrigin } from "../../origin/serve.mjs";

export { sleep };

export const SPIKE_ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const REAL_WORKER = path.join(SPIKE_ROOT, "src", "worker.mjs");
export const MUTANT_WORKER = path.join(SPIKE_ROOT, "test", "fixtures", "worker-token-key.mjs");

// IH_SPIKE_WORKER lets the same assertions run against the deliberately wrong worker.
export const WORKER_PATH = process.env.IH_SPIKE_WORKER
  ? path.resolve(SPIKE_ROOT, process.env.IH_SPIKE_WORKER)
  : REAL_WORKER;

const TOKEN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export function randomToken() {
  const bytes = randomBytes(22);
  let out = "";
  for (let i = 0; i < 22; i += 1) out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  return out;
}

export const DEFAULT_SLUG = "aarav-weds-meher";

export async function createContext({
  vars = {},
  slugVersions = { [DEFAULT_SLUG]: "3" },
  workerPath = WORKER_PATH,
} = {}) {
  const origin = await startOrigin();
  const logs = [];
  const mf = new Miniflare({
    modules: true,
    scriptPath: workerPath,
    compatibilityDate: "2026-07-30",
    kvNamespaces: ["SHELL_VERSIONS"],
    cache: true,
    bindings: {
      ORIGIN: origin.url,
      SHELL_MAX_AGE_MS: "300000",
      ORIGIN_TIMEOUT_MS: "2000",
      STALE_FALLBACK: "on",
      SPIKE_TIMING: "on",
      ...vars,
    },
    handleRuntimeStdio(stdout, stderr) {
      stdout.on("data", (chunk) => logs.push(chunk.toString()));
      stderr.on("data", (chunk) => logs.push(chunk.toString()));
    },
  });
  try {
    await mf.ready;
    const kv = await mf.getKVNamespace("SHELL_VERSIONS");
    for (const [slug, version] of Object.entries(slugVersions)) {
      await kv.put(slug, version);
    }
    return {
      mf,
      origin,
      logs,
      kv,
      vars: { SHELL_MAX_AGE_MS: "300000", ...vars },
      workerPath,
      async dispose() {
        try {
          await mf.dispose();
        } finally {
          await origin.close();
        }
      },
    };
  } catch (err) {
    await mf.dispose().catch(() => {});
    await origin.close();
    throw err;
  }
}

export async function requestGuest(ctx, token, opts = {}) {
  const slug = opts.slug ?? DEFAULT_SLUG;
  const query = opts.lang ? `?lang=${encodeURIComponent(opts.lang)}` : "";
  const url = `https://invite.invitationhub.test/${slug}/${token}${query}`;
  const headers = {};
  if (opts.cookie !== undefined) headers.cookie = opts.cookie;
  if (opts.referer !== undefined) headers.referer = opts.referer;
  if (opts.authorization !== undefined) headers.authorization = opts.authorization;
  if (opts.acceptLanguage !== undefined) headers["accept-language"] = opts.acceptLanguage;
  const started = performance.now();
  const res = await ctx.mf.dispatchFetch(url, { headers, redirect: "manual" });
  const wallMs = performance.now() - started;
  const body = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    body,
    wallMs,
    header(name) {
      return res.headers.get(name);
    },
  };
}

export function percentile(values, p) {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

export function summarize(values) {
  const total = values.reduce((a, b) => a + b, 0);
  return {
    n: values.length,
    min: Math.min(...values),
    mean: total / values.length,
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max: Math.max(...values),
  };
}
