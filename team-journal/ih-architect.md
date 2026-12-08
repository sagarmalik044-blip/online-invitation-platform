# ih-architect — journal (append-only)

Newest last. One entry per finished card or per day, 5–10 lines:
card id, what changed, the command that proved it, what is next, anything the next bot must know.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL, AGENT_ACCESS and TEAM_MEMORY in place. No card run yet.

## 2026-12-08 — t_7bff5eb0 (P5-A) Phase 5 readiness plan
- Wrote `docs/orchestration/PHASE5-READINESS.md` (docs only, uncommitted): 30-row layer→decision table with source lines, test stack per layer with registry-verified tool versions (2026-12-08), monorepo layout (prototype untouched), 14 owner accounts, 17 Phase 5 cards with acceptance checks, 5 owner questions (Q-P5-1..5).
- Proof: `python -I tools/xref_check.py` → PASS 0 errors before and after (same 5 pre-existing WARN). HEAD `70c89ea`. No prototype edit; `prototype/web/qa/TEST-PLAN.md` is ih-qa's concurrent card t_ed5cf108, not mine.
- No decisions taken and none invented: DECIDED rows quote ADR/OD lines; PROPOSED rows say so; open items are exact owner questions.
- Next bot must know: Bible §25.1 order is spike (Prisma+RLS) → scaffold; ADR-001 pins Hono 4.x while npm has 5.0.0 (pin 4.x); `prisma` CLI on npm is 8.0.0-rc.41 (pin 7.10.1); TEAM_MEMORY's Phase 5 account list is missing the AWS backup account, Doppler/Grafana/Sentry/Better Stack, Facebook app, AI key/cap, verification and CSAM providers, domain check.
- Open correction for ih-architect: `docs/devops/INFRASTRUCTURE.md` §2 still calls the guest-shell cache scope open; ADR-002 Amendment 5 resolves it (the serve-stale-with-unreachable-origin item stays real).

## 2026-12-08 — t_f6d71bf7 (M0) Phase 5 monorepo skeleton
- Built the additive root workspace: `apps/api` (Hono 4.13.24, `/healthz` → `{status,commit}`), `packages/contracts` + `packages/config` (zod 4.6.7), `packages/db`/`infra`/`tooling` README stubs; TS 6.0.3 strict NodeNext, vitest 5.1.2, eslint 10.16.0, prettier 3.10.2; all pins exact (no ^/~).
- Proof: `pnpm -w typecheck` exit 0; `pnpm -w test` 5/5; `pnpm -w lint` exit 0; `pnpm -w format:check` exit 0; `curl /healthz` → `HTTP/1.1 200` + `{"status":"ok","commit":"70c89ea"}` then server killed; `pnpm install --frozen-lockfile` ok; prototype build in the d523db worktree `✓ built in 1.14s` exit 0.
- `git status --short` before→after: only new `??` entries plus one append-only ` M .gitignore` (+7 lines: `.env*`, `!.env.example`, `apps/*/dist/`); HEAD still `70c89ea`, no commit; `prototype/` status byte-identical before/after (only ih-qa's pre-existing untracked TEST-PLAN.md).
- `python -I tools/xref_check.py` → PASS 0 errors, 5 pre-existing WARN, nothing on the new tree.
- Next bot must know: full scaffold (turbo.json, dependency-cruiser, config:check) is still P5-03/P5-10 per PHASE5-READINESS §5 and marked TODO in tooling/README.md; packages/db stays manifest-less until P5-04; Hono must stay 4.x until an ADR-001 amendment.
