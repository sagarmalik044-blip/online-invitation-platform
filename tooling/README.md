# tooling/

Workspace tooling lives here. **P5-03 (2026-12-08)** added the task runner and the two
guards over M0's skeleton; nothing that already existed was recreated.

| Path | What it is | Entry point |
|---|---|---|
| `turbo.json` (repo root) | Turborepo pipeline — `typecheck` (`^typecheck`), `lint`, `test` (`^typecheck`), `build`, `dev`; `globalDependencies` re-hash the shared configs | `pnpm turbo typecheck lint test` |
| `dependency-cruiser.cjs` (repo root) | Boundary preset — no product → `prototype/` import; ADR-001 rules 1–2; no cycles; no unresolvable imports | `pnpm boundary` |
| `config-check/config-check.mjs` | `config:check` guard (P5-03 scaffold, completed by P5-10): every keyed `process.env` read under `apps/*/src` and `packages/*/src` must be declared by `@inv/config`'s zod schema; `ENV_KEYS` must equal the schema shape; the config registry (`packages/contracts/src/config-registry.ts`) must agree with the seed rows in `packages/db/scripts/seed.mjs` (owner, type, default, kill switch, admin screen; kill-switch safe value OFF); every `flags.bool/variant('<key>')` call must name a registered key; no literal user-facing string (JSX text/attributes, notification `message`/`subject`) | `pnpm config:check` |
| `license-check/check.mjs` | Licence gate for the CI security stage (`CI_CD.md` §2): every licence expression in `pnpm licenses list --json` must be on the fail-closed allowlist; a new expression turns the build red until a human adds it with a reason | `pnpm license:check` |
| `contract-diff/check.mjs` | The `/v1` additive-only contract gate (AUD1-01 fix): regenerates the OpenAPI candidate from the zod code into a temp file and diffs it with `oasdiff breaking --fail-on ERR` against the **published** baseline — the committed copy from `main` → `origin/main` → `HEAD`, never the working-tree file the build just rewrote. Only when no committed copy exists anywhere does it fall back to the uncommitted working-tree document, printed with a loud warning. The output names the baseline source (ref @ commit, blob) plus its sha256. `--baseline <file>`, `--candidate <file>`, `--baseline-ref <ref>`, `OASDIFF_BIN` override the defaults | `pnpm contracts:check` |
| `ocr-tools/setup.mjs` | Pinned `tessdata_best` setup for the EXT-1 import-extract tests (AUD3-FIX-A / AUD3-03): downloads the 7 language packs from tesseract-ocr/tessdata_best @ `e12c65a915945e4c28e237a9b52bc4a8f39a0cec` into `tests/spikes/ocr/tools/tessdata_best` (or `--dest <dir>`), verifies every SHA-256 pin from `tooling/DOWNLOADS.md` rows 33–34, writes `configs/tsv`; idempotent, fail-closed on a hash mismatch; `--check` verifies only | `node tooling/ocr-tools/setup.mjs` (CI `unit` job runs it before the tests) |
| `config-check/`, `license-check/`, `contract-diff/`, `ocr-tools/` | Plain directories, not workspace packages: the scripts have no npm dependencies and run with `node` | — |

## How the pieces fit

- **Turborepo.** Each workspace package (`@inv/api`, `@inv/config`, `@inv/contracts`) carries
  `typecheck`, `lint` and `test` scripts; `turbo run` orders them, caches their logs and stops at
  the first failure. Root `typecheck`/`test` call turbo; root `lint` runs turbo and then
  `eslint .` so repository-level files (this README, `eslint.config.mjs`, …) are still linted.
- **dependency-cruiser.** Run from the repository root against `apps packages tooling`. The
  `no-prototype-imports` rule was proven by planting an import of
  `prototype/web/src/main.tsx` inside `apps/api/src` (run failed with exit 1), deleting the probe
  and repeating the run green. `no-app-to-db-or-core` and
  `core-modules-import-through-index-only` are configured for packages that do not exist yet —
  they are **configured, not exercised** (ADR-001 rules 1–2).
- **config:check.** Passed on the skeleton; also proven to fail on a planted read of an
  undeclared key (`process.env.INVITATIONHUB_PROBE_KEY`), then green after removal.
- **ESLint preset note.** `tests/spikes/**` is ignored: P5-01's spike is a throwaway project with
  its own `package.json`/lockfile and a generated Prisma client, and it is not a workspace member.
  Product linting starts at `apps/`, `packages/` and `tooling/`. Node globals are configured for
  `.mjs`/`.cjs` files (without them `no-undef` flags every script).

## Runtime pin (F-016)

`node` resolves to **v24.13.1** (`C:\Program Files\nodejs`, first on PATH) and `pnpm` to
**10.29.2**; the Hermes-bundled `node` v26.12.1 and `pnpm` 12.15.0 are later on PATH. `engines`
(`>=24 <25`, `pnpm >=10.29.2 <11`) and `.nvmrc` (`24`) pin the same major, so CI must select
Node 24 explicitly rather than inherit a newer PATH.

The npm packages added for this scaffold are pinned exactly and recorded (licence read from the
installed package, integrity from the lockfile, Defender scan) in `tooling/DOWNLOADS.md`.
