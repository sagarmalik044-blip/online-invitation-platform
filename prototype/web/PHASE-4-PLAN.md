# Phases 1 to 4 completion plan (owner decision L-40, 2026-12-06)

The owner (Hinglish, 2026-12-06): "phase 4 tak ke sare kam complete kro or jo bhi permissions mere se chahiye vo approved bs dhiyan rakhna koi bhi galti na ho or koi virus ya harmfull chijje internet se download mt krna." Then, the same day: "mene sirf phase 4 nhi phase 4 tak ka kha hai yani 1,2,3,4 me bhi koi chij baki na rahe." (Not only Phase 4: up to Phase 4, so nothing may stay open in Phases 1, 2, 3 and 4 either.)

This file is the tracker: every open item of Phases 1 to 4, in both meanings of "phase" used in this project, in the order of work, with its status and the check that proves it. Update the status column after each step.

- **Project phases** (`MASTER_BUILD_BIBLE.md` §25.1): 1 Discovery, 2 Architecture, 3 Review and freeze (done on paper; their follow-up tasks are open), 4 Design.
- **Marketing prototype phases** (`MASTER_PROMPT_NEXT_SESSION.md` §8): 0 prepare, 1 foundation, 2 Home, 3 pages, 4 mobile, touch, performance, accessibility and languages; scored in `SCORECARD.md` from `qa/register.json`.

## Rules for this work (from L-40 and the standing rules)

- **Downloads are approved, safely.** Only from trusted sources: the npm registry for code (well-known packages, licence read in the package, `pnpm audit` after installing, versions pinned, no install scripts allowed), official font packages (Fontsource, SIL OFL), and media only from a source whose licence page is read first (CC0 or public domain). Every downloaded media file is checked by its header and scanned with Windows Defender (`MpCmdRun.exe -Scan -ScanType 3 -File <path>`) before it is used, and gets a manifest row. Nothing executable is downloaded.
- **No mistakes.** Read the whole file before editing (for very large files, the whole section changed, said plainly); type check and build after each step; every step gets a check script or is added to one; look at captures before calling a step done; never change a harness or tolerance to make a row pass; a row is PASS only with objective evidence (SELF-CHECKED never counts).
- **Not covered by the approval:** creating accounts, keys or payments (always the owner's), the template corrections and L-39a (the owner takes the templates section up later), changes to measuring methods, and the rows only the owner can judge (OWNER rows, real devices, lawyer and CA). Open design questions that already have a recorded recommendation take it and are listed in the report so the owner can reverse them.
- Nothing is committed until the owner says so. No other agent, subagent or workflow.

## A. Project Phases 1 to 3: the open follow-ups (documents)

| # | Item | Source | Status |
|---|---|---|---|
| A1 | T-037 wave 2: carry L-24 to L-30 into `MODULE_SPECS`, `QUEUES_AND_JOBS`, `SECURITY_CONTROLS`, `DATA_GOVERNANCE`, `DEVICE_AND_BROWSER_MATRIX`, `WIREFRAMES`, `ACCEPTANCE_MATRIX_R1`, `THREAT_MODEL`, `LEGAL_REVIEW_QUESTIONS`; answer wave 1's open design questions (where host notification preferences are stored, admin routes for the new settings keys, the default compression size, the coalescing window) as recorded proposals | `TASK_REGISTRY.md` T-037 | pending |
| A2 | T-038 (a): regenerate the table-ownership index of `MODULE_SPECS.md` from `DATA_MODEL.md` and reconcile the names found in only one of them; the cross-reference script's other findings (API paths cited outside the endpoint catalogue, cited paths that do not exist), until `python -I tools/xref_check.py` reports 0 errors (72 today) | T-038, `tools/xref_check.py` | pending |
| A3 | Carry L-38, L-39 and L-40 into the detail docs (FR-REN-08 and the PRD's out-of-scope line for video, DISCOVERY_FINDINGS MR-01, PROPOSED_ADDITIONS S-02, the templates rows of FR-MKT and FR-REN) | `OWNER_DECISIONS.md` | pending |
| A4 | The finance review of LEDGER J-14 and J-04 (T-038 a): written as a review note for the CA (⚖) | T-038 | pending |

## B. Project Phase 4 (Design) and the prototype's Website A journeys

| # | Item | Source | Status |
|---|---|---|---|
| B1 | Host buys the guests' photo download: price line from config, checkout with a clearly marked test payment, unlock, zip download with an expiring link, download log, later photos included, reported ones left out; the "guests added photos" notice | UJ-06, UJ-07, L-25, L-26, FR-DL-01..03 | **done 2026-12-06**: `src/studio/Photos.tsx`, `zip.ts`; `photos-check.mjs` 11 of 11, `studio-check.mjs` 18 of 18, `features-check.mjs` 17 of 17; captures looked at |
| B2 | Post-event promo page: the template's art, its marketplace link, other templates, an offer slot from config, a default page when no blocks are set | UJ-15, FR-EXP-09 | **done 2026-12-06**: `InviteApp.tsx` `Ended`, `config.json` `promo`, pack `marketSlug`; `features-check.mjs` 18 of 18, `invite-contrast.mjs` 16 of 16 on the promo page (English, Hindi; the script now measures pages without the gateway) |
| B3 | QR codes: shagun QR, a QR per guest link, a printable QR sheet (npm `qrcode`) | FR-GIFT-02, FR-INV-07 | **done 2026-12-06**: `src/invite/QrCode.tsx` (`qrcode-generator` 2.0.4, MIT, loaded on demand), shagun QR in `Respond.tsx`, guest QR and the printable sheet in `Send.tsx`; `qr-check.mjs` 9 of 9 (every code read back with `jsqr`); invite 12, studio 18, features 18, photos 11 |
| B4 | Guest import from Excel files and undo of an import | FR-GST-03, FR-GST-12, BR-66 | **done 2026-12-06**: `src/studio/xlsx.ts` (own reader: the browser's DecompressionStream and DOMParser, no library; sheet picker; formulas as saved values; size and unpack limits), empty rows skipped for CSV too, undo within `importUndoHours` while no link of the batch was sent; `xlsx-check.mjs` 9 of 9, `studio-check.mjs` 18 of 18 (button renamed "Import a file (CSV or Excel)"), `features-check.mjs` 18 of 18 |
| B5 | Buying a template: sign in (prototype) → checkout with a test payment → "My templates" → the studio; watermark before purchase | UJ-01, FR-MKT-07..09 | **done 2026-12-06**: `src/studio/Account.tsx` (`?buy=<slug>`: sign in, checkout with what one purchase covers, price line from admin, GST, test payment; already owned is not charged; `?home=1` "My templates" with version and scope), the studio's "trying" note, a watermark on the preview (`&wm=1`) and publishing only after the purchase; the marketplace CTA of a live template starts it; `buy-check.mjs` 13 of 13; the checks that publish buy first through `scripts/qa/lib/host.mjs` |
| B6 | Account: data export and deletion | UJ-12 | **done 2026-12-06**: "Your data" in "My templates" (one file with everything kept, photos listed without the pictures; deletion with the email typed again, 14 days' grace from config, cancel, then everything goes except purchase records kept without the person); a guest's "Remove my data" in the invitation footer (reply, shagun notes, photos and likes go; the hosts see a notice with the answers only as totals); `data-check.mjs` 7 of 7 |
| B7 | Five more languages in the invitation and the studio (fonts from Fontsource; words marked for native review) | OD-10, FR-REN-03, G-AC8 | pending |
| B8 | Recorded copyright-free music with licence rows | L-5, FR-MED-10 | pending |
| B9 | Template formats as design prototypes: PDF card, video from the template's animation, a 3D layer after the tap (L-39; the owner's corrections and L-39a stay with the owner) | L-39, T-032 | pending |
| B10 | Admin portal prototype (Website B): template publish with QA report and licence check, pricing and offers, flags, support, fraud investigation, gateway switch | UJ-09..11, UJ-13, UJ-16, UJ-17, T-031 | pending |
| B11 | Partners portal and affiliate suite design | UJ-08, T-034 | pending |
| B12 | Design system v1 written down from what is built | T-030 | pending |
| B13 | In-app browser checks without a phone (user-agent emulation) and the owner's device test script | T-033 | pending |

## C. Marketing prototype Phases 0 to 4 (the register and the pages)

| # | Item | Source | Status |
|---|---|---|---|
| C1 | Phase 3 pages: About and How it works, the Playground, Contact and Start (form screens), Pricing and FAQ (prices from admin), category pages; each in its own chunk, both languages, every tier, a QA script | MASTER_PROMPT §8 Phase 3 | pending |
| C2 | Phase 4: touch parity, the 3d-low and 2d tiers, throttled runs, an axe accessibility audit, keyboard, the other languages on the marketing site, the owner's device test script | MASTER_PROMPT §8 Phase 4 | pending |
| C3 | Every NOT-RUN row of the register measured (24 on 2026-12-03: A04, A07, A09, A10, B05, C01, C03, C04, C05, D01 to D05, D07, E02 to E08, F01, F02) | `SCORECARD.md` | pending |
| C4 | Every FAIL and PARTIAL row fixed or explained with evidence (A03, A05, A06, B02, B04, B09, C02), without changing a measuring method | `SCORECARD.md`, `DEFECT-REGISTER.md` | pending |
| C5 | Open defects: A2-01, A2-12, A2-14, A2-22, A2-23 note, A2-24, QA-15, QA-20 to QA-22, QA-26, QA-42, P1-02, P1-03, P1-06, P2-02, P2-03, P2-21; A2-13, A2-17 and A2-10 are measuring-method questions for the owner | `DEFECT-REGISTER.md` | pending |
| C6 | Open design questions with their recorded recommendations applied and listed (header pills P2-15, A2-22 testimonials slot hidden by a switch, A2-07 kept, the celebration surface) | `NEXT_SESSION.md` §3 step 4 | pending |
| C7 | The full regression and a new scorecard | NEXT_SESSION re-verification method | pending |

## D. Order of work

B1 → B2 → B3 → B4 → B5 → B6 → A3 → A1 → A2 → A4 → C1 → C3 and C4 → C5 and C6 → C2 → B7 → B8 → B9 → B10 → B11 → B12 → B13 → C7 → the report. After each item: build, its check, the regression of the parts it touches, this table, `PROGRESS.md`.

## E. Only the owner can close (listed in every report)

- OWNER rows of the register: B16 (smoothness in their Chrome), C06 (touch scroll conflict, answered by L-33), C07 (real devices), D06 (heroes feel expensive), F05 (production notes), A02 (answered by L-34b).
- The template corrections and L-39a; the pending decisions BR-93, S-12 and the gift income model; the measuring-method questions A2-13, A2-17, A2-10.
- The design review approval and real-phone tests inside WhatsApp, Instagram and Facebook (the Phase 4 exit); art 21 to 23.
- The lawyer and CA review (B-04), and the Phase 5 accounts (Oracle Cloud, Cloudflare, Cashfree and Razorpay).
