import test from "node:test";
import { createContext } from "./lib/harness.mjs";
import {
  cookieIsStripped,
  fallbackOffSurfacesAnError,
  identityHeadersAreStripped,
  localeSplitsTheCacheWithoutTheToken,
  noCachedCopyMeansNoInventedShell,
  originDownStillServesTheCachedShell,
  staleIfErrorServesTheCachedShell,
  tokenIsNeverLogged,
  tokenIsNotACacheKey,
  unknownSlugAndBadTokenAreUniform,
  versionComesFromKv,
} from "./lib/scenarios.mjs";

async function ctxFor(t, vars = {}) {
  const ctx = await createContext({ vars });
  t.after(() => ctx.dispose());
  return ctx;
}

test("the token is never a cache key: 40 tokens, one origin fetch", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await tokenIsNotACacheKey(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("Cookie is stripped before the origin fetch and does not vary the cache", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await cookieIsStripped(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("Referer and Authorization are stripped; Accept-Language is allow-listed", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await identityHeadersAreStripped(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("the mapped version comes from KV, and a republish changes the shell key", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await versionComesFromKv(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("locale splits the cache; the token does not", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await localeSplitsTheCacheWithoutTheToken(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("an unknown slug and a malformed token get one uniform 404 and never reach the origin", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await unknownSlugAndBadTokenAreUniform(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("with no cached copy a 5xx origin yields 503, never an invented shell", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await noCachedCopyMeansNoInventedShell(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("stale-if-error: a 5xx origin after max-age serves the cached shell, then backs off", async (t) => {
  const ctx = await ctxFor(t, { SHELL_MAX_AGE_MS: "150" });
  const facts = await staleIfErrorServesTheCachedShell(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("stale-if-error: an unreachable origin after max-age serves the cached shell", async (t) => {
  const ctx = await ctxFor(t, { SHELL_MAX_AGE_MS: "150" });
  const facts = await originDownStillServesTheCachedShell(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("with the fallback off the error surfaces (negative control for the stale test)", async (t) => {
  const ctx = await ctxFor(t, { SHELL_MAX_AGE_MS: "150", STALE_FALLBACK: "off" });
  const facts = await fallbackOffSurfacesAnError(ctx);
  t.diagnostic(JSON.stringify(facts));
});

test("the Worker's application log never contains a token or a cookie value", async (t) => {
  const ctx = await ctxFor(t);
  const facts = await tokenIsNeverLogged(ctx);
  t.diagnostic(JSON.stringify(facts));
});
