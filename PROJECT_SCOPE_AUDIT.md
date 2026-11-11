# PROJECT SCOPE AUDIT: provenance of "Katha" and other inherited requirements

| | |
|---|---|
| Date | 2026-11-09 |
| Requested by | Business owner |
| Performed by | Agent 00 (orchestrator) |
| Mode | **Read-only investigation.** This file is the only file created. No file was modified, moved or deleted. No Katha reference was removed. |
| Status | Findings as of 2026-11-09. **Update:** on 2026-11-09 the owner ruled Katha out of scope, and the corrections in section 8 D were applied (ADR-017, `docs/product/PROPOSED_ADDITIONS.md`). The findings below describe the state *before* those corrections. |

---

## 1. Summary

1. **"Katha" was not invented during the architecture work.** It is the name of an **existing, working application** that was already in this folder when the engagement started. Its files are dated 2026-10-25, two weeks before this engagement began on 2026-11-08. The application itself replaced an even older prototype named **"Vivaah 3D"** (dated 2026-09-24, archived under `legacy/`).
2. **What the architecture work did introduce was a decision: to treat Katha as this project's predecessor.** The plan migrated Katha's code and data and kept some of its features and behaviours, including the guest-link compatibility the owner flagged. The owner never confirmed that Katha belonged to this project. That assumption was never written down as one.
3. **Two other sources also added requirements the owner never approved:**
   - the invitation-platform guidance skill I loaded at the start (the source of, among others, video invitations, multi-ceremony access, link permanence and the R1 exit criteria);
   - the India compliance research, which changed the approved gift-commission requirement.
4. **The core architecture can stand without Katha.** Section 6 shows which parts are independent and which parts depend on Katha. Section 8 D lists the corrections needed to follow only the approved vision.

## 2. Method

- **Scope:** every file in `C:\Users\sagar\Downloads\New folder`, including hidden folders.
  - `.git` metadata was scanned; compressed objects were skipped, because they duplicate the working tree.
  - Also scanned: `.next/`, `node_modules/`, `.opencode/`, `legacy/`, the three game folders, binary files (scanned as bytes) and `.env`. Values in `.env` are redacted.
- **Patterns:** case-insensitive `katha` and `vivaah`, plus the Katha guest-link format:
  - `?g=`, `Guest Lens`, `tokenHash` / `tokenEnc`, `randomToken(`
  - `144-bit`, `base64url`, the demo token `demo-guest-rohan`
  - `legacy token` / `legacy link`, `/i/{slug}` / `/i/[slug]` / `/i/{eventSlug}`
- **Classification by file timestamp** against the engagement start (2026-11-08 00:00 UTC):
  - **pre-existing**: older than the engagement;
  - **session-created**: created or edited during this engagement;
  - **build / dependency artifact**: `.next`, `node_modules`, `dist`, `*.tsbuildinfo`;
  - **unrelated project**: the three game folders;
  - **git metadata**.

  The session-created set was cross-checked against my own record of every file written in this engagement. The two match.
- **Tooling:** a read-only Python scan whose results are reproduced in Appendix A, plus targeted searches of the new documentation.
- **Limitations:**
  - File timestamps can be altered, so they are strong evidence, not proof.
  - Git history cannot show origin: the repository was initialised today, and its only commit (`d925e28`) was made at the owner's request today.
  - Nothing in the workspace identifies who wrote Katha or Vivaah 3D.

## 3. Q1: Where did the term "Katha" originate?

It originates in the **pre-existing Katha application code**. The earliest and most explicit occurrences, all pre-existing:

| Evidence | File : line | Timestamp |
|---|---|---|
| Product title: "Katha — the living invitation for every celebration" | `README.md:1` | 2026-10-25 07:22 |
| Self-description: "This is an original product and codebase. It is not a clone of Joy Invite…" | `README.md:7` | 2026-10-25 07:22 |
| "Katha is a working name. To rename it:" | `README.md:236` | 2026-10-25 07:22 |
| Package name `"name": "katha"` | `package.json:2` | 2026-10-25 07:23 |
| Schema header "Katha — portable Prisma schema." | `prisma/schema.prisma:1` | 2026-10-25 |
| "The production app is the new `Katha` platform in /app, /components, /lib and /prisma." | `legacy/README-ARCHIVE.md` | 2026-10-25 05:10 |
| App name and email sender settings | `.env.example`, `.env` (values redacted) | 2026-10-25 |
| Demo data containing the name (binary SQLite file) | `prisma/dev.db` | 2026-10-25 |
| Compiled into the old build output | `.next/**` | 2026-10-25 |

**How it entered this engagement:** at task T-001 (workspace inspection, 2026-11-08), I read `README.md` and `package.json` and reported "I found an existing Next.js app ('Katha')". From then on the name was carried into every audit, ADR and document. Neither I nor any agent coined it.

## 4. Q4: What is Katha?

| Question | Finding | Evidence |
|---|---|---|
| An older project? | **Yes, in the sense that it predates this engagement.** Built on 2026-10-25 between about 04:28 and 07:43 (59 files under `app/`, 53 components, 23 library modules, Prisma schema, 9 test files, 43 QA screenshots). | Timestamps in section 7 |
| An existing application? | **Yes.** A complete, working Next.js 14 application. It type-checks and its 62 unit tests pass (verified 2026-11-08). | T-002 |
| A copied repository? | **Not determinable, and there is no direct evidence of copying.** There was no `.git` folder before today and there are no nested repositories. `legacy/README-ARCHIVE.md` mentions "the repository root", so the folder may once have been a repository, or the word was used loosely. An agent-tool skills folder (`.opencode/skills/`, MIT-licensed animation and design skills, timestamp 2026-10-25 04:28, minutes before the first Katha files) suggests Katha was generated with the OpenCode agent tool. That is an inference, not proof. | Section 7 |
| An assumption introduced during my architecture work? | **The name and the code: no.** **The role "Katha is this project's existing implementation, to be migrated": yes.** That role was my interpretation (section 5). | Sections 5, 6 |
| Related older project | **Vivaah 3D** (`legacy/`, from 2026-09-24): an earlier 3D invitation prototype that Katha replaced. Its database schema survives as the only migration file, `prisma/migrations/20260924085950_init/migration.sql`. | `legacy/README.md`, `legacy/README-ARCHIVE.md` |
| Other projects in the folder | Three unrelated games (`arrowflow/` 2026-10-21, `amaze-go-3d/` and `voxel-arrow-escape/` 2026-10-22). They contain no Katha or guest-link references and influenced nothing. | Scan |

## 5. How Katha came to be treated as this project's predecessor

The master build prompt (section 16) instructed:

- "Inspect the existing repository and available tools."
- "Identify existing implementations."
- "Do not overwrite existing working code or configurations without inspecting them."
- "Do not create duplicate systems where existing functionality can be safely reused."

I read these as meaning that the existing code in the folder *was* this project's starting point. On that basis I wrote:

- "It is the reference implementation and is migrated by strangler (ADR-016), not discarded" (Bible §1);
- ADR-016 ("Migration strategy from the existing Katha application");
- every follow-on decision listed in section 6.

**This was an unconfirmed interpretation.** The prompt's instructions permit reuse only "where existing functionality can be safely reused". They never say the existing app belongs to this project, and they never ask to keep its features, links or customers. I never asked the owner whether Katha was in scope. The Bible's assumption list (A-1..A-5) does not record "Katha is this project's predecessor". Only the narrower A-2 ("Katha has no production customers… yet") appears, and it already presumes Katha's role.

## 6. Q5 and Q6: Provenance of every inherited element

Key to the columns:

- **Source**: KATHA (existing app), VIVAAH (legacy prototype), SKILL (the invitation-platform guidance skill loaded on 2026-11-08), RESEARCH (compliance research T-007), AGENT (proposal by an agent or the orchestrator).
- **Kind**: BR (business requirement), ARCH (architecture decision), DISC (technical discovery about existing code), IMPL (reuse of existing implementation).
- **How it entered**: "Discovered" means found in existing code. "Introduced" means written into new documentation.

### 6.1 Elements inherited from Katha

| ID | Element | Original source | Where it appears in the new docs | Kind | How it entered | Status today | Owner-authorised? |
|---|---|---|---|---|---|---|---|
| K-01 | **Brand "Katha"** used as the new platform's working name | `README.md:1,236`, `package.json:2` | Bible title line 3; `PRD.md` A-07; `DISCOVERY_FINDINGS.md` OD-11; ADR-016 title; many documents | BR | Introduced (name carried over) | OD-11 still open | **No** |
| K-02 | **Guest-link compatibility.** Katha's `/i/{slug}?g={token}` URLs redirect; 144-bit base64url tokens remain a valid second format; old encrypted copies are re-encrypted. *(This is the statement the owner flagged.)* | `lib/crypto.ts:32` (`randomToken(18)`), `lib/invite.ts:266` (`?g=`), `prisma/schema.prisma` Guest `tokenHash`/`tokenEnc` | ADR-002 §10 and Amendment 2; `MIGRATION_PLAN.md:43-44,65`; `ENDPOINT_CATALOGUE_R1.md:155`; `MODULE_SPECS.md` (invitations); `KERNEL.md`; `QUEUES_AND_JOBS.md:67` (`tokens.reencrypt`); `FR-INV-01`; `PRD.md:57`; Bible OD-17 | ARCH (from DISC) | Introduced. See trace in section 6.4 | Marked **"Accepted"** by the orchestrator in `ARCHITECTURE_REVIEW.md` #30 | **No** |
| K-03 | **Migration of Katha** into the new monorepo: strangler pattern, code moved to `apps/web`, SQLite → Postgres data copy, Next 14 → 16 upgrade of Katha, conversion of Katha's QA scripts | Whole Katha codebase | ADR-016 (+ Amendment 1); Bible §1, §25.1 Phase 5; `MIGRATION_PLAN.md`; `RELEASE_PROCESS.md` / `ACCEPTANCE_MATRIX_R1.md` regression rows | ARCH | Introduced | Proposed | **No** |
| K-04 | **Migration of Katha users' passwords** (scrypt verifier, re-hash to argon2id) | `lib/crypto.ts:13-19` | ADR-014 §5; `KERNEL.md:211`; `MIGRATION_PLAN.md:23` | ARCH / IMPL | Introduced | Proposed | **No** |
| K-05 | **Grandfathering Katha's paid customers** and keeping their public pricing promises ("no subscriptions, no per-guest fees") | `README.md` Plans section, `lib/plans.ts` | Bible §2 (lines 83-84), OD-02 default; `BRD.md` CF-09, R-09; `MIGRATION_PLAN.md:29`; `ACCEPTANCE_MATRIX_R1.md` A01-13 | BR | Introduced | Proposed default | **No** |
| K-06 | **Katha's plan mechanics carried forward** as entitlements: guest caps of 25/300/3000 and watermark | `lib/plans.ts` | `BRD.md` CF-05, CF-06, RS-04; OD-02 default; `MIGRATION_PLAN.md:29` | BR | Introduced (proposed) | Owner decision OD-02 | **No** (marked as a decision, but the default leans on Katha) |
| K-07 | **Check-in desk and QR guest passes** kept as an R1 requirement. The prompt does not mention check-in. | `app/checkin/**`, `components/dashboard/checkin-desk.tsx` | MR-08, CF-10, `FR-EVT-05`, UJ-14, `PRD.md:61`, Bible §4 and §6, `ENDPOINT_CATALOGUE_R1.md` §11 ("kept from Katha"), `DATA_MODEL.md` `check_ins` | BR | Introduced (from DISC) | Listed as R1 | **No** |
| K-08 | Guest fields from Katha: sides, plus-ones, meal preference, party size | `prisma/schema.prisma` Guest/Rsvp | `FR-GST-01`, `FR-RSVP-01`, `BR-81` (marked EXISTS) | BR | Introduced (from DISC) | P1 | **No.** The prompt asks for "relevant RSVP information" only. |
| K-09 | **Katha's visual language** (warm paper, ink, vermilion, marigold, Fraunces serif, Devanagari flourishes) as the starting point of the new design system | `tailwind.config.ts`, `app/globals.css`, `components/**` | `DESIGN_SYSTEM.md:11,72`; Bible §10 ("migrated from Katha's editorial language") | ARCH (design) | Introduced | Proposed | **No.** The prompt asks only for premium, modern and elegant. |
| K-10 | **Katha's 8 designs** as the pilot templates | `lib/templates.ts`, `components/art/template-art.tsx` | ADR-016 §6; Bible §25.2 WP-1; `ACCEPTANCE_MATRIX_R1.md` A02-12 | BR / ARCH | Introduced | Proposed | **No** |
| K-11 | Katha's event-type list (nikah, housewarming, corporate) seeded into the new `event_types` table so Katha events "map losslessly" | `lib/templates.ts` / `prisma/schema.prisma` Event.type | `DATA_MODEL.md:106` | ARCH | Introduced | Draft | **No** |
| K-12 | **Vendor and technology continuity:** Next.js, Prisma, Razorpay ("existing integration"), OpenAI fallback adapter ("existing integration"), Resend email, `wa.me` sharing, the token hash + AES-GCM pattern, zod schemas | `package.json`, `lib/razorpay*.ts`, `lib/ai.ts`, `lib/email.ts`, `lib/whatsapp.ts`, `lib/crypto.ts`, `lib/validation.ts` | ADR-001, ADR-002, ADR-007, ADR-011, Bible §14 (line 437), `AI_ARCHITECTURE.md:62`, T-004 §4 reuse list | ARCH / IMPL | Introduced. Each choice can be justified on its own, but its stated provenance is Katha. | Proposed | Engineering choices are within delegated authority. **Razorpay as the payment vendor is a business choice that was not authorised.** |
| K-13 | **Requirements framed relative to Katha:** 48 functional requirements are marked EXISTS or PARTIAL against Katha. Integration status lists "Existing Katha capabilities". | Katha code | `FUNCTIONAL_REQUIREMENTS.md` (status column), `INTEGRATION_STATUS.md` | DISC framing | Introduced | Present | **No** (framing only, but it implies Katha is the baseline) |
| K-14 | **Launch languages English + Hindi** (OD-10 default), partly because Katha ships an English/Hindi studio option and a Devanagari font | `components/studio/studio-editor.tsx:776-785`, `app/layout.tsx` fonts | OD-10, Bible §10, A-1 | BR | Introduced (proposed default) | Owner decision | **No.** The prompt says "India-focused launch" and "multiple languages", but not which languages. |
| K-15 | **Hotfix bundle for Katha's live defects** (studio wrong-event bug, demo-mode default, `javascript:` XSS, CSV injection, gift pooling) treated as a blocker of this project | Katha code (T-004 / T-005 / T-006 findings) | Blocker B-02; ADR-016 step 1; Bible §25.3 | DISC | Discovered (accurate technical findings) | Proposed; not applied | Discovery is legitimate. **Treating it as this project's work is unauthorised** if Katha is out of scope. |
| K-16 | Katha's real-money gift records routed to a read-only archive during migration | `prisma/schema.prisma` Gift | `MIGRATION_PLAN.md`, `ARCHITECTURE_REVIEW.md` #35 | ARCH | Introduced | Accepted by the orchestrator | **No** |

### 6.2 Elements inherited from the Vivaah 3D prototype (`legacy/`)

| ID | Element | Source | Where it appears | Kind | Status | Owner-authorised? |
|---|---|---|---|---|---|---|
| V-01 | Rule: "influencer commission only on template sales; gifts carry a platform-only fee" | `legacy/src/payments/commission.ts:5-25` | T-006 §4 ("Keep the rule"); OD-09 default "never gifts"; `PAYMENT_ARCHITECTURE.md` | BR | Proposed default | **No.** The prompt says commissions apply to "verified eligible purchases" and does not define eligibility. |
| V-02 | Legacy schema (coupons, influencer profile, separate sale/gift ledgers, payout) used as design input | `legacy/schema.prisma`, `prisma/migrations/20260924085950_init/migration.sql` | T-006 §4–5 ("design input only"); `MIGRATION_PLAN.md:7` (stale migration archived, never applied) | ARCH (input) | The new ledger and commission model is a fresh design and rejects the legacy structures | n/a (input only) |
| V-03 | Ideas: tradition taxonomy, `trending` flag, "GLB + timeline JSON" template package | `legacy/src/data/templates.ts` | T-005 §6 ("ideas only"). ADR-003's "templates are data" came mainly from the SKILL (6.3). | ARCH (input) | Weak influence | n/a |
| V-04 | Legacy 3D, admin and influencer pages | `legacy/src/3d/*`, `legacy/app/*` | `FRONTEND_ARCHITECTURE.md:235` ("Discard") | DISC | Rejected | n/a |

### 6.3 Requirements added from sources other than the owner (not legacy, but also not approved)

| ID | Element | Source | Where it appears | Owner-authorised? |
|---|---|---|---|---|
| S-01 | **"A sent link is forever"** (link permanence, version pinning, friendly pages instead of 404). This principle also motivated keeping Katha links (K-02). | SKILL principle 5 | MR-05, ADR-002 §4–5, BR-71..77 | **No** (the prompt only asks for revocable, regenerable links) |
| S-02 | Video invitations | SKILL | MR-01, OD-13 | **No** (recommended out of scope) |
| S-03 | Per-guest link-preview (Open Graph) cards | SKILL | MR-02, FR-INV-05, ADR-002 §8 | **No** |
| S-04 | WhatsApp/Instagram in-app browser compatibility layer | SKILL | MR-03, FR-INV-12, NFR-CP-02, ADR-015 | **No** (a strong engineering need, but not an approved requirement) |
| S-05 | Multi-ceremony events with per-guest ceremony access (mehendi, sangeet, …), in the data model from R1 | SKILL | MR-04, FR-EVT-03, FR-GST-09, FR-RSVP-03 | **No** |
| S-06 | Opt-out and suppression list; Indic name transliteration; post-event memories; asset/font/music licensing registry; template QA matrix | SKILL | MR-06, MR-07, MR-09, MR-10, MR-17 | **No** |
| S-07 | **R1 exit criteria** (50 guests from CSV, 300 opens in 2 minutes, restore drill, real-device WhatsApp tests) and the P0..P3 phase model mapped to R1..R4 | SKILL `build-phases.md` | Bible §25.2, `ACCEPTANCE_MATRIX_R1.md` X-1..X-7 | **No** |
| S-08 | "Templates are data", the cache-first resolver split, personalization fallbacks | SKILL | ADR-003, ADR-002 §7 | Engineering decisions within delegated authority |
| R-01 | **Gift commission changed** from "configurable platform commission" (approved) to staged gifting: G0 off, G1 direct UPI plus a flat fee, G2 % commission only after approval | RESEARCH T-007 (RBI PA Directions, Razorpay Route rules) | ADR-007, Bible §2/§14, BR-40..49, FR-GIFT-00..10 | **No.** Flagged as OD-04, but the documents already present the staged model as the design. |
| R-02 | Compliance-driven controls: DPDP notice/consent/rights, IT Rules takedown SLAs, 30-day lowest reference price, WhatsApp opt-in limits on bulk sending, DLT, CERT-In | RESEARCH | ADR-006, ADR-008 §5, ADR-009, `DATA_GOVERNANCE.md`, `INCIDENT_RESPONSE.md` | Legal constraints, not business requirements. The prompt asks to evaluate them. Their effect on features (e.g., host-assisted sending only) needs owner and counsel acceptance. |
| A-01 | Agent-proposed features: co-hosts, calendar/RSVP reminders, viral "create your own" loop, short-link domain, abuse reporting, AI-crawler policy (OD-21), human on-call (OD-22) | AGENT | MR-16, MR-18..21, OD-21, OD-22 | **No** (proposals) |
| A-02 | Numeric defaults: 180-day guest retention, 7-day refund window, edits until event + 30 days, 13-month analytics retention, a flat gifting fee | AGENT | BR catalogue, ADR-009, OD defaults | **No** (labelled PROPOSED, still unapproved) |

### 6.4 Forensic trace of the flagged statement

*"Existing Katha guest links stay valid alongside the new link format."*

| Step | Date | Actor | Event | Source |
|---|---|---|---|---|
| 1 | before 2026-11-08 | Katha code | Generates 144-bit base64url tokens and URLs `/i/{slug}?g={token}` | `lib/crypto.ts:32`, `lib/invite.ts:266` |
| 2 | 2026-11-08 | Agents 05/06/10 (T-004) | Discovered and described the token design; judged it sound | `docs/discovery/T-004-backend-data-security-audit.md` |
| 3 | 2026-11-08 | Orchestrator | Wrote ADR-002 §10, "Backward compatibility: legacy links keep resolving… for as long as legacy links exist". Influenced by the SKILL principle "a sent link is forever". | ADR-002 |
| 4 | 2026-11-08 | Orchestrator | Asked the owner OD-17 ("were real links sent?"), but set the default "Assume no; keep legacy redirect anyway" | `BLOCKERS.md`, Bible §25.4 |
| 5 | 2026-11-08 | Agent 06 (T-011 review) | Recommended accepting Katha tokens as a second valid format | `ARCHITECTURE_REVIEW.md` #30 |
| 6 | 2026-11-09 | Orchestrator | Marked #30 **"Accepted"** and wrote ADR-002 Amendment 2. Asked Agents 02/05/06 to propagate it. **No owner approval was sought.** | ADR-002 A2; `MIGRATION_PLAN.md`; `ENDPOINT_CATALOGUE_R1.md`; `MODULE_SPECS.md`; `KERNEL.md`; `QUEUES_AND_JOBS.md` |
| 7 | 2026-11-09 | Orchestrator | Summarised it to the owner as "Existing Katha guest links stay valid alongside the new link format" | Conversation |

**Conclusion:** the statement reflects an orchestrator decision built on two unapproved premises: that Katha is this project's predecessor, and that its links must be honoured. It is not an approved business requirement.

## 7. Q2 and Q3: Inventory of occurrences

| Category | Files with matches | `katha` occurrences | `vivaah` occurrences | Guest-link-format occurrences |
|---|---:|---:|---:|---:|
| Pre-existing (before 2026-11-08) | 105 | 282 | 6 | 183 |
| Session-created (this engagement) | 43 | 115 | 2 | 68 |
| Git metadata (created 2026-11-09 by the initial commit) | 4 | 5 | 0 | 2 |
| Build / dependency artifacts (`.next`, `node_modules`, …) | 390 | 13875 | 0 | 6216 |
| Unrelated game projects (own source files) | 0 | 0 | 0 | 0 |

Notes:
- Section 3 shows timestamps in local time (IST, UTC+05:30). Appendix A shows them in UTC.
- Guest-link-format occurrences count these patterns: `?g=`, `Guest Lens`, `tokenHash`/`tokenEnc`, `randomToken(`, `144-bit`, `base64url`, `demo-guest-rohan`, `legacy token/link`, and `/i/{slug}`-style routes.
- Binary files (for example `prisma/dev.db`) and minified build output are listed with match counts only.


The complete file-and-line list is in **Appendix A**.

- **Build and dependency artifacts** are listed with match counts only (Appendix A.4). They split into two groups:
  - Generated from the pre-existing Katha code, so they add no new provenance: `.next/`, `node_modules/.prisma/` (Prisma client generated from Katha's schema), `node_modules/.package-lock.json` (package name `katha`), `tsconfig.tsbuildinfo`.
  - **Generic false positives in third-party libraries**, unrelated to Katha: every other `node_modules` and `dist` match (e.g., the word `base64url` in `zod`, `jose` and `playwright-core`; `?g=` inside minified regexes; `tokenHash` in OIDC libraries).
- **Unrelated projects:** the three game folders' own source files contain no Katha or guest-link references. The only matches inside them are the generic library false positives in their `node_modules/` and `dist/`, counted under build artifacts.

## 8. Answers

### A. Was this architecture designed independently for the new project?

**Partly, not fully.**

- **Independent of Katha:** the core design. That covers the modular monolith and central API, the 28-module map, the data model and double-entry ledger, the security, analytics, AI, media and infrastructure designs, the feature-management and testing strategies. These come from the master prompt plus engineering judgment and would be the same without Katha.
- **Shaped by Katha:** the delivery plan and several decisions were explicitly framed as an evolution of Katha:
  - ADR-016 migration;
  - legacy link compatibility;
  - user and data migration;
  - grandfathering;
  - retained check-in and RSVP fields;
  - the design language and pilot templates;
  - the "EXISTS / PARTIAL" requirement framing.

### B. Did any legacy project's requirements or implementation influence it?

**Yes.**

- **Katha influenced:** business requirements K-01, K-05..K-08, K-10 and K-14; architecture decisions K-02..K-04, K-09, K-11, K-12 and K-16; and the framing K-13 and K-15.
- **Vivaah 3D influenced:** one business rule (V-01, commission never on gifts) and some design input (V-02, V-03). Its code was rejected.
- **No code was copied, modified or merged.** All work in this engagement is documentation. The new draft schema and contracts are new designs, but they contain Katha-specific migration and compatibility provisions (K-02, K-04, K-11, K-16).

### C. Which requirements were inferred without the owner's authorisation?

- **Inferred from Katha:**
  - K-01 brand name;
  - K-02 legacy guest-link compatibility (the flagged item);
  - K-03 Katha migration;
  - K-04 password migration;
  - K-05 grandfathering and preserved pricing promises;
  - K-06 guest caps and watermark as entitlements;
  - K-07 check-in and QR passes;
  - K-08 sides, plus-ones and meal preferences;
  - K-09 design language;
  - K-10 pilot templates;
  - K-11 event-type list;
  - K-12 Razorpay as the vendor;
  - K-14 English + Hindi;
  - K-15 Katha hotfixes as project blockers;
  - K-16 gift archive.
- **Inferred from Vivaah 3D:** V-01.
- **Inferred from the guidance skill:** S-01..S-07.
- **Changed by compliance research:** R-01 (staged gifting replaces the approved configurable gift commission, pending counsel). R-02's feature-level effects.
- **Proposed by agents:** A-01, A-02.

Technology choices (stack, monorepo, API service, auth library, hosting options) are engineering decisions made under the authority granted in the prompt ("reversible, documented engineering decisions"). They are not counted here, except Razorpay (K-12), because a payment vendor is a business choice.

### D. What needs to be corrected so the project follows only the approved vision?

**Proposed corrections (applied on 2026-11-09 after the owner's decision, ADR-017; kept here as the audit's record).**

1. **Decide Katha's status first.** Everything else depends on it. Options:
   - (a) **Out of scope:** the new platform is built fresh and ignores Katha.
   - (b) **Reference only:** Katha's defects and lessons stay as read-only technical notes, with no migration, compatibility or feature carry-over.
   - (c) **Predecessor:** keep the migration.

   Based on the owner's statement, **recommended: (a) or (b).**
2. **If (a) or (b), supersede the Katha-dependent decisions.** These are new ADRs, not silent edits:
   - ADR-016 becomes "New build; no migration".
   - ADR-002 §10 and Amendment 2 are removed: single token format, no legacy redirects, `tokens.reencrypt` kept only for key rotation.
   - ADR-014 §5 is removed (no scrypt migration).
   - `docs/database/MIGRATION_PLAN.md` is withdrawn, along with the `ARCHITECTURE_REVIEW.md` items #30, #35 and #37.
   - OD-17 and blocker B-02 are dropped from this project. B-02 can become a separate note for whoever runs the Katha app.
3. **Strip Katha-derived business requirements**, or move them into a "Proposed additions — awaiting approval" register:
   - brand name (use a neutral placeholder until OD-11);
   - grandfathering and pricing promises;
   - guest caps and watermark defaults;
   - check-in and QR passes;
   - sides, plus-ones and meal fields;
   - English + Hindi default;
   - Katha event types;
   - Katha pilot templates;
   - Katha design language as the baseline (Agent 03 restarts the design direction from the prompt);
   - Razorpay as vendor (becomes an explicit owner decision).
4. **Reframe the requirements documents.**
   - Replace the EXISTS / PARTIAL status column (48 rows) with NEW.
   - Remove "Existing Katha capabilities" from `INTEGRATION_STATUS.md`.
   - Remove Katha references from the Bible §1, §2, §10, §14, §25.
   - Remove the Katha-specific regression rows in `ACCEPTANCE_MATRIX_R1.md` (A01-13, A02-12) and the Phase 5 tasks that move or upgrade Katha.
5. **Separate approved from inferred requirements everywhere.** Add a provenance tag to every FR, BR, NFR and ADR:
   - `PROMPT` (approved by the master prompt)
   - `OWNER` (approved later)
   - `INFERRED-SKILL`, `INFERRED-RESEARCH`, `INFERRED-AGENT`
   - `INFERRED-LEGACY` (only if option (c) is chosen)

   Move every non-PROMPT/OWNER item (S-01..S-07, A-01, A-02, V-01) into the proposal register for an explicit approve or reject.
6. **Restate the gift requirement correctly.** The approved requirement is "configurable platform commission through a compliant settlement architecture". Staged gifting (R-01) is a *proposed compliance path*, presented as OD-04 with counsel input, not as the adopted design.
7. **Repository hygiene.** The initial commit `d925e28` contains both the Katha app and the new documentation. Options:
   - keep the history and move Katha into a clearly separate folder or repository in a follow-up commit;
   - or start the new platform in a fresh repository that holds only the new documentation.

   No history rewrite is needed unless the owner wants one.
8. **Record the assumption that caused this.** Add an entry to the assumption register and the decision log: "The existing code in the folder was assumed to be this project's predecessor without owner confirmation (2026-11-08); corrected on <date> per owner decision." The orchestrator will in future confirm the scope of any pre-existing code before building on it.

---

## Appendix A: Every occurrence (file : line)

Generated by a read-only scan on 2026-11-09. Lines from `.env` show the key only. Lines longer than 170 characters are truncated.

### A.1 Pre-existing files (existing Katha / Vivaah code and configuration)

**`.env`** (modified 2026-10-24 23:44 UTC; katha: 3)

```text
    5: NEXT_PUBLIC_APP_NAME=<value redacted>
   18: EMAIL_FROM=<value redacted>
```

**`.env.example`** (modified 2026-10-25 01:52 UTC; katha: 4)

```text
    1: # Copy to .env and fill what you have. Katha runs in demo mode without paid keys.
    7: NEXT_PUBLIC_APP_NAME="Katha"
   17: EMAIL_FROM="Katha <hello@katha.events>"
```

**`Dockerfile`** (modified 2026-10-25 01:52 UTC; katha: 3)

```text
    2: # Katha production image: Next.js 14 + Prisma + SQLite on a persistent volume.
   21: ENV DATABASE_URL=file:/tmp/katha-build.db
   32: ENV DATABASE_URL=file:/app/data/katha.db
```

**`README.md`** (modified 2026-10-25 01:52 UTC; katha: 8, query-token ?g=: 2, Guest Lens: 3, 144-bit: 1, demo guest token: 2, /i/{slug} route: 2)

```text
    1: # Katha — the living invitation for every celebration
    5: Katha is a complete invitation platform for Indian celebrations: weddings, nikah, engagements, birthdays, anniversaries, baby showers, housewarmings, corporate evening...
   16: | Guest Lens | A private, tokenised link for every guest: their name, plus-one allowance, meal choice, RSVP state and guest pass |
   90: | Email | `demo@katha.events` |
   93: | Personal invite | `/i/aarav-weds-meher-demo?g=demo-guest-rohan-2026` |
   94: | Guest pass | `/checkin/demo-guest-rohan-2026` |
  108: | Katha Free | ₹0 | 25 | Yes, quiet | Every core tool |
  112: The full invitation, Guest Lens links, RSVP, wishes, gifting, QR passes and check-in desk are available on **every** plan. Paid plans add reach and remove the watermar...
  124: | `/i/[slug]` | Public living invitation (noindex) |
  125: | `/i/[slug]?g=<token>` | Personalised Guest Lens invite |
  160: - Guest tokens are 144-bit random values.
  195: Katha is designed to boot with **no paid keys**. Every integration has a labelled fallback.
  236: Katha is a working name. To rename it:
  245: There is no brand name hidden in a compiled asset; a search for `Katha` and `katha` finds every remaining string.
```

**`app/about/page.tsx`** (modified 2026-10-25 01:24 UTC; katha: 11, query-token ?g=: 1, Guest Lens: 2, demo guest token: 1)

```text
   14: title: 'Why Katha',
   16: 'Katha is a living invitation platform built in India for every celebration — not a wedding template with a birthday page attached. Read the thinking behind the produc...
   19: title: 'Why Katha exists',
   39: body: 'Katha became a full host workspace: personal guest links, meal counts, wishes, gifting, check-in — for every kind of Indian celebration, not just weddings.'
  102: Katha is a living invitation platform for Indian celebrations, built by a small
  187: <span className="italic-accent text-vermilion">Katha.</span>
  239: <p className="eyebrow">Guest Lens</p>
  266: <Link href="/i/aarav-weds-meher-demo?g=demo-guest-rohan-2026" className="link-underline mt-7 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-...
  296: <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-marigold">Guest Lens</p>
  315: Paste the text or upload a photo of the invitation card. Katha pulls out the names,
  401: Katha is made by designers, engineers and one very opinionated event planner. We
  408: <a href="mailto:hello@katha.events" className="btn btn-outline">
  419: Katha Studio · Jaipur &amp; Mumbai<br />
  420: hello@katha.events
```

**`app/api/ai/scan/route.ts`** (modified 2026-10-25 00:05 UTC; katha: 1)

```text
   28: provider: aiConfigured() ? serverEnv.openaiModel : 'Katha offline parser',
```

**`app/api/checkin/route.ts`** (modified 2026-10-25 01:14 UTC; tokenHash/tokenEnc: 1)

```text
   29: ? { tokenHash: hashToken(input.guestToken) }
```

**`app/api/checkout/route.ts`** (modified 2026-10-25 00:05 UTC; katha: 1)

```text
   33: receipt: `katha-${event.id.slice(-8)}-${Date.now().toString().slice(-6)}`,
```

**`app/api/events/[id]/guests/[guestId]/route.ts`** (modified 2026-10-25 00:04 UTC; query-token ?g=: 1, tokenHash/tokenEnc: 2)

```text
   46: const token = decryptSecret(updated.tokenEnc);
   50: tokenEnc: undefined,
   53: ? absoluteUrl(`/i/${guest.event.invitation.shareSlug}?g=${encodeURIComponent(token)}`)
```

**`app/api/events/[id]/guests/route.ts`** (modified 2026-10-25 00:04 UTC; query-token ?g=: 1, tokenHash/tokenEnc: 4, randomToken(: 1)

```text
   31: tokenEnc: string;
   39: const token = decryptSecret(guest.tokenEnc);
   62: guestUrl: token ? absoluteUrl(`/i/${shareSlug}?g=${encodeURIComponent(token)}`) : null,
  127: const token = randomToken(18);
  139: tokenHash: hashToken(token),
  140: tokenEnc: encryptSecret(token)
```

**`app/api/events/[id]/share/route.ts`** (modified 2026-10-25 00:04 UTC; query-token ?g=: 1, tokenHash/tokenEnc: 1)

```text
   45: const token = decryptSecret(guest.tokenEnc);
   47: ? absoluteUrl(`/i/${event.invitation.shareSlug}?g=${encodeURIComponent(token)}`)
```

**`app/api/health/route.ts`** (modified 2026-10-25 00:05 UTC; katha: 1)

```text
   19: service: 'katha',
```

**`app/api/rsvp/route.ts`** (modified 2026-10-25 00:04 UTC; tokenHash/tokenEnc: 3, randomToken(: 1)

```text
   43: where: { eventId: event.id, tokenHash: hashToken(input.guestToken) },
   67: const token = randomToken(18);
   74: tokenHash: hashToken(token),
   75: tokenEnc: encryptSecret(token),
```

**`app/api/wishes/route.ts`** (modified 2026-10-25 00:04 UTC; tokenHash/tokenEnc: 1)

```text
   28: where: { eventId: invitation.eventId, tokenHash: hashToken(input.guestToken) },
```

**`app/checkin/[token]/page.tsx`** (modified 2026-10-25 01:14 UTC; katha: 2, query-token ?g=: 1, tokenHash/tokenEnc: 1)

```text
   20: title: 'Your guest pass — Katha',
   26: where: { tokenHash: hashToken(params.token) },
   43: ? absoluteUrl(`/i/${event.invitation.shareSlug}?g=${encodeURIComponent(params.token)}`)
  235: Made with Katha · Every celebration has a story.
```

**`app/dashboard/billing/page.tsx`** (modified 2026-10-25 01:54 UTC; katha: 6)

```text
  138: {plan.name.replace('Katha ', '')} · {guests} / {limit} guests
  203: {getPlan(order.plan).name.replace('Katha ', '')} · {order.provider === 'DEMO' ? 'Demo' : 'Razorpay'}
  213: href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Invoice request ${order.id.slice(-8).toUpperCase()}`)}`}
  246: <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-paper/50">The Katha way</p>
  294: href="mailto:hello@katha.events?subject=Billing%20question"
  297: <Mail className="h-3 w-3" /> hello@katha.events <ArrowUpRight className="h-3 w-3" />
```

**`app/dashboard/events/[id]/guests/page.tsx`** (modified 2026-10-25 00:28 UTC; query-token ?g=: 1, tokenHash/tokenEnc: 1)

```text
   21: const token = decryptSecret(guest.tokenEnc);
   45: ? absoluteUrl(`/i/${shareSlug}?g=${encodeURIComponent(token)}`)
```

**`app/dashboard/events/[id]/layout.tsx`** (modified 2026-10-25 00:33 UTC; katha: 1)

```text
   60: {plan.name.replace('Katha ', '')} plan
```

**`app/dashboard/events/[id]/page.tsx`** (modified 2026-10-25 01:15 UTC; katha: 1, Guest Lens: 1)

```text
  464: {plan.watermark ? 'Includes a quiet Katha watermark' : 'Watermark-free invitation'}
  512: Every plan includes AI Atelier, Guest Lens and the check-in desk. A higher plan adds
```

**`app/dashboard/events/[id]/settings/page.tsx`** (modified 2026-10-25 00:36 UTC; katha: 1)

```text
   30: planName={plan.name.replace('Katha ', '')}
```

**`app/dashboard/page.tsx`** (modified 2026-10-25 00:21 UTC; katha: 2, Guest Lens: 1)

```text
  295: <span>{getPlan(nextEvent.plan).name.replace('Katha ', '')} plan</span>
  441: <Panel eyebrow="Your plan" title={currentPlan.name.replace('Katha ', '')}>
  466: <p className="font-mono text-[7px] uppercase tracking-[0.18em] text-ink-faint">Guest Lens</p>
```

**`app/faq/page.tsx`** (modified 2026-10-25 00:17 UTC; katha: 7, Guest Lens: 1)

```text
   14: 'Everything hosts ask about Katha: invites, guests, Guest Lens, RSVP, payments, gifts, privacy, check-in and what happens after the celebration.',
   17: title: 'Katha — frequently asked questions',
   26: Product: "What Katha is, what it isn't, and how the invitation actually works.",
   71: <a href="mailto:hello@katha.events" className="btn btn-outline btn-sm">
  102: <a href="mailto:hello@katha.events" className="link-underline mt-3 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.13em]">
  103: hello@katha.events <ArrowUpRight className="h-3 w-3" />
  131: <h2 className="mt-2 font-display text-2xl leading-tight">The fastest way to understand Katha is to open one.</h2>
```

**`app/globals.css`** (modified 2026-10-25 00:33 UTC; katha: 14)

```text
  378: @keyframes katha-rise {
  389: @keyframes katha-in {
  400: @keyframes katha-petal {
  414: @keyframes katha-float {
  424: @keyframes katha-pulse {
  434: @keyframes katha-draw {
  443: @keyframes katha-marquee {
  468: animation: katha-rise 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
  472: animation: katha-in 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
  476: animation: katha-float 7s ease-in-out infinite;
  482: animation: katha-marquee 34s linear infinite;
  489: @keyframes katha-scan {
  505: animation: katha-scan 4.5s ease-in-out infinite;
  564: animation: katha-petal var(--dur, 16s) linear infinite;
```

**`app/i/[slug]/opengraph-image.tsx`** (modified 2026-10-25 01:32 UTC; katha: 1)

```text
    7: export const alt = 'A living invitation from Katha';
```

**`app/icon.svg`** (modified 2026-10-25 01:15 UTC; katha: 1)

```text
    1: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Katha">
```

**`app/layout.tsx`** (modified 2026-10-25 01:16 UTC; katha: 9)

```text
   39: default: 'Katha — The living invitation for every celebration',
   40: template: '%s · Katha'
   43: applicationName: 'Katha',
   57: authors: [{ name: 'Katha' }],
   58: creator: 'Katha',
   63: siteName: 'Katha',
   64: title: 'Katha — The living invitation for every celebration',
   69: title: 'Katha — The living invitation for every celebration',
   89: name: 'Katha',
```

**`app/legal/[slug]/page.tsx`** (modified 2026-10-25 00:14 UTC; katha: 28)

```text
   25: 'Katha is built for private celebrations. Your guest list is not a public directory, your guests do not need accounts, and personal invitation links are protected with...
   42: 'Payment information: order records, plan, amount, status and the payment identifier returned by Razorpay. Katha does not store full card numbers or UPI credentials.',
   53: 'To improve Katha in aggregate. Any product analytics we use are configured to avoid collecting guest names, contact details, wishes or invitation content.'
   70: 'Meta / WhatsApp Cloud API may be used to deliver messages you explicitly request. If the integration is not configured, Katha uses pre-filled WhatsApp share links and...
   77: 'Event data is retained while the event remains on Katha. If you delete an event, its guests, RSVPs, wishes, gift records and check-in records are deleted from the act...
   79: 'To close your account or request access, correction or deletion of your data, email hello@katha.events from the address associated with the account.'
   85: 'Katha is intended for use by adults coordinating events. We do not knowingly create accounts for children under 18. Information about a child included in an invitatio...
  101: subtitle: 'The agreement between you and Katha when you create an invitation.',
  103: 'Katha is a self-serve living invitation platform. You are responsible for the content you publish and the guests you invite; we are responsible for providing a carefu...
  116: 'You retain ownership of the content you upload or write — names, messages, stories, photographs and designs. You grant Katha a limited licence to store, reproduce and...
  124: 'Do not use Katha to send spam, harass anyone, impersonate another person, publish hateful or unlawful material, collect data unlawfully, or interfere with the service.',
  132: 'The Free plan is limited to 25 guests and includes a Katha watermark. Utsav and Atelier are one-time purchases per event with the guest limits shown at checkout. Ther...
  135: 'Gifts made by guests are voluntary payments from guests to the host. Katha facilitates collection and may retain the platform fee described at the time of payment. Ka...
  149: 'We work to keep Katha available and accurate, but the service is provided on an as-is basis to the extent permitted by law. We may schedule maintenance, change featur...
  151: 'Do not rely on Katha as the sole copy of critical event information. Keep a downloaded guest list and a copy of key details before the event.'
  157: 'To the extent permitted by applicable law, Katha’s aggregate liability arising from the service is limited to the amount you paid Katha for the affected event in the ...
  159: 'You may stop using Katha at any time and delete your events. Sections that by their nature should survive termination — including content ownership, payment obligatio...
  175: 'Katha plans are digital and are activated immediately. We do not want anyone to pay for something they cannot use, so we review refund requests in good faith rather t...
  197: 'When payment keys are not configured, Katha may offer a clearly labelled demo activation. No money moves in demo mode. Demo activations are not purchases, and no refu...
  204: 'Gifts are voluntary contributions from guests to the host. They are separate from your Katha plan purchase.',
  205: 'Refund requests for a gift should go to the host first. Katha can assist with a payment investigation but cannot unilaterally reverse a gift that the host has receive...
  212: 'If Katha discontinues a paid feature during the active period of a purchased event in a way that materially reduces what you paid for, we will offer a pro-rata credit...
  229: 'Katha does not run an advertising network. We use a small number of cookies and browser storage entries that are necessary for signing in, keeping forms working and r...
  252: 'Opening a map, calendar, WhatsApp or social share link takes you outside Katha. The destination site’s privacy and cookie policies apply there.'
  295: <ArrowLeft className="h-3.5 w-3.5" /> Back to Katha
```

**`app/login/page.tsx`** (modified 2026-10-25 00:14 UTC; katha: 2)

```text
   10: description: 'Sign in to your Katha host studio.',
   43: New to Katha?{' '}
```

**`app/manifest.ts`** (modified 2026-10-25 01:15 UTC; katha: 2)

```text
    5: name: 'Katha — Every celebration has a story',
    6: short_name: 'Katha',
```

**`app/not-found.tsx`** (modified 2026-10-25 00:02 UTC; katha: 1)

```text
   26: Back to Katha
```

**`app/occasions/[slug]/page.tsx`** (modified 2026-10-25 01:24 UTC; katha: 3)

```text
   30: title: `${occasion.name} invitations · Katha`,
  115: Katha / {occasion.nativeName}
  163: {template.name} · Katha
```

**`app/occasions/page.tsx`** (modified 2026-10-25 00:12 UTC; katha: 2)

```text
   18: title: 'Every occasion · Katha',
   79: Katha isn't a wedding product with a birthday page bolted on. Each occasion gets
```

**`app/opengraph-image.tsx`** (modified 2026-10-25 01:30 UTC; katha: 1)

```text
    4: export const alt = 'Katha — Every celebration has a story.';
```

**`app/page.tsx`** (modified 2026-10-25 01:14 UTC; katha: 8)

```text
   22: title: 'Katha — The living invitation for every celebration',
   27: title: 'Katha — The living invitation for every celebration',
   78: name: 'Katha',
   84: { '@type': 'Offer', price: '0', priceCurrency: 'INR', name: 'Katha Free' },
  120: <p className="eyebrow">Why Katha exists</p>
  129: We built Katha because the most important day of your life deserves better than
  152: <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-marigold">With Katha</p>
  270: description="A host should be planning a celebration, not managing software. Katha is built to disappear into the background."
```

**`app/pricing/page.tsx`** (modified 2026-10-25 01:52 UTC; katha: 6, Guest Lens: 1)

```text
   17: 'Katha pricing for Indian celebrations. Start free with 25 guests. Utsav is ₹1,999 per event for 300 guests. Atelier is ₹4,999 per event for 3,000 guests. One-time pri...
   20: title: 'Katha pricing — the celebration, not the headcount',
   30: { label: 'Original Katha designs', values: ['All 8', 'All 8', 'All 8'] },
   32: { label: 'Guest Lens personal links', values: [true, true, true] },
   33: { label: 'Removes Katha watermark', values: [false, true, true] },
  227: href: 'mailto:hello@katha.events?subject=Planner%20pricing',
  241: href: 'mailto:hello@katha.events',
```

**`app/signup/page.tsx`** (modified 2026-10-25 00:14 UTC; katha: 1)

```text
   11: description: 'Start a Katha living invitation for your celebration. Free for 25 guests.',
```

**`app/studio/[eventId]/page.tsx`** (modified 2026-10-25 00:43 UTC; katha: 1)

```text
   71: planName={plan.name.replace('Katha ', '')}
```

**`app/templates/[slug]/page.tsx`** (modified 2026-10-25 01:15 UTC; katha: 4)

```text
   31: title: `${template.name} — a Katha ${template.occasionLabel.toLowerCase()} invitation`,
   94: <span className="eyebrow">An original Katha design</span>
  158: Katha · No. {String(TEMPLATES.indexOf(template) + 1).padStart(2, '0')}
  280: workspace in the Katha host studio.
```

**`app/templates/page.tsx`** (modified 2026-10-25 01:15 UTC; katha: 2)

```text
   18: title: 'The Katha template collection',
   59: <p className="eyebrow">The Katha collection · Vol. 01</p>
```

**`app/twitter-image.tsx`** (modified 2026-10-25 01:30 UTC; katha: 1)

```text
    4: export const alt = 'Katha — Every celebration has a story.';
```

**`components/art/template-art.tsx`** (modified 2026-10-24 23:54 UTC; katha: 2)

```text
  392: <pattern id="katha-jaali" width="56" height="56" patternUnits="userSpaceOnUse">
  398: <rect width="100%" height="100%" fill="url(#katha-jaali)" />
```

**`components/auth/auth-shell.tsx`** (modified 2026-10-25 00:14 UTC; katha: 1)

```text
   96: © {new Date().getFullYear()} Katha · Private by design · Made in India
```

**`components/auth/login-form.tsx`** (modified 2026-10-25 00:14 UTC; katha: 3)

```text
   46: setEmail('demo@katha.events');
   68: <Label htmlFor="password" hint={<Link href="mailto:hello@katha.events?subject=Password%20help" className="hover:text-vermilion">Forgot password?</Link>}>
  119: Demo: demo@katha.events · demo1234
```

**`components/brand/wordmark.tsx`** (modified 2026-10-24 23:51 UTC; katha: 2)

```text
   18: aria-label="Katha home"
   45: katha<span className="text-vermilion">.</span>
```

**`components/dashboard/account-settings.tsx`** (modified 2026-10-25 00:34 UTC; katha: 4)

```text
  161: {user.role === 'ADMIN' ? 'Katha admin' : 'Host'} · joined {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(user.createdAt))}
  343: <Panel eyebrow="Shortcuts" title="Your Katha">
  364: <a href="mailto:hello@katha.events" className="flex items-center gap-2.5 py-2.5 text-[11.5px] transition-colors hover:text-vermilion">
  365: <Mail className="h-3.5 w-3.5 text-ink-faint" /> hello@katha.events
```

**`components/dashboard/checkin-desk.tsx`** (modified 2026-10-25 01:14 UTC; katha: 2)

```text
  599: <p className="font-mono text-[9px] uppercase tracking-[0.2em]">Katha · Door roster</p>
  641: Katha · Every celebration has a story.
```

**`components/dashboard/dashboard-shell.tsx`** (modified 2026-10-25 00:44 UTC; katha: 1)

```text
  240: <span>Katha</span>
```

**`components/dashboard/event-billing.tsx`** (modified 2026-10-25 01:54 UTC; katha: 7)

```text
  120: name: 'Katha',
  208: {plan.name.replace('Katha ', '')}
  303: {item.name.replace('Katha ', '')}
  386: <p className="text-[11.5px] leading-tight">{getPlan(order.plan).name.replace('Katha ', '')}</p>
  398: href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Invoice request ${order.id.slice(-8).toUpperCase()} — ${eventTitle}`)}`}
  473: Payments are processed by Razorpay. Katha never sees or stores your card details.
  487: href={`mailto:hello@katha.events?subject=${encodeURIComponent(`Plan help — ${eventTitle}`)}`}
```

**`components/dashboard/event-card.tsx`** (modified 2026-10-25 00:16 UTC; katha: 1)

```text
   84: <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{plan.name.replace('Katha ', '')}</span>
```

**`components/dashboard/event-wizard.tsx`** (modified 2026-10-25 01:57 UTC; katha: 1)

```text
  543: quiet Katha watermark.
```

**`components/dashboard/guests-workspace.tsx`** (modified 2026-10-25 01:15 UTC; katha: 1, Guest Lens: 1)

```text
  440: anchor.download = `katha-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-guests.csv`;
  468: <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">Guest Lens · {planName}</p>
```

**`components/dashboard/wishes-moderation.tsx`** (modified 2026-10-25 01:24 UTC; katha: 1)

```text
  152: anchor.download = `katha-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-wishes.csv`;
```

**`components/invite/gift-panel.tsx`** (modified 2026-10-25 00:38 UTC; katha: 1)

```text
   65: name: 'Katha',
```

**`components/invite/invite-experience.tsx`** (modified 2026-10-25 00:53 UTC; katha: 5)

```text
  134: <text x="432" y="30">KATHA / MAP</text>
  824: <span>Managed with Katha</span>
  839: This free invitation is made with Katha
  851: <Link href="/" className="flex items-baseline gap-2" aria-label="Katha home">
  852: <span className="font-display text-2xl tracking-[-0.05em]">katha</span>
```

**`components/invite/share-invite.tsx`** (modified 2026-10-24 23:57 UTC; katha: 1)

```text
   23: const shareData = { title: 'A living invitation from Katha', text: message, url };
```

**`components/marketing/ai-atelier.tsx`** (modified 2026-10-25 01:14 UTC; katha: 1)

```text
   22: Katha’s AI Atelier reads it, finds the names, date, venue and rituals, and fills your
```

**`components/marketing/feature-bento.tsx`** (modified 2026-10-25 01:14 UTC; Guest Lens: 1)

```text
   39: <Sparkles className="h-3.5 w-3.5" aria-hidden /> Guest Lens
```

**`components/marketing/hero.tsx`** (modified 2026-10-25 00:06 UTC; katha: 2)

```text
   29: katha<span style={{ color: gulmohar.palette.accent }}>.</span>
  118: <p className="mt-1.5 truncate font-mono text-[7px] text-ink-faint">katha.events/i/aarav-meher</p>
```

**`components/marketing/pricing-cards.tsx`** (modified 2026-10-25 01:13 UTC; katha: 1)

```text
   53: {plan.guestLimit >= 3000 ? 'Up to 3,000 guests' : `Up to ${plan.guestLimit} guests`} · {plan.watermark ? 'A quiet Katha watermark' : 'No watermark'}
```

**`components/marketing/site-footer.tsx`** (modified 2026-10-24 23:54 UTC; katha: 2, Guest Lens: 1)

```text
   20: { label: 'Guest Lens', href: '/about#guest-lens' },
   28: { label: 'About Katha', href: '/about' },
   94: <p>© {new Date().getFullYear()} Katha. Made with care in India.</p>
```

**`components/marketing/site-header.tsx`** (modified 2026-10-24 23:54 UTC; katha: 1)

```text
   14: { href: '/about', label: 'Why Katha' }
```

**`components/studio/ai-scan-dialog.tsx`** (modified 2026-10-25 00:40 UTC; katha: 2)

```text
  114: description="Paste a WhatsApp invitation or upload a photograph. Katha reads the details and drafts the words — you keep the final say."
  204: What Katha read
```

**`components/studio/studio-editor.tsx`** (modified 2026-10-25 00:42 UTC; katha: 4)

```text
  412: <Link href="/dashboard" className="flex shrink-0 items-center gap-2" aria-label="Katha dashboard">
  417: katha<span className="text-vermilion">.</span>
 1149: {saving ? 'Saving to Katha…' : saveError ? saveError : dirty ? 'Changes save automatically' : 'All changes saved'}
 1182: ? 'Katha watermark shows on the free plan · upgrade to remove'
```

**`components/studio/studio-preview.tsx`** (modified 2026-10-25 00:40 UTC; katha: 2)

```text
   64: Katha · {template.name}
  187: <Sparkles className="h-2 w-2" /> Made with Katha
```

**`components/templates/template-card.tsx`** (modified 2026-10-24 23:54 UTC; katha: 1)

```text
   41: Katha · No. {String(template.slug.length).padStart(2, '0')}
```

**`components/templates/template-gallery.tsx`** (modified 2026-10-25 00:10 UTC; katha: 1)

```text
   79: Every Katha template can be adapted for a different occasion inside the studio. Start
```

**`components/ui/dialog.tsx`** (modified 2026-10-24 23:52 UTC; katha: 2)

```text
   50: aria-labelledby="katha-dialog-title"
   60: <h2 id="katha-dialog-title" className="font-display text-2xl leading-tight tracking-[-0.03em]">
```

**`components/ui/toaster.tsx`** (modified 2026-10-24 23:50 UTC; katha: 1)

```text
   19: className: 'katha-toast'
```

**`docker-compose.yml`** (modified 2026-10-25 01:22 UTC; katha: 4)

```text
    7: image: katha:local
   18: DATABASE_URL: file:/app/data/katha.db
   25: - katha-data:/app/data
   28: katha-data:
```

**`docs/deployment.md`** (modified 2026-10-25 01:53 UTC; katha: 8)

```text
    3: Katha is a Next.js 14 application with Prisma. It runs locally on SQLite with zero configuration. For production, choose one of two paths:
   20: | `DATABASE_URL` | `file:./dev.db` locally; `file:/app/data/katha.db` in Docker; a Postgres URL in production |
   21: | `APP_URL` | Public origin, no trailing slash, e.g. `https://katha.events` |
   60: - mounts a named volume at `/app/data` for SQLite and forces `DATABASE_URL=file:/app/data/katha.db`,
   91: docker run --rm -v katha_katha-data:/data -v "$PWD/backups:/backup" alpine \
   92: sh -c 'cp /data/katha.db /backup/katha-$(date +%Y%m%d-%H%M).db'
```

**`docs/joy-invite-teardown.md`** (modified 2026-10-25 01:17 UTC; katha: 11, Guest Lens: 1)

```text
    6: This document is research commentary. Katha does not copy Joy Invite's code, templates, copy or assets.
   14: The important gap is not visual. It is structural: **the invitation is treated as a deliverable file, not as a living event page with a guest system behind it.** There...
   27: These are real strengths. Katha keeps the mobile-first discipline and the template-led discovery, but changes the unit of value from “a file” to “a living page plus a ...
   48: Katha's architecture deliberately keeps the invitation, guest identity, RSVP, wishes, gifting and check-in in one application and one database. That is a heavier build...
   59: ### The lesson for Katha
   61: Do not make the buyer decode the price. Katha uses three plans, one event per purchase, explicit guest limits and a comparison table that only lists shipped features. ...
  104: Katha's QA pass explicitly checks 390px and 1440px layouts, keyboard focus, horizontal overflow, console errors, watermark behaviour and the full invite → RSVP → check...
  108: ## 7. Where Katha deliberately differs
  110: | Dimension | Joy Invite (observed) | Katha |
  114: | Guest identity | Not part of the public product | Guest Lens tokenised link per guest |
  134: Katha's visual direction is intentionally different: ivory paper, sindoor vermilion, marigold, indigo and brass; editorial serif typography; jaali and mandala geometry...
  149: Joy Invite proves that Indian celebration buyers will pay for a beautiful digital invitation and that WhatsApp is the distribution channel. The opportunity is to keep ...
```

**`legacy/README-ARCHIVE.md`** (modified 2026-10-24 23:40 UTC; katha: 1, vivaah: 1)

```text
    3: This folder contains the first Vivaah 3D prototype that lived at the repository root.
    6: The production app is the new `Katha` platform in `/app`, `/components`, `/lib` and `/prisma`.
```

**`legacy/README.md`** (modified 2026-09-24 08:46 UTC; vivaah: 1)

```text
    1: # Vivaah 3D — Production-Grade 3D Invitation Platform
```

**`legacy/app/api/invitations/[id]/links/bulk/route.ts`** (modified 2026-09-24 08:46 UTC; tokenHash/tokenEnc: 2)

```text
   17: const { token, tokenHash } = generateInviteToken();
   19: data: { invitationId: params.id, tokenHash, guestName: g.name, guestEmail: g.email, guestPhone: g.phone }
```

**`legacy/app/i/[token]/page.tsx`** (modified 2026-09-24 08:46 UTC; vivaah: 1)

```text
    6: title: 'You are invited — Vivaah 3D',
```

**`legacy/app/layout.tsx`** (modified 2026-09-24 08:46 UTC; vivaah: 2)

```text
    5: title: 'Vivaah 3D — Cinematic Invitations',
    8: title: 'Vivaah 3D — Cinematic Invitations',
```

**`legacy/app/page.tsx`** (modified 2026-09-24 08:46 UTC; vivaah: 1)

```text
   14: <h1 className="font-serif text-2xl text-luxury-gold">Vivaah 3D</h1>
```

**`legacy/schema.prisma`** (modified 2026-09-24 08:59 UTC; tokenHash/tokenEnc: 1)

```text
  109: tokenHash    String   @unique
```

**`legacy/src/lib/tokens.ts`** (modified 2026-09-24 08:45 UTC; tokenHash/tokenEnc: 3, base64url: 1)

```text
    5: export function generateInviteToken(): { token: string; tokenHash: string } {
    6: const token = randomBytes(32).toString('base64url');
    7: const tokenHash = createHash('sha256').update(token).digest('hex');
    8: return { token, tokenHash };
```

**`legacy/src/payments/commission.test.ts`** (modified 2026-09-24 08:49 UTC; tokenHash/tokenEnc: 2)

```text
   21: const { token, tokenHash } = generateInviteToken();
   22: expect(hashToken(token)).toBe(tokenHash);
```

**`lib/calendar.ts`** (modified 2026-10-24 23:56 UTC; katha: 2)

```text
   30: 'PRODID:-//Katha//Living Invitation//EN',
   33: `UID:${data.event.id}@katha.events`,
```

**`lib/crypto.ts`** (modified 2026-10-24 23:46 UTC; katha: 1, randomToken(: 1, base64url: 6)

```text
   14: const salt = randomBytes(16).toString('base64url');
   15: const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString('base64url');
   24: const expectedBuffer = Buffer.from(expected, 'base64url');
   32: export function randomToken(bytes = 18) {
   33: return randomBytes(bytes).toString('base64url');
   46: return Buffer.concat([iv, tag, encrypted]).toString('base64url');
   51: const data = Buffer.from(payload, 'base64url');
   66: .update(`katha-ip:${ip}:${process.env.NEXTAUTH_SECRET ?? 'local'}`)
```

**`lib/email.ts`** (modified 2026-10-24 23:49 UTC; katha: 3)

```text
   15: console.info(`[katha:email:demo] ${input.subject} → ${input.to}`);
   65: <p style="font-family:monospace;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#C7462D;margin:0 0 24px">Katha · RSVP</p>
   69: <p style="font-size:12px;color:#7A6E5F;margin-top:32px">Katha · Every celebration has a story.</p>
```

**`lib/env.ts`** (modified 2026-10-25 01:52 UTC; katha: 4)

```text
   15: emailFrom: process.env.EMAIL_FROM || 'Katha <hello@katha.events>',
   71: const seed = process.env.NEXTAUTH_SECRET || 'katha-local-development-key';
   72: return createHash('sha256').update(`katha-token:${seed}`).digest();
```

**`lib/faq.ts`** (modified 2026-10-25 01:13 UTC; katha: 8, Guest Lens: 1)

```text
    6: question: 'Is Katha only for weddings?',
    8: 'No. Katha is built for every celebration — weddings, nikah, engagements, birthdays, anniversaries, baby showers, housewarmings and corporate gatherings. The templates...
   20: 'Neither. A Katha invitation is a living web page. The date, venue, schedule, guest list and RSVP answers stay editable right up to the event. Change a detail once and...
   26: 'Yes — paste the text or upload a photo in AI Atelier and Katha will pull out names, dates, venue and event type. The offline parser handles typical English invitation...
   36: question: 'How does Guest Lens personalisation work?',
   38: 'Each guest gets their own secure link. When they open it, Katha greets them by name, includes their allowed plus-ones and remembers their RSVP and meal choice. The ho...
   54: question: 'What does Katha cost?',
   56: 'The Free plan is genuinely free for up to 25 guests, with a small Katha watermark. Utsav is ₹1,999 per event for up to 300 guests, with no watermark and priority What...
   62: 'Plan upgrades and guest gifts run through Razorpay. Gift money is collected against the event and can be settled to the host; Katha retains a 5% platform fee by defau...
```

**`lib/invite.ts`** (modified 2026-10-25 01:52 UTC; query-token ?g=: 1, tokenHash/tokenEnc: 1)

```text
  135: tokenHash: hashToken(options.guestToken)
  266: return token ? `${base}?g=${encodeURIComponent(token)}` : base;
```

**`lib/og.tsx`** (modified 2026-10-25 01:53 UTC; katha: 4, Guest Lens: 1)

```text
  106: katha<span style={{ color: VERMILION }}>.</span>
  166: <span style={{ color: SAGE }}>katha.events</span>
  211: katha<span style={{ color: accent }}>.</span>
  257: <span>RSVP · Guest Lens · Wishes · Check-in</span>
  258: <span>Katha</span>
```

**`lib/plans.ts`** (modified 2026-10-25 01:13 UTC; katha: 2, Guest Lens: 1)

```text
   25: name: 'Katha Free',
   35: 'Guest Lens personal links',
   42: 'A quiet Katha watermark'
```

**`lib/razorpay-client.ts`** (modified 2026-10-25 00:38 UTC; katha: 2)

```text
   31: const existing = document.querySelector<HTMLScriptElement>('script[data-katha-razorpay]');
   40: script.dataset.kathaRazorpay = 'true';
```

**`lib/templates.ts`** (modified 2026-10-25 01:24 UTC; katha: 1)

```text
  317: eyebrow: 'Katha presents',
```

**`lib/utils.ts`** (modified 2026-10-25 00:29 UTC; katha: 3)

```text
   82: name: 'Katha',
   86: 'Katha is the living invitation platform for every Indian celebration — one beautiful link with RSVP, guest lists, wishes, gifting and check-in built in.',
   87: email: 'hello@katha.events',
```

**`lib/whatsapp.ts`** (modified 2026-10-24 23:49 UTC; katha: 1)

```text
   37: 'With love, Katha'
```

**`package-lock.json`** (modified 2026-10-25 01:53 UTC; katha: 2)

```text
    2: "name": "katha",
    8: "name": "katha",
```

**`package.json`** (modified 2026-10-25 01:53 UTC; katha: 2)

```text
    2: "name": "katha",
    5: "description": "Katha — the living invitation platform for every celebration.",
```

**`prisma/dev.db`** (modified 2026-10-25 02:13 UTC; katha: 9, query-token ?g=: 48, tokenHash/tokenEnc: 3, demo guest token: 48)

_Binary or non-line-oriented file: counts only._

**`prisma/migrations/20260924085950_init/migration.sql`** (modified 2026-09-24 08:59 UTC; tokenHash/tokenEnc: 2)

```text
   90: "tokenHash" TEXT NOT NULL,
  192: CREATE UNIQUE INDEX "GuestLink_tokenHash_key" ON "GuestLink"("tokenHash");
```

**`prisma/schema.prisma`** (modified 2026-10-25 00:29 UTC; katha: 1, tokenHash/tokenEnc: 2)

```text
    1: // Katha — portable Prisma schema.
  104: tokenHash        String    @unique
  105: tokenEnc         String
```

**`prisma/seed.ts`** (modified 2026-10-25 02:04 UTC; katha: 8, query-token ?g=: 1, tokenHash/tokenEnc: 2, randomToken(: 1, demo guest token: 3)

```text
    7: const DEMO_EMAIL = 'demo@katha.events';
   27: const token = seed.fixedToken ?? randomToken(18);
   39: tokenHash: hashToken(token),
   40: tokenEnc: encryptSecret(token)
  125: fixedToken: 'demo-guest-rohan-2026'
  522: hosts: JSON.stringify(['Katha Studio']),
  546: eyebrow: 'Katha Studio presents',
  565: { name: 'Devika Nair', status: 'ATTENDING' as const, company: 'Katha Studio' },
  570: { name: 'Lekha Pillai', status: 'ATTENDING' as const, company: 'Katha Studio' }
  655: email: 'studio@katha.events',
  656: name: 'Katha Studio',
  663: console.log('Katha demo data is ready.');
  666: console.log(`  Guest link:  /i/${DEMO_SHARE_SLUG}?g=demo-guest-rohan-2026`);
  669: console.log(`  Check-in:    /checkin/demo-guest-rohan-2026`);
```

**`scripts/docker-entrypoint.sh`** (modified 2026-10-25 01:22 UTC; katha: 3)

```text
    8: echo "[katha] Applying the Prisma schema..."
   16: echo "[katha] Seeding demo data (this replaces the demo account)..."
   20: echo "[katha] Starting the server on port ${PORT:-3000}..."
```

**`scripts/qa-api.mjs`** (modified 2026-10-25 00:58 UTC; tokenHash/tokenEnc: 1, demo guest token: 1)

```text
    7: const guestToken = 'demo-guest-rohan-2026';
   22: where: { tokenHash: (await import('crypto')).createHash('sha256').update(guestToken).digest('hex') },
```

**`scripts/qa-ui.mjs`** (modified 2026-10-25 02:04 UTC; katha: 2, demo guest token: 2)

```text
   79: ['/checkin/demo-guest-rohan-2026', 'pass-1440']
  113: const watermark = await desktop.page.getByText(/This free invitation is made with Katha/i).count();
  119: const paidWatermark = await desktop.page.getByText(/This free invitation is made with Katha/i).count();
  129: ['/checkin/demo-guest-rohan-2026', 'pass-390'],
```

**`tests/crypto.test.ts`** (modified 2026-10-25 01:25 UTC; randomToken(: 1, demo guest token: 3)

```text
   43: const token = randomToken(18);
   53: const payload = encryptSecret('demo-guest-rohan-2026');
   54: expect(payload).not.toContain('demo-guest-rohan-2026');
   55: expect(decryptSecret(payload)).toBe('demo-guest-rohan-2026');
```

**`tests/plans.test.ts`** (modified 2026-10-25 01:24 UTC; Guest Lens: 1)

```text
   29: expect(features).toMatch(/guest lens|everything in/);
```

**`tests/utils.test.ts`** (modified 2026-10-25 01:25 UTC; katha: 6)

```text
   25: process.env.NEXT_PUBLIC_BASE_URL = 'https://katha.events/';
   26: expect(absoluteUrl('/i/aarav')).toBe('https://katha.events/i/aarav');
   27: expect(absoluteUrl('pricing')).toBe('https://katha.events/pricing');
   28: expect(absoluteUrl()).toBe('https://katha.events/');
   33: process.env.APP_URL = 'https://staging.katha.events';
   34: expect(absoluteUrl('/faq')).toBe('https://staging.katha.events/faq');
```

**`tests/validation.test.ts`** (modified 2026-10-25 01:25 UTC; katha: 2)

```text
   43: const parsed = loginSchema.parse({ email: ' DEMO@KATHA.EVENTS ', password: 'demo1234' });
   44: expect(parsed.email).toBe('demo@katha.events');
```

### A.2 Session-created files (documentation written in this engagement)

**`MASTER_BUILD_BIBLE.md`** (modified 2026-11-08 22:19 UTC; katha: 12)

```text
    3: **Online Invitation & Event Experience Platform** (working name "Katha"; final brand is OD-11)
   62: **Starting point (CONFIRMED by audit).** A working Next.js 14 app, "Katha", already implements:
   76: | RS-01 Template sales | Host buys a premium template; base/sale price, coupons, referral and influencer discounts | Not built (Katha sells per-event plans) | CONFIRME...
   81: **Key conflict CF-01 / CR-01.** Katha sells per-event plans and promises "no subscriptions". The new direction is per-template purchases.
  140: Detail: `docs/product/FUNCTIONAL_REQUIREMENTS.md`. 203 requirements across the 28 modules plus a homepage/experience group, each with a priority (P1/P2/P3), a Katha st...
  212: | UJ-14 | Day-of check-in (exists in Katha) | R1 (kept) |
  346: - **Shared packages.** `packages/ui` (design tokens and accessible primitives, migrated from Katha's editorial language, with AA contrast fixes F-6). `packages/templat...
  640: | 5 Foundation | **First ticket: Prisma 7 + RLS spike** (ADR-005 A1). Then git + monorepo; Katha moved to `apps/web`; existing QA scripts converted to assertion and vi...
  652: | WP-1 Catalogue + template runtime (pilot 10 templates incl. the 8 Katha designs) | 04 + 05 | Template schema v0 |
  676: 2. **B-02:** hotfix bundle on the frozen Katha code: F-1 studio wrong-event bug, S-2 demo default, S-3 `javascript:` URLs, C-8 CSV injection, S-20 `.gitignore`. Turn o...
  702: | OD-17 | Were real guest links already sent with Katha? | Assume no; keep legacy redirect anyway |
  714: - **A-2.** Katha has no production customers with real money or real sent links yet. Its README states demo mode by default (OD-17).
```

**`docs/README.md`** (modified 2026-11-08 14:52 UTC; katha: 2)

```text
    8: | [`discovery/`](discovery/) | Phase 1 audits of the existing Katha code (T-004..T-006) and India compliance research (T-007) | 00 |
   27: - [`deployment.md`](deployment.md): Katha's current Docker and Vercel deployment notes
```

**`docs/ai/AI_ARCHITECTURE.md`** (modified 2026-11-08 14:58 UTC; katha: 1)

```text
   13: | Event-detail extraction from text, image or PDF (replaces Katha AI Atelier) | R1 | FR-AI-02, FR-CUST-08 |
```

**`docs/api/API_CONVENTIONS.md`** (modified 2026-11-08 14:57 UTC; katha: 1)

```text
   32: **CSRF.** Cookies are `SameSite=Lax`, and the BFF requires `Origin` to match its own host on unsafe methods. A missing `Origin` is rejected on unsafe methods, which fi...
```

**`docs/api/ENDPOINT_CATALOGUE_R1.md`** (modified 2026-11-08 22:17 UTC; katha: 3, query-token ?g=: 1, 144-bit: 1, base64url: 1, /i/{slug} route: 1)

```text
  152: - **legacy** Katha tokens: 144-bit base64url, 24 characters `[A-Za-z0-9_-]`;
  155: Both formats are resolved by `SHA-256(token)` against `guest_links.token_hash`, and both use the same rate-limit class and uniform `404 NOT_FOUND` for unknown tokens. ...
  157: ## 11. Check-in (`events`; kept from Katha)
  229: - Every list endpoint is cursor-paginated. The guest list has no hard 500 cap (fixes Katha's 500 limit).
```

**`docs/architecture/DEVELOPMENT_STANDARDS.md`** (modified 2026-11-08 14:55 UTC; katha: 2)

```text
   80: - Never `void` a promise or leave it floating (lint: `no-floating-promises`). Background work goes to the queue (this fixes the dropped RSVP email in Katha).
  123: - Each app has `src/config.ts`, a zod schema parsed once at startup. **Invalid or missing configuration means the process refuses to start.** Fail closed. This fixes K...
```

**`docs/architecture/KERNEL.md`** (modified 2026-11-08 22:18 UTC; katha: 2, 144-bit: 1, base64url: 1)

```text
   17: | Link token | Issued as 22-char base62, 128-bit CSPRNG (ADR-002). The resolver also **accepts** legacy 24-char base64url, 144-bit Katha tokens (ADR-002 Amendment 2). ...
  211: - `password.hash` / `verify` use argon2id, with a legacy scrypt verifier for migrated Katha users (ADR-014 §5).
```

**`docs/backend/MODULE_SPECS.md`** (modified 2026-11-08 22:17 UTC; katha: 2, 144-bit: 1, base64url: 1, legacy token/link: 3)

```text
  126: - **Failure modes:** a commit is one transaction (all or nothing); the unique `(event_id, phone_e164)` constraint guarantees dedupe; guest-cap check runs inside the tr...
  132: - legacy Katha tokens: 144-bit, base64url, 24 characters `[A-Za-z0-9_-]`;
  135: - New links are always issued in the new format. Legacy tokens are never reissued, but stay valid until revoked or expired.
  138: - **Owns:** `guest_links`, `link_events` (partitioned), `public_links`, `legacy_link_map`.
  375: | invitations | `guest_links`, `link_events`, `public_links`, `legacy_link_map` |
```

**`docs/database/DATA_MODEL.md`** (modified 2026-11-08 22:18 UTC; katha: 1, 144-bit: 1, base64url: 1)

```text
  131: | `guest_links` | Capability tokens (ADR-002) | `tenant_id`, `event_id`, `guest_id` (SET NULL on erasure), `group_id`, `kind` (GUEST, GROUP, PUBLIC), `token_hash bytea...
```

**`docs/database/ERD.md`** (modified 2026-11-08 22:18 UTC; base64url: 1)

```text
  140: GUEST_LINKS { bytea token_hash "UK; SHA-256 of 22-char base62 or legacy 24-char base64url token"
```

**`docs/database/MIGRATION_PLAN.md`** (modified 2026-11-08 22:18 UTC; katha: 15, vivaah: 1, query-token ?g=: 2, tokenHash/tokenEnc: 4, 144-bit: 2, base64url: 2, demo guest token: 1, legacy token/link: 1, /i/{slug} route: 3)

```text
    1: # Migration Plan: Katha SQLite to PostgreSQL
    3: Owner: Agent 06. Status: DRAFT. Implements ADR-016 step 4. Source schema: `prisma/schema.prisma` (Katha, frozen). Target: [`schema.draft.prisma`](schema.draft.prisma) ...
    7: 1. **The stale migration is never applied.** `prisma/migrations/20260924085950_init` contains the legacy Vivaah schema, not Katha's (C-11). In Phase 5, Agent 00 moves ...
    9: 3. **The ETL is one-off and idempotent.** It is a script (`packages/db/scripts/migrate-katha/`) that reads SQLite through the existing Prisma 5 client, read-only, and ...
   10: 4. **Demo data is excluded.** That means the `demo@katha.events` and `studio` seed accounts with all their events, and the fixed token `demo-guest-rohan-2026`. Referen...
   11: 5. **IDs.** Katha cuids map to new UUIDv7 IDs. A mapping table `migration_katha.id_map(source_table, source_id, target_id)` is kept for 90 days for support lookups, th...
   15: - **Cutover window.** Assumption A-2 (Bible): Katha has no real production customers. If that is true, the cutover is a simple stop-copy-switch. If real users exist (o...
   20: | Katha (source) | Target | Rule / notes |
   26: | Event `type` | `events.event_type_id` | Lossless match by slug to the seeded `event_types` reference rows (wedding, nikah, engagement, birthday, anniversary, baby-sh...
   43: | Guest `tokenHash`, `tokenEnc` | `guest_links` (kind GUEST, ACTIVE) | **Decided (T-020): keep the existing token; no alias table, no re-issue.** Decrypt `tokenEnc` wi...
   44: | Legacy URL `/i/{slug}?g={token}` | 301 redirect | 301 to `https://{guest-domain}/i/{token}` with **the same token**, after validating its format and confirming the S...
   50: | **Gift** (any status) | `migration_katha.legacy_gifts` (read-only archive, RC-FIN) | **Not mapped into `gifts`.** Katha gifts were collected into the platform accoun...
   53: | Order DEMO, CREATED or FAILED | `migration_katha.legacy_orders` (archive) | No entitlement, no ledger. |
   65: 6. **Switch.** Deploy `apps/web` against the API and Postgres, and enable the legacy redirects. Smoke-test 20 sampled legacy URLs (`/i/{slug}`, `/i/{slug}?g=`, `/check...
   74: | Tokens | For 100% of migrated links, `SHA-256(decrypted legacy token) == token_hash`, and the new ciphertext decrypts to the same token |
  101: | Cutover, before writes reopen | Point traffic back to the Katha app and the untouched SQLite file. Discard the Postgres load. **Zero data loss**, because writes were...
```

**`docs/database/schema.draft.prisma`** (modified 2026-11-08 22:18 UTC; katha: 1, tokenHash/tokenEnc: 1, base64url: 1)

```text
 1327: tokenHash                 Bytes      @unique // SHA-256 of the token string. Two accepted formats: 22-char base62 (new) and 24-char base64url (migrated Katha); no alia...
```

**`docs/database/sql/ledger_and_rls.draft.sql`** (modified 2026-11-08 22:18 UTC; katha: 1, base64url: 1)

```text
  358: -- Token formats: 22-char base62 (new) and 24-char base64url (migrated Katha). The API
```

**`docs/decisions/ADR-001-repository-and-technology-stack.md`** (modified 2026-11-08 15:04 UTC; katha: 2)

```text
   10: - The existing Katha app is one Next.js 14 application with Prisma + SQLite. It cannot scale horizontally (SQLite, in-process rate limits) and mixes UI and domain logi...
   70: - Existing Katha code moves through a strangler migration (ADR-016), not a rewrite in place.
```

**`docs/decisions/ADR-002-personal-invitation-link-tokens-and-url-scheme.md`** (modified 2026-11-08 22:19 UTC; katha: 3, query-token ?g=: 3, 144-bit: 1, base64url: 2, legacy token/link: 2, /i/{slug} route: 3)

```text
    5: - Deciders: Agent 02, Agent 10 (security review required), Agent 00. Owner confirmation needed on OD-17 (whether any real guest links were already sent with the curren...
    9: - Katha today serves `/i/{eventSlug}?g={token}`. The token is 144 bits (base64url), looked up by SHA-256 hash, and an AES-256-GCM copy is stored so the host can re-sha...
   41: 10. **Backward compatibility.** `/i/{slug}?g={legacyToken}` keeps resolving through a lookup table and 301-redirects to the canonical URL, for as long as legacy links ...
   72: - **Two token formats are valid.** Katha's existing 144-bit base64url tokens (24 chars) stay valid identities alongside new 128-bit base62 tokens (22 chars). Both are ...
   74: - **Legacy URLs redirect.** `/i/{slug}?g={token}` permanently redirects to `https://{guest-domain}/i/{token}` with the same token.
   75: - **Old encrypted copies migrate in place.** Legacy tokens' AES-GCM copies (no key ID) are re-encrypted with a key ID during migration by the `tokens:reencrypt` job.
```

**`docs/decisions/ADR-003-template-package-schema-and-versioning.md`** (modified 2026-11-08 14:41 UTC; katha: 1)

```text
    9: - Katha templates are TypeScript objects plus hand-written SVG React components, all sharing one 889-line layout.
```

**`docs/decisions/ADR-006-messaging-channels-and-consent.md`** (modified 2026-11-08 14:49 UTC; katha: 1)

```text
   10: - Katha sends free-form WhatsApp text messages through the Cloud API. Meta rejects these outside the 24-hour window, and there is no opt-in tracking.
```

**`docs/decisions/ADR-007-payment-provider-and-settlement-model.md`** (modified 2026-11-08 15:04 UTC; katha: 1)

```text
    9: - Katha collects guest gifts into the platform's own Razorpay merchant account and never pays hosts (C-1 / S-1). That is PA-like activity, which the requirements forbi...
```

**`docs/decisions/ADR-016-migration-strategy-from-katha.md`** (modified 2026-11-08 15:04 UTC; katha: 3, query-token ?g=: 1, /i/{slug} route: 1)

```text
    1: # ADR-016: Migration strategy from the existing Katha application
    9: Katha is a working, tested (62 unit tests), well-designed single Next.js app. What it gets right:
   41: 4. **Switch the database** to PostgreSQL with real `prisma migrate` history. The baseline is a migration generated from the *current* Katha schema; the stale legacy mi...
   46: 7. **Preserve links.** Existing `/i/{slug}?g=` links redirect permanently (ADR-002).
```

**`docs/decisions/README.md`** (modified 2026-11-08 14:50 UTC; katha: 2)

```text
   22: | [016](ADR-016-migration-strategy-from-katha.md) | Migration strategy from the existing Katha application | Proposed | B-01, B-02 |
```

**`docs/deployment/RELEASE_PROCESS.md`** (modified 2026-11-08 15:01 UTC; katha: 2)

```text
  126: The **pre-migration hotfix bundle B-02** for the existing Katha app (F-1, S-2, S-3, C-8, S-20, real-money gifts off) follows this same flow once git exists (B-01). The...
```

**`docs/devops/CI_CD.md`** (modified 2026-11-08 14:58 UTC; katha: 1)

```text
   82: Migrations never run at container start. The current Katha entrypoint runs `prisma db push` on boot, which is removed in the migration (Bible §8, ADR-016).
```

**`docs/devops/ENVIRONMENTS.md`** (modified 2026-11-08 14:59 UTC; katha: 1)

```text
   32: ## 2. Current state (existing Katha code)
```

**`docs/discovery/T-004-backend-data-security-audit.md`** (modified 2026-11-08 22:17 UTC; tokenHash/tokenEnc: 2)

```text
   23: | S-15 | Low | `guests/[guestId]:47-50` | `tokenHash` is returned to the client. | Explicit `select` |
   39: - **Missing structure:** no tenancy, no co-hosts, no soft delete, no audit columns, no token `revokedAt`/`expiresAt`, no key version on `tokenEnc`. `viewCount` is a ho...
```

**`docs/discovery/T-005-frontend-ux-3d-seo-audit.md`** (modified 2026-11-08 14:39 UTC; query-token ?g=: 1, /i/{slug} route: 1)

```text
   22: - **Customer website:** marketing pages, an 8-template gallery (2 with live demos), 8 occasion SSG pages, pricing/FAQ/about/legal, the host dashboard (events, guests, ...
```

**`docs/discovery/T-006-commerce-ai-legacy-audit.md`** (modified 2026-11-08 14:38 UTC; katha: 2)

```text
    3: Agents 07 + 08. Date: 2026-11-08. Read-only audit of the existing Katha code and the `legacy/` prototype. Tests run: `tests/ai.test.ts`, `tests/razorpay.test.ts`, `tes...
   29: | C-11 | Medium | **Migration drift.** The only migration contains the legacy schema, not Katha's. The app relies on `prisma db push`. | `prisma/migrations/20260924085...
```

**`docs/discovery/T-007-india-compliance-research.md`** (modified 2026-11-08 14:49 UTC; katha: 1)

```text
   49: **Consequence:** collecting guest money into the platform's own account and paying hosts later is PA activity, which the platform must not do. This is exactly what Kat...
```

**`docs/frontend/FRONTEND_ARCHITECTURE.md`** (modified 2026-11-08 14:53 UTC; katha: 4, query-token ?g=: 1)

```text
   69: | `/i/[legacySlug]?g=…` | Legacy Katha links | 301 to `/i/[token]` (ADR-002 §10) |
  175: | Code shape | Split the Katha 1216-line monolith into: `EditorShell`, `SlotForm` (schema-driven), `SectionList`, `ThemePanel`, `PreviewPane`, `HistoryPanel`, `Publish...
  220: ## 9. Migration from Katha components
  222: | Katha artefact | Verdict | Notes |
```

**`docs/frontend/design/DESIGN_SYSTEM.md`** (modified 2026-11-08 14:55 UTC; katha: 4)

```text
   11: Keep the strength of the Katha language: warm paper, ink, vermilion and marigold, a serif display face, Devanagari flourishes and hairline structure. It already reads ...
   18: - **Legibility for every relative.** The minimum text size is 12 px on mobile, and body text is 16 px. The 6-8 px labels from Katha are retired.
   72: Each template manifest declares its own palette as `--t-*` variables, evolving Katha's `--k-*`. Validation at template upload (ADR-003 publishing gate) **rejects** a p...
  117: - **Radii:** `xs 2` (Katha editorial), `sm 6` (inputs), `md 10` (cards), `lg 16` (sheets), `full` (pills, avatars). Marketing keeps sharp 2 px editorial edges. Interac...
```

**`docs/orchestration/AGENT_COMMUNICATION_LOG.md`** (modified 2026-11-08 22:55 UTC; katha: 1)

```text
    9: 2026-11-08 | 00 -> all | decision | Existing Katha code is frozen as the reference implementation during Phases 1-3 | No agent edits `app/`, `components/`, `lib/`, `pr...
```

**`docs/orchestration/AGENT_REGISTRY.md`** (modified 2026-11-08 22:19 UTC; katha: 1)

```text
   43: | Existing Katha code (`app/`, `components/`, `lib/`, `prisma/`) | 00 (frozen) | Read | Frozen as the reference implementation until it is migrated into the monorepo i...
```

**`docs/orchestration/ARCHITECTURE_REVIEW.md`** (modified 2026-11-08 15:09 UTC; katha: 3, 144-bit: 1, base64url: 1)

```text
   39: | 29 | Contrast tokens. | R-FE-5 | **Accepted:** new AA tokens in `DESIGN_SYSTEM.md`. Agent 04 migrates rather than reusing the old Katha classes. | Design system |
   45: | 30 | Accept Katha's 144-bit base64url tokens as a second valid token format. Existing links then keep their identity with no alias table. | **Accepted.** ADR-002 to ...
   50: | 35 | Katha's real-money gifts (if any) cannot be migrated into the new gifts table. | **Accepted.** Read-only archive plus finance/counsel remediation (B-02/B-03). |
```

**`docs/orchestration/BLOCKERS.md`** (modified 2026-11-08 22:55 UTC; katha: 2, query-token ?g=: 1)

```text
   12: | B-02 | **Live defects in the existing Katha code** (frozen during discovery) | These are real bugs in working code: | One hotfix bundle on the current code before mi...
   50: | OD-17 | Have any real guest links been sent with the current Katha `?g=` scheme? | Assume no; keep the legacy redirect anyway | ADR-002 freeze |
```

**`docs/orchestration/INTEGRATION_STATUS.md`** (modified 2026-11-08 22:19 UTC; katha: 1, query-token ?g=: 1)

```text
    7: ## Existing Katha capabilities (reference implementation, to be migrated)
   16: | Per-guest token links (`?g=`), hashed + encrypted | Yes | Yes (crypto) | No (URL scheme under review, ADR-002) |
```

**`docs/orchestration/PROJECT_STATE.md`** (modified 2026-11-08 22:55 UTC; katha: 1, vivaah: 1)

```text
   17: | Active application | "Katha": Next.js 14.2 App Router, React 18, TypeScript, Tailwind 3, framer-motion, Prisma 5 + SQLite, NextAuth v4 (credentials), Razorpay, OpenA...
   20: | Archived prototype | `legacy/` ("Vivaah 3D": R3F, GSAP, Lenis, influencer/admin pages, commission ledger, feature-flag plugins). Excluded from the TypeScript build. |
```

**`docs/product/BRD.md`** (modified 2026-11-08 15:10 UTC; katha: 6)

```text
   15: | ID | Stream | Who pays | When | Katha state |
   17: | RS-01 | Template sales | Host | Checkout before using a premium template | NEW (Katha sells per-event plans, not templates) |
   18: | RS-02 | Gifting revenue (staged, BR-40/41) | G1: host buys a flat gifting-feature entitlement. G2 only: % commission via licensed split settlement (OD-04) | G1: enti...
   50: - The existing Katha per-event plans (Free / Utsav ₹1,999 / Atelier ₹4,999 with guest caps and watermark) could become add-on entitlements (guest-limit upgrade, waterm...
   71: ## 4. Conflicts with the existing Katha model
   73: | ID | Existing Katha | Master prompt | Impact | Recommendation |
```

**`docs/product/BUSINESS_RULES.md`** (modified 2026-11-08 22:19 UTC; katha: 4, query-token ?g=: 1, /i/{slug} route: 1)

```text
   71: | **G0** | now | Real-money gifting **off** in the current Katha app (hotfix B-02). Blessings without money keep working. | none | CONFIRMED |
   78: | BR-41 | Gift revenue: at G1, a **flat gifting-feature fee** bought by the host as an entitlement through the normal purchase flow (price configurable, owner to confi...
  116: | BR-70 | Each guest link is a capability token: CSPRNG, ≥ 128 bits, not derived from guest data, stored hashed for lookup. Canonical URL is on the dedicated guest dom...
  138: | BR-90 | Default moderation: gallery uploads and media comments PENDING until host approval; blessings/wishes visible after host approval (host may switch to auto-app...
```

**`docs/product/DISCOVERY_FINDINGS.md`** (modified 2026-11-08 22:19 UTC; katha: 7, query-token ?g=: 2, Guest Lens: 1, 144-bit: 1, /i/{slug} route: 1)

```text
   18: | OD-02 | Primary business model: per-template purchase (prompt) vs existing per-event plans (Katha) | Data migration, pricing pages, tests, marketing promises ("no su...
   27: | OD-11 | Brand name ("Katha" is a working name) and domains (main + short link domain) | Guest URL scheme is a one-way door once links are sent | Decide before first ...
   36: OD-17 to OD-20 were added by Agent 00 and are tracked in `docs/orchestration/BLOCKERS.md`: OD-17 (legacy `?g=` links already sent?), OD-18 (B2B/white-label scope), OD-...
   49: | MR-08 | Check-in tools | Already exist in Katha; prompt does not mention them; risk of silent removal | Keep (FR-EVT-05) |
   69: | CR-01 | Prompt monetizes per-template purchases; Katha monetizes per-event plans with "no subscriptions" promise | OD-02 |
   77: | CR-09 | Wishes default `approved = true` in Katha vs. host "content approval" control in prompt | BR-90 default to pending for media; confirm for text blessings |
  113: 3. Business-model change alienating existing Katha customers (R-09).
  134: ## 7. Existing Katha capabilities to verify before reuse
  137: - Guest Lens tokens (144-bit, SHA-256 lookup, AES-256-GCM copy): security agent. The URL scheme moves from `/i/{slug}?g=` to `invite.<domain>/i/{token}` (ADR-002); the...
```

**`docs/product/FUNCTIONAL_REQUIREMENTS.md`** (modified 2026-11-08 22:19 UTC; katha: 3, query-token ?g=: 1, 144-bit: 1, /i/{slug} route: 1)

```text
    9: | State | **EXISTS** = present in Katha, must be verified before reuse · **PARTIAL** · **NEW** |
  123: | FR-INV-01 | Unique, secure, non-guessable link per guest on the dedicated guest domain | P1 | PARTIAL (144-bit token exists; scheme changes) | ≥ 128-bit CSPRNG token...
  180: | FR-GIFT-00 | G0: disable real-money gifting in the existing Katha app (hotfix B-02) | Now | PARTIAL (Katha collects into platform account) | No gift checkout/order i...
```

**`docs/product/PRD.md`** (modified 2026-11-08 22:19 UTC; katha: 6, query-token ?g=: 1, /i/{slug} route: 1)

```text
    7: | Source of truth | Master Build Prompt (sections 1-17) + existing Katha codebase |
   14: - **EXISTS / PARTIAL / NEW**: state relative to the current Katha codebase (EXISTS still requires verification; no module is assumed to work).
   50: | Area | Scope summary | Katha state |
   57: | Personal invitation pages | Per-guest secure URL, name, greeting, event details, RSVP, design | PARTIAL. Exists today as `/i/[slug]?g=token` (legacy, redirect only, ...
   66: | Area | Scope summary | Katha state |
  138: | OOS-12 | Seating plans, rooms/transport logistics | Not requested; Katha README also excludes them |
  151: | A-07 | Brand name "Katha" is a working name | Rename checklist in README |
```

**`docs/product/USER_JOURNEYS.md`** (modified 2026-11-08 22:19 UTC; katha: 1)

```text
  198: ## UJ-14 Day-of check-in (Host/staff) — EXISTS in Katha
```

**`docs/testing/ACCEPTANCE_MATRIX_R1.md`** (modified 2026-11-08 14:55 UTC; katha: 6, query-token ?g=: 1, /i/{slug} route: 1)

```text
   58: | A01-13 | Reg | Existing Katha plan buyers (grandfathered, OD-02) | Their events keep their entitlements after migration |
   75: | A02-12 | Reg | The 8 Katha designs re-expressed as template packages | Visual-regression baselines match the agreed redesign; existing published events render |
   91: | A03-11 | Reg | Paste-a-list import from Katha | Still available, or replaced with an equivalent |
  101: | A04-05 | D | Legacy `/i/{slug}?g={token}` link (OD-17) | 301 to the canonical URL |
  124: | A05-11 | Reg | Katha RSVP fields (party size, meal, deadline) | Preserved |
  176: ## UJ-14 Day-of check-in (kept from Katha)
  182: | A14-03 | D / E / P / R / Doc / Reg / I | Concurrent desks checking in the same guest (one wins, the other sees "already checked in"); offline network message; desk s...
```

**`docs/testing/TEST_STRATEGY.md`** (modified 2026-11-08 14:53 UTC; katha: 2)

```text
   67: - The current Katha seed (`prisma/seed.ts`) has fixed passwords and a fixed guest token (S-20). The new seed generates credentials per environment and never runs in pr...
  127: ## 10. Baseline today (existing Katha code)
```

### A.3 Git metadata

**`.git/COMMIT_EDITMSG`** (modified 2026-11-08 22:56 UTC; katha: 2)

```text
    1: Initial commit: Katha app baseline and platform architecture docs
    3: Track the existing Katha invitation app (Next.js 14, Prisma, Razorpay)
```

**`.git/index`** (modified 2026-11-08 22:56 UTC; katha: 1, /i/{slug} route: 2)

_Binary or non-line-oriented file: counts only._

**`.git/logs/HEAD`** (modified 2026-11-08 22:56 UTC; katha: 1)

```text
    1: 0000000000000000000000000000000000000000 d925e288f836ca512a0dbaadf3717e7f69a68ff0 Sagar malik <jalsuryaaenergy@gmail.com> 1794178578 +0530	commit (initial): Initial co...
```

**`.git/logs/refs/heads/main`** (modified 2026-11-08 22:56 UTC; katha: 1)

```text
    1: 0000000000000000000000000000000000000000 d925e288f836ca512a0dbaadf3717e7f69a68ff0 Sagar malik <jalsuryaaenergy@gmail.com> 1794178578 +0530	commit (initial): Initial co...
```

### A.4 Build and dependency artifacts (counts only)

Rows other than `.next`, `node_modules/.prisma`, `node_modules/.package-lock.json` and `tsconfig.tsbuildinfo` are generic false positives in third-party code. See the notes in section 7.

| Location | Files | Pattern counts |
|---|---:|---|
| `.next` | 58 | /i/{slug} route: 496, Guest Lens: 331, base64url: 2828, demo guest token: 7, katha: 13871, query-token ?g=: 156, randomToken(: 174, tokenHash/tokenEnc: 397 |
| `amaze-go-3d` | 1 | query-token ?g=: 1 |
| `amaze-go-3d/node_modules/@asamuzakjp/css-color` | 1 | tokenHash/tokenEnc: 4 |
| `amaze-go-3d/node_modules/@csstools/css-color-parser` | 2 | tokenHash/tokenEnc: 2 |
| `amaze-go-3d/node_modules/@csstools/css-tokenizer` | 3 | tokenHash/tokenEnc: 8 |
| `amaze-go-3d/node_modules/@rollup/rollup-win32-x64-gnu` | 1 | base64url: 1 |
| `amaze-go-3d/node_modules/@rollup/rollup-win32-x64-msvc` | 1 | base64url: 1 |
| `amaze-go-3d/node_modules/@types/node` | 2 | base64url: 5 |
| `amaze-go-3d/node_modules/playwright` | 1 | query-token ?g=: 1 |
| `amaze-go-3d/node_modules/playwright-core` | 3 | base64url: 209 |
| `amaze-go-3d/node_modules/rollup` | 4 | base64url: 9 |
| `amaze-go-3d/node_modules/typescript` | 2 | base64url: 10 |
| `amaze-go-3d/node_modules/vite` | 1 | base64url: 1 |
| `arrowflow/node_modules/@typescript/typescript-win32-x64` | 3 | base64url: 27 |
| `arrowflow/node_modules/rolldown` | 1 | base64url: 1 |
| `arrowflow/node_modules/vite` | 1 | base64url: 1 |
| `node_modules/.package-lock.json` | 1 | katha: 1 |
| `node_modules/.prisma` | 6 | katha: 3, tokenHash/tokenEnc: 123 |
| `node_modules/@prisma/client` | 2 | base64url: 4, query-token ?g=: 2 |
| `node_modules/@rollup/rollup-win32-x64-gnu` | 1 | base64url: 1 |
| `node_modules/@rollup/rollup-win32-x64-msvc` | 1 | base64url: 1 |
| `node_modules/@types/node` | 2 | base64url: 5 |
| `node_modules/jiti` | 1 | query-token ?g=: 1 |
| `node_modules/jose` | 61 | base64url: 338 |
| `node_modules/next` | 20 | base64url: 7, legacy token/link: 1, query-token ?g=: 18 |
| `node_modules/next-auth` | 2 | tokenHash/tokenEnc: 12 |
| `node_modules/oidc-token-hash` | 2 | base64url: 10, tokenHash/tokenEnc: 12 |
| `node_modules/openid-client` | 6 | base64url: 20, tokenHash/tokenEnc: 4 |
| `node_modules/playwright` | 1 | query-token ?g=: 1 |
| `node_modules/playwright-core` | 3 | base64url: 207 |
| `node_modules/prettier` | 6 | query-token ?g=: 12 |
| `node_modules/prisma` | 1 | query-token ?g=: 1 |
| `node_modules/react-dom` | 4 | query-token ?g=: 8 |
| `node_modules/rollup` | 4 | base64url: 9 |
| `node_modules/typescript` | 2 | base64url: 10 |
| `node_modules/vite` | 1 | base64url: 1 |
| `node_modules/zod` | 156 | base64url: 483 |
| `tsconfig.tsbuildinfo` | 1 | /i/{slug} route: 3, base64url: 1 |
| `voxel-arrow-escape/node_modules/@asamuzakjp/css-color` | 1 | tokenHash/tokenEnc: 4 |
| `voxel-arrow-escape/node_modules/@csstools/css-color-parser` | 2 | tokenHash/tokenEnc: 2 |
| `voxel-arrow-escape/node_modules/@csstools/css-tokenizer` | 3 | tokenHash/tokenEnc: 8 |
| `voxel-arrow-escape/node_modules/@rollup/rollup-win32-x64-gnu` | 1 | base64url: 1 |
| `voxel-arrow-escape/node_modules/@rollup/rollup-win32-x64-msvc` | 1 | base64url: 1 |
| `voxel-arrow-escape/node_modules/@types/node` | 2 | base64url: 5 |
| `voxel-arrow-escape/node_modules/playwright` | 1 | query-token ?g=: 1 |
| `voxel-arrow-escape/node_modules/playwright-core` | 3 | base64url: 209 |
| `voxel-arrow-escape/node_modules/rollup` | 4 | base64url: 9 |
| `voxel-arrow-escape/node_modules/typescript` | 2 | base64url: 10 |
| `voxel-arrow-escape/node_modules/vite` | 1 | base64url: 1 |

### A.5 Unrelated projects

No matches.

