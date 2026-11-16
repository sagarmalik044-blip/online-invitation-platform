# CONTEXT CHECKPOINT: read this first in every new session

Written 2026-11-10 by Agent 00. Corrected 2026-11-11 after the C-7, C-8 and C-9 audits, rewritten on 2026-11-11 (evening) so that a fresh session can continue without any chat history, and updated on 2026-11-12 after the gallery decisions L-27..L-30, OD-08 and the correction C-10 were committed (`539397d`), and again on 2026-11-16 after the Phase 4 start (owner go-ahead of 2026-11-13) and the review of the T-037/T-038 wave 1 work (C-11, Bible 1.0.10). **Every future session (human or AI) must start here.** Never rely on chat memory or summaries. Only the files listed below are the truth.

## 1. Hard rules against drift, hallucination and context loss

1. **The source of truth is files, not chat.** If chat, a summary or memory disagrees with these files, the files win.
   - `MASTER_BUILD_BIBLE.md` (v1.0 frozen 2026-11-10; 1.0.1 and 1.0.2 text corrections; 1.0.3 OD-01; 1.0.4 OD-08a and L-24..L-26; 1.0.5 OD-04a, OD-12a, OD-25, OD-26 and C-9; 1.0.6 L-27; 1.0.7 L-28 and L-29; 1.0.8 L-30; 1.0.9 OD-08; 1.0.10 C-11 text propagation)
   - `docs/orchestration/OWNER_DECISIONS.md` (every owner decision: R-1..R-4, OD-*, L-1..L-30, C-1..C-11; pending questions at the end)
   - `docs/decisions/` (ADR-001..020 with their amendments; amendments override the original text)
2. **Before any work:**
   1. Run `git log --oneline -5`, `git status` and `git worktree list`.
      - The latest **content** commit on `main` is `539397d` (owner decisions L-27..L-30, OD-08 and correction C-10; Bible 1.0.9). Above it sit checkpoint-only commits that record this file (`8420159`, `600044e` and any later commit that touches only `CONTEXT_CHECKPOINT.md`); those are expected. The T-037/T-038 wave 1 work (C-11, Bible 1.0.10; its commit message starts "Propagate the photo-gallery decisions") is a content commit above `539397d` once the owner has approved it; `git log` shows whether it exists. Until then it lives only as uncommitted changes in the worktree of the session that made it (on 2026-11-16: `claude/invitationhub-continuation-7d2302`). Below: `0e57961` (checkpoint rewrite), `96fd4ee` (C-9 corrections and owner decisions OD-04a, OD-12a, OD-25, OD-26; Bible 1.0.5), `c94179f` (T-035/T-036 database draft), `c09e3b9` (merge record), `a6c137e` (OD-08a, L-24..L-26, Bible 1.0.4), `faba5b4` (OD-01, Bible 1.0.3), `0339a7d`, `2b198e0` (C-8), `2c433cf` (C-7), `3d69d82` (first checkpoint) and the v1.0 baseline `dca3e88`.
      - The working tree should be clean. There is no remote.
      - Sessions run in git worktrees under `.claude/worktrees/` on branches named `claude/invitationhub-continuation-*`. A session commits only when the owner asks, then fast-forwards `main` (`git -C "<repo root>" merge --ff-only <branch>`). Old session branches that are already merged (for example `claude/invitationhub-continuation-a0dcf2`, `claude/invitationhub-continuation-dab7b7`, `claude/invitationhub-continuation-f3fc88`) can be ignored. If a branch is **ahead of `main`** with a commit you did not make, read its diff and ask the owner before merging. The worktree `modes-1bd481` (branch `claude/mods-88a148`) holds an older uncommitted copy of the T-037/T-038 wave 1 edits, from before the 2026-11-16 review fixes; do not commit from it and do not discard it without the owner's word.
      - If anything else changed that you did not do, stop and ask the owner. This already happened once, on 2026-11-09 at 09:45.
   2. Read this file, then the relevant section of the Bible, then `OWNER_DECISIONS.md`.
3. **Never invent a decision.**
   - Anything not in `OWNER_DECISIONS.md` or an ADR is **not decided**. Ask the owner.
   - Never treat pre-existing or other code as this project's base (ADR-017).
4. **Change control is on.** Any change to the baseline needs an owner decision or an ADR, recorded in the same change in all three places: `OWNER_DECISIONS.md`, the Bible change log and `docs/orchestration/AGENT_COMMUNICATION_LOG.md`. Text corrections get a `C-n` row (C-7..C-11 are the pattern); decisions get `OD-*` or `L-*` rows. When the owner picks against the recommendation, record the choice and note the consequence once (L-30 and OD-08 are examples).
5. **Owner rules (binding, `OWNER_DECISIONS.md`):**
   - **R-1 Nothing hard-coded.** Everything is admin-changeable, can be switched off and is removable. Where the law forbids that (fake discounts, deleting erasure rules), say so plainly.
   - **R-2 One-click gateway switch.** Payment gateways run as a combo, and the admin can switch them without the website stopping.
   - **R-3 Hosting is replaceable.** Providers can change during scaling without affecting website functions.
   - **R-4 Approval before finalising.** One-way-door items (link formats, money flows, providers) are finalised only after the owner's explicit approval.
6. **Verify, don't assume.** Cite file and line numbers. **Canonical files win inside the baseline:** API paths come from `docs/api/ENDPOINT_CATALOGUE_R1.md`, numeric targets from `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`, table and enum names from `docs/database/DATA_MODEL.md` and `schema.draft.prisma`, policy from `OWNER_DECISIONS.md`. Before any phase gate, run a cross-reference check of every cited path, enum value, number and ADR amendment against those files (the C-9 audit of 2026-11-11 found 40 such drifts). The script exists since T-038 e: `python tools/xref_check.py` (read-only, Python 3.12, standard library only; see `tools/README.md`). On 2026-11-16 it reports 72 errors: 51 `MODULE_SPECS.md` ownership-index names (T-038 a), 16 API paths cited outside the catalogue and 5 cited paths that do not exist yet. Fix or explain every one before a phase gate (Bible §19, documentation gate). Check prices, laws and vendor terms against sources (the research is in `docs/payments/GATEWAY_RESEARCH.md` and `docs/devops/HOSTING_COMPARISON.md`). Mark legal items ⚖.
7. **Safety:**
   - Never print or commit `.env`, secrets or `*.db` files.
   - Keep the owner's personal details private.
   - Commit only when the owner asks. Never push without approval; there is no remote yet.
8. **Tooling facts (verified 2026-11-11):**
   - Validate the Prisma draft with `npx --yes prisma@7 validate --schema docs/database/schema.draft.prisma` (Prisma CLI 7.10.1 downloads into the npx cache). The Prisma 5 CLI inside `C:\Users\sagar\Downloads\katha-app` rejects the Prisma 7 datasource block; do not use it.
   - Docker is not installed on this machine. Node 24, pnpm 10, Python 3.12 and git are available.
   - Long edits: write Python scripts with the Write tool and run them; very long shell heredocs fail on Windows (command-line length).

## 2. How to work with the owner

- The owner writes Hinglish. Reply in Hinglish, with file names and code in English.
- Explain first, simply, with pros, cons and an example; then ask. When the owner says "samajh nahi aaya", explain again with a concrete example before asking again.
- Ask one decision at a time, or at most 4 together, always with a recommendation. The owner often answers in their own words, picks against the recommendation (fine: record it and note the consequence once), or asks counter-questions. Answer those before moving on.
- The owner wants everything they decide applied immediately in the files ("saath ke saath changes"), then asked whether to commit.
- **Check the Source column before explaining.** Many requirements come from the original build prompt (source PROMPT in `FUNCTIONAL_REQUIREMENTS.md`), not from the owner. Never present such a feature as the owner's choice or repeat it in an example without saying it is from the prompt; the owner corrected this on 2026-11-11 (comments on photos, L-29). Whenever the gallery comes up, say that it closes with the link lifetime (BR-72) and that only purchased downloads and the thank-you memories view (FR-NTF-07) remain.
- **Grep sweeps are paused (owner instruction, 2026-11-12).** The owner said working from search hit lists was causing wrong reads and writes. Use search only to find which files to open; then read the whole file (for the Bible, the whole section plus the change log) before editing, make every edit from the exact surrounding text, and re-read the edited section afterwards. Read the owner's own words (log row, decision row) before writing any decision. If a full read is too large, split it or tell the owner the cost; never fall back to a sweep silently. Say plainly which files were not read in full.
- The owner asked to run "some tests" after the commits of 2026-11-11; they had not said which. Ask what they want tested (there is no application code yet, so "tests" probably means a review or walkthrough of the documents, or a check of the drafts).
- **Design bar (owner, 2026-11-13).** The owner rejected the first Phase 4 output, a static look sheet, as "simple and generic": they have asked from the start for a world-best 3D animated, scroll-based website. The first design deliverable is a running, scroll-driven 3D prototype of the homepage hero (WebGL / Three.js), checked in the browser with screenshots before the owner sees it. Never show palettes or look sheets first, and ask the owner for 2-3 reference sites before designing. State limits plainly: bespoke 3D models and textures need sourced or generated assets with a licence check (MR-10); guest pages inside WhatsApp are the 2D tier by the baseline (ADR-015, `docs/frontend/design/INTERACTION_AND_3D_SPEC.md` §4), so the 3D wow lives on the homepage and premium templates unless the owner decides otherwise.
- **Usage and time.** The owner's usage is limited and time matters (they complained on 2026-11-13 when a four-agent workflow ran over 12 minutes). Work lean in the main chat, run no multi-agent workflow unless the owner asks, and say what a slow step costs. Coding, UI and design subagents run on Opus 5.5 or Fable 5.2 (set the model on every Agent call), and nothing may bypass a permission prompt.

## 3. Current state (2026-11-16)

- **Product:** InvitationHub.
  - `invitationhub.store`: website, marketplace, host dashboard.
  - `invite.invitationhub.store/{event-slug}/{token}`: guest links.
  - `admin.invitationhub.site` / `partners.invitationhub.site`: staff and influencer portals.
- **Phases 1-3 are done.** Baseline v1.0 is frozen (Bible 1.0.10).
  - ADR-001..015 and ADR-017..020 are accepted; ADR-016 is superseded by ADR-017. ADR-007 has Amendment 5 (UPI intent kept with fallback); ADR-002 has Amendment 6 (host viewer hint cookie, L-27).
  - No application code has been written yet. Everything is documentation, the Prisma draft and the SQL draft.
- **Database draft is complete** (T-035, T-036 done 2026-11-11): 139 of 143 catalogued tables in `docs/database/schema.draft.prisma` (the 4 Better Auth tables come from its CLI in Phase 5), `prisma validate` passes, guards in `docs/database/sql/ledger_and_rls.draft.sql`, every table in `docs/database/ERD.md`, drafting notes and release classification in `DATA_MODEL.md` §14.
- **Phase 4 Design has started** on the owner's go-ahead of 2026-11-13 (`docs/orchestration/TASK_REGISTRY.md`, T-030..T-034). T-030 restarts with a running 3D scroll prototype (§2, design bar). The unfinished look-options canvas of 2026-11-13 (Artifact "InvitationHub Look Options", link in the 2026-11-13 session notes, not opened on 2026-11-16; one of nine boards, "Look A Shahi") is superseded by that direction. T-037 wave 1 and T-038 b, c, e are done and reviewed (C-11); T-037 wave 2, T-038 a and the finance review of J-14 ⚖ remain and need no owner input.
- **Phase 5 preparation** (Bible §25.3), to plan after Phase 4:
  - Oracle Cloud PAYG account, Cloudflare zones for both domains, Cashfree/Razorpay sandbox onboarding;
  - first engineering tickets: the Prisma + RLS spike and the guest-shell edge-cache spike (ADR-002 Amendment 5).
- **R1 scope** is fixed in Bible §3 (release table) and §25.2 (WP-1..WP-15). Requirements are in `docs/product/FUNCTIONAL_REQUIREMENTS.md` (Source and Priority columns).
- **Money:**
  - one template purchase = one event with all its functions, unlimited guests at launch (guest limits per template and pricing change later, from admin), free edits until the guest link lifetime ends (OD-01);
  - two revenue streams (templates, photo downloads); photo download prices are admin-set and changeable at any time (OD-08a); the model is one flat price per event, photos uploaded after the purchase included, the purchased download not tied to the link lifetime, no price adjustment for removed photos (OD-08, 2026-11-12; wording corrected by C-10);
  - shagun goes directly to the host's UPI with no fee (OD-04). The guest page keeps a "Pay with UPI app" intent button with QR / Copy UPI ID fallback and admin failure tracking; NPCI OC-76A makes P2P intent fail in most apps and the owner accepts that (OD-04a). The shagun ledger stays while the host account exists, with three safeguards (OD-12a). Lawful gift-income routes (host-paid feature fee, flat guest service fee, G2 with a licensed PA, PPI partner) are research only (`GATEWAY_RESEARCH.md` §F.5, §G) until the owner decides;
  - gateways Cashfree + Razorpay (+PayU) with a one-click switch (OD-23);
  - influencer commission only for referred hosts, admin-set per influencer, template or campaign, with just-in-time verification and AUTO/MANUAL payouts (OD-09, OD-09a, L-12). No gift cut at launch (C-2).
- **Photo gallery (decided 2026-11-11; T-037 wave 1 propagated it into the product, API and database docs, wave 2 is pending):** photos compressed at upload to an Instagram-like level (L-24); the host sees guest photos locked with a price tag until the download is bought (L-25); the host is notified when guests add photos (L-26); a logged-in host opening a guest link of their own event sees the locked gallery there too, through a privilege-free viewer hint cookie (L-27, ADR-002 Amendment 6). The owner rejected IP blocking, fingerprinting and first-open device binding after explanation; the lock is soft by accepted design and the real protection is the download lock. Moderation (L-28): scan at upload, no host approval, per-photo report button into the staff queue ⚖, uploader self-delete. Likes only, no comments on photos (L-29). The gallery closes with the link lifetime (BR-72). Host notices in-app, by email and by web push at launch (L-30, 2026-11-12; web push limits recorded). L-25a is closed.
- **Hosting:** near-free production on Oracle Always Free with safeguards (ADR-013 Amendment 3) and Cloudflare Pro in front (OD-20). Upgrade triggers lead to M1-HA. RPO is 1 minute strict for all database data, `archive_timeout` 30 s (OD-25).
- **Release slots:** the extended affiliate suite (tiers, leaderboards, bonuses, marketing kit) and the SEO centre are R2 (OD-26).
- **Not part of this project:**
  - the Katha app, moved to `C:\Users\sagar\Downloads\katha-app` (ADR-017);
  - the game folders `amaze-go-3d`, `arrowflow` and `voxel-arrow-escape` in the repo root (git-ignored; Bible assumption A-4).

## 4. What happened from 2026-11-11 to 2026-11-16 (so you do not redo it)

1. OD-01 decided and recorded (`faba5b4`).
2. Photo gallery decisions OD-08a, L-24..L-26 recorded in another session (`a6c137e`), reviewed by the owner and merged (`c09e3b9`).
3. T-035 and T-036: Prisma draft completed and validated, ERD and SQL updated (`c94179f`).
4. The owner pasted an external audit of 45 claims. Every claim was verified against the files: 40 real, 2 already fixed, 3 not defects. Root causes (recorded in the log): detail docs written in parallel on 2026-11-08 without cross-checks; later ADR amendments not re-read; T-029 propagation driven by a digest; C-7/C-8 were decision audits, not contract audits; Agent 06 rate-limited; context pressure.
5. Four decisions taken with the owner (OD-04a, OD-12a, OD-25, OD-26) and all 40 real findings fixed in place as C-9 across 42 files (`96fd4ee`). Re-grep found no stale text left; eight extra stale lines outside the audit list were fixed too.
6. This checkpoint rewritten.
7. (Evening, new session.) The owner asked for a "dynamic" guest link bound to the sending device or IP. Explained why that cannot be built (see the log) and offered host-login detection, the passcode option and a later OTP unlock. The owner chose host-login detection.
8. L-27 recorded: `OWNER_DECISIONS.md` (L-25a question 1 resolved), ADR-002 Amendment 6, Bible 1.0.6, cookie-rule mirrors in eight detail docs, DATA_MODEL setting key, T-037 scope, PROJECT_STATE, log, this file.
9. L-25a question 2 raised. The owner: scan at upload, no host approval, at first no report system; after the legal explanation (complaint route is an IT Rules duty) the owner chose a report button on every photo plus uploader self-delete. Recorded as L-28.
10. The owner corrected Agent 00: they never asked for comments (only likes), and the gallery is not permanent. Agent 00 had repeated "comment" from the prompt-sourced FR-SOC-04 and the L-25 wording. Recorded as L-29 (comments removed), the L-25 row corrected, the error logged, a rule added to §2. Bible 1.0.7.
11. (2026-11-12) L-25a question 3 raised; the owner chose in-app + email + web push at launch (against the recommendation). Recorded as L-30, Bible 1.0.8; L-25a closed; T-037 unblocked.
12. (2026-11-12) OD-08 raised; the owner chose one flat price per event (against the slab recommendation). Recorded with two unobjected defaults; Bible 1.0.9; UJ-07, FR-DL-01, BRD, DISCOVERY_FINDINGS, BLOCKERS, DATA_MODEL updated.
13. (2026-11-12) The owner asked where "until the link lifetime ends" in the OD-08 record came from. It was Agent 00's wording; corrected everywhere as C-10 (download not tied to the link lifetime; uploads close with the link, BR-72).
14. (2026-11-12) On the owner's instruction: items 7-13 committed as `539397d` (22 files), this checkpoint updated and committed, and `main` fast-forwarded to the session branch `claude/invitationhub-continuation-f3fc88`.
15. (2026-11-13) The owner gave the Phase 4 go-ahead (typed `[phase 4 start kro]`) and said "Bulava nahi, sirf naye looks" (the account's existing design system is not InvitationHub's). A look-options canvas was begun (one of nine boards). The owner then rejected the static look sheet as "simple and generic" and restated the ask: a world-best 3D animated, scroll-based website (design bar in §2). The files were not updated that day; the log entries of 2026-11-13 were written on 2026-11-16 from the session transcript.
16. (2026-11-13) T-037 wave 1 and T-038 b, c, d, e were run as a multi-agent workflow; 15 files and a new `tools/` folder were left uncommitted and unreviewed in worktree `modes-1bd481`.
17. (2026-11-16, new session) Git state confirmed (`main` at `bfbd22b`, clean). The 13 Nov work was found, all changed lines were read and checked against the owner's recorded words, `prisma validate` passed and the new cross-reference script was run. Fixes: the `notifications` burst-key index now includes `channel`; BR-93 (children's galleries) no longer claims an owner decision and became an open question; two false positives of the script; one wording slip. The edits were copied into this session's worktree (the `modes-1bd481` copy was left alone) and recorded as C-11, Bible 1.0.10. This checkpoint was updated.

## 5. Open items, in the order to raise them (do not assume answers)

**A. Owner decisions pending (ask one at a time, with explanation and recommendation):**

| ID | Question | Recommendation already given | Where |
|---|---|---|---|
| Design references | Which 2-3 sites do you consider world-best for a 3D, scroll-based website? (The first look sheet was rejected; the owner asked for this from the start.) | Ask first, then build the running 3D hero prototype. If the owner has none, show 3-4 well-known examples in the browser pane to choose from | §2 design bar, `INTERACTION_AND_3D_SPEC.md` |
| Gift income model | Whether to build the host-paid shagun feature fee (pricing-toolkit product) and/or the flat guest service fee, and when | Launch without a fee (OD-04); add the host feature fee first (lowest risk); guest fee in R2 with counsel | `GATEWAY_RESEARCH.md` §F.5, §G |
| BR-93 | Children's events: the earlier default "uploads require approval" disappeared with the host pre-approval mode (L-28); the owner was not asked about that ⚖. Keep it that way, or switch the per-event approval toggle (BR-90) on by default for children's events only? | Toggle on by default for children's events only | `BUSINESS_RULES.md` BR-93, `OWNER_DECISIONS.md` pending table |
| S-12 (FR-INV-11) | Group/family link (INFERRED-SKILL, P2): build it, and in which release? Registered in `PROPOSED_ADDITIONS.md` §3 by T-038 c | Low priority; ask before R2 planning | `PROPOSED_ADDITIONS.md` |

**B. Agent tasks pending:**

| ID | Task | Blocked on | Where |
|---|---|---|---|
| T-037 | Propagate L-24..L-30 into the detail docs. **Wave 1 done and reviewed 2026-11-16 (C-11):** product docs, API, database. **Wave 2 queued:** MODULE_SPECS, QUEUES_AND_JOBS, SECURITY_CONTROLS, DATA_GOVERNANCE, DEVICE_AND_BROWSER_MATRIX, WIREFRAMES, ACCEPTANCE_MATRIX_R1, THREAT_MODEL, LEGAL_REVIEW_QUESTIONS (see the task row). Open design questions from wave 1: where the per-channel host notification preferences are stored (no table yet), admin routes for the new settings keys, the default compression size, the coalescing window | none | `TASK_REGISTRY.md` |
| T-038 | C-9 follow-ups. **Done 2026-11-16:** (b) technical tables catalogued, (c) FR-INV-11 registered as S-12, (e) `tools/xref_check.py` with the documentation gate in Bible §19, (d) existing duplicate-capture guards documented in `LEDGER.md`. **Open:** (a) regenerate the `MODULE_SPECS.md` ownership index from `DATA_MODEL.md` (51 names flagged by the script, for example `gifting_settings`, `gift_status_history`), the finance review of LEDGER J-14 + J-04 ⚖, and the script's other findings (16 API paths cited outside the catalogue, 5 cited paths that do not exist) | none | `TASK_REGISTRY.md` |
| B-04 | Lawyer and CA review not engaged; questions are ready | owner | `docs/security/LEGAL_REVIEW_QUESTIONS.md` |
| ⚖ NPCI | Confirm circular NPCI/UPI/2023-24/OC/76A on npci.org.in before the shagun sheet is built (OD-04a relied on two secondary sources) | Phase 5 | ADR-007 A5 |

**C. Deferred and watch items:**

| ID | Item | Where |
|---|---|---|
| OD-05, OD-06, OD-16, OD-18, OD-19 | Not owner-decided; recommended defaults; deferred to G2, R2, R3 or R4. Confirm with the owner before that release. | Bible §25.4, `BLOCKERS.md` |
| C-1..C-6 | Derived by Agent 00 from the owner's statements during T-029; the owner was not asked about each one directly. | `OWNER_DECISIONS.md` |
| L-R1..L-R3 | Accepted risks to watch | `docs/orchestration/BLOCKERS.md` §D |

## 6. Where everything is

| Need | File |
|---|---|
| Index of all docs | `docs/README.md` |
| Agents, tasks, log, state, blockers, decisions | `docs/orchestration/` |
| Requirements, rules, journeys | `docs/product/` (inferred items and their outcomes: `PROPOSED_ADDITIONS.md`) |
| Architecture, API (canonical paths), modules, jobs | `docs/architecture/`, `docs/api/`, `docs/backend/` |
| Data model (canonical tables and enums), Prisma draft (complete, valid), SQL guards, ERD | `docs/database/` |
| Payments, ledger, tax, gateway research | `docs/payments/` |
| Security, privacy, legal questions | `docs/security/` |
| Frontend, design, AI, analytics | `docs/frontend/`, `docs/ai/`, `docs/analytics/` |
| Tests, DevOps, release, runbooks, backups | `docs/testing/`, `docs/devops/`, `docs/deployment/`, `docs/operations/` |
| Scope audit (why Katha is out) | `PROJECT_SCOPE_AUDIT.md` |
| Cross-reference check script (read-only) | `tools/xref_check.py`, `tools/README.md`, `tools/xref_allowlist.txt` |

## 7. How to resume

Start a **new session** in this folder and say: *"Read CONTEXT_CHECKPOINT.md and continue the InvitationHub project."* The first reply must confirm the git state (§1.2) and name the next step from §5 before doing anything. The natural next step is §5 A, first row (reference sites for the 3D hero prototype), then T-030 as a running prototype (§2, design bar). T-037 wave 2 and T-038 a can run alongside, directly and lean. Phase 4 produces (`TASK_REGISTRY.md`): T-030 visual direction and design system v1, T-031 wireframes and clickable prototype for UJ-01..17, T-032 template section library and per-guest composition prototype, T-033 WebView prototype tests, T-034 affiliate suite feature design.
