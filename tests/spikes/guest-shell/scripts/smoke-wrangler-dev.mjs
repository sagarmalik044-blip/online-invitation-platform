// `wrangler dev` smoke for P5-02: prove the same Worker boots and answers under the
// real CLI (whose local runtime is workerd, like the edge). Captures the CLI's output
// in memory, classifies it (application log vs local dev-server access line), and
// writes a token-free summary to evidence/smoke-wrangler-dev.txt.
//
// Nothing is uploaded: no account, no login, --local only.

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { randomToken, SPIKE_ROOT } from "../test/lib/harness.mjs";
import { startOrigin } from "../origin/serve.mjs";

const WRANGLER_BIN = path.join(SPIKE_ROOT, "node_modules", "wrangler", "bin", "wrangler.js");
const CONFIG = path.join(SPIKE_ROOT, "wrangler.jsonc");
const STATE_DIR = path.join(SPIKE_ROOT, ".wrangler", "smoke-state");
const PORT = 8789;
const SLUG = "aarav-weds-meher";

async function main() {
  const lines = [];
  const facts = {};
  const origin = await startOrigin();
  const tokenA = randomToken();
  const tokenB = randomToken();
  const tokenC = randomToken();
  const syntheticCookie = "ih_session=SYNTHETIC_SMOKE_VALUE";
  let child = null;

  try {
    await fs.rm(STATE_DIR, { recursive: true, force: true });
    await fs.mkdir(STATE_DIR, { recursive: true });

    execFileSync(
      process.execPath,
      [WRANGLER_BIN, "kv", "key", "put", SLUG, "3", "--binding", "SHELL_VERSIONS", "--local",
        "--persist-to", STATE_DIR, "-c", CONFIG],
      { cwd: SPIKE_ROOT, stdio: "pipe", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } },
    );

    child = spawn(
      process.execPath,
      [WRANGLER_BIN, "dev", "--local", "--ip", "127.0.0.1", "--port", String(PORT),
        "--persist-to", STATE_DIR, "--show-interactive-dev-session=false",
        "--var", `ORIGIN:${origin.url}`, "--var", "SHELL_MAX_AGE_MS:150", "--var", "SPIKE_TIMING:on",
        "-c", CONFIG],
      {
        cwd: SPIKE_ROOT,
        env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });

    const base = `http://127.0.0.1:${PORT}`;
    let up = false;
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`wrangler dev exited early with ${child.exitCode}`);
      try {
        const r = await fetch(`${base}/__health`);
        if (r.ok) { up = true; break; }
      } catch { /* not listening yet */ }
      await sleep(300);
    }
    if (!up) throw new Error("wrangler dev did not become ready within 90 s");
    facts.readyMs = Date.now() - (deadline - 90_000);

    const call = async (token, extraHeaders = {}) => {
      const started = performance.now();
      const r = await fetch(`${base}/${SLUG}/${token}`, { headers: extraHeaders, redirect: "manual" });
      const body = await r.text();
      return { status: r.status, body, wallMs: performance.now() - started, headers: r.headers };
    };

    const a = await call(tokenA, { cookie: syntheticCookie });
    const b = await call(tokenB);
    await sleep(260);
    await origin.setMode("500");
    const c = await call(tokenC);

    facts.requests = {
      a: { status: a.status, cache: a.headers.get("x-ih-cache"), stale: a.headers.get("x-ih-stale") },
      b: { status: b.status, cache: b.headers.get("x-ih-cache"), stale: b.headers.get("x-ih-stale") },
      c: { status: c.status, cache: c.headers.get("x-ih-cache"), stale: c.headers.get("x-ih-stale") },
    };
    facts.originHits = (await origin.stats()).shellHits;
    facts.cachedBodiesEqual = a.body === b.body && b.body === c.body;

    if (a.status !== 200 || a.headers.get("x-ih-cache") !== "MISS") throw new Error("request A was not a MISS");
    if (b.status !== 200 || b.headers.get("x-ih-cache") !== "HIT") throw new Error("request B was not a HIT");
    if (c.status !== 200 || c.headers.get("x-ih-stale") !== "1") throw new Error("request C was not served stale");
    if (!facts.cachedBodiesEqual) throw new Error("the three responses are not the same shell");
    if (facts.originHits !== 2) throw new Error(`expected 2 origin hits, saw ${facts.originHits}`);

    await sleep(400); // let the CLI flush
    const tokens = [tokenA, tokenB, tokenC];
    const allLines = output.split(/\r?\n/).filter(Boolean);
    const appLines = allLines.filter((line) => line.includes('"event":"guest_shell"'));
    const otherLines = allLines.filter((line) => !line.includes('"event":"guest_shell"'));
    const tokensInAppLog = tokens.filter((t) => appLines.some((line) => line.includes(t)));
    const tokensInOtherOutput = tokens.filter((t) => otherLines.some((line) => line.includes(t)));
    facts.cli = {
      outputBytes: output.length,
      appLogLines: appLines.length,
      nonAppLines: otherLines.length,
      tokensInAppLog: tokensInAppLog.length,
      tokensInNonAppOutput: tokensInOtherOutput.length,
      cookieValueInAppLog: appLines.some((line) => line.includes("SYNTHETIC_SMOKE_VALUE")),
    };

    if (appLines.length === 0) throw new Error("no application log lines were captured from wrangler dev");
    if (tokensInAppLog.length !== 0) throw new Error("the application log contains a guest token");
    if (facts.cli.cookieValueInAppLog) throw new Error("the application log contains the synthetic cookie value");

    lines.push("P5-02 wrangler dev smoke — local only (no account, no deploy, no login)");
    lines.push(`date: ${new Date().toISOString()}`);
    lines.push(`wrangler: 4.171.1 · workerd runtime via --local · node ${process.version}`);
    lines.push("");
    lines.push(`ready after: ${facts.readyMs} ms`);
    lines.push(`request A (token 1, Cookie sent): status ${facts.requests.a.status}, cache ${facts.requests.a.cache}`);
    lines.push(`request B (token 2):               status ${facts.requests.b.status}, cache ${facts.requests.b.cache}`);
    lines.push(`request C (origin forced 5xx):    status ${facts.requests.c.status}, cache ${facts.requests.c.cache}, stale ${facts.requests.c.stale}`);
    lines.push(`origin shell fetches: ${facts.originHits} (warm + one failed revalidation)`);
    lines.push(`three response bodies identical: ${facts.cachedBodiesEqual}`);
    lines.push("");
    lines.push(`CLI output captured: ${facts.cli.outputBytes} bytes, ${facts.cli.appLogLines} application log line(s), ${facts.cli.nonAppLines} other line(s)`);
    lines.push(`guest tokens found in application log lines: ${facts.cli.tokensInAppLog}`);
    lines.push(`synthetic cookie value found in application log lines: ${facts.cli.cookieValueInAppLog}`);
    lines.push(`guest tokens found in non-application CLI output: ${facts.cli.tokensInNonAppOutput}`);
    if (facts.cli.tokensInNonAppOutput > 0) {
      lines.push("note: the local dev server prints an access line that echoes the request path; that is the");
      lines.push("      CDN-access-log channel (restricted in production, ADR-002 Amendment 1 §4), not the");
      lines.push("      application log. Its content is not reproduced here.");
    }
    lines.push("");
    lines.push("RESULT: PASS");

    const evidenceDir = path.join(SPIKE_ROOT, "evidence");
    await fs.mkdir(evidenceDir, { recursive: true });
    await fs.writeFile(path.join(evidenceDir, "smoke-wrangler-dev.txt"), `${lines.join("\n")}\n`);
    console.log(lines.join("\n"));
  } finally {
    if (child && child.exitCode === null) {
      try {
        execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      } catch { /* already gone */ }
      await sleep(300);
    }
    await origin.close();
  }
}

main().catch((err) => {
  console.error(`wrangler dev smoke failed: ${err.message}`);
  process.exit(1);
});
