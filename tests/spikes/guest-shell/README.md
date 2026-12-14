# Spike: guest-shell edge mapping (ADR-002 Amendment 5 / ADR-002 Amendment 6 §5 / card P5-02)

**Throwaway spike. Not product code.** Nothing here is imported by `apps/`, `packages/` or
`prototype/`, and nothing is deployed. It answers the local half of the P5-02 row; the real edge
numbers need the owner's Cloudflare account **A3** (and the domain question **OQ-05**) and are named
in [`REPORT.md`](./REPORT.md) §6.

What it builds: a Cloudflare Worker (workerd) that maps

```
GET https://invite.invitationhub.store/{event-slug}/{token}
  -> KV: slug -> current invitation_version
  -> canonical, guest-agnostic shell  /_shell/{slug}/v{n}?lang={locale}
  -> Cache API, keyed ONLY by the shell coordinates
  -> origin fetch with an allow-listed header set (Cookie / Referer / Authorization dropped)
  -> Worker-level stale-if-error fallback with a one-window circuit breaker
```

## Quick start

```bash
cd tests/spikes/guest-shell
pnpm install --ignore-workspace     # spike-local lockfile; the root lockfile is untouched
pnpm test                           # 24 tests: pure mapping + the Worker + the mutation test
pnpm negative                       # same detectors vs the real Worker and vs the mutant
pnpm measure                        # writes evidence/measure.json (local wall numbers)
pnpm smoke:wrangler                 # boots `wrangler dev --local`, writes evidence/smoke-wrangler-dev.txt
```

Bundle check without an account:

```bash
WRANGLER_SEND_METRICS=false ./node_modules/.bin/wrangler deploy --dry-run --outdir .wrangler/dry-run -c wrangler.jsonc
```

Nothing in these commands uploads, logs in to Cloudflare or writes outside this directory
(`.wrangler/` and `node_modules/` are spike-local and git-ignored).

## Files

| Path | Role |
|---|---|
| `src/shell.mjs` | pure mapping: path parse, reserved slugs, locale allow-list, shell path/URL, the token-free cache key |
| `src/worker.mjs` | the Worker: KV version lookup, cache-first, allow-listed origin fetch, stale-if-error + backoff, structured token-free logging |
| `wrangler.jsonc` | spike-only config (`wrangler dev --local` / `deploy --dry-run`); placeholder KV id, never uploaded |
| `origin/serve.mjs` | local origin: serves `/_shell/…`, records header-presence booleans, `ok` / `500` / `hang` control modes |
| `test/lib/harness.mjs` | Miniflare context, KV seeding, request helper, percentile helpers |
| `test/lib/scenarios.mjs` | the assertions behind the acceptance text, shared by tests, the mutation test and the negative control |
| `test/shell.test.mjs` | pure-function tests (7) |
| `test/worker.test.mjs` | the 11 Worker scenarios (token/cache key, cookie, referer, KV version, locale, 404, no-invent, stale ×2, fallback-off, logging) |
| `test/mutant.test.mjs` | 6 mutation tests: every detector must fail against the deliberately wrong Worker |
| `test/fixtures/worker-token-key.mjs` | the wrong Worker (token-keyed cache, forwarded Cookie, token logged, no fallback) |
| `scripts/negative-control.mjs` | runs each detector against both Workers; exits 1 if a detector is weak |
| `scripts/measure.mjs` | HIT / MISS / STALE wall-time runs, mapping microbenchmark → `evidence/measure.json` |
| `scripts/smoke-wrangler-dev.mjs` | real CLI smoke under `wrangler dev --local`, captures and classifies CLI output |
| `evidence/` | pasted run outputs and the measurement JSON |
| `DOWNLOADS.md` | licence / version / hash / Defender manifest for the two downloaded packages |

## What is and is not measurable here

- **Measured locally:** Worker-internal wall time (1 ms resolution in workerd), client-observed wall
  time through Miniflare, origin-hit counts, stale/cache state transitions, the bundle size from
  `wrangler deploy --dry-run`, and a host-Node microbenchmark of the pure mapping functions.
- **Not measurable locally, do not estimate:** Cloudflare billing CPU per invocation inside the
  Workers limits, real edge cache behaviour including platform `stale-if-error` at a PoP, KV
  propagation to PoPs, and the real edge access-log redaction. See `REPORT.md` §6.

## Rules this spike follows

- No account, key, payment; no deploy, no upload, no login; nothing committed or merged by this card.
- No token, cookie or guest URL is printed or written to any evidence file; the tests use synthetic
  values and report counts only.
- No check, tolerance or measuring method was changed; this is a new, throwaway measurement.
