// Local origin harness for the guest-shell spike. Not product code.
//
// Serves the guest-agnostic shell at /_shell/{slug}/v{n}?lang={locale} and records,
// for every shell request, only header PRESENCE booleans (never header values, so a
// synthetic test cookie can never end up in evidence). Control endpoints let a test
// force the origin to answer 5xx or to hang, and read the origin-hit counter.

import { createServer } from "node:http";

const SHELL_RE = /^\/_shell\/([a-z0-9][a-z0-9-]*)\/v([1-9][0-9]{0,8})$/;

function shellBody({ slug, version, lang, hit }) {
  return `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><title>Invitation shell</title></head>
<body>
<div id="ih-shell" data-version="${version}" data-lang="${lang}" data-slug="${slug}">Shell v${version} (${lang})</div>
<!-- origin-hit:${hit} -->
</body>
</html>`;
}

export async function startOrigin({ port = 0 } = {}) {
  const state = {
    mode: "ok", // ok | 500 | hang
    shellHits: 0,
    requests: [],
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://origin.local");

    if (url.pathname === "/__control/stats" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(state));
      return;
    }
    if (url.pathname === "/__control/mode" && req.method === "GET") {
      const value = url.searchParams.get("value") || "ok";
      if (!["ok", "500", "hang", "reset"].includes(value)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "bad mode" }));
        return;
      }
      if (value === "reset") {
        state.mode = "ok";
        state.shellHits = 0;
        state.requests = [];
      } else {
        state.mode = value;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ mode: state.mode }));
      return;
    }

    const match = SHELL_RE.exec(url.pathname);
    if (!match) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("not found");
      return;
    }

    state.shellHits += 1;
    state.requests.push({
      hit: state.shellHits,
      path: url.pathname,
      lang: url.searchParams.get("lang"),
      cookiePresent: req.headers.cookie !== undefined,
      refererPresent: req.headers.referer !== undefined,
      authorizationPresent: req.headers.authorization !== undefined,
      // Presence only: values are never recorded.
      headerNames: Object.keys(req.headers).sort(),
    });

    if (state.mode === "hang") return; // never responds
    if (state.mode === "500") {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("origin down (forced by the spike harness)");
      return;
    }

    const body = shellBody({
      slug: match[1],
      version: match[2],
      lang: url.searchParams.get("lang") || "en",
      hit: state.shellHits,
    });
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Origin-Hit": String(state.shellHits),
    });
    res.end(body);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;

  return {
    url: base,
    port: address.port,
    state,
    async setMode(mode) {
      const r = await fetch(`${base}/__control/mode?value=${encodeURIComponent(mode)}`);
      if (!r.ok) throw new Error(`control failed: ${r.status}`);
    },
    async stats() {
      const r = await fetch(`${base}/__control/stats`);
      return r.json();
    },
    async close() {
      if (!server.listening) return;
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
