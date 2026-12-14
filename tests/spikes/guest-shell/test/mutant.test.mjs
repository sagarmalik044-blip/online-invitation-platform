// Mutation test: every P5-02 detector must FAIL against the deliberately wrong Worker
// (token-keyed cache, forwarded Cookie, token in the log). This is what makes the
// green run in worker.test.mjs meaningful rather than vacuous.

import test from "node:test";
import assert from "node:assert/strict";
import { createContext, MUTANT_WORKER } from "./lib/harness.mjs";
import { DETECTORS } from "./lib/scenarios.mjs";

const VARS = {
  staleIfErrorServesTheCachedShell: { SHELL_MAX_AGE_MS: "150" },
};

for (const [name, fn] of Object.entries(DETECTORS)) {
  test(`detector fires against the token-keyed mutant: ${name}`, async (t) => {
    const ctx = await createContext({ workerPath: MUTANT_WORKER, vars: VARS[name] || {} });
    t.after(() => ctx.dispose());
    await assert.rejects(fn(ctx), (err) => {
      assert.ok(err && typeof err.message === "string" && err.message.length > 0);
      t.diagnostic(`expected failure on the mutant: ${err.message}`);
      return true;
    });
  });
}
