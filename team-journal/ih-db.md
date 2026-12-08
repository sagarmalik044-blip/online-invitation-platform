# ih-db — journal (append-only)

Newest last. One entry per finished card: card id, what changed, the command that proved it, what is next.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL and AGENT_ACCESS in place. No card run yet.

## 2026-12-08 — t_5b17a8be (M1: Prisma 7 schema from the canonical draft)
- `packages/db/prisma/schema.prisma`: 139 models / 140 enums translated 1:1 from `docs/database/schema.draft.prisma`
  (names, fields, order, types, relations, `@@map` unchanged) + `@map("<snake_case>")` on 1090 camelCase fields;
  Better Auth's 4 tables excluded with a TODO. Body byte-identical to the draft after removing the `@map` tokens.
- `packages/db/scripts/verify-schema-parity.mjs` (guard: draft↔final, DATA_MODEL 143=139+4, SQL guard tables) and a
  rewritten `packages/db/README.md` (local Postgres + Prisma 7 `prisma.config.ts`, migration flow, gaps).
- Proved: `npx prisma@7 validate --schema packages/db/prisma/schema.prisma` → "valid 🚀", exit 0 (CLI 7.10.1);
  parity guard → PARITY PASS (139/139 models, 1961 fields, 1090 @map); `python -I tools/xref_check.py` → PASS,
  0 errors, same 139/140 counts. Guard tested against 3 broken copies — each exit 1.
- Reported, not resolved (no doc edited): DATA_MODEL §6 `guest_link_stats.distinct_sessions_today` vs draft
  `distinctSessionsDay`+`distinctSessionsDate`; DATA_MODEL §3 `products` kind list missing the draft's `BUNDLE`.
- No migration, no database connection, no commit. Next: P5-04/M2 — first foundation migration + guards from
  `docs/database/sql/ledger_and_rls.draft.sql`, then RLS policies and the policy matrix.
