# ADR-016: Migration strategy from the existing Katha application

> **Superseded.** On 2026-11-09 the owner decided that the pre-existing Katha app is out of scope (ADR-017, `PROJECT_SCOPE_AUDIT.md`). Nothing below is a requirement or plan for this project.

- Status: **Superseded by ADR-017** (2026-11-09). Not in force. Kept only as the record of a withdrawn assumption.
- Date: 2026-11-08
- Deciders: Agent 00, Agent 02, Agent 06, Agent 12

## Context

Katha is a working, tested (62 unit tests), well-designed single Next.js app. What it gets right:

- a strong host dashboard and guest UX;
- a sound token design;
- correct webhook HMAC verification;
- owner-scoped queries (no IDOR found).

What blocks scale or compliance:

- SQLite;
- in-process rate limits;
- pooled gift money;
- free-upgrade demo default;
- `javascript:` XSS;
- migration drift;
- code-defined templates and prices.

Throwing it away would waste good work. Keeping its structure would block the target.

## Decision

A **strangler migration** into the monorepo (ADR-001). No in-place rewrite, and no big-bang switch.

1. **Hotfix the live defects first** (owner approval needed, see `docs/orchestration/BLOCKERS.md` B-02), in the existing code:
   - studio `params.id` bug (F-1);
   - demo-mode default (S-2);
   - `javascript:` URL validation (S-3);
   - CSV formula injection (C-8);
   - `.gitignore` (S-20).
   Gifts stay **disabled for real money** until ADR-007 is implemented (S-1).
2. **Initialise git** with a `.gitignore`. The unrelated game projects are moved out first (owner approval).
3. **Create the monorepo.** Move the current app to `apps/web` unchanged, and confirm build, tests and screenshots still match.
4. **Switch the database** to PostgreSQL with real `prisma migrate` history. The baseline is a migration generated from the *current* Katha schema; the stale legacy migration is archived, not applied. Then one-time data copy scripts with row-count and checksum verification.
5. **Extract module by module** into `packages/core` + `apps/api`, in this order: auth → events → guests/links → RSVP → templates → payments.
   - Each extraction keeps the existing routes working through the API client.
   - Each is shipped behind a flag and verified before the old code path is deleted.
6. **Replace the template system** (ADR-003) by re-expressing the 8 existing designs as template packages, as the pilot set.
7. **Preserve links.** Existing `/i/{slug}?g=` links redirect permanently (ADR-002).

## Consequences

- During migration, both old and new code paths exist for a module. Each one has an owner, a flag and a removal ticket.
- The Next.js 14 → 16 and React 18 → 19 upgrades happen in step 3, before extraction, with the existing tests and Playwright screenshots as the regression net.

## Amendment 1 (T-020 review, 2026-11-08)

- **Step 3 safety net.** The existing `scripts/qa-*.mjs` screenshot scripts assert nothing. Before the Next.js 14 → 16 and React 18 → 19 upgrade, convert them to Playwright tests with assertions and visual-regression baselines.
- **First foundation ticket.** The Prisma 7 + RLS spike (ADR-005 Amendment 1).
