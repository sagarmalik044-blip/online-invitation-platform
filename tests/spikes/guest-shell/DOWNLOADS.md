# Downloads manifest — guest-shell edge-cache spike (P5-02)

One row per downloaded artifact, under the project rule used for the prototype's assets
(owner decision L-32/L-40): **licence read before use, version pinned, Windows Defender scan, hash recorded**.
This file is the spike's manifest; it does not touch `tooling/DOWNLOADS.md` (P5-03's file) or
`prototype/web/ASSET-MANIFEST.md` (the prototype's shipped art).

Nothing here is deployed. No Cloudflare account, login or key was used or created.

| # | Artifact | Version | Source | Licence (read at source) | Size | SHA-256 | Scan | Purpose |
|---|---|---|---|---|---|---|---|---|
| 1 | `wrangler-4.171.1.tgz` | 4.171.1 | `https://registry.npmjs.org/wrangler/-/wrangler-4.171.1.tgz` (via `npm pack wrangler@4.171.1`) | **MIT OR Apache-2.0** — declared in the package's `package.json` (`"license": "MIT OR Apache-2.0"`); the npm tarball ships **no** LICENSE file (verified with a tar listing filtered for "licen" → empty). Upstream `cloudflare/workers-sdk` `LICENSE-MIT` (Copyright (c) 2020 Cloudflare, Inc.) and `LICENSE-APACHE` (Apache License 2.0, January 2004) read on 2026-12-08; both permissive, no fee, notice retained. | 1,994,298 B | `b62d72e9ca97f97983c973f15922bde8c4a7ddc0c9f4d60fa08be4e9a9c7acce` | `MpCmdRun.exe -Scan -ScanType 3 -File <tgz>` → “found no threats”, exit 0 | `wrangler dev --local` smoke and `wrangler deploy --dry-run` bundle check |
| 2 | `miniflare-4.20260730.0.tgz` | 4.20260730.0 | `https://registry.npmjs.org/miniflare/-/miniflare-4.20260730.0.tgz` (via `npm pack miniflare@4.20260730.0`) | **MIT** — declared in the package's `package.json` (`"license": "MIT"`); no LICENSE file inside the npm tarball (same check). Miniflare is part of the same Cloudflare `workers-sdk` repository as above. | 5,079,193 B | `628eac8ebdbc0c889457676e7ebbbb4a3e46f51c20c19c3325ff6cf3cad4fa43` | `MpCmdRun.exe -Scan -ScanType 3 -File <tgz>` → “found no threats”, exit 0 | Programmatic workerd harness for the tests and the measurement run |

## Installed tree

- Installed with `pnpm install --ignore-workspace` inside this directory only. The root
  `package.json`, root `pnpm-lock.yaml` and `pnpm-workspace.yaml` were **not** written by this card
  (they were already modified by the concurrent P5-04 card in the shared checkout).
- Spike lockfile: `pnpm-lock.yaml`, 1,630 lines, SHA-256
  `85d5de3ffa8691ea27f2ffaa6129c8a8335003b4ba01df4be862eb4364dd0ca9`; `package.json` SHA-256
  `44e8b623425ddd0399310da320c9f8867c34102613fd3966f30bc98f48a64765`.
- `pnpm` 10.29.2 ran the build scripts for `esbuild@0.28.2` and `workerd` (`onlyBuiltDependencies` in
  `package.json`).
- Transitive runtime packages, pinned by the spike lockfile but **not** downloaded/scanned as separate
  artifacts: `workerd@1.20260730.1` (miniflare's runtime) and `workerd@1.20261203.1` (wrangler's runtime),
  `esbuild@0.28.2`, `undici@7.30.2`, `unenv@2.0.0-rc.24`. They come from the npm registry like every
  other dependency in this repo.
- `pnpm audit` was **not** run for this spike: this manifest is a licence/origin/hash record, not a
  vulnerability sign-off.
