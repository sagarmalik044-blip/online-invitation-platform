# Downloads manifest — P5-03 monorepo toolchain

One row per package downloaded for the scaffold, under the project rule used for the
prototype's assets (`prototype/web/ASSET-MANIFEST.md`, owner decision L-32/L-40): **licence
read before use, version pinned, Windows Defender scan, integrity recorded**. Versions are
pinned exactly in the root `package.json` and locked in `pnpm-lock.yaml`; the integrity
column is the registry value the lockfile records and pnpm verifies on install.

All four are build-time tools of the product workspace; nothing here ships in a deployable.

| # | Package | Version | Source | Licence (read from the installed package) | Integrity (pnpm-lock sha512) | Scan | Purpose |
|---|---|---|---|---|---|---|---|
| 1 | `turbo` | 2.11.14 | `https://registry.npmjs.org/turbo` | **MIT** — `turbo/LICENSE`, "Copyright (c) 2026 Vercel, Inc", full MIT permission text | `sha512-Gbr1JioMrSQDTDOsDiyTslb5SHtmsoG51U9N10umeX/in6wvQL0Ph978WyMR1e4nc6L9j/xPFLdq/wMJRuEHbw==` | Windows Defender `MpCmdRun -Scan -ScanType 3 -File …\.pnpm\turbo@2.11.14` → "found no threats", exit 0 | Task runner (ADR-001 names Turborepo) |
| 2 | `@turbo/windows-64` | 2.11.14 | `https://registry.npmjs.org/@turbo/windows-64` | **MIT** — `LICENSE`, "Copyright (c) 2026 Vercel, Inc", full MIT permission text | `sha512-Yg1b0RZLzcahJiaJKkYdPkFzZjrNBoffe+3moSXsXlHQQD5SW7hrn6xLhwtRdUCjK3wmQbaM9Dt/vKoNun2O5Q==` | same command, `…\.pnpm\@turbo+windows-64@2.11.14` → "found no threats", exit 0 | turbo 2.11.14's pinned win32-x64 binary (optional dependency of #1) |
| 3 | `dependency-cruiser` | 18.9.0 | `https://registry.npmjs.org/dependency-cruiser` | **MIT** — `LICENSE`, "The MIT License (MIT) / Copyright (c) 2016-2026 Sander Verweij" | `sha512-b6fjm/8OI0HYRW3Mo/y6GlUMPk//3LPBxd0CsEaPNDJXospJDYG8rpyoz/Izk5xTkfYWEMYl8cTQWupgpmkBOg==` | same command, `…\.pnpm\dependency-cruiser@18.9.0` → "found no threats", exit 0 | Boundary check (`pnpm boundary`); version is the PHASE5-READINESS §2 pin |
| 4 | `globals` | 17.15.0 | `https://registry.npmjs.org/globals` | **MIT** — `license`, "MIT License / Copyright (c) Sindre Sorhus" | `sha512-OyBOdPnzu9B2lFpums9/4wcyNHx4haAxY2X5PgO9LqCvXJgKYMMr/1y4TU7om/vTy4eYqRsVes1ZTJEJYKap8Q==` | same command, `…\.pnpm\globals@17.15.0` → "found no threats", exit 0 | ESLint Node globals for `.mjs`/`.cjs` scripts |

## Notes

- Installed with `pnpm add -DwE` (exact versions) on 2026-12-08; `pnpm install --frozen-lockfile`
  was then run twice, "Lockfile is up to date / Already up to date", and `pnpm-lock.yaml` kept
  the same SHA-256 (`0351d79e…c0e8c9`) both times — no drift.
- The integrity hashes above are the values *inside* `pnpm-lock.yaml`; pnpm checks them against
  the registry on every install. They are not claimed as an independent publisher-signature
  check, and `pnpm audit` was **not** run — do not read this file as a vulnerability sign-off.
- Defender scans (`C:\Program Files\Windows Defender\MpCmdRun.exe`, `-ScanType 3`, one directory
  per package) each printed "Scan finished" and "found no threats", exit 0. The paths are
  `.pnpm/<pkg>@<version>` directories under `node_modules`, i.e. the code actually executed by
  the scripts.
- `turbo` also installs `@turbo/windows-arm64` in the lockfile as an optional dependency; it was
  not downloaded on this x64 machine and is not used.

## CI security tools (P5-13a, 2026-12-08)

One row per tool installed to run the `ci.yml` gates on this machine. All are build-time CLI
tools installed **outside** the repository under `C:/Users/sagar/ih-tools/`; none ships in an
image, none is imported by product code and none was added to the workspace lockfile. Versions
are the pins `docs/orchestration/PHASE5-READINESS.md` §2 names (gitleaks 8.30.1, Semgrep 1.188.0,
OSV-Scanner 2.7.1); actionlint validates the workflow file.

| # | Tool | Version | Source | Integrity (SHA-256) | Licence (read from the download) | Defender scan | Local path |
|---|---|---|---|---|---|---|---|
| 5 | gitleaks | 8.30.1 | `https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_windows_x64.zip` (+ `gitleaks_8.30.1_checksums.txt` from the same release) | zip `d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`, `sha256sum -c` **OK** against the release checksums; extracted `gitleaks.exe` `17157e2ee8b76fc8b1d8bee607a250e34b8a8023c8bc81822d4b5ee4d78fcb7c` | **MIT** — `LICENSE`, "Copyright (c) 2019 Zachary Rice", full MIT permission text (21 lines) | `MpCmdRun -Scan -ScanType 3` on the extracted directory: "found no threats", exit 0 | `C:/Users/sagar/ih-tools/ci-tools/downloads/gitleaks-8.30.1/gitleaks.exe` |
| 6 | Semgrep (OSS CLI) | 1.188.0 | `https://pypi.org/project/semgrep/1.188.0/` — wheel `semgrep-…-none-win_amd64.whl`, installed into a dedicated `py -3.12` venv | wheel `0dbff156fc6212c4d9975927c03b986fb61c1d04b1df15058977fb0e8ee9a6d9`, equal to the PyPI JSON digest; pip verifies every dependency wheel from PyPI | **LGPL-2.1-or-later** (PyPI `license_expression`; the installed `semgrep-1.188.0.dist-info/licenses/` carries the GNU LGPL v2.1 text) | `MpCmdRun -Scan -ScanType 3` on `venv/Scripts` and `venv/Lib/site-packages/semgrep`: "found no threats", exit 0 | `C:/Users/sagar/ih-tools/semgrep/v1.188.0/venv/Scripts/semgrep.exe` |
| 7 | OSV-Scanner | 2.7.1 | `https://github.com/google/osv-scanner/releases/download/v2.7.1/osv-scanner_windows_amd64.exe` (+ `osv-scanner_SHA256SUMS`) | `7121dcf420aefbbf89a7f0050c4d3094e079ff93afd334dfc96f16b02ec85800` — matches both the release `SHA256SUMS` and the GitHub API asset digest | **Apache-2.0** — `LICENSE` fetched from the `v2.7.1` tag, 202 lines, Apache License 2.0 text | `MpCmdRun -Scan -ScanType 3` on the exe: "found no threats", exit 0 | `C:/Users/sagar/ih-tools/ci-tools/downloads/osv-scanner_windows_amd64.exe` |
| 8 | actionlint | 1.7.12 | `https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_windows_amd64.zip` (+ `actionlint_1.7.12_checksums.txt`) | zip `6e7241b51e6817ea6a047693d8e6fed13b31819c9a0dd6c5a726e1592d22f6e9`, `sha256sum -c` **OK**; extracted `actionlint.exe` `54ca21be3de4c7cfa26914aa8b61bd76bf573ef3caac5f80d110558cdf241718` | **MIT** — `LICENSE.txt`, "Copyright (c) 2021 rhysd", full MIT permission text | `MpCmdRun -Scan -ScanType 3` on the extracted directory: "found no threats", exit 0 | `C:/Users/sagar/ih-tools/ci-tools/downloads/actionlint-1.7.12/actionlint.exe` |

Notes:

- `ci.yml` downloads the **linux** builds of gitleaks and OSV-Scanner with the release's own
  SHA-256 (gitleaks linux_x64 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`,
  OSV linux_amd64 `fb7dab19a8bd9bbe5c3189f09d4b7ee1820c9553a23bac202648a56efd2f6ee8`) and installs
  `semgrep==1.188.0` from PyPI — the same versions proven here.
- Semgrep's own dependency wheels are not enumerated row-by-row; pip installed them from PyPI
  into an isolated venv and records them in `semgrep-1.188.0.dist-info/RECORD` with hashes.
- The tools were exercised on 2026-12-08 with the outputs pasted in the P5-13a card: gitleaks
  clean + exit 1 on a planted fake PAT, Semgrep clean + exit 1 on a planted `eval()`, OSV exit 1
  with 2 real findings, actionlint exit 0 on `ci.yml` + exit 1 on a planted undefined context.

## P5-05 kernel test dependencies (2026-12-09)

`fast-check` is the property-testing pin `PHASE5-READINESS.md` §2 names (4.11.0) and the card
P5-05 acceptance requires it for `money.allocate` over 10 000 random cases. It is a
**devDependency of `packages/core`** only; nothing here ships in a deployable.

| # | Package | Version | Source | Licence (read from the installed package) | Integrity (pnpm-lock sha512) | Scan | Purpose |
|---|---|---|---|---|---|---|---|
| 9 | `fast-check` | 4.11.0 | `https://registry.npmjs.org/fast-check` | **MIT** — `LICENSE`, "Copyright (c) 2017 Nicolas DUBIEN", full MIT permission text; `package.json` `"license": "MIT"` | `sha512-V4Uc238rhQOdQlc+Gz7JG6SGBtrWnWL8d/6RyiBeCMcNKMhF6DZ0KkAVHJSyNV5r4lA0PmIpZ6iRpTVoz4qjoA==` | Windows Defender `MpCmdRun -Scan -ScanType 3 -File …\\.pnpm\\fast-check@4.11.0` → "found no threats", exit 0 | Property tests (P5-05 `money.allocate`) |
| 10 | `pure-rand` | 8.4.2 | `https://registry.npmjs.org/pure-rand` | **MIT** — `LICENSE`, "Copyright (c) 2018 Nicolas DUBIEN", full MIT permission text; `package.json` `"license": "MIT"` | `sha512-vvuOGgcuPJAirlHvuQw1TrOiw7ptaIXXmIbNuiNOY6lNGJJH49PQ1Kj4nd783nPdQhQdicgOjVI2yI/9BD6/Ng==` | same command, `…\\.pnpm\\pure-rand@8.4.2` → "found no threats", exit 0 | fast-check's random generator (pinned by fast-check 4.11.0) |

Notes:

- Installed with `pnpm install` from the workspace root on 2026-12-09; the lockfile pins both
  exactly and pnpm verifies the integrity hashes on every install.
- `fast-check@3.23.2` / `pure-rand@6.1.0` also appear in the lockfile as a transitive pin of an
  existing tool; they were **not** added by this card and `@inv/core` does not use them.
- The integrity hashes are the lockfile values, not an independent publisher signature. This is
  not a vulnerability sign-off (`pnpm audit` / OSV remain the P5-13a gates).


## P5-06 API skeleton: contract stack, queue client and the local Valkey (2026-12-09)

The six packages below are imported by the product (`@inv/api`, `@inv/contracts`) or by the
contract gate. Versions are exact pins in the workspace `package.json` files and the integrity
column is the `pnpm-lock.yaml` sha512 the installer verifies. Each was scanned with
`"C:\Program Files\Windows Defender\MpCmdRun.exe" -Scan -ScanType 3 -File <dir>` on
`node_modules/pnpm/<pkg>@<version>…` and printed **"found no threats."**, exit 0. Defender scans
the executed code, not the tarball — the same method as rows 1–4.

| # | Package | Version | Source | Licence (read from the installed package) | Integrity (pnpm-lock sha512) | Purpose |
|---|---|---|---|---|---|---|
| 11 | `@hono/zod-openapi` | 1.6.4 | `https://registry.npmjs.org/@hono/zod-openapi` | **MIT** — `LICENSE`, "MIT License"; `package.json` `"license": "MIT"` | `sha512-lovYu5WjAAKLZA+wuTfEqQUpdLJK5TSlBQoQmNscoUd+Z0W1jf9cBBtS839oA/KXhLrUKQ/DN+70U5t20slzmw==` | Route definitions + OpenAPI 3.1 generation (ADR-001; PHASE5-READINESS §2 pins 1.6.4) |
| 12 | `@asteasolutions/zod-to-openapi` | 9.1.0 | `https://registry.npmjs.org/@asteasolutions/zod-to-openapi` | **MIT** — `LICENSE`, "MIT License" | `sha512-pLMeRgRYS7/vZIgAAkOe2P6+XGTifR1MT9pqDoxZ11EmcJJ+DPmdPqLN8ZZF4U8R9KHCCQCS9c2wtuE8wSrfkw==` | `.openapi('Name')` naming so schemas become `$ref` components (dependency of #11, used directly by `@inv/contracts`) |
| 13 | `openapi-typescript` | 7.13.0 | `https://registry.npmjs.org/openapi-typescript` | **MIT** — `LICENSE`, "MIT License" | `sha512-EFP392gcqXS7ntPvbhBzbF8TyBA+baIYEm791Hy5YkjDYKTnk/Tn5OQeKm5BIZvJihpp8Zzr4hzx0Irde1LNGQ==` | Generates the typed client's types from `docs/api/openapi.v1.json` (root devDependency; `pnpm contracts:build`) |
| 14 | `openapi-fetch` | 0.17.0 | `https://registry.npmjs.org/openapi-fetch` | **MIT** — `LICENSE`, "MIT License" | `sha512-PsbZR1wAPcG91eEthKhN+Zn92FMHxv+/faECIwjXdxfTODGSGegYv0sc1Olz+HYPvKOuoXfp+0pA2XVt2cI0Ig==` | Runtime half of the typed client (`@inv/contracts`, `createApiClient`) |
| 15 | `bullmq` | 6.7.13 | `https://registry.npmjs.org/bullmq` | **MIT** — `LICENSE`, "MIT License" | `sha512-j+aacyKNmR0LJReD/IKgsWWTeM74oI40rj/fwhloKPWqaXwp/yO4DePlMiV7UuewqCf8rLO70ymdbaGpoh14fw==` | Queue subsystem behind `/health/ready` (Bible §11; the worker uses the same library in P5-07) |
| 16 | `ioredis` | 6.1.1 | `https://registry.npmjs.org/ioredis` | **MIT** — `LICENSE`, "The MIT License (MIT)" | `sha512-aLLXoW/hhTysX3B2DFhVRZSaJ2J58xWDh7Z96Eyvph8sYQI7TBTzQ2emR7dqdHO+2+JpfVJut5zaXHYFJQRhVQ==` | Valkey client (cache probe + BullMQ connection) |
| 17 | `zod` | 4.6.7 | `https://registry.npmjs.org/zod` | **MIT** — `LICENSE`, "MIT License" | `sha512-g8W2D2kU6a8untc053fX1uVBKzM7yqAxW/3zwk83+6RyF2+SKOuV+c0wBDhUwzV1PaGapmZH+rmcUzPf+3CGwg==` | Already the contract schema library (P5-03/P5-05); now also a direct dependency of `@inv/api`. PHASE5-READINESS §2 pin |

### The contract gate binary: `oasdiff` (not in the workspace)

`PHASE5-READINESS.md` §2 pins `openapi-diff 0.24.1` for the contract stage. That tool **cannot
read OpenAPI 3.1** — measured: `openapi-diff base.json additive.json` →
`Validation errors in "base.json": Unsupported OpenAPI version: 3.1.0. Swagger Parser only
supports versions 3.0.0, 3.0.1, 3.0.2, 3.0.3`, exit 1. ADR-001 fixes the *output* at 3.1, so the
gate uses **oasdiff 1.42.0** instead: it reads 3.1 and names each breaking rule. The substitution
and both runs are on card P5-06; nothing in the repo is diffed with the incompatible tool.

| # | Tool | Version | Source | Integrity (SHA-256) | Licence (read from the download) | Defender scan | Local path |
|---|---|---|---|---|---|---|---|
| 18 | oasdiff | 1.42.0 | `https://github.com/oasdiff/oasdiff/releases/download/v1.42.0/oasdiff_1.42.0_windows_amd64.tar.gz` (+ `checksums.txt` from the same release) | `c21ac4963a53db2429740608df996ee97a29db91664b5b5fedccbe06ba8560ac` — equals the release's `checksums.txt` entry **and** the file's own `sha256sum`; the CI **linux** asset `oasdiff_1.42.0_linux_amd64.tar.gz` has `38e86350eac8a1cb6e0dfe2e87b0fee04ebb44f552e2db693ce7284cbaed9462` from the same `checksums.txt` and is pinned in `ci.yml` | **Apache-2.0** — `LICENSE` from the `v1.42.0` tag and inside the archive, 201 lines, Apache License 2.0 text | `MpCmdRun -Scan -ScanType 3` on the downloaded `.tar.gz` → "found no threats.", exit 0 | `C:/Users/sagar/ih-tools/oasdiff/1.42.0/oasdiff.exe` (`OASDIFF_BIN` or PATH for `pnpm contracts:check`) |

### Local Valkey for the readiness proof (not in the workspace, not in an image)

`ENVIRONMENTS.md` §3 allows "Memurai or Valkey in WSL2" locally. The WSL2 Ubuntu 26.04 archive
carries **valkey-server 9.0.6**; no 8.x package exists there. This is a **local-version
deviation to record**, not a stack change: the decision (Valkey 8, PHASE5-READINESS §1 row 7)
binds the Compose images, and BullMQ's protocol use is version-agnostic.

| # | Package | Version | Source | Licence (read from the installed package) | Integrity | Scan | Purpose |
|---|---|---|---|---|---|---|---|
| 19 | `valkey-server` | 9.0.6-0ubuntu0.1 (amd64) | Ubuntu 26.04 `resolute`/`resolute-updates`/`resolute-security` main via `apt-get install`; no account | **BSD-3-clause** — `/usr/share/doc/valkey-server/copyright`: "License: BSD-3-clause", "Copyright: 2006-2020 Salvatore Sanfilippo, 2024 Valkey contributors" | `sha256(/usr/bin/valkey-server) = 2a437ef6c01a687ce5879c83e395c12cc9ca843c8e440ebb73516ec9f509013d`; the `.deb` hash is not re-recorded here — apt verified the archive signature | Windows Defender cannot scan a WSL filesystem path; **no scan is claimed**. The server ran only inside WSL2 on `0.0.0.0:6379`, reached from Windows through WSL's `localhost` forwarder | `/health/ready` red/green proof (P5-06) |

Notes:

- `pnpm-lock.yaml` pins every npm package exactly; `pnpm install --frozen-lockfile` verifies all
  integrity hashes on each install.
- The integrity values are lockfile values, not an independent publisher-signature check. This is
  **not** a vulnerability sign-off: `pnpm audit` / OSV remain the P5-13a gates (2 pre-existing
  findings, unchanged by this card — see the card comment).
- `bullmq@6.7.13` also pulls `msgpackr-extract`, whose native build script pnpm skipped
  (`ignored build scripts` warning). BullMQ works without it (it falls back to the pure-JS
  `msgpackr`); no build script was approved.

## P5-07 proof tools (not in the workspace, 2026-12-09)

One row per tool installed under `C:/Users/sagar/ih-tools/` to prove the worker skeleton.
None is imported by product code, none ships in an image, none is in `pnpm-lock.yaml`.

| # | Tool | Version | Source | Integrity (SHA-256) | Licence (read from the download) | Defender scan | Local path / purpose |
|---|---|---|---|---|---|---|---|
| 20 | Prometheus (+ `promtool`) | 3.16.0 | `https://github.com/prometheus/prometheus/releases/download/v3.16.0/prometheus-3.16.0.windows-amd64.zip` | `89c03c2f24400fb58668440b6d7226f68564acda27d657e77acfbda42be32cb3` — equals the GitHub release asset digest | **Apache-2.0** — `LICENSE`, "Apache License / Version 2.0, January 2004", 201 lines | `MpCmdRun -Scan -ScanType 3` on the `.zip` → "found no threats.", exit 0 | `C:/Users/sagar/ih-tools/prometheus/prometheus-3.16.0.windows-amd64/` — `promtool check rules` + a real scrape that fires AL-05 in the P5-07 proof |
| 21 | Node.js (linux-x64) | 24.13.1 | `https://nodejs.org/dist/v24.13.1/node-v24.13.1-linux-x64.tar.xz` (+ `SHASUMS256.txt` from the same release) | `30215f90ea3cd04dfbc06e762c021393fa173a1d392974298bbc871a8e461089` — equals the `SHASUMS256.txt` entry | **MIT** (Node.js) — `LICENSE`, "Node.js is licensed for use as follows … Copyright Node.js contributors", 2 732 lines including bundled deps | `MpCmdRun -Scan -ScanType 3` on the `.tar.xz` **before** copying it into WSL → "found no threats.", exit 0 | `~/node24-v24.13.1/bin/node` inside WSL — the Linux SIGTERM proof (`tests/fixtures/worker/linux-sigterm-proof.sh`). Defender cannot scan a WSL ext4 path; the scan is claimed on the archive, not on the extracted tree |

## P5-14a OpenTofu and pinned providers (2026-12-14)

The IaC toolchain for `infra/` (card P5-14a). OpenTofu is installed **outside** the repository
under `C:/Users/sagar/ih-tools/`; the five providers are downloaded by `tofu init` from
`registry.opentofu.org` (the install output reported each as **signed** by its developer:
cloudflare key ID `C76001609EE3B136`, oracle key ID `1533A49284137CEB`, hashicorp key ID
`0C0AF313E5FD9F80`) and pinned by version in every `versions.tf` plus the per-environment
`.terraform.lock.hcl`. Nothing here ships in a deployable.

| # | Tool | Version | Source | Integrity (SHA-256) | Licence (read from the download) | Defender scan | Local path / purpose |
|---|---|---|---|---|---|---|---|
| 22 | OpenTofu | 1.13.11 | `https://github.com/opentofu/opentofu/releases/download/v1.13.11/tofu_1.13.11_windows_amd64.zip` (+ `tofu_1.13.11_SHA256SUMS` from the same release) | zip `69c12bbd6b32a1f65bf7450a81085beae105ba40a06fc9d71f3009eac91182f0`, equal to the `SHA256SUMS` entry; extracted `tofu.exe` `684235b9e2000c30223d163d5f298eebc42833da3ebc09bd8ce588c45d0beb22`, equal to the installed binary | **MPL-2.0** — `LICENSE` in the zip (357 lines, 16 048 bytes): "Mozilla Public License, version 2.0", "Copyright (c) The OpenTofu Authors / (c) 2014 HashiCorp, Inc." | `MpCmdRun -Scan -ScanType 3 -File` on the `.zip` and on the extracted `tofu.exe` → "found no threats.", exit 0 (native backslash path; a forward-slash path returns `0x80508023` on this host) | `C:/Users/sagar/ih-tools/opentofu/1.13.11/tofu.exe`; download kept at `C:/Users/sagar/ih-tools/downloads/opentofu-1.13.11/` — `tofu fmt -check -recursive` and `tofu validate` for `envs/staging` and `envs/prod` |
| 23 | `cloudflare/cloudflare` provider | 5.30.0 | `registry.opentofu.org/cloudflare/cloudflare` (installed by `tofu init`, lock in `infra/envs/*/.terraform.lock.hcl`) | `3438bb5192c443679f492f4cdab8d0fcfacabe5102871db526f51ddd48b0817c` (`terraform-provider-cloudflare_v5.30.0.exe`, windows_amd64) | **Apache-2.0** — `LICENSE` at tag `v5.30.0` (`cloudflare/terraform-provider-cloudflare`), "Apache License Version 2.0, January 2004"; the provider package ships no LICENSE file | `MpCmdRun -Scan -ScanType 3 -File` on the installed exe → "found no threats.", exit 0 | `infra/modules/{dns_edge,tunnel,object_storage}` |
| 24 | `oracle/oci` provider | 9.15.0 | `registry.opentofu.org/oracle/oci` (installed by `tofu init`) | `5cf3bc8f3270a0544f8748d70b033228138d05b92196ab979dba86d54898bc83` (`terraform-provider-oci_v9.15.0`, windows_amd64) | **MPL-2.0** — `LICENSE.txt` at tag `v9.15.0` (`oracle/terraform-provider-oci`, 373 lines), "Mozilla Public License Version 2.0"; the provider package ships no LICENSE file | `MpCmdRun -Scan -ScanType 3 -File` on the installed binary → "found no threats.", exit 0 | `infra/modules/{vm_host,backup_repos}` |
| 25 | `hashicorp/aws` provider | 6.75.0 | `registry.opentofu.org/hashicorp/aws` (installed by `tofu init`) | `531133df2f2eed345fc1864f7ea904021fdd1b09b04dc4809cb6241959fa6009` (`terraform-provider-aws.exe`, windows_amd64) | **MPL-2.0** — `LICENSE` in the package: "Copyright IBM Corp. 2014, 2026 / Mozilla Public License Version 2.0" | `MpCmdRun -Scan -ScanType 3 -File` on the installed exe → "found no threats.", exit 0 | `infra/modules/{vm_host,backup_repos}` |
| 26 | `DopplerHQ/doppler` provider | 1.24.0 | `registry.opentofu.org/dopplerhq/doppler` (installed by `tofu init`) | `9096fa3d2eb74148c1f9ed5f59380f1775723f956294a6063f4185961733c6c3` (`terraform-provider-doppler_v1.24.0.exe`, windows_amd64) | **Apache-2.0** — `LICENSE` in the package (202 lines), "Apache License Version 2.0, January 2004" | `MpCmdRun -Scan -ScanType 3 -File` on the installed exe → "found no threats.", exit 0 | `infra/modules/secrets` (authored, not applied: `manage_doppler = false` until A6) |
| 27 | `hashicorp/local` provider | 2.9.1 | `registry.opentofu.org/hashicorp/local` (installed by `tofu init`) | `cffe0d9250c5b8dc80e2e1ee9f2a647e67dbd0ed48a2881307d1ac351d7f2c5c` (`terraform-provider-local.exe`, windows_amd64) | **MPL-2.0** — `LICENSE` in the package: "Copyright IBM Corp. 2017, 2026 / Mozilla Public License Version 2.0" | `MpCmdRun -Scan -ScanType 3 -File` on the installed exe → "found no threats.", exit 0 | `infra/modules/{secrets,compose_stack,postgres_selfhost}` — renders files only |

Notes:

- The SHA-256 values for rows 23–27 are of the **installed windows_amd64 binaries** in the
  shared plugin cache `C:/Users/sagar/ih-tools/opentofu/plugin-cache/registry.opentofu.org/…`;
  the registry checksums are recorded separately as `h1:`/`zh:` entries in each environment's
  `.terraform.lock.hcl` and are verified by `tofu init` on every fresh install.
- The provider packages for cloudflare and oci do not contain a LICENSE file; their licence
  was read from the matching Git tag (`v5.30.0`, `v9.15.0`) of the publisher's repository.
- Protection note: a Defender scan of the 831 MB AWS provider took a few minutes and printed
  "found no threats."; no scan result is claimed for anything that was not scanned.
- Only the OpenTofu binary (row 22) is required to run `tofu fmt` / `tofu validate`; the
  providers are required for `validate` because it type-checks against their schemas.

## EXT-1 import-extract dependencies (2026-12-15, card `t_65ba3a22`)

New npm packages added to `@inv/core` for the guest-list extraction module
(`packages/core/src/modules/import-extract/`), installed with
`pnpm --filter @inv/core add --save-exact --offline libphonenumber-js@1.13.18 pdfjs-dist@6.5.438 zod@4.6.7`
(exact pins in `packages/core/package.json`, locked in `pnpm-lock.yaml`; same versions the
OCR-SPIKE-1 measured). Licence read from the installed package; Windows Defender
`MpCmdRun.exe -Scan -ScanType 3 -File <dir> -DisableRemediation` → "found no threats" for each
installed directory.

| # | Package | Version | Source | Licence (read from the installed package) | Integrity (pnpm-lock sha512) | Scan | Purpose |
|---|---|---|---|---|---|---|---|
| 28 | `libphonenumber-js` | 1.13.18 | `https://registry.npmjs.org/libphonenumber-js` | **MIT** — `LICENSE`, "Copyright (c) 2016 @catamphetamine", full MIT text | `sha512-2Llz3WJHYERXg0S23G9oSK2FX2eVDwjJlNiCaujI7CPedP44tFfChBv6f63hzuHQJnkIXoMOxQZ0M+XmEKjc3Q==` | `MpCmdRun -ScanType 3 -File …\.pnpm\libphonenumber-js@1.13.18\node_modules\libphonenumber-js` → "found no threats" | ADR-011 §2: phone normalisation IN → E.164 (never a model) |
| 29 | `pdfjs-dist` | 6.5.438 | `https://registry.npmjs.org/pdfjs-dist` | **Apache-2.0** — `LICENSE`, "Apache License Version 2.0, January 2004" | `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==` | `…\.pnpm\pdfjs-dist@6.5.438\node_modules\pdfjs-dist` → "found no threats" | PDF text layer first (deterministic, no OCR); legacy build used in Node |
| 30 | `@napi-rs/canvas` (optional dependency of `pdfjs-dist`) | 1.2.1 | `https://registry.npmjs.org/@napi-rs/canvas` | **MIT** — `LICENSE`, "Copyright (c) 2020 lynweklm@gmail.com" | `sha512-dTFJYKi4eE9Yr9FlLi7hN/Q+15VVmpnA1HrKkTzGQuWiVw5MWBL2reLXAaXUMENmzKxtlqYCtCp1NIeQqx+uEA==` | `…\.pnpm\@napi-rs+canvas@1.2.1\…` and `…\@napi-rs+canvas-win32-x64-msvc@1.2.1\…` → "found no threats" | optional `pdfjs-dist` dependency (installed; **not called** by this module — text extraction only) |
| 31 | `@napi-rs/canvas-win32-x64-msvc` (platform binary of #30) | 1.2.1 | `https://registry.npmjs.org/@napi-rs/canvas-win32-x64-msvc` | **MIT** (same `@napi-rs/canvas` package licence) | `sha512-oPzPLrFlox/NAcqVVT8mHaXF0FsQ2XXX3nWy/l5yV/NksxBf9V/nnCes+O5fz+xzzwDNVjL5EOk7+siz5HmfCA==` | as #30 → "found no threats" | win32-x64 optional binary for #30 |

`zod` 4.6.7 (MIT) was already a workspace dependency (contracts/api/worker); EXT-1 only added
it as a direct dependency of `@inv/core` — no new package. The OCR binaries are **not** npm
dependencies; their manifest rows (Tesseract 5.4.0 UB-Mannheim installer + `tessdata_best`
packs, plus poppler `pdftoppm` 24.04.0) are in `tests/spikes/ocr/DOWNLOADS.md` rows 1–8 and
the deployment-image install is documented in `docs/ai/IMPORT-EXTRACT.md` §5.
`pnpm license:check` sees only allowlisted licences for #28–#31.

**P6-05 (2026-12-16, card `t_22d7ac9a`)** adds `libphonenumber-js@1.13.18` as a direct
dependency of `@inv/api` (`pnpm --filter @inv/api add --save-exact --offline
libphonenumber-js@1.13.18`) for the guest E.164 normalisation (`apps/api/src/modules/guests/phone.ts`;
ADR-011 §2). It is the **same version already row 28** (same integrity
`sha512-2Llz3WJHYERXg0S23G9oSK2FX2eVDwjJlNiCaujI7CPedP44tFfChBv6f63hzuHQJnkIXoMOxQZ0M+XmEKjc3Q==`,
same Defender-scanned `libphonenumber-js@1.13.18` directory) — no new package was downloaded.

---

## AUD3-FIX-A — OCR tools for the CI unit job (2026-12-16, card `t_d1f99678`)

AUD3-03: on a clean checkout the EXT-1 import-extract tests (`packages/core/src/modules/
import-extract/accuracy.test.ts`, `crash-safety.test.ts`) failed with `tessdata_best directory
not found` because the OCR tools the EXT-1 numbers were measured with are not in git (correctly —
they are binaries; `tests/spikes/ocr/.gitignore`). The `unit` job in `.github/workflows/ci.yml`
now installs the same measured tools before running the tests, and `tooling/ocr-tools/setup.mjs`
downloads + SHA-256-verifies the 7 `tessdata_best` packs from a pinned commit. The 7 packs are
the same files already recorded in `tests/spikes/ocr/DOWNLOADS.md` rows 2–8 (licence Apache-2.0:
"All data in the repository are licensed under the Apache-2.0 License" in the tessdata_best
README; Defender directory scan "found no threats", exit 0).

| # | Artifact | Version | Source | Integrity (SHA-256) | Licence (read from the download) | Defender scan | Local path / purpose |
|---|---|---|---|---|---|---|---|
| 32 | Tesseract OCR source tarball | 5.4.0 (`refs/tags/5.4.0`) | `https://github.com/tesseract-ocr/tesseract/archive/refs/tags/5.4.0.tar.gz` | `30ceffd9b86780f01cbf4eaf9b7fc59abddfcbaf5bbd52f9a633c6528cb183fd` (1,900,009 B; `sha256sum -c` OK on Windows + WSL) | **Apache-2.0** — `tesseract-5.4.0/LICENSE`, "Apache License / Version 2.0, January 2004" | `MpCmdRun -Scan -ScanType 3 -File` on the `.tar.gz` → "found no threats.", exit 0 | built + installed to `/usr/local/bin/tesseract` by the CI unit job (`cmake -DBUILD_TRAINING_TOOLS=OFF`); recipe run in WSL2 Ubuntu 26.04 → `tesseract 5.4.0` (leptonica 1.86.0), 65 s on 16 cores |
| 33 | `tessdata_best` 7 packs (`eng, hin, mar, guj, ben, tam, tel`) — pinned commit | tesseract-ocr/tessdata_best @ `e12c65a915945e4c28e237a9b52bc4a8f39a0cec` | `https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/e12c65a915945e4c28e237a9b52bc4a8f39a0cec/<lang>.traineddata` | same 7 SHA-256 pins as `tests/spikes/ocr/DOWNLOADS.md` rows 2–8 (`eng 8280aed0…`, `hin bd2e65a2…`, `mar 79940545…`, `guj 8cbb1d13…`, `ben 1cd01292…`, `tam 4b9ce859…`, `tel 81b0a1cf…`); re-downloaded from the pinned commit by `setup.mjs` → all 7 match (75,417,019 B with `configs/tsv`) | **Apache-2.0** — tessdata_best README (same as rows 2–8) | same directory scan as rows 2–8 ("found no threats", exit 0); the pinned-commit download is SHA-256-verified by `setup.mjs` | `tests/spikes/ocr/tools/tessdata_best/` (default `--dest`); downloaded by `node tooling/ocr-tools/setup.mjs` in the CI unit job and in a clean-snapshot proof |
| 34 | `configs/tsv` | written by `setup.mjs` | content `tessedit_create_tsv 1\n` (22 B) — copied from the Tesseract 5.4.0 tree because `--tessdata-dir` replaces the config search path | `59d079bb75d8b3d7c839a3564580cb559e362c93a9d70f234e421c0c3e767e04` | Apache-2.0 (part of #32) | n/a (22-byte text file) | `<dest>/configs/tsv` — required for Tesseract `tsv` output |

Notes:

- poppler `pdftoppm` is installed from the Ubuntu archive (`apt-get install poppler-utils`) in the
  same CI step; it is a subprocess binary, not vendored (licence note in `docs/ai/IMPORT-EXTRACT.md` §5).
- `setup.mjs` is idempotent (keeps a file whose SHA-256 matches) and fails closed (exit 1, no
  overwrite) on a hash mismatch.


