// Negative control for P5-02, run by hand:
//   pnpm negative
// For each detector: the real Worker must PASS the scenario, and the deliberately
// wrong Worker must FAIL it. A detector that passes on the mutant is reported as
// NOT DETECTED and the script exits 1. The output is written to
// evidence/negative-control.txt and contains no token, cookie or guest URL.

import fs from "node:fs/promises";
import path from "node:path";
import { createContext, MUTANT_WORKER, REAL_WORKER, SPIKE_ROOT } from "../test/lib/harness.mjs";
import { DETECTORS } from "../test/lib/scenarios.mjs";

const VARS = {
  staleIfErrorServesTheCachedShell: { SHELL_MAX_AGE_MS: "150" },
};

async function run(workerPath, fn, vars) {
  const ctx = await createContext({ workerPath, vars });
  try {
    await fn(ctx);
    return { ok: true, message: "" };
  } catch (err) {
    return { ok: false, message: err && err.message ? err.message : String(err) };
  } finally {
    await ctx.dispose();
  }
}

async function main() {
  const lines = [
    "P5-02 negative control — the same detectors, run against the real Worker and against",
    "test/fixtures/worker-token-key.mjs (token-keyed cache, forwarded Cookie, token in the log).",
    "",
    `date: ${new Date().toISOString()}`,
    `node: ${process.version}`,
    "",
  ];
  let allAsExpected = true;

  for (const [name, fn] of Object.entries(DETECTORS)) {
    const vars = VARS[name] || {};
    const real = await run(REAL_WORKER, fn, vars);
    const mutant = await run(MUTANT_WORKER, fn, vars);
    let verdict;
    if (real.ok && !mutant.ok) {
      verdict = "DETECTED";
    } else if (!real.ok) {
      verdict = "BROKEN: the real Worker failed its own scenario";
      allAsExpected = false;
    } else {
      verdict = "NOT DETECTED: the scenario passed on the mutant";
      allAsExpected = false;
    }
    lines.push(`[${verdict}] ${name}`);
    lines.push(`  real Worker : ${real.ok ? "PASS" : `FAIL — ${real.message}`}`);
    lines.push(`  mutant      : ${mutant.ok ? "PASS (bad: detector is weak)" : `FAIL (expected) — ${mutant.message}`}`);
    lines.push("");
  }

  lines.push(allAsExpected ? "RESULT: OK — every detector passed on the real Worker and failed on the mutant."
    : "RESULT: NOT OK — see the lines above.");
  const text = lines.join("\n");
  const evidenceDir = path.join(SPIKE_ROOT, "evidence");
  await fs.mkdir(evidenceDir, { recursive: true });
  await fs.writeFile(path.join(evidenceDir, "negative-control.txt"), `${text}\n`);
  console.log(text);
  process.exit(allAsExpected ? 0 : 1);
}

main().catch((err) => {
  console.error("negative control crashed:", err);
  process.exit(1);
});
