# CONTEXT CHECKPOINT: read this first in every new session

Written 2026-11-10 by Agent 00, when the session context was about 96% full. **Every future session (human or AI) must start here.** Never rely on chat memory or summaries. Only the files listed below are the truth.

## 1. Hard rules against drift, hallucination and context loss

1. **The source of truth is files, not chat.** If chat, a summary or memory disagrees with these files, the files win.
   - `MASTER_BUILD_BIBLE.md` (v1.0, frozen)
   - `docs/orchestration/OWNER_DECISIONS.md` (every owner decision: R-1..R-4, OD-*, L-1..L-23, C-1..C-6)
   - `docs/decisions/` (ADR-001..020 with their amendments; amendments override the original text)
2. **Before any work:**
   1. Run `git log --oneline -5` and `git status`. The last known good commit is `dca3e88` (baseline v1.0) and the working tree was clean. If anything changed that you did not do, stop and ask the owner. This already happened once, on 2026-11-09 at 09:45.
   2. Read this file, then the relevant section of the Bible, then `OWNER_DECISIONS.md`.
3. **Never invent a decision.**
   - Anything not in `OWNER_DECISIONS.md` or an ADR is **not decided**. Ask the owner (in Hinglish, explain first, recommend one option).
   - Never treat pre-existing or other code as this project's base (ADR-017). The Katha app is out of scope and lives in `C:\Users\sagar\Downloads\katha-app`.
4. **Change control is on.** Any change to the baseline needs an owner decision or an ADR, recorded in `OWNER_DECISIONS.md`, the Bible change log and `docs/orchestration/AGENT_COMMUNICATION_LOG.md`, all in the same change.
5. **Owner rule R-1: nothing hard-coded.** Everything is admin-changeable, can be switched off and is removable. Where the law forbids that (fake discounts, deleting erasure rules), say so plainly.
6. **Verify, don't assume.** Cite file and line numbers. Check prices, laws and vendor terms against sources (the research is in `docs/payments/GATEWAY_RESEARCH.md` and `docs/devops/HOSTING_COMPARISON.md`). Mark legal items ⚖.
7. **Commit only when the owner asks.** Never push without approval. There is no remote yet.

## 2. Current state (2026-11-10)

- **Product:** InvitationHub.
  - `invitationhub.store`: website, marketplace, host dashboard.
  - `invite.invitationhub.store/{event-slug}/{token}`: guest links.
  - `admin.invitationhub.site` / `partners.invitationhub.site`: staff and influencer portals.
- **Phases 1-3 are done.** Baseline v1.0 is frozen; ADR-001..015 and 018..020 are accepted. **Phase 4 Design is next** (`docs/orchestration/TASK_REGISTRY.md`, T-030..T-034). No application code has been written yet.
- **R1 scope** is fixed in Bible §3 (release table) and §25.2 (WP-1..WP-15). Requirements are in `docs/product/FUNCTIONAL_REQUIREMENTS.md` (Source and Priority columns).
- **Money:**
  - two revenue streams (templates, photo downloads);
  - shagun goes directly to the host's UPI with no fee;
  - gateways Cashfree + Razorpay (+PayU) with a one-click switch;
  - influencer commission only for referred hosts, with just-in-time verification and AUTO/MANUAL payouts.
- **Hosting:** near-free production on Oracle Always Free with safeguards (ADR-013 Amendment 3). Upgrade triggers lead to M1-HA.

## 3. Open items (do not assume answers)

| ID | Item | Where |
|---|---|---|
| OD-01 | What one template purchase covers (recommended: one event, unlimited guests, edits until the link lifetime ends) | Bible §25.4 |
| B-04 | Lawyer and CA review not engaged; questions are ready | `docs/security/LEGAL_REVIEW_QUESTIONS.md` |
| OD-16, OD-18, OD-19 | Support tool, B2B/white-label timing, third-party analytics tool | Bible §25.4 |
| L-R1..L-R3 | Accepted risks to watch | `docs/orchestration/BLOCKERS.md` §D |

## 4. Where everything is

| Need | File |
|---|---|
| Index of all docs | `docs/README.md` |
| Agents, tasks, log, state | `docs/orchestration/` |
| Requirements, rules, journeys | `docs/product/` (inferred items: `PROPOSED_ADDITIONS.md`) |
| Architecture, API, modules, jobs | `docs/architecture/`, `docs/api/`, `docs/backend/` |
| Data model, Prisma draft (valid, 102 models) | `docs/database/` |
| Payments, ledger, tax | `docs/payments/` |
| Security, privacy, incidents | `docs/security/` |
| Frontend, design, AI, analytics | `docs/frontend/`, `docs/ai/`, `docs/analytics/` |
| Tests, DevOps, release, runbooks | `docs/testing/`, `docs/devops/`, `docs/deployment/`, `docs/operations/` |
| Scope audit (why Katha is out) | `PROJECT_SCOPE_AUDIT.md` |

## 5. How to resume

Start a **new session** in this folder and say: *"Read CONTEXT_CHECKPOINT.md and continue the InvitationHub project."* The first reply must confirm the git state and name the next step from §2 or §3 before doing anything.
