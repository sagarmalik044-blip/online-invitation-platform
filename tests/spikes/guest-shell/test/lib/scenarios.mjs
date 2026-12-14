// The assertions behind the P5-02 acceptance text, kept separate from the test
// wrappers so the negative-control run can apply EXACTLY the same checks to a
// deliberately wrong Worker and show that each one fails.

import assert from "node:assert/strict";
import { randomToken, requestGuest, sleep, DEFAULT_SLUG } from "./harness.mjs";

export async function tokenIsNotACacheKey(ctx, { n = 40 } = {}) {
  const tokens = Array.from({ length: n }, () => randomToken());
  const bodies = new Set();
  const shellKeys = new Set();
  const cacheStates = [];
  for (const token of tokens) {
    const r = await requestGuest(ctx, token);
    assert.equal(r.status, 200, `expected 200, got ${r.status}`);
    bodies.add(r.body);
    shellKeys.add(r.header("x-ih-shell-key"));
    cacheStates.push(r.header("x-ih-cache"));
    for (const t of tokens) {
      assert.ok(!r.body.includes(t), "a token appeared in the response body");
    }
    for (const [name, value] of r.headers) {
      for (const t of tokens) {
        assert.ok(!String(value).includes(t), `a token appeared in response header ${name}`);
      }
    }
  }
  const stats = await ctx.origin.stats();
  assert.equal(
    stats.shellHits,
    1,
    `origin was hit ${stats.shellHits} times for ${n} tokens: the token entered the cache key`,
  );
  assert.equal(bodies.size, 1, "distinct tokens received distinct shell bodies");
  assert.equal(shellKeys.size, 1, "distinct tokens produced distinct shell keys");
  assert.ok(
    cacheStates.slice(1).every((s) => s === "HIT"),
    `expected MISS then HITs, got ${cacheStates.slice(0, 5).join(",")}…`,
  );
  return { originHits: stats.shellHits, tokens: n, firstCacheState: cacheStates[0] };
}

export async function cookieIsStripped(ctx) {
  const cookieA = "ih_session=SYNTHETIC_TEST_VALUE_A; ih_vh=SYNTHETIC_TEST_VALUE_B";
  const cookieB = "ih_session=SYNTHETIC_TEST_VALUE_C";
  const r1 = await requestGuest(ctx, randomToken(), { cookie: cookieA });
  const r2 = await requestGuest(ctx, randomToken(), { cookie: cookieB });
  const r3 = await requestGuest(ctx, randomToken());
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(r3.status, 200);
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 1, "cookies changed the cache identity");
  for (const rec of stats.requests) {
    assert.equal(rec.cookiePresent, false, "the origin received a Cookie header");
  }
  assert.equal(new Set([r1.body, r2.body, r3.body]).size, 1, "cookie-carrying requests got a different shell");
  return { originHits: stats.shellHits, cookieHeadersAtOrigin: 0 };
}

export async function identityHeadersAreStripped(ctx) {
  const token = randomToken();
  const referer = `https://invite.invitationhub.test/${DEFAULT_SLUG}/${token}`;
  const r = await requestGuest(ctx, token, {
    referer,
    authorization: "Bearer SYNTHETIC_TEST_VALUE",
    acceptLanguage: "hi-IN",
  });
  assert.equal(r.status, 200);
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 1);
  const rec = stats.requests[0];
  assert.equal(rec.refererPresent, false, "the origin received a Referer header (it would carry the token)");
  assert.equal(rec.authorizationPresent, false, "the origin received an Authorization header");
  assert.equal(rec.lang, "en");
  assert.ok(rec.headerNames.includes("accept-language"), "the allow-listed Accept-Language was not forwarded");
  return { originHits: stats.shellHits, refererPresent: false, authorizationPresent: false };
}

export async function versionComesFromKv(ctx) {
  const warm = await requestGuest(ctx, randomToken());
  assert.equal(warm.header("x-ih-shell-version"), "3");
  assert.ok(warm.body.includes('data-version="3"'));
  await ctx.kv.put(DEFAULT_SLUG, "4");
  const republished = await requestGuest(ctx, randomToken());
  assert.equal(republished.header("x-ih-shell-version"), "4");
  assert.ok(republished.body.includes('data-version="4"'), "the Worker did not map to the new KV version");
  assert.equal(republished.header("x-ih-cache"), "MISS");
  const after = await requestGuest(ctx, randomToken());
  assert.equal(after.header("x-ih-cache"), "HIT");
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 2, "expected one origin hit per published version");
  assert.equal(stats.requests[1].path, `/_shell/${DEFAULT_SLUG}/v4`);
  return { originHits: stats.shellHits, versions: ["3", "4"] };
}

export async function localeSplitsTheCacheWithoutTheToken(ctx) {
  const r1 = await requestGuest(ctx, randomToken(), { lang: "en" });
  const r2 = await requestGuest(ctx, randomToken(), { lang: "hi" });
  const r3 = await requestGuest(ctx, randomToken(), { lang: "en" });
  assert.equal(r1.header("x-ih-cache"), "MISS");
  assert.equal(r2.header("x-ih-cache"), "MISS");
  assert.equal(r3.header("x-ih-cache"), "HIT");
  assert.equal(r2.header("x-ih-shell-key"), `/_shell/${DEFAULT_SLUG}/v3?lang=hi`);
  assert.ok(r2.body.includes('data-lang="hi"'));
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 2, "two locales should produce exactly two shell fetches");
  return { originHits: stats.shellHits, locales: ["en", "hi"] };
}

export async function unknownSlugAndBadTokenAreUniform(ctx) {
  const token = randomToken();
  const unknown = await requestGuest(ctx, token, { slug: "no-such-event" });
  const badToken = await requestGuest(ctx, "short-token");
  const badSlug = await requestGuest(ctx, token, { slug: "Bad_Slug" });
  assert.equal(unknown.status, 404);
  assert.equal(badToken.status, 404);
  assert.equal(badSlug.status, 404);
  assert.equal(unknown.body, badToken.body, "404 bodies differ and could be used to enumerate");
  assert.equal(unknown.body, badSlug.body);
  assert.ok(!unknown.body.includes(token));
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 0, "a rejected path reached the origin");
  return { originHits: stats.shellHits, status: 404 };
}

export async function noCachedCopyMeansNoInventedShell(ctx) {
  await ctx.origin.setMode("500");
  const r = await requestGuest(ctx, randomToken());
  assert.equal(r.status, 503, `expected 503, got ${r.status}`);
  assert.equal(r.header("x-ih-stale"), null);
  const parsed = JSON.parse(r.body);
  assert.equal(parsed.error.code, "SHELL_UNAVAILABLE");
  const stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 1);
  return { originHits: stats.shellHits, status: r.status };
}

export async function staleIfErrorServesTheCachedShell(ctx) {
  const maxAge = Number(ctx.vars.SHELL_MAX_AGE_MS);
  const token = randomToken();
  const warm = await requestGuest(ctx, token);
  assert.equal(warm.status, 200);
  assert.equal(warm.header("x-ih-cache"), "MISS");

  await sleep(maxAge + 80);
  await ctx.origin.setMode("500");
  const stale = await requestGuest(ctx, token);
  assert.equal(stale.status, 200, `expected the cached shell, got ${stale.status}`);
  assert.equal(stale.header("x-ih-stale"), "1");
  assert.equal(stale.header("x-ih-cache"), "STALE");
  assert.equal(stale.body, warm.body, "the stale response body is not the cached shell");

  let stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 2, "expected warm + one failed revalidation");

  // Circuit breaker: while the origin is down, another guest must not hit it again.
  const second = await requestGuest(ctx, randomToken());
  assert.equal(second.header("x-ih-stale"), "1");
  stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 2, "the Worker kept hammering a dead origin");

  // Recovery: after the backoff window the next request revalidates and clears the flag.
  await sleep(maxAge + 80);
  await ctx.origin.setMode("ok");
  const recovered = await requestGuest(ctx, randomToken());
  assert.equal(recovered.header("x-ih-cache"), "REVALIDATED");
  assert.equal(recovered.header("x-ih-stale"), "0");
  stats = await ctx.origin.stats();
  assert.equal(stats.shellHits, 3);
  return { originHits: stats.shellHits, staleServed: true, recovered: true };
}

export async function originDownStillServesTheCachedShell(ctx) {
  const maxAge = Number(ctx.vars.SHELL_MAX_AGE_MS);
  const warm = await requestGuest(ctx, randomToken());
  assert.equal(warm.status, 200);
  await sleep(maxAge + 80);
  await ctx.origin.close();
  const stale = await requestGuest(ctx, randomToken());
  assert.equal(stale.status, 200);
  assert.equal(stale.header("x-ih-stale"), "1");
  assert.equal(stale.body, warm.body);
  return { status: stale.status, stale: stale.header("x-ih-stale") };
}

export async function fallbackOffSurfacesAnError(ctx) {
  const maxAge = Number(ctx.vars.SHELL_MAX_AGE_MS);
  const warm = await requestGuest(ctx, randomToken());
  assert.equal(warm.status, 200);
  await sleep(maxAge + 80);
  await ctx.origin.setMode("500");
  const r = await requestGuest(ctx, randomToken());
  assert.equal(r.status, 503, "with the fallback off a 5xx origin must surface as unavailable");
  return { status: r.status };
}

export async function tokenIsNeverLogged(ctx, { n = 20 } = {}) {
  const tokens = Array.from({ length: n }, () => randomToken());
  for (const token of tokens) {
    const r = await requestGuest(ctx, token, { cookie: "ih_session=SYNTHETIC_TEST_VALUE_A" });
    assert.equal(r.status, 200);
  }
  // Error paths too: a 5xx with no cache, and a malformed token carrying a token-shaped string.
  // A separate slug is used so the successful requests above cannot have warmed its cache.
  await ctx.kv.put("error-path-event", "1");
  const failingToken = randomToken();
  tokens.push(failingToken);
  await ctx.origin.setMode("500");
  const failed = await requestGuest(ctx, failingToken, {
    slug: "error-path-event",
    cookie: "ih_session=SYNTHETIC_TEST_VALUE_B",
  });
  assert.equal(failed.status, 503);
  const malformed = await requestGuest(ctx, `${failingToken}!`, {
    slug: "error-path-event",
    cookie: "ih_session=SYNTHETIC_TEST_VALUE_C",
  });
  assert.equal(malformed.status, 404);
  await sleep(120); // let runtime stdio flush
  const text = ctx.logs.join("");
  assert.ok(text.length > 0, "no runtime log output was captured, so this test would be vacuous");
  for (const token of tokens) {
    assert.ok(!text.includes(token), "a guest token appeared in the Worker's log output");
  }
  assert.ok(!text.includes(`/${DEFAULT_SLUG}/`), "a full guest URL path appeared in the log output");
  assert.ok(!text.includes("/error-path-event/"), "a full guest URL path appeared in the log output");
  assert.ok(!text.includes("SYNTHETIC_TEST_VALUE"), "a cookie value appeared in the log output");
  assert.ok(text.includes('"route":"/:slug/:token"'), "the token-free route template was not logged");
  return { logBytes: text.length, tokens: tokens.length, tokensFound: 0, errorPathsCovered: true };
}

export const DETECTORS = {
  tokenIsNotACacheKey,
  cookieIsStripped,
  identityHeadersAreStripped,
  noCachedCopyMeansNoInventedShell,
  staleIfErrorServesTheCachedShell,
  tokenIsNeverLogged,
};
