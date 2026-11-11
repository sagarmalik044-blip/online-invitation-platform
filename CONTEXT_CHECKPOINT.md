# CONTEXT CHECKPOINT: read this first in every new session

Written 2026-11-10 by Agent 00 when the session context was about 96% full. Corrected 2026-11-11 after two audits (C-7, then C-8). **Every future session (human or AI) must start here.** Never rely on chat memory or summaries. Only the files listed below are the truth.

## 1. Hard rules against drift, hallucination and context loss

1. **The source of truth is files, not chat.** If chat, a summary or memory disagrees with these files, the files win.
   - `MASTER_BUILD_BIBLE.md` (v1.0 frozen; 1.0.1 and 1.0.2 text corrections, no decision changed; 1.0.3 OD-01; 1.0.4 OD-08a and L-24..L-26; 1.0.5 OD-04a, OD-12a, OD-25, OD-26 and C-9)
   - `docs/orchestration/OWNER_DECISIONS.md` (every owner decision: R-1..R-4, OD-*, L-1..L-26, C-1..C-9)
   - `docs/decisions/` (ADR-001..020 with their amendments; amendments override the original text)
2. **Before any work:**
   1. Run `git log --oneline -5` and `git status`.
      - The latest commit on `main` is the C-9 correction set of 2026-11-11 (Bible 1.0.5; owner decisions OD-04a, OD-12a, OD-25, OD-26). Below it are `c94179f` (T-035/T-036 database draft), `c09e3b9` (records the merge of the gallery decisions), `a6c137e` (OD-08a, L-24..L-26, Bible 1.0.4), `faba5b4` (OD-01, Bible 1.0.3), `0339a7d` (records the C-8 merge), `2b198e0` (C-8 corrections, Bible 1.0.2), `2c433cf` (C-7 corrections, Bible 1.0.1), `3d69d82` (this checkpoint) and the v1.0 baseline `dca3e88`.
      - The working tree should be clean.
      - If anything else changed that you did not do, stop and ask the owner. This already happened once, on 2026-11-09 at 09:45.
   2. Read this file, then the relevant section of the Bible, then `OWNER_DECISIONS.md`.
3. **Never invent a decision.**
   - Anything not in `OWNER_DECISIONS.md` or an ADR is **not decided**. Ask the owner.
   - Never treat pre-existing or other code as this project's base (ADR-017).
4. **Change control is on.** Any change to the baseline needs an owner decision or an ADR, recorded in the same change in all three places: `OWNER_DECISIONS.md`, the Bible change log and `docs/orchestration/AGENT_COMMUNICATION_LOG.md`.
5. **Owner rules (binding, `OWNER_DECISIONS.md`):**
   - **R-1 Nothing hard-coded.** Everything is admin-changeable, can be switched off and is removable. Where the law forbids that (fake discounts, deleting erasure rules), say so plainly.
   - **R-2 One-click gateway switch.** Payment gateways run as a combo, and the admin can switch them without the website stopping.
   - **R-3 Hosting is replaceable.** Providers can change during scaling without affecting website functions.
   - **R-4 Approval before finalising.** One-way-door items (link formats, money flows, providers) are finalised only after the owner's explicit approval.
6. **Verify, don't assume.** Cite file and line numbers. **Canonical files win inside the baseline:** API paths come from `docs/api/ENDPOINT_CATALOGUE_R1.md`, numeric targets from `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`, table and enum names from `docs/database/DATA_MODEL.md` and `schema.draft.prisma`, policy from `OWNER_DECISIONS.md`. Before any phase gate, run a cross-reference check of every cited path, enum value, number and ADR amendment against those files (the C-9 audit of 2026-11-11 found 40 such drifts; T-038 e adds the script). Check prices, laws and vendor terms against sources (the research is in `docs/payments/GATEWAY_RESEARCH.md` and `docs/devops/HOSTING_COMPARISON.md`). Mark legal items ⚖.
7. **Safety:**
   - Never print or commit `.env`, secrets or `*.db` files.
   - Keep the owner's personal details private.
   - Commit only when the owner asks. Never push without approval; there is no remote yet.

## 2. How to work with the owner

- The owner writes Hinglish. Reply in Hinglish, with file names and code in English.
- Explain first, simply, with pros, cons and an example; then ask.
- Ask one decision at a time, or at most 4 together, always with a recommendation.
- The owner often answers in their own words or asks counter-questions. Answer those before moving on.

## 3. Current state (2026-11-11)

- **Product:** InvitationHub.
  - `invitationhub.store`: website, marketplace, host dashboard.
  - `invite.invitationhub.store/{event-slug}/{token}`: guest links.
  - `admin.invitationhub.site` / `partners.invitationhub.site`: staff and influencer portals.
- **Phases 1-3 are done.** Baseline v1.0 is frozen.
  - ADR-001..015 and ADR-017..020 are accepted; ADR-016 is superseded by ADR-017.
  - No application code has been written yet.
- **Next: Phase 4 Design** (`docs/orchestration/TASK_REGISTRY.md`, T-030..T-034), which starts only on the owner's go-ahead.
- **Phase 5 preparation** (Bible §25.3), to plan after Phase 4:
  - Oracle Cloud PAYG account, Cloudflare zones for both domains, Cashfree/Razorpay sandbox onboarding;
  - first engineering tickets: the Prisma + RLS spike and the guest-shell edge-cache spike (ADR-002 Amendment 5).
- **R1 scope** is fixed in Bible §3 (release table) and §25.2 (WP-1..WP-15). Requirements are in `docs/product/FUNCTIONAL_REQUIREMENTS.md` (Source and Priority columns).
- **Money:**
  - one template purchase = one event with all its functions, unlimited guests at launch (guest limits per template and pricing change later, from admin), free edits until the guest link lifetime ends (OD-01, decided 2026-11-11);
  - two revenue streams (templates, photo downloads);
  - shagun goes directly to the host's UPI with no fee; the guest page keeps a UPI intent button with QR / Copy UPI ID fallback and admin failure tracking (OD-04a); the shagun ledger stays while the host account exists (OD-12a);
  - gateways Cashfree + Razorpay (+PayU) with a one-click switch;
  - influencer commission only for referred hosts, with just-in-time verification and AUTO/MANUAL payouts. No gift cut at launch (C-2).
- **Hosting:** near-free production on Oracle Always Free with safeguards (ADR-013 Amendment 3). Upgrade triggers lead to M1-HA. RPO is 1 minute strict for all database data (OD-25).
- **Release slots:** the extended affiliate suite and the SEO centre are R2 (OD-26).
- **Not part of this project:**
  - the Katha app, moved to `C:\Users\sagar\Downloads\katha-app` (ADR-017);
  - the game folders `amaze-go-3d`, `arrowflow` and `voxel-arrow-escape` in the repo root (git-ignored; Bible assumption A-4).

## 4. Open items (do not assume answers)

| ID | Item | Where |
|---|---|---|
| OD-08 | **OPEN, owner decision needed before R1:** photo download pricing model. Photo downloads are in R1 (C-1), so this is no longer a later-release item. Recommended: tiered flat price per event. | Bible §25.4, `docs/product/USER_JOURNEYS.md` UJ-07 |
| B-04 | Lawyer and CA review not engaged; questions are ready. | `docs/security/LEGAL_REVIEW_QUESTIONS.md` |
| T-038 | Follow-ups from the C-9 audit: ownership index and catalogue reconciliation, FR-INV-11 registration, LEDGER J-14 finance review, cross-reference check script. | `TASK_REGISTRY.md` |
| L-24, L-25, L-26 | **Decided 2026-11-11 but not yet in the detail docs (T-037):** photos compressed at upload (Instagram-like); the host sees guest photos locked with a price tag until the download is bought (this supersedes host pre-approval in UJ-06 and FR-SOC-05); the host is notified when guests add photos. Three follow-ups are **open** (L-25a): viewing through a guest link, who moderates, notification channels. | `OWNER_DECISIONS.md`, Bible §25.4 |
| T-035 | **Done 2026-11-11:** the 5 tables Agent 00 added were reviewed (they match the catalogue) and are in the ERD with `analytics_events` and `idempotency_keys`. | `TASK_REGISTRY.md` |
| T-036 | **Done 2026-11-11:** the 37 missing tables are drafted (139 of 143; the 4 Better Auth tables come from its CLI in Phase 5), classified R1 or later, the payout constraints are enabled in the SQL draft, and `prisma validate` passes on Prisma CLI 7.10.1. The SEO-centre release gap it found was settled by OD-26 (R2). | `TASK_REGISTRY.md`, `docs/database/DATA_MODEL.md` §14 |
| OD-05, OD-06, OD-16, OD-18, OD-19 | **Not owner-decided.** They have recommended defaults and are deferred to a later release (G2, R2, R3 or R4). Confirm with the owner before that release. | Bible §25.4, `BLOCKERS.md` |
| C-1..C-6 | **Derived by Agent 00** from the owner's statements during T-029; the owner was not asked about each one directly. The owner may object, especially to C-1 (photo gallery and paid downloads in R1). | `OWNER_DECISIONS.md` |
| L-R1..L-R3 | Accepted risks to watch | `docs/orchestration/BLOCKERS.md` §D |

## 5. Where everything is

| Need | File |
|---|---|
| Index of all docs | `docs/README.md` |
| Agents, tasks, log, state | `docs/orchestration/` |
| Requirements, rules, journeys | `docs/product/` (inferred items and their outcomes: `PROPOSED_ADDITIONS.md`) |
| Architecture, API, modules, jobs | `docs/architecture/`, `docs/api/`, `docs/backend/` |
| Data model, Prisma draft (complete: 139 models, valid on Prisma 7.10.1; T-036 notes in `DATA_MODEL.md` §14) | `docs/database/` |
| Payments, ledger, tax | `docs/payments/` |
| Security, privacy, incidents | `docs/security/` |
| Frontend, design, AI, analytics | `docs/frontend/`, `docs/ai/`, `docs/analytics/` |
| Tests, DevOps, release, runbooks | `docs/testing/`, `docs/devops/`, `docs/deployment/`, `docs/operations/` |
| Scope audit (why Katha is out) | `PROJECT_SCOPE_AUDIT.md` |

## 6. How to resume

Start a **new session** in this folder and say: *"Read CONTEXT_CHECKPOINT.md and continue the InvitationHub project."* The first reply must confirm the git state and name the next step from §3 or §4 before doing anything.
