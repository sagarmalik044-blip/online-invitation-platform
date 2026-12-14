// Guest-shell spike Worker (ADR-002 Amendment 5 / ADR-002 Amendment 6 §5 / P5-02).
//
//   GET /{event-slug}/{22-char token}
//     -> KV: slug -> current invitation_version
//     -> canonical, guest-agnostic shell /_shell/{slug}/v{n}?lang={locale}
//     -> edge cache, keyed ONLY by the canonical shell coordinates
//     -> origin fetch with an allow-listed header set (no Cookie, no Referer,
//        no Authorization) and a Worker-level stale-if-error fallback.
//
// THROWAWAY SPIKE. Not product code, not imported by apps/ or packages/.
// It never logs the request URL, the token, any cookie or any query string.

import {
  cacheKeyFor,
  cacheKeyUrl,
  isVersion,
  normalizeLang,
  parseGuestPath,
  shellPath,
  shellUrl,
} from "./shell.mjs";

const GUEST_HEADERS = {
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

// The only client headers forwarded upstream. Everything else -- above all Cookie,
// Referer and Authorization -- is dropped here (ADR-002 A6 §5, A1 §4 log hygiene).
const FORWARDED_HEADERS = ["accept", "accept-language"];

const DEFAULT_MAX_AGE_MS = 300_000; // 5 min of freshness per shell copy
const DEFAULT_ORIGIN_TIMEOUT_MS = 2_500;

function wall(started) {
  return Math.round((performance.now() - started) * 1000) / 1000;
}

function json(status, code, message, extraHeaders) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...GUEST_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

// One uniform 404 for every rejected path. No echo of the path or the token.
function notFound() {
  return json(404, "NOT_FOUND", "Not found");
}

function unavailable() {
  return json(503, "SHELL_UNAVAILABLE", "Invitation temporarily unavailable", {
    "Retry-After": "5",
  });
}

function timingHeader(t, env) {
  if (env.SPIKE_TIMING !== "on") return {};
  return {
    "X-IH-Timing": `map=${t.map};kv=${t.kv};cache=${t.cache};origin=${t.origin};total=${t.total}`,
  };
}

function fromCache(cached, { cacheState, stale, path, t, env }) {
  const headers = new Headers(cached.headers);
  headers.delete("x-ih-stored-at");
  headers.delete("x-ih-origin-down");
  headers.set("Cache-Control", "public, max-age=60, stale-if-error=86400");
  for (const [k, v] of Object.entries(GUEST_HEADERS)) headers.set(k, v);
  for (const [k, v] of Object.entries(timingHeader(t, env))) headers.set(k, v);
  headers.set("X-IH-Cache", cacheState);
  headers.set("X-IH-Stale", stale ? "1" : "0");
  headers.set("X-IH-Shell-Key", path);
  headers.set("X-IH-Worker-Ms", String(t.total));
  return new Response(cached.body, { status: 200, headers });
}

function bodyResponse(body, { contentType, version, cacheState, stale, path, t, env }) {
  const headers = new Headers({
    "Content-Type": contentType || "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=60, stale-if-error=86400",
    "X-IH-Cache": cacheState,
    "X-IH-Stale": stale ? "1" : "0",
    "X-IH-Shell-Version": String(version),
    "X-IH-Shell-Key": path,
    "X-IH-Worker-Ms": String(t.total),
    ...GUEST_HEADERS,
    ...timingHeader(t, env),
  });
  return new Response(body, { status: 200, headers });
}

// Store the shell. The Cache API entry itself is long-lived (immutable per published
// version); freshness is owned by the Worker through x-ih-stored-at + SHELL_MAX_AGE_MS.
async function storeShell(cache, key, { body, contentType, version, originDown }) {
  const headers = {
    "Content-Type": contentType || "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-IH-Shell-Version": String(version),
    "X-IH-Stored-At": String(Date.now()),
  };
  if (originDown) headers["X-IH-Origin-Down"] = "1";
  const entry = new Response(body, { status: 200, headers });
  await cache.put(key, entry.clone());
  return entry;
}

function note(env, fields) {
  // Structured, single-line, token-free. `route` is the template, never the URL.
  const line = { event: "guest_shell", route: "/:slug/:token", ...fields };
  console.log(JSON.stringify(line));
}

export default {
  async fetch(request, env, ctx) {
    const started = performance.now();
    const url = new URL(request.url);
    if (url.pathname === "/__health") {
      return new Response("ok", { headers: { "Content-Type": "text/plain" } });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json(405, "METHOD_NOT_ALLOWED", "Method not allowed");
    }

    const parsed = parseGuestPath(url.pathname);
    if (!parsed.ok) {
      note(env, { outcome: "path_rejected", reason: parsed.reason, ms: wall(started) });
      return notFound();
    }
    const lang = normalizeLang(url.searchParams.get("lang"));
    if (lang === null) {
      note(env, { outcome: "lang_rejected", slug: parsed.slug, ms: wall(started) });
      return json(400, "UNSUPPORTED_LANG", "Unsupported language");
    }

    const t = { map: wall(started), kv: 0, cache: 0, origin: 0, total: 0 };
    const tKv = performance.now();
    let version;
    try {
      version = await env.SHELL_VERSIONS.get(parsed.slug);
    } catch (err) {
      note(env, { outcome: "kv_error", slug: parsed.slug, error: err?.name || "Error", ms: wall(started) });
      return unavailable();
    }
    t.kv = wall(tKv);

    if (!isVersion(version)) {
      note(env, {
        outcome: "unknown_slug",
        slug: parsed.slug,
        lang,
        ms: wall(started),
      });
      return notFound();
    }

    const path = shellPath(parsed.slug, version, lang);
    const key = cacheKeyFor(cacheKeyUrl(parsed.slug, version, lang));
    const fetchUrl = shellUrl(env.ORIGIN, parsed.slug, version, lang);
    const cache = caches.default;
    const maxAgeMs = Number(env.SHELL_MAX_AGE_MS || DEFAULT_MAX_AGE_MS);

    const tCache = performance.now();
    let cached = await cache.match(key);
    t.cache = wall(tCache);

    if (cached) {
      const storedAt = Number(cached.headers.get("x-ih-stored-at") || "0");
      const age = storedAt > 0 ? Date.now() - storedAt : Number.POSITIVE_INFINITY;
      const originDown = cached.headers.get("x-ih-origin-down") === "1";
      if (age <= maxAgeMs) {
        t.total = wall(started);
        note(env, {
          outcome: "served",
          source: originDown ? "stale" : "cache",
          slug: parsed.slug,
          version: Number(version),
          lang,
          cache: originDown ? "STALE" : "HIT",
          ms: t.total,
        });
        return fromCache(cached, {
          cacheState: originDown ? "STALE" : "HIT",
          stale: originDown,
          path,
          t,
          env,
        });
      }
      // Stale by age: fall through to one revalidation attempt.
    }

    // ---- Revalidate at the origin with a clean, allow-listed request ----
    const forwarded = new Headers();
    for (const name of FORWARDED_HEADERS) {
      const value = request.headers.get(name);
      if (value !== null) forwarded.set(name, value);
    }
    forwarded.set("Accept", forwarded.get("Accept") || "text/html");

    const timeoutMs = Number(env.ORIGIN_TIMEOUT_MS || DEFAULT_ORIGIN_TIMEOUT_MS);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort("origin_timeout"), timeoutMs);
    let originRes = null;
    let originError = null;
    const tOrigin = performance.now();
    try {
      originRes = await fetch(fetchUrl, {
        method: "GET",
        headers: forwarded,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (err) {
      originError = err;
    } finally {
      clearTimeout(timer);
    }
    t.origin = wall(tOrigin);

    if (originRes && originRes.ok) {
      const body = await originRes.arrayBuffer();
      const stored = await storeShell(cache, key, {
        body,
        contentType: originRes.headers.get("content-type"),
        version,
        originDown: false,
      });
      t.total = wall(started);
      note(env, {
        outcome: "served",
        source: cached ? "revalidated" : "origin",
        slug: parsed.slug,
        version: Number(version),
        lang,
        cache: cached ? "REVALIDATED" : "MISS",
        origin: originRes.status,
        bytes: body.byteLength,
        ms: t.total,
      });
      return bodyResponse(body, {
        contentType: stored.headers.get("content-type"),
        version,
        cacheState: cached ? "REVALIDATED" : "MISS",
        stale: false,
        path,
        t,
        env,
      });
    }

    const originStatus = originRes ? originRes.status : 0;
    const why = originError ? originError.name || "Error" : `http_${originStatus}`;

    // ---- stale-if-error: serve the cached copy, and hold it for one max-age ----
    if (cached && env.STALE_FALLBACK !== "off") {
      const body = await cached.arrayBuffer();
      await storeShell(cache, key, {
        body,
        contentType: cached.headers.get("content-type"),
        version,
        originDown: true,
      });
      t.total = wall(started);
      note(env, {
        outcome: "served",
        source: "stale",
        slug: parsed.slug,
        version: Number(version),
        lang,
        cache: "STALE",
        origin: originStatus,
        error: why,
        ms: t.total,
      });
      return bodyResponse(body, {
        contentType: cached.headers.get("content-type"),
        version,
        cacheState: "STALE",
        stale: true,
        path,
        t,
        env,
      });
    }

    t.total = wall(started);
    note(env, {
      outcome: "unavailable",
      slug: parsed.slug,
      version: Number(version),
      lang,
      cache: cached ? "STALE_DISABLED" : "MISS",
      origin: originStatus,
      error: why,
      ms: t.total,
    });
    return unavailable();
  },
};
