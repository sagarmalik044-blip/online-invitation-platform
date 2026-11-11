# Agent Communication Log

Owner: Agent 00. Append-only. Newest entries at the bottom.

Format: `YYYY-MM-DD | from -> to | type | subject | outcome`. Types: `dispatch`, `report`, `request`, `decision`, `conflict`, `review`.

---

2026-11-08 | 00 -> all | decision | Existing Katha code is frozen as the reference implementation during Phases 1-3 | No agent edits `app/`, `components/`, `lib/`, `prisma/`, `legacy/`.
2026-11-08 | 00 -> 00 | report | T-002 baseline | `tsc --noEmit` exit 0; `vitest run` 62/62 pass; build not run (keeps existing `.next`).
2026-11-08 | 00 -> 05+06+10 | dispatch | T-004 backend/data/security audit (read-only) | in progress
2026-11-08 | 00 -> 03+04+09 | dispatch | T-005 frontend/UX/3D/SEO audit (read-only) | in progress
2026-11-08 | 00 -> 07+08 | dispatch | T-006 commerce/AI/legacy audit (read-only) | in progress
2026-11-08 | 00 -> 01+08+10 | dispatch | T-007 India compliance and platform research (web) | in progress
2026-11-08 | 00 -> 01 | dispatch | T-003 product documents; ownership limited to `docs/product/**` | in progress
2026-11-08 | 07+08 -> 00 | report | T-006 commerce/AI/legacy audit | done. Saved to `docs/discovery/T-006-commerce-ai-legacy-audit.md`. Escalations: C-1 gifts settle into the platform account (compliance blocker), C-2 unset DEMO_MODE grants free upgrades, C-8 CSV formula injection.
2026-11-08 | 03+04+09 -> 00 | report | T-005 frontend/UX/3D/SEO audit | done. Saved to `docs/discovery/T-005-frontend-ux-3d-seo-audit.md`. Escalation F-1: the studio opens and autosaves into the wrong event (`params.id` vs `[eventId]`); orchestrator verified it in code.
2026-11-08 | 00 -> owner | request | F-1 is a live data-integrity bug in frozen code | Proposed as a one-line hotfix outside the freeze; awaiting owner go-ahead.
2026-11-08 | 05+06+10 -> 00 | report | T-004 backend/data/security audit | done. Saved to `docs/discovery/T-004-backend-data-security-audit.md`. Escalations: S-1 gift pooling (same as C-1), S-2 demo-mode default, S-3 stored XSS via `javascript:` URLs, S-4 no login throttling, S-20 no `.gitignore`.
2026-11-08 | 00 -> owner | request | Hotfix bundle for live defects in frozen code (F-1, S-2, S-3, C-8, S-20) | Awaiting owner go-ahead; not applied.
2026-11-08 | 01 -> 00 | report | T-003 product discovery | done. 7 files in `docs/product/` (1,246 lines): PRD, BRD, UJ-01..14, 203 FRs across 29 groups, NFRs, BR-01..95, discovery findings (OD-01..16, MR-01..22, CR-01..12, EC-01..18).
2026-11-08 | 00 -> 02 | decision | ADR-015 budgets re-pointed at NFR-FT/NFR-PF values | NFR file is authoritative for numeric targets; ADRs reference it.
2026-11-08 | 00 -> all | decision | Owner-decision IDs unified as OD-01..OD-20 (OD-01..16 from Agent 01; OD-17..20 added by 00) | ADR references updated.
2026-11-08 | 01+08+10 -> 00 | report | T-007 India compliance research | done. Saved to `docs/discovery/T-007-india-compliance-research.md`. Escalation: Route-based shagun splitting likely ineligible (RBI PA Directions Sep 2025; Route payer-payee rule; ₹40 lakh turnover gate).
2026-11-08 | 00 -> 08 | conflict | Prompt requires "platform commission calculation" on gifts; compliance forbids pooling and likely forbids Route split for shagun | Resolved in ADR-007: staged gifting G0/G1/G2; commission engine is built but the % gift commission only switches on at G2. Owner decision OD-04 / B-03.
2026-11-08 | 00 -> 05 | decision | WhatsApp: platform WABA never sends unsolicited invitations ("invitation to a celebration" is a Meta marketing example; opt-in required) | ADR-006: host-assisted by default.
2026-11-08 | 00 -> 08 | decision | Media downloads sold as principal with royalty payable (avoids PA/ECO marketplace model) | ADR-007; CA/counsel to confirm.
2026-11-08 | 00 -> all | decision | Bible v0.9 published with ADR-001..016 (all Proposed) | Next: domain detail docs + reviews (T-010..T-020).
2026-11-08 | 03+04+07+09 -> 00 | report | T-014/T-016/T-017 detail docs + T-020 review | done. 9 files: `docs/frontend/*` (incl. `design/`), `docs/ai/*`, `docs/analytics/*`. Review items R-FE-1..9 recorded in `ARCHITECTURE_REVIEW.md`.
2026-11-08 | 08+10 -> 00 | report | T-012/T-013 detail docs + T-020 review | done. 9 files: `docs/payments/*`, `docs/security/*` (1,352 lines; 36 legal/CA questions). Review items R-PS-1..7 recorded in `ARCHITECTURE_REVIEW.md`.
2026-11-08 | 02+05 -> 00 | report | T-010/T-015 detail docs + T-020 review | done. 7 files: `docs/architecture/*`, `docs/api/*`, `docs/backend/*` (31 modules + table-ownership index). Review items R-AR-1..11 recorded in `ARCHITECTURE_REVIEW.md`.
2026-11-08 | 11+12 -> 00 | report | T-018/T-019 detail docs + T-020 review | done. 12 files: `docs/testing/*`, `docs/devops/*`, `docs/deployment/*`, `docs/operations/*`. Review items R-QO-1..11 recorded in `ARCHITECTURE_REVIEW.md`.
2026-11-08 | 00 -> all | review | T-020 resolutions 1-29 published in `ARCHITECTURE_REVIEW.md` | Amendments appended to ADR-001, 002, 005, 007, 008, 009, 012, 013, 016; Bible bumped to v0.95; OD-21, OD-22 added.
2026-11-08 | 00 -> 01 | dispatch | T-023 align product docs with review resolutions (gift rules G1/G2, WL-05/06, NFR-PR-05, NFR-MT-03, FR-AI-04, FR-SEO, guest domain, OD-21/22) | in progress
2026-11-08 | 06 -> 00 | report | T-011 database docs + T-020 review | done. 6 files in `docs/database/` (2,888 lines; draft Prisma schema passes `prisma validate` on Prisma 5 CLI). Review items 30-37 resolved in `ARCHITECTURE_REVIEW.md`. Follow-ups: ADR-002 A2, Bible §11 trust-safety module, DATA_MODEL blessings → rsvp.
2026-11-08 | 00 -> owner | report | Session paused: usage limit reached | T-023 (Agent 01) may still be finishing; follow-ups above not yet applied.
2026-11-09 | 01 -> 00 | report | T-023 product alignment | done. Gift rules BR-40..49 and FR-GIFT-00..10 rewritten for G0/G1/G2; WL-05/06, NFR-PR-05, NFR-MT-03, FR-AI-04, FR-GST-04, FR-SEO-01..05 updated; guest domain applied; OD-21, OD-22 added.
2026-11-09 | 02+05 -> 00 | report | Follow-up: trust-safety module, dual-token resolver, `tokens.reencrypt` and `trust-safety.sla-check` jobs | done.
2026-11-09 | 06 -> 00 | report | Follow-up: blessings → rsvp; trust-safety tables; taxonomy reference tables; dual token format; legacy alias table removed | done; `prisma validate` passes on the draft.
2026-11-09 | 00 -> all | decision | Canonical guest URL is `https://{guest-domain}/i/{token}` (keeps the path namespace free for `/privacy`, `/report`, short links) | Applied across product, ADR-002 and the Bible.
2026-11-09 | 00 -> all | decision | Phase 2 closed; Phase 3 review resolved; baseline v0.96 awaits owner decisions before freeze to v1.0 | none
2026-11-09 | owner -> 00 | request | Initialise git in the project folder | done. `git init -b main`; root `.gitignore` added (secrets, databases, builds, game folders); 355 files staged-eligible, none secret. No commit made. B-01 resolved.
2026-11-09 | owner -> 00 | request | Forensic provenance investigation of "Katha" (read-only) | done. `PROJECT_SCOPE_AUDIT.md`: Katha is a pre-existing app (2026-10-25); its role as predecessor was an unconfirmed orchestrator assumption; 16 Katha-derived items, 1 Vivaah item, 7 skill items, research and agent inferences identified.
2026-11-09 | owner -> 00 | decision | Katha is out of scope | Recorded as ADR-017 (Accepted). ADR-016 superseded; ADR-002 A2 and §10 withdrawn; ADR-014 §5 withdrawn; MIGRATION_PLAN withdrawn; B-02, OD-17 withdrawn; OD-02, OD-10 redefined; OD-23, OD-24, B-05 added.
2026-11-09 | 00 -> all | decision | Owner-directed corrections executed by 00 across agent-owned docs (ownership override logged here) | 50+ files; inferred requirements moved to `docs/product/PROPOSED_ADDITIONS.md`; FR source tags replace the former Katha state column.
2026-11-09 09:45 | (another session) -> 00 | decision | Hostname layout option 2 (guest links on the main domain, host app on `app.<domain>`) | Recorded then in 21 uncommitted files. Superseded below; text kept as ADR-002 Amendment 3.
2026-11-09 | owner -> 00 | decision | Brand InvitationHub; website `invitationhub.store`; admin/influencer portals on `invitationhub.site`; guest links Model A `invite.invitationhub.store/{event-slug}/{token}` | 09:45 changes reverted to commit 98f2064 and replaced by ADR-002 Amendment 4.
2026-11-09 | owner -> 00 | decision | OD-02 template-only; OD-07 no media-owner share; OD-09 influencer share on all revenue for referred hosts (additive on gifts); AUTO/MANUAL payouts with proof bundle; OD-10 seven languages; sticky language switcher; OD-13 photos only; admin-managed growth hooks; one-click gateway combo; no-hard-coding rule | Recorded in `OWNER_DECISIONS.md`, Bible v0.98, ADR-002/007/010/013, FR, BR, BLOCKERS.
2026-11-09 | 00 -> 00 | report | B-05 Katha code moved to `C:\Users\sagar\Downloads\katha-app` (30 items) | Removal not committed yet.
2026-11-09 | 08 -> 00 | report | T-026 gateway research | Gift % split and host wallet not lawful; lawful option is direct UPI + shagun ledger + separate guest fee; combo Cashfree/Razorpay/PayU-optional.
2026-11-09 | owner -> 00 | decision | OD-04 gifts go direct to host UPI, no gift fee at launch; two revenue streams (templates, photo downloads); OD-23 Cashfree + Razorpay (+PayU); OD-20 start free for testing, then staged growth | Recorded in Bible, ADR-007 A3, OWNER_DECISIONS, BLOCKERS.
2026-11-09 | owner -> 00 | decision | Proposed-additions review round 1-3 (S-01, S-04..S-11, R-02..R-05) and OD-20 near-free Oracle production | Recorded in PROPOSED_ADDITIONS, OWNER_DECISIONS (L-1..L-11, OD-20), ADR-013 A3, Bible.
2026-11-10 | owner -> 00 | decision | Review finished (A-01, A-02, A-05, A-07, A-08, A-09) plus influencer verification, payout fee, login methods, abuse prevention, fraud detection and photo moderation | Recorded in PROPOSED_ADDITIONS, OWNER_DECISIONS L-12..L-23, ADR-014 A2, BLOCKERS, Bible. Next: T-029 propagation, then baseline v1.0 freeze.
2026-11-10 | 00 -> 06 | decision | Ownership override: Agent 06 was rate-limited, so 00 added `price_scopes`, `scoped_prices`, `bundle_items` (ProductKind BUNDLE), `template_qa_runs` and `template_qa_findings` to the DATA_MODEL and Prisma draft | Agent 06 to review the ERD diagram additions on its next activation.
2026-11-10 | 01-12 -> 00 | report | T-029 propagation complete (6 domain agents) | Conflicts resolved as C-1..C-6, plus ADR-002 Amendment 5 (edge-cached guest shells), ADR-007 A4, ADR-008 A3, ADR-009 A3, ADR-014 A3. Prisma draft valid (102 models).
2026-11-10 | 00 -> all | decision | **Baseline v1.0 frozen.** ADR-001..015 and 018..020 accepted; change control on. Phase 4 Design is next (T-030..T-034). OD-01 still open. | none
2026-11-11 | 00 -> all | report | Correction to the entry above: ADR-017 (pre-existing code out of scope) is also Accepted; ADR-016 is superseded by ADR-017 | none
2026-11-11 | owner -> 00 | decision | Fix the errors found in the `CONTEXT_CHECKPOINT.md` audit; commit only on request | Applied as C-7: Bible 1.0.1 (§4 outcomes, OD-09 qualifier), T-027 marked done, T-035 registered, checkpoint corrected; not committed
2026-11-11 | owner -> 00 | decision | Commit the C-7 corrections | Committed; the checkpoint now names the C-7 commit as the latest
2026-11-11 | owner -> 00 | decision | Fix every finding of the 2026-11-11 project audit after a full rescan; do not commit | Applied as C-8: Bible 1.0.2 (stale lines aligned with existing decisions), BLOCKERS OD table, PROJECT_STATE, TASK_REGISTRY (T-021 status, T-035 scope, new T-036, planned-documents list), README files, DISCOVERY_FINDINGS, BRD, PROPOSED_ADDITIONS heading, DEVELOPMENT_STANDARDS, database draft labels, checkpoint. On record: OD-08 open and needed for R1; Prisma draft partial (T-036). No decision changed; not committed
2026-11-11 | owner -> 00 | decision | Commit the C-8 corrections | Committed on branch `claude/invitationhub-continuation-a0dcf2` (not merged to `main` yet); the checkpoint now names the C-8 commit as the latest
2026-11-11 | owner -> 00 | decision | Merge the C-8 commit into `main` | Fast-forwarded `main` to `2b198e0`; the checkpoint no longer says the branch is unmerged
2026-11-11 | owner -> 00 | decision | OD-01: guests unlimited at launch, guest limits per template and pricing to change later (noted); free edits until the link lifetime ends, then the promo page stays | Recorded as OD-01b and OD-01c in `OWNER_DECISIONS.md`, Bible 1.0.3, BLOCKERS, checkpoint, PROJECT_STATE, BRD, DISCOVERY_FINDINGS. OD-01a (number of events) still open; not committed
2026-11-11 | owner -> 00 | decision | OD-01a: one template purchase covers one event, including all its functions | OD-01 closed (a, b, c). Recorded in `OWNER_DECISIONS.md`, Bible 1.0.3, BLOCKERS, checkpoint, PROJECT_STATE, BRD, DISCOVERY_FINDINGS, PRD A-04; not committed
2026-11-11 | owner -> 00 | decision | Commit the OD-01 record and merge it into `main` | Committed and fast-forwarded to `main`; the checkpoint names it as the latest commit
