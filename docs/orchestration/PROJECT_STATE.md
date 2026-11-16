# Project State

Owner: Agent 00. Last updated: 2026-11-16 (Phase 4 started; C-11).

## Current phase

**Phase 4: Design started** on the owner's go-ahead of 2026-11-13 (T-030..T-034). Phases 1-3 are complete and baseline v1.0 was frozen on 2026-11-10. The first design output, a static look sheet, was rejected by the owner on 2026-11-13 as simple and generic: the owner has asked from the start for a world-best 3D animated, scroll-based website. T-030 therefore restarts with a running 3D scroll prototype of the homepage hero, after the owner names 2-3 reference sites. Documentation: T-037 wave 1 and T-038 b, c, e are done and reviewed (C-11, 2026-11-16); T-037 wave 2, T-038 a and the finance review of J-14 ⚖ are open and need no owner input. Still open for the owner: B-04 (lawyer and CA review), the BR-93 children's-gallery question, S-12 (group link) and the gift income model. T-035 and T-036 (database draft) were completed on 2026-11-11.

No application code has been changed. All work so far is documentation and analysis.

## Workspace facts (verified 2026-11-08)

| Item | Finding |
|---|---|
| Location | `C:\Users\sagar\Downloads\New folder` |
| Version control | Git initialised 2026-11-09 on branch `main`; root `.gitignore` excludes secrets, databases, builds and the unrelated game folders. First commit `d925e28` on 2026-11-09; see `git log` for the current state. |
| Pre-existing application | "Katha": out of scope (ADR-017), moved to `C:\Users\sagar\Downloads\katha-app` on 2026-11-09 (B-05). |
| Baseline health (pre-existing Katha app as checked on 2026-11-08; that app has since been moved out, ADR-017) | `npm run typecheck`: pass. `vitest run`: 9 files, 62 tests, all pass. `next build`: not run, to avoid overwriting the existing `.next` output. |
| Database (pre-existing Katha app, moved out) | SQLite file `prisma/dev.db`; one migration (`20260924085950_init`), but scripts use `prisma db push` |
| Pre-existing prototype | `legacy/` ("Vivaah 3D"): moved with the Katha app. |
| Unrelated projects in the same folder | `amaze-go-3d/`, `voxel-arrow-escape/` (3D voxel puzzle game, Vite + Capacitor), `arrowflow/` (arrow puzzle game, Vite). Not part of this platform. They are excluded through `.gitignore` (B-01). |
| Other | `.opencode/skills/` (animation and design skills for another agent tool). The `qa/` screenshots and `tsc-errors.txt` seen on 2026-11-08 left with the Katha app (B-05). |
| Toolchain | Node 24.13.1, npm 11.8, pnpm 10.29, git 2.56, Python 3.12. Docker is not installed on this machine. |
| Connected services available to agents | Supabase, Cloudflare (R2, D1, KV, Workers: needs authorisation), Canva, Context7 docs, Superdesign, browser automation |

## Scope correction

On 2026-11-09 the owner ruled the pre-existing Katha app out of scope after the provenance audit (`PROJECT_SCOPE_AUDIT.md`). ADR-017 records the decision. Katha-derived requirements were withdrawn, and inferred requirements were moved to `docs/product/PROPOSED_ADDITIONS.md` for approval.

## Phase checklist

| Phase | Status | Exit evidence |
|---|---|---|
| 1. Discovery | **Done** | Audits in `docs/discovery/T-004..T-007`; `docs/product/*` (8 files) |
| 2. Architecture | **Done** | Bible v0.96, ADR-001..016 (with amendments), detail docs in every `docs/` folder |
| 3. Review & freeze | **Done 2026-11-10** | Baseline v1.0 frozen; ADR-001..015 and 017..020 accepted (ADR-016 superseded by ADR-017); owner decisions in `OWNER_DECISIONS.md` |
| 4. Design | **In progress** (started 2026-11-13) | Design system v1 for InvitationHub; wireframes UJ-01..17; WebView prototypes |
| 5. Foundation | Not started | |
| 6. Parallel modules | Not started | |
| 7. Integration | Not started | |
| 8. Testing | Not started | |
| 9. Performance & security validation | Not started | |
| 10. Production deployment | Not started | |
| 11. Continuous evolution | Not started | |
