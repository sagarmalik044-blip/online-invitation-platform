# Downloads manifest — Prisma 7 + RLS spike (P5-01)

One row per downloaded artifact, under the project rule used for the prototype's assets
(`prototype/web/ASSET-MANIFEST.md`, owner decision L-32/L-40): **licence read before use, version pinned,
Windows Defender scan, hash recorded**. This file is the manifest for the spike because
`prototype/web/ASSET-MANIFEST.md` belongs to the prototype (its shipped art), and this card must not touch
`prototype/`.

Nothing here is required at runtime by the product. Only local, throwaway infrastructure.

| # | Artifact | Version | Source | Licence (read at source) | Size | SHA-256 | Scan | Purpose |
|---|---|---|---|---|---|---|---|---|
| 1 | `postgresql-17.12-3-windows-x64-binaries.zip` | 17.12-3 | `https://get.enterprisedb.com/postgresql/postgresql-17.12-3-windows-x64-binaries.zip` | **PostgreSQL License** — read from `pgsql/server_license.txt` inside the archive: "a liberal Open Source license, similar to the BSD or MIT licenses… Permission to use, copy, modify, and distribute this software and its documentation for any purpose, without fee, and without a written agreement is hereby granted…" No account, no fee, no attribution requirement beyond keeping the notice in copies. | 386,250,119 B (368.4 MiB) | `6ae2465747d38647b156ad2465b16a3e463e88e4b22bd8e154333144c7b04ef4` — equals the publisher's `.sha256` **and** the value P5-B recorded | Windows Defender `MpCmdRun -Scan -ScanType 3 -File <zip>` → "found no threats", exit 0 | Local PostgreSQL **17.12** cluster for the spike's second environment (the card's pinned version) |
| 2 | `postgresql-17.12-3-windows-x64-binaries.zip.sha256` | 17.12-3 | same host, adjacent `.sha256` | n/a (hash file) | 96 B | n/a | covered by scan of #1 | Verifying #1 independently of memory |

## Notes

- The zip was downloaded at 21:01 IST on 2026-12-08 (47 s) **before** ih-chief's mid-run note proposing the
  WSL2 PostgreSQL 18 arrived. The note said not to download it unless 17 was needed; the card body pins
  17.12, so it was used for the 17.12 run rather than left idle. Both runs are in `REPORT.md` §6.
- Extracted to `C:\Users\sagar\ih-tools\pgsql\17.12\pgsql\` — user-local, no installer, no Windows service,
  no `postgres` OS account, no admin rights. Data dir `C:\Users\sagar\ih-data\pg17`, listening on
  `127.0.0.1:5432` only.
- The extracted tree also contains `pgsql/pgAdmin_license.txt`, `pgsql/StackBuilder_3rd_party_licenses.txt`
  and `pgsql/commandlinetools_3rd_party_licenses.txt` for the bundled extras (pgAdmin, Stack Builder and
  their third-party components). **None of them is used or shipped by this spike** — only the server
  binaries and `psql` are executed, and only on this machine.
- The WSL2 PostgreSQL 18.4 was **not** downloaded: it is already installed in the Ubuntu 26.04 distro
  (`/usr/lib/postgresql/18`), under the distro's own licence/package management.
- npm packages (`prisma@7.10.1`, `@prisma/client@7.10.1`, `@prisma/adapter-pg@7.10.1`, `pg@8.23.1`,
  `@prisma/client-runtime-utils@7.10.1`) are pinned exactly in `package.json` and locked in the spike's own
  `pnpm-lock.yaml`; they come from the npm registry, which the repo already uses
  (`prototype/web/ASSET-MANIFEST.md` §"Code libraries"). `pnpm audit` was **not** run for this spike — do not
  read this row as a vulnerability sign-off.
