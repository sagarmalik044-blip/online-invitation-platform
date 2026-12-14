# P5-02 report — guest-shell edge-cache spike (ADR-002 Amendment 5), local part

| | |
|---|---|
| Card | `t_733cb906` · ih-devops |
| Written | 2026-12-08 ~17:55 UTC |
| Status | **Local part complete and run.** The real edge part is **NOT RUN**: it needs the owner's Cloudflare account **A3** and the domain answer **OQ-05** (see §8). Nothing was deployed, uploaded or logged in to. |
| Source read | `docs/orchestration/PHASE5-READINESS.md` (row P5-02, §4.2), `docs/decisions/ADR-002*` (Amendment 5 and Amendment 6 §5), `docs/frontend/FRONTEND_ARCHITECTURE.md` §3, `prototype/web/qa/TEST-PLAN.md` (guest-shell rows and measurement style) |
| Verdict | **GO for the local mapping/caching design as a spike.** The token is not a cache key, is not in the Worker's application log, `Cookie`/`Referer`/`Authorization` are stripped, and the cached shell is served when the origin is forced to 5xx or is unreachable. **No edge number is claimed.** |

## 1. What was built (spike only, `tests/spikes/guest-shell/`)

A Worker (ES module, workerd) that receives `GET /{event-slug}/{token}` and:

1. validates a 22-char base62 token and a host slug (reserved words `i`, `e`, `api`, … rejected so the
   `/i/{token}` alias can never be read as a shell slug);
2. reads the current `invitation_version` for the slug from **KV** (`SHELL_VERSIONS`);
3. builds the canonical, guest-agnostic shell `/_shell/{slug}/v{n}?lang={locale}` (locale allow-list =
   the seven launch languages);
4. uses a cache key built **only** from slug + version + locale (`src/shell.mjs` `cacheKeyUrl` /
   `cacheKeyFor`; the guest request object is never a key);
5. on a miss or an aged entry, fetches the origin with an **allow-list** (`accept`, `accept-language`)
   — `Cookie`, `Referer`, `Authorization` and every other client header are dropped;
6. on a 5xx / timeout / unreachable origin serves the cached copy (`stale-if-error`), marks it
   `X-IH-Cache: STALE`, and holds it for one freshness window so a dead origin is not hammered;
7. logs one structured line per request: `{"event":"guest_shell","route":"/:slug/:token",…}` — slug,
   version, locale, cache state and timings. **Never the URL, query string, token or cookie.**

Run under **both** required runtimes: programmatically under Miniflare/workerd for the tests and
measurements, and under **`wrangler dev --local`** for the CLI smoke. `wrangler deploy --dry-run`
proves the bundle builds (10.53 KiB / 3.30 KiB gzip) without an account.

## 2. Proof — every command and its result

| # | Command | Result | Evidence |
|---|---|---|---|
| 1 | `pnpm test` (`node --test test/shell.test.mjs test/worker.test.mjs test/mutant.test.mjs`) | **24 tests, 24 pass, 0 fail**, 11.5 s | `evidence/test-run.txt` |
| 2 | `IH_SPIKE_WORKER=test/fixtures/worker-token-key.mjs node --test test/worker.test.mjs` | **10 of 11 fail — expected**: the same suite against the deliberately wrong Worker | `evidence/test-run-mutant-expected-fail.txt` |
| 3 | `node scripts/negative-control.mjs` (`pnpm negative`) | **6/6 DETECTED** — every detector passes on the real Worker and fails on the mutant; exit 0 | `evidence/negative-control.txt` |
| 4 | `node scripts/measure.mjs` (`pnpm measure`) | writes the local wall numbers in §7, exit 0 | `evidence/measure.json` |
| 5 | `node scripts/smoke-wrangler-dev.mjs` (`pnpm smoke:wrangler`) | `wrangler dev --local` ready in **3,626 ms**; MISS → HIT → STALE(5xx origin); 0 tokens in the application log; exit 0 | `evidence/smoke-wrangler-dev.txt` |
| 6 | `WRANGLER_SEND_METRICS=false wrangler deploy --dry-run --outdir .wrangler/dry-run -c wrangler.jsonc` | **Total Upload 10.53 KiB / gzip 3.30 KiB**; `--dry-run: exiting now`; exit 0 | `evidence/wrangler-dry-run.txt` |

## 3. The four acceptance properties — what the tests actually assert

### 3.1 The token is never a cache key

- **Structural:** `cacheKeyUrl(slug, version, lang)` has no token parameter; `cacheKeyFor()` throws on
  a guest URL or on a URL carrying `token` (`test/shell.test.mjs`, 7 pure tests pass).
- **Behavioural:** 40 distinct tokens for the same slug/version/locale produce **one** origin fetch,
  one body, one `X-IH-Shell-Key`, and `MISS` once followed by 39 `HIT`s.
  From `evidence/test-run.txt`:

  ```
  ✔ the token is never a cache key: 40 tokens, one origin fetch (689.261ms)
  ℹ {"originHits":1,"tokens":40,"firstCacheState":"MISS"}
  ```

  Against the deliberately token-keyed mutant the same scenario measures `originHits: 40` and fails —
  the detector is not vacuous (`evidence/negative-control.txt`).

### 3.2 The token is never logged (application log)

20 distinct tokens + a synthetic cookie value through the Worker, then a **503 error path** (fresh slug,
origin forced to 500) and a **404 path** whose malformed token still contains a token-shaped string; the
captured **runtime stdio** (`handleRuntimeStdio`) must contain the token-free route template and none of
the tokens/values:

```
✔ the Worker's application log never contains a token or a cookie value (816.5329ms)
ℹ {"logBytes":3402,"tokens":21,"tokensFound":0,"errorPathsCovered":true}
```

The mutant that logs `request.url` fails this assertion. **Precision:** the local `wrangler dev`
process also prints an **access line** that echoes the request path (all three test tokens appeared in
that non-application CLI output in the smoke); that is the CDN-access-log channel, which ADR-002
Amendment 1 §4 keeps access-restricted, not the application log. It is recorded as finding
**F-P5-02-a** in §9 and is not reproduced in evidence.

### 3.3 `Cookie` (and `Referer` / `Authorization`) are stripped before the origin fetch

The origin harness records header **presence only** (never values). Three requests with two different
synthetic cookies and one without: **1** origin fetch, 0 cookie headers at the origin, same body.
`Referer` (which would have carried a token) and `Authorization` are also absent; the allow-listed
`Accept-Language` is present.

```
✔ Cookie is stripped before the origin fetch and does not vary the cache (528.5713ms)
ℹ {"originHits":1,"cookieHeadersAtOrigin":0}
✔ Referer and Authorization are stripped; Accept-Language is allow-listed (516.2784ms)
ℹ {"originHits":1,"refererPresent":false,"authorizationPresent":false}
```

### 3.4 `stale-if-error` — a 5xx or unreachable origin still serves the cached shell

With `SHELL_MAX_AGE_MS=150` in the tests: warm the cache, let the entry age, force the origin to 500,
request again → **200** with `X-IH-Cache: STALE`, `X-IH-Stale: 1`, byte-identical cached body; the
origin is hit twice (warm + one failed revalidation). A second guest request during the outage does
**not** hit the dead origin again (one-window circuit breaker). After the origin recovers and the
window passes, the next request is `REVALIDATED` and the stale flag clears. Closing the origin socket
entirely (connection refused) behaves the same.

```
✔ stale-if-error: a 5xx origin after max-age serves the cached shell, then backs off (1121.2848ms)
ℹ {"originHits":3,"staleServed":true,"recovered":true}
✔ stale-if-error: an unreachable origin after max-age serves the cached shell (2765.1544ms)
ℹ {"status":200,"stale":"1"}
```

**Fail cases that make this meaningful:** with `STALE_FALLBACK=off` the same 5xx surfaces as **503**
(`✔ with the fallback off the error surfaces … {"status":503}`), and with **no cached copy** the
Worker returns 503 `SHELL_UNAVAILABLE` — it never invents a shell.

## 4. Fail-case output (pasted, as the card asks)

`evidence/negative-control.txt`, one line per detector (full file in evidence):

```
[DETECTED] tokenIsNotACacheKey
  real Worker : PASS
  mutant      : FAIL (expected) — origin was hit 40 times for 40 tokens: the token entered the cache key
[DETECTED] cookieIsStripped
  mutant      : FAIL (expected) — cookies changed the cache identity (3 !== 1)
[DETECTED] identityHeadersAreStripped
  mutant      : FAIL (expected) — the origin received a Referer header (it would carry the token)
[DETECTED] noCachedCopyMeansNoInventedShell
  mutant      : FAIL (expected) — expected 503, got 500
[DETECTED] staleIfErrorServesTheCachedShell
  mutant      : FAIL (expected) — X-IH-Stale '0' !== '1'
[DETECTED] tokenIsNeverLogged
  mutant      : FAIL (expected) — a guest token appeared in the Worker's log output
RESULT: OK — every detector passed on the real Worker and failed on the mutant.
```

The raw expected-failure run of the same 11 Worker scenarios against the mutant is
`evidence/test-run-mutant-expected-fail.txt`: **11 tests, 1 pass, 10 fail, exit 1**. The one that
still passes is the uniform-404 scenario, which does not depend on any mutated behaviour. This run is
deliberately red: it is the proof that the suite can fail.

## 5. Local numbers (with the commands that produced them)

All numbers are from `node scripts/measure.mjs` on this machine (Windows 11, Node v24.13.1, workerd
via Miniflare 4.20260730.0, local in-memory Cache API and a loopback Node origin). **They are not
Cloudflare edge numbers and must not be read as such.**

| Path | Requests | Origin fetches | Client wall ms (min / mean / p50 / p95 / max) | Worker wall ms (min / mean / p50 / p95 / max) |
|---|---|---|---|---|
| HIT (40 rotating tokens, one shell) | 300 | **1** | 2.66 / 3.69 / 3.44 / 5.12 / 7.97 | 1 / 1.57 / 2 / 3 / 4 |
| MISS (200 distinct published shells) | 200 | 200 | 6.78 / 8.87 / 8.44 / 10.72 / 31.08 | 4 / 6.32 / 6 / 7 / 28 |
| STALE (dead origin, cached shell) | 101 | 2 | 2.71 / 4.09 / 4.05 / 5.31 / 6.95 | 1 / 1.84 / 2 / 3 / 4 |

Worker-internal phase timings for the 300 HIT requests (from the `X-IH-Timing` header, same run):

- mapping (parse + locale + URL/key construction): p95 **0 ms**, max 1 ms;
- KV read: p95 **1 ms**, max 3 ms;
- cache match: p95 **1 ms**, max 2 ms;
- origin: 0 (no origin contact on a HIT).

Other local numbers from the same card:

| Measurement | Value | Command |
|---|---|---|
| Worker bundle | 10.53 KiB / gzip 3.30 KiB | `wrangler deploy --dry-run` (`evidence/wrangler-dry-run.txt`) |
| `wrangler dev --local` ready time | 3,626 ms | `pnpm smoke:wrangler` |
| Pure mapping microbenchmark (host Node, **not** workerd) | 499.9 ns/iteration over 200,000 iterations | `pnpm measure` |
| workerd `performance.now()` resolution observed in the Worker | **1 ms** (every `X-IH-Worker-Ms` value is an integer) | `pnpm measure` (`workerClockIntegerOnly: true`) |
| Test suite | 24/24 pass, 11.5 s | `pnpm test` |

**What these numbers do not mean.** Client wall time includes Miniflare dispatch/IPC and the test
client; Worker wall time is measured inside the isolate but quantised to 1 ms; the MISS path's origin is
a loopback Node server, not the real Next.js origin; the KV read is Miniflare's local store, not
Cloudflare KV at a PoP. No CPU number is claimed (see §8).

## 6. What a real edge run would still have to measure — and which account it needs

A real edge run has to measure, **on the owner's Cloudflare account A3** (both zones, per
`PHASE5-READINESS.md` §4.1), with the domains registered and their nameservers on Cloudflare (**OQ-05**,
the P5-A question `Q-P5-5`): (1) **CPU time per invocation as Cloudflare bills it** — `wrangler tail` /
Workers Logs `cpuTime` for the mapping + KV read + cache lookup + fetch path — against the Workers
Free/Paid limit that ADR-002 Amendment 5 point 4 asks about; (2) real **wall time and cache status** at a
named PoP, including whether Cloudflare's platform cache layer honours `stale-if-error` on the shell URL
or whether the Worker fallback is what actually runs, and what happens when the VM/Tunnel is down;
(3) **KV propagation latency** from the publish write to the PoP serving an existing guest link, plus the
version n → n+1 republish path; (4) **pre-warming on publish** and purge behaviour for
`Cache-Tag: invver:{id}, event:{id}` (`FRONTEND_ARCHITECTURE.md` §3); (5) whether **edge access
logs / Logpush can be redacted** so the token never lands in a provider log — the local `wrangler dev`
access line does echo the path; (6) real origin/edge timings under concurrency, which a loopback origin
cannot represent. None of these can be produced without A3, and this card produces **no estimate** for
any of them.

## 7. Findings handed to other cards

- **F-P5-02-a (access log, for P5-13/P5-14/P5-15).** The Worker's application log is token-free, but the
  local dev server's access line echoes the full request path (token included). Production CDN access
  logs are the same class of data; ADR-002 Amendment 1 §4 already requires them restricted/redacted.
  The observability pipeline must not ingest edge access lines as application logs, and the Cloudflare
  plan's log-redaction/Logpush behaviour must be verified on A3.
- **F-P5-02-b (which stale-if-error implementation).** Local workerd/Miniflare's Cache API does not
  implement HTTP `stale-if-error`; this spike implements the fallback in the Worker and proves it. The
  real edge must decide whether to rely on Cloudflare's cache-layer `stale-if-error` (Cache Rules) or to
  keep the Worker fallback (or both), and measure the chosen one. This is a design choice for P5-14
  against ADR-002 A5, not a change to a check.
- **F-P5-02-c (CPU visibility).** workerd locally exposes no per-invocation CPU metric; the Worker's
  `performance.now()` is 1 ms-quantised. Workers CPU numbers exist only on the real edge
  (`wrangler tail` / Workers Logs). Do not let a local wall number be reported as CPU.
- **F-P5-02-d (KV).** The local KV is Miniflare's local store; propagation and PoP consistency are
  untestable locally. The KV read measured ~1 ms locally, which is not edge KV latency.
- **F-P5-02-e (freshness metadata).** The spike stores `x-ih-stored-at` / `x-ih-origin-down` in the
  cached response to own freshness and the outage backoff. If P5-14 chooses the platform
  `stale-if-error` instead, this metadata (and the 1-year immutable cache entry) can be simplified.
- **F-P5-02-f (reserved slug).** `/i/{token}` must be routed as the alias, never as slug `i`; the spike
  rejects reserved slugs with the uniform 404. The 301 alias and the outdated-slug redirect are **not**
  implemented in this spike.
- **F-P5-02-g (scope).** Pre-warming on publish, the per-guest JSON (`/v1/guest-view/{token}`), the
  Turnstile/RSVP paths and the real origin are out of this spike; the P5-06 API card owns the JSON.
- **F-P5-02-h (token state, not resolved here).** This spike never resolves token existence or state
  (`active`/`revoked`/`superseded`/`expired`): KV maps slugs to versions, so a well-formed token is
  accepted without a lookup. ADR-002 §5's uniform-response/uniform-timing rule for unknown and
  non-active tokens therefore has to be tested on the `/v1/guest-view/{token}` API (P5-06/P5-08), not
  here; this spike only makes sure a malformed token and an unknown slug cannot reach the origin.

## 8. Rules and untouched surfaces

- **No commit, no merge, no push, no deploy, no upload, no Cloudflare account, login or key.** Network use
  was limited to the npm registry (the repo already installs from it), the two upstream licence texts, and
  the local wrangler CLI (the recorded dry-run runs with `WRANGLER_SEND_METRICS=false`).
- `prototype/` untouched: `git status --short prototype/` → **0 lines**.
- Nothing under `apps/`, `packages/` or `packages/db` was written by this card. The root
  `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml` were already modified by the concurrent
  P5-04 card in the shared checkout; this card installed spike-locally with
  `pnpm install --ignore-workspace` and wrote no root file.
- No token, cookie or guest URL in any evidence file or log summary; all test tokens are synthetic and
  the evidence reports counts only.
- Packages pinned exactly (`wrangler` 4.171.1, `miniflare` 4.20260730.0) in the spike's own
  `pnpm-lock.yaml`; licences read, Defender scan clean, hashes recorded in `DOWNLOADS.md`.
- The templates section remains **INCOMPLETE** (L-39) and is not touched by this card.
