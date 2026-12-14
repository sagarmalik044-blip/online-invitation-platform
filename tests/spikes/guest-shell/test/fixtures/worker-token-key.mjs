// Deliberately wrong Worker used as a mutation test: it caches by the guest request
// (token included), forwards every client header (Cookie included) and logs the URL.
// The P5-02 detectors must all fire against this file; test/mutant.test.mjs proves it.

import { isVersion, normalizeLang, parseGuestPath, shellPath, shellUrl } from "../../src/shell.mjs";

function withState(response, path, cacheState) {
  const headers = new Headers(response.headers);
  headers.set("X-IH-Cache", cacheState);
  headers.set("X-IH-Stale", "0");
  headers.set("X-IH-Shell-Key", path);
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const parsed = parseGuestPath(url.pathname);
    if (!parsed.ok) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "Not found" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    const lang = normalizeLang(url.searchParams.get("lang"));
    if (lang === null) return new Response("bad lang", { status: 400 });
    const version = await env.SHELL_VERSIONS.get(parsed.slug);
    if (!isVersion(version)) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "Not found" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    const path = shellPath(parsed.slug, version, lang);
    const canonical = shellUrl(env.ORIGIN, parsed.slug, version, lang);
    // MUTATION 1: the application log carries the full URL, token included.
    console.log(`guest_shell MUTANT fetch ${request.url}`);

    const cache = caches.default;
    // MUTATION 2: the guest request (token included) is the cache key; freshness is ignored.
    const cached = await cache.match(request);
    if (cached) return withState(cached, path, "HIT");

    // MUTATION 3: every client header is forwarded, Cookie and Referer included.
    const headers = new Headers(request.headers);
    headers.delete("host");
    const originRes = await fetch(canonical, { headers });
    const body = await originRes.arrayBuffer();
    const out = new Response(body, {
      status: originRes.status,
      headers: {
        "Content-Type": originRes.headers.get("content-type") || "text/html; charset=utf-8",
        // Same storage policy as the real Worker, so the mutation is only about the KEY,
        // the forwarded headers, the log and the missing stale fallback.
        "Cache-Control": "public, max-age=31536000",
      },
    });
    if (originRes.ok) await cache.put(request, out.clone());
    // MUTATION 4: no stale-if-error fallback at all.
    return withState(out, path, "MISS");
  },
};
