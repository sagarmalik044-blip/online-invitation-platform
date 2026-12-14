# Harness downloads and licences (P5-12)

Rule: trusted source, version pinned, licence read, Defender scan, one row here. Nothing in this
file is committed to the product image; the k6 binary lives outside the repository.

## Binaries

| Tool | Version | Source | SHA-256 | Licence | Defender scan | Local path |
|---|---|---|---|---|---|---|
| k6 (Grafana k6, OSS) | v2.4.0 (windows/amd64) | `https://github.com/grafana/k6/releases/download/v2.4.0/k6-v2.4.0-windows-amd64.zip` | `aaa90b3afc336faf90172c7addf45c4f41305f6f188e3d564f79466e80ac68e3` (matches the release's `k6-v2.4.0-checksums.txt`; `sha256sum -c` OK) | AGPL-3.0 (k6 OSS; used as an unmodified local CLI tool) | `MpCmdRun -Scan -ScanType 3` on the zip and on the extracted `k6.exe`, 2026-12-08: **found no threats** | `C:/Users/sagar/ih-tools/k6/v2.4.0/k6.exe` |

`k6.exe version` → `k6.exe v2.4.0 (commit/dd9395906d, go1.26.11, windows/amd64)`.

## npm packages (pinned in `package.json` + `pnpm-lock.yaml`)

| Package | Version | Licence | Where |
|---|---|---|---|
| `@playwright/test` | 1.65.2 | Apache-2.0 | root devDependency (runner; uses installed Chrome) |
| `@axe-core/playwright` (axe-core) | 4.14.1 (4.14.1) | MPL-2.0 | root devDependency |
| `@lhci/cli` | 0.16.1 | Apache-2.0 | root devDependency |
| `pg` | 8.23.1 | MIT | `packages/db` dependency (baseline pool) |
| `@types/pg` | 8.23.1 | MIT | `packages/db` devDependency |
| `vitest` | 5.1.2 | MIT | root devDependency (already pinned by P5-03) |

npm packages come from `registry.npmjs.org` and are integrity-checked by the lockfile
(`pnpm install --frozen-lockfile` clean, 2026-12-08). No browser binaries are downloaded: Playwright
drives the owner's installed Google Chrome (`channel: chrome`). Prisma 7.10.1 (Apache-2.0) is pinned
by the baseline for P5-04 but is not installed by this card.
