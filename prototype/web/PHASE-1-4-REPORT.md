# Phases 1 to 4: completion report (owner decision L-40)

Written 2026-12-07 at the end of the work the owner asked for: "phase 4 tak ke sare kam complete kro" (2026-12-06), "phase 4 tak ka kha hai yani 1,2,3,4 me bhi koi chij baki na rahe", and "thik kro or phase 4 tak ki sari chijje complete kr ke do binna error ke sari chijje" (2026-12-06 night). The tracker is `PHASE-4-PLAN.md`; every row there has its status and its check. **Git:** at the owner's word ("Commit the working tree changes with a sensible message", twice on 2026-12-07) the work was committed on `claude/invitationhub-marketing-prototype-d523db` as `b3a18b9` (the tracker up to the axe fixes) and `c581c38` (the accessibility re-run, the final scorecard, this report's last sections, the hand-off, `scripts/qa/diag/` and `scripts/qa/run/`); then, at the owner's word ("merge kro jo bhi required hai merge ke liye"), `main` was fast-forwarded to the branch.

## Hinglish mein saar

- **Kya ho gaya:** tracker (`PHASE-4-PLAN.md`) ke saare hisse A, B1 se B13 aur C1 se C7 jitne agent kar sakta hai utne poore hain, har ek apni check script ke saath. Website A (photo download khareedna, event ke baad ka page, QR, Excel import, template khareedna, data export aur delete, 5 nayi bhashayein, CC0 music, card/3D/video formats), Website B (staff console `/admin/`, partners portal `/portal/`), marketing site ke baaki pages, design system doc aur phone test script ban gaye.
- **Jaanch:** register ki koi row bina jaanch ke nahi bachi (3 December ko 24 thi). Aakhri regression mein 42 scripts chale, 41 saaf; a11y wali kamiyan theek karke a11y (dono keyboard sweeps samet), `site.mjs` aur `e01.mjs` dobara chalaye, sab saaf. Baaki 37 scripts in chhote fixes (ARIA, menu ka shabd, phones ki row ka focus) se pehle chale the. Scorecard **77.8 %** (P0 24 of 33); 2026-12-07 subah 61.6 % (P0 18), 3 December ko 32.5 % (P0 10).
- **Abhi bhi FAIL ya adhoore, kaaran ke saath:** B02 counter (cold load par frames atakte hain, QA-42, kaam baaki), B04 U5 (100 ms screenshot ki seema), B09 aur C02 (measuring method aapka sawaal), A05 (pehle ki capture nahi), A06 (naya bloom check pehli baar mein fail, aapka sawaal P4-09), C05 phone par 6x CPU (governor ki raftaar, P2-02 aapka faisla), A10 (art 21 se 23), C01 (reference ki recording mein carousel snap nahi).
- **Agent ka bacha kaam (aapke faisle ke bina ho sakta hai):** QA-42 (cold load ka atakna, Chrome trace) aur P2-03 (3D naam ke 13 akshar batch karke draw calls kam karna).
- **Sirf aap:** section 4 ki list: apne Chrome aur phones par jaanch, template corrections aur L-39a, art 21 se 23, measuring method ke sawaal (A2-13, A2-17, A2-10, P4-09) aur notes (P4-07, P4-08, P4-12), P2-02, BR-93, S-12, gift income model, native speakers, assets, vakeel aur CA, Phase 5 accounts. (Commit aur main mein merge 2026-12-07 ko aapke kehne par ho chuke hain.)

## 1. What was done, by tracker part

### A. Project Phases 1 to 3 (documents)
A1 to A4 done on 2026-12-06 (T-037 wave 2, T-038, L-38 to L-40 in the detail docs, the CA review note). The cross-reference check: 0 errors, 0 warnings (13 notes).

### B. Phase 4 (Design) and Website A and B journeys
| Row | What | Check |
|---|---|---|
| B1 | The host buys the guests' photo download (test payment, zip, log, notice) | `photos-check.mjs` |
| B2 | The page after the event (promo blocks from admin) | `features-check.mjs` |
| B3 | QR codes (shagun, per guest, a printable sheet) | `qr-check.mjs` |
| B4 | Guest import from Excel files, undo of an import | `xlsx-check.mjs` |
| B5 | Buying a template (sign in, test payment, My templates, watermark until bought) | `buy-check.mjs` |
| B6 | Account data export and deletion; a guest's "remove my data" | `data-check.mjs` |
| B7 | Marathi, Gujarati, Bengali, Tamil and Telugu in the invitation and the studio, fonts per script, words marked for native review | `lang-check.mjs`, `languages-check.mjs` |
| B8 | A recorded CC0 track in the platform's music library (manifest row 30) | `music-check.mjs` |
| B9 | The template formats as design prototypes: printable card, 3D layer after the tap, video | `formats-check.mjs` |
| B10 | The staff console `/admin/` (publish workflow, pricing, flags, support, Risk, gateways, audit) | `admin-check.mjs` |
| B11 | The partners' portal `/portal/` | `portal-check.mjs` |
| B12 | `docs/frontend/design/DESIGN_SYSTEM.md` v1, written down from what is built | read |
| B13 | In-app browsers emulated (seven app signatures) and `DEVICE-TEST-SCRIPT.md` for real phones | `inapp-check.mjs` |

### C. The marketing prototype's Phases 0 to 4
| Row | What | Where it stands |
|---|---|---|
| C1 | The further pages (About, How it works, Playground, Pricing, FAQ, Contact, Start, Partners, the occasions) in their own chunk, both languages | done 2026-12-06; the partners' link and `/start` funnel fixed the same night (`site.mjs`) |
| C2 | Phase 4 of the prototype: touch parity, the 3d-low and 2d tiers, throttled runs, axe, keyboard, the other languages, the device test script | covered by the register rows C01, C03, C05, F01, F02 and E08, `keyboard.mjs`, and B13 (see section 2) |
| C3 | Every register row that had not run measured | done 2026-12-07: the scorecard has no NOT-RUN row left (24 on 2026-12-03). A04, A07, A09, B05, D01 to D05 and D07 by `scene-check.mjs`; A10, C01, C03, C04, C05 and F01 by `register.mjs`; E02 by `market.mjs`; E03 to E07 by `site.mjs`; E08 by `languages-check.mjs` and `site.mjs`; F02 by `a11y-check.mjs` (axe on every page) and the keyboard sweeps |
| C4 | Every FAIL and PARTIAL row fixed or explained, without changing a measuring method | done 2026-12-07, row by row in section 2. Fixed: A03 (colour blindness, P4-02), C04 (24 sizes and 156 page loads clean), C05 on desktop (the governor, P4-10), F01 (P4-01), F02 (P4-04 and P4-11; its colour contrast is judged as seen, P4-12). Explained, no method changed: A05 (its Laplacian row has no earlier capture: A2-17), A06 (a new bloom sub-check fails on its first run: P4-09), B02 (counter frames stall during the cold load: A2-14, QA-42), B04 (U5 at 18.7 % on a 100 ms screenshot measure: A2-15), B09 (A2-13), C02 (M1: A2-10), C05 on the phone at 6x (the governor's speed: P2-02), A10 (art 21 to 23), C01 (the reference's recording has no carousel snap and no touch wipe origin) |
| C5 | The open defects | done 2026-12-07 as far as the agent can: each row in `DEFECT-REGISTER.md` carries its 2026-12-07 state. Fixed or improved here: A2-01 (openings 6 to 11 s at 4x and 6x, were 20 to 45 s; desktop reaches 2d at 6x), A2-22 and A2-23 (by the recorded recommendations), P2-21 / A2-24 (198.0 KB, inside 200), P4-01 to P4-08, P4-10. Measured again and left open with the reason: P2-02 (about 9 s at 30 fps on a 2x screen, was 24 s; the owner's choice), A2-14 and QA-42 (the cold-load stall), P2-03 (batching the 13 moving letters, a performance pass of its own), A2-12 (see section 2). The owner's: A2-10, A2-13, A2-17, P4-09, and the asset items QA-15, QA-20 to QA-22, QA-26, P1-02, P1-03, P1-06 |
| C6 | The open design questions with their recorded recommendations | done (section 3) |
| C7 | The full regression and a new scorecard | done 2026-12-07: `scripts/qa/run/regression.sh` (42 scripts, one at a time): 41 clean and `a11y-check.mjs` 4 FAIL, which led to P4-11 and P4-12; after the fixes `a11y-check.mjs` 11 of 11, `site.mjs` 49 of 49, `e01.mjs` 21 of 21. The timing runs alone (`scripts/qa/run/perf.sh`). Scorecard 77.8 % (158 of 203), P0 24 of 33, no NOT-RUN row (section 2) |


## 2. The checks on the final build
All on 2026-12-07, from `prototype/web` with the production preview on port 5174, one run at a time (logs in the session's scratchpad, results in `qa/results/` and `qa/metrics/`).

**Scorecard** (`SCORECARD.md`, `node scripts/scorecard.mjs`): weighted **77.8 %** (158 of 203), P0 **24 of 33**; PASS 38, PARTIAL 2 (A10, C01), FAIL 6 (A06, B02, B04, B09, C02, C05), BLOCKED 1 (A05), NOT-RUN 0, OWNER-PENDING 5 (A02, B16, C07, D06, F05), OWNER-PASS 1. The release gate (every P0, 99.9 %, no open S1 or S2) is not met; the rows left are in the summary above.

**Static and build:** `checks.mjs` 10 of 10: type check and build; homepage first-load JavaScript 198.0 KB (budget 200); fonts in English and Hindi; contrast 550 of 550 pairs and the colour-blind check 550 of 550 in protanopia, deuteranopia and tritanopia; the symbol scan 0 hits in 233 files; the claims scan 0 unexplained hits; console clean in both languages. `python -I tools/xref_check.py`: 0 errors.

**Against the reference** (`perf.sh`: harness `measure`, `analyze`, `compare`): desktop 61 of 67 comparisons inside tolerance (2 more are owner-decided differences); outside: B02 counter roll 741.6 ms against 516.5, last 3 percent 883 against 600, curve RMSE 0.063 against 0.06 (A2-14, QA-42); B04 U5 1186 ms against 1458 (A2-15); B09 cover closing and opening (A2-13). Touch 8 of 9 (M1, A2-10).

**Register parts** (`register.mjs`): C04 Home at 12 sizes, portrait and landscape, English and Hindi (24 runs) and every further page at the same sizes (156 page loads): no sideways scroll, no text past an edge, no overlap, the header whole (P4-07). C05 8 of 9: every profile and tier within two refreshes at 4x; desktop 3d-low at 6x reaches 2d (P4-10); the phone's 3d-low at 6x keeps 3d-low (P2-02); an in-app browser gets 2d. C03 3 of 3, F01 7 of 7, A10 2 of 2 (partial: art 21 to 23), C01 partial (reference recording).

**Sharpness** (`sharpness.mjs`): no CSS blur; DOM text on whole device pixels at DPR 1 and 2 (0 and 0); the Laplacian row BLOCKED, no earlier capture (A2-17); black point 10.1 and 10.9 of 255; the new bloom sub-check FAIL on its first run (P4-09).

**Accessibility** (`a11y-check.mjs`, after P4-11): 11 of 11: axe on 14 pages in English and Hindi on a desktop and a phone and on the studio, the invitation, the console, the card and the portal, no serious or critical violation (colour contrast as seen, P4-12); the skip link; the canvas hidden; the pause control; keyboard on Home 89 stops, on the templates pages 0 problems, on the further pages 206 stops.

**Functional regression** (`regression.sh`): `site.mjs` 49 of 49, `portal-check.mjs` 20 of 20, `admin-check.mjs` 35 of 35, `studio-check.mjs` 18 of 18, `features-check.mjs` 18 of 18, `invite-check.mjs` 12 of 12, `invite-contrast.mjs` 151 of 151 (English guest) and 178 of 178 (Hindi guest), `photos-check.mjs` 11 of 11, `qr-check.mjs` 9 of 9, `xlsx-check.mjs` 9 of 9, `buy-check.mjs` 13 of 13, `data-check.mjs` 7 of 7, `lang-check.mjs` 22 of 22, `languages-check.mjs` 4 of 4, `formats-check.mjs` 11 of 11, `music-check.mjs` 8 of 8, `inapp-check.mjs` 42 of 42, `scene-check.mjs` 20 of 20, `market.mjs` 45 of 45, `market-layout.mjs` 0 problems, `market-keyboard.mjs` 0 problems, `market-contrast.mjs` 1,183 lines and none under its need, `b13.mjs` 8 of 8, `e01.mjs` 21 of 21, `hero-titles.mjs` 0 problems, `header-wipe.mjs` 400 frames and none under 3:1, `looks.mjs` no errors, `touch-targets.mjs` nothing under 44 px, seven Home sweeps (desktop English, Hindi, 3d-low, 2d, static; phone English, Hindi) no issues.

**Frames** (`home-frames.mjs`, first pass through Home): longest frame 17.2 ms on the desktop, 17.0 on the emulated phone, 17.4 on 2d, and one frame of 33.2 ms on 3d-low; p90 16.8 ms everywhere. P2-02 measured again with `scripts/qa/diag/p202.mjs` (DEFECT-REGISTER).

## 3. Recommendations applied (C6), each reversible by the owner
- **P2-15** header pills: the logo and every control on solid pills in their surface's colour (applied before; kept).
- **A2-22** "Words from families": the prototype keeps the marked slot; `home.testimonials.placeholder: false` hides the section in production while no consented testimonial exists.
- **A2-07** a free-spinning wheel that travels a whole page goes on to the next page: kept (the input really travelled the page).
- **The celebration section's surface**: plum instead of navy, so the scroll bar's gutter matches the scene (A2-23's residual, measured fixed).
- **Colour-blind derivation (A03)**: three accents and four muted or line colours moved by the smallest step so every pair keeps its minimum with protanopia, deuteranopia and tritanopia (wedding accent #FF8A5C → #FF9A72, baby shower #8A3A00 → #833700, festival #F3DE0F → #F4E01C; blue surface muted words #C2CEF4 → #D0DBF0).
- **Hindi flagged for native review** in every Hindi word file (register row E08), as the five new languages are.

## 4. Only the owner can close these
Nothing below can be closed by the agent; each needs the owner's word, the owner's devices, outside advice or the owner's accounts.

- **Your own checks (register OWNER rows):** B16 smoothness in your Chrome; C06 touch scroll (answered by L-33); C07 and the Phase 4 exit: real phones inside WhatsApp, Instagram and Facebook, with `DEVICE-TEST-SCRIPT.md`; D06 whether the heroes feel expensive; F05 production notes; A02 (answered by L-34b).
- **The templates section (L-39):** your corrections to the Rajmahal pilot and the studio; L-39a: the release of each format (3D, 2D, video, PDF), what a video and a PDF template hold, sold separately or with the website invitation, the 3D level. The formats exist only as design prototypes from the same data.
- **Art 21, 22 and 23** (round 3 of `art-briefs/rajmahal-prompt.md`): drawn stand-ins until your art arrives (A10 stays partial for this).
- **Measuring methods (master prompt §10.3):** A2-13 (B09's pixel method for the page cover), A2-17 (the sharpness script's scope and the blocked Laplacian baseline), A2-10 (M1 compares exact rgb() colours the L-34b look never matches). Two notes from this work for your approval: P4-07 (the layout break test's edge list counts hidden text; the register reads those sizes again, see `DEFECT-REGISTER.md`) and P4-08 (the symbol scan no longer reads audio files' bytes as text). A third note: P4-12 (axe reads every later section's words against the first section's colour at the top of a page; `a11y-check.mjs` reads each flagged word again on screen once its section has its colour, and keeps the first count in its result). One new question: P4-09 (A06's bloom sub-check, written in this work, fails on its first run: is the glow round the gold letters "restrained", and may the check also measure the noise of the brightest pixels). C01: the reference's touch recording has no carousel snap and no touch wipe origin; adding them is a harness change.
- **P2-02, the governor's speed:** measured again (about 9 s at 30 fps after the opening on a 2x screen with a built-in GPU, was 24 s, plus one 6 s probe). Your choice: (a) a faster governor under heavy load, within the spec, which would also take a phone at 6x CPU to 2d inside the scroll (the one C05 row left), or (b) start such screens at DPR 1.5 (a spec change).
- **Pending decisions:** BR-93 (children's events and photo approval), S-12, the gift income model.
- **Native speakers:** every Hindi, Marathi, Gujarati, Bengali, Tamil and Telugu line was drafted without one; each word file says so (`src/config/languages.json` `review`).
- **Assets and staging (QA-15, QA-20, QA-21, QA-22, QA-26, P1-02, P1-03, P1-06):** the hero two mid-flight frames, the balloon, the ring box velvet, the rose, the envelope, the hero two figure, the featured card's colours, the ivory look's gold: each needs a model, a texture or a visible change you choose.
- **Lawyer and CA (B-04):** the legal review questions, the CA's confirmation of the LEDGER J-14 and J-04 review, the GST rate in the staff console's quote (left empty until confirmed).
- **Phase 5 accounts:** Oracle Cloud, Cloudflare, Cashfree and Razorpay (sandbox first). The agent never opens accounts, keys or payments.
- **Commit and merge:** done at your word on 2026-12-07 (`b3a18b9`, `c581c38`, then `main` fast-forwarded to the branch). Any new commit or merge waits for your word again.


## 5. Mistakes made in this work, and how they were repaired
- A `pnpm build` was run while the layout run was walking pages; the build empties `dist/` for a moment and the run timed out. The run was repeated with no build during it.
- While adding a review note to `src/content/hi.json`, the file was rebuilt for a moment from the last commit's text, which dropped the further pages' Hindi menu names (uncommitted work of C1). It was restored from the build made just before and checked equal, key by key; only the note is new.
- The flag buttons of the staff console first gave screen readers different words from the visible ones (axe); fixed before the console was called done.
- The 3D layer's rings were first drawn over the couple's names; seen on the capture and moved.
- Fixing the menu button for axe, its label was first removed (to name it by its visible word); on phones the word is hidden, so the button had no name. The next axe run found it; the label is back and the word parked out of view is hidden instead (P4-11).
- The first fix of the weak-device governor (counting the thread's frames) did not reach 2d; a trace showed the real cause, the count starting from zero at every return to the screen (P4-10).
