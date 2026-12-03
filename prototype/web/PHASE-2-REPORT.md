# Phase 2 report: Home

Written on 2026-12-03 by the build session (Opus 5.5, alone in the chat at the owner's instruction). Code: `main` = `64582b7` (Home complete, committed and merged on the owner's word on 2026-12-02) plus this session's uncommitted fixes in the worktree `invitationhub-marketing-prototype-d523db`. Running site for the review: `http://localhost:5174/` (production build, preview served by the session).

## 1. What Home has now

Every row of the spec's homepage table, the wireframe's items and the master prompt's E01 list, in the spec's order, in English and Hindi, on every tier (3d-high, 3d-low, 2d, static):

- The opening (the 3D name with the counter) and the four-hero journey: hero one in its inset frame (L-36), the invitation story (phone, chat, link, opened card, the guest, the path to the door), rings and pearls, the occasions.
- Intro, featured templates (list hover matched to the reference), capabilities (the guest-name phone with occasion tabs), collections, how it works, customisation, start from your card (AI, release 1), guest personalisation (three phones), gifts and blessings, the gallery showcase (the real gallery closes with the link lifetime, BR-72), words from families (a marked placeholder: no invented testimonials), FAQ, step into the celebration, the closing call to action, the footer and keep-scrolling to the next page.
- Menu as stacked cards (L-35), page change with the colour cover, section colour wipes, the draw-on thread between sections, card bend with scroll speed (B13), the colour-pair look across the site (L-34b).

## 2. Scorecard and reference match

| Measure | Phase 1 gate | Start of this session | Now |
|---|---|---|---|
| Weighted pass rate (`SCORECARD.md`) | 12.8 % | 30.0 % (before the E01 second batch was scored) | **35.0 %** (71 of 203) |
| P0 rows passed | 4 of 33 | 9 of 33 | **11 of 33** |
| Desktop comparisons inside tolerance | 34 of 69 | 61 of 69 | **64 of 69** |
| Touch comparisons inside tolerance | 5 of 9 | 8 of 9 | 8 of 9 |
| B15 no jank (p90, late frames, stalls over 100 ms) | - | pass | pass (p90 16.8 ms, none over 100 ms) |
| E01 Home complete (`scripts/qa/e01.mjs`) | - | 21 of 21 | 21 of 21, PASS |
| Automatic checks (fonts, contrast 550 pairs, faith-neutral scan, claims, build and sizes, console) | pass | first-load JavaScript failed | 10 of 10 |

Most of the remaining weight is in rows that are not run yet (24 rows: materials, the 3D name, heroes, mobile layout, accessibility, tiers): they belong to Phases 3 to 5 or need captures judged against the register.

Still failing, with the reason (reported, not gamed):
- B02 counter curve (RMSE 0.18 against 0.06): our opening runs about 2 s, the reference's 4 s, and the loader's length moves the curve; the roll and last-3-percent rows pass or fail by a few percent from run to run.
- B09 cover closing and opening (pixel method): the method measures how evenly coloured the screen is; our bright cover over a dark page flips it at half the screen.
- C02 M1 (touch): the row compares exact rgb() numbers with the reference's light grey to white; our button's change is present but in other colours.
- U5 (3D scene response to the pointer) passes in this run and failed in others (screenshot measure, about 100 ms resolution).

## 3. Fixed in this session

| Item | What was wrong | Now |
|---|---|---|
| B01 keyboard | Page Down passed or failed by a few percent between runs | Arrows and page keys have their own measured rates; Page Down 192 to 203 ms against 195.8 |
| F03 / P2-21 | Homepage first-load JavaScript 209.1 KB against 200 | 197.8 KiB: notes left out of the shipped config, switched-off features and the other four looks load only when used |
| P1-05 and two found with it | Hero one's title cut at 641 to 768 px; the story's headline cut at 320 px | No clipped hero line at 18 widths from 320 to 1920 px in English and Hindi |
| QA-32 | The Hindi story headline on three lines at 1280 to 1440 px | Two lines from 1280 to 1920 px |
| QA-35 (and a bug at a wipe's start) | The logo could show its new colours on the old ground during a section wipe | 400 frames across every wipe: none wrong |
| P2-15 | The header's words over 3D objects, the thread and the intro's large words | The lockup and the controls on solid pills; legible at all seven checked moments |
| P2-22 | The header's buttons ran past the right edge at 641 to about 720 px | Every width fits |
| P0-01, P1-04 | Story never viewed; footer empty | Closed with captures |

**Please look at the header:** the logo and the buttons now sit on solid pills (before, the buttons had a faint 4 % tint and the logo none). On a plain section they look much as before; when something passes behind, the words stay clear. If you prefer the old look, the plates are one rule in `index.css`.

## 4. Open defects

Need no decision (Phase 4, performance): QA-42 (the counter freezes for up to 1.2 s during a cold load; a Chrome trace is next), P2-03 (50 draw calls on hero one against 40), P2-21 (the first-load budget has 2.2 KiB to spare; the sections below the journey as their own chunks are the next step).

Need your decision:
- **P2-02 (S2): hero one on a 2x screen with a built-in GPU** runs at about 30 fps for about 24 s, until the quality governor steps the pixel ratio down to 1.5 (measured: DPR 2 p90 33 ms; DPR 1.5 16.8 ms). The spec fixes the start at DPR 2. Options: a faster governor within the spec (bloom drops during or just after the opening), or start at DPR 1.5 on built-in GPUs (a spec change).
- Assets and staging: QA-15 (flights between heroes), QA-20, QA-21, QA-22, QA-26 (balloon, ring box velvet, rose, envelope), P1-02 (the story's figure), P1-03 (template palettes on the preview card), P1-06 (the ivory theme's gold).

## 5. Your checks (only you can judge them)

- **B16 smoothness, in your own Chrome on the desktop:** open `http://localhost:5174/`, let the opening finish, scroll with the mouse wheel or trackpad through the four heroes and down to the footer, then use the arrow keys, Page Down and Space; open the menu and go to Templates and back. Notice whether the scroll feels as smooth and weighted as the reference, and whether anything stutters.
- **D06 heroes feel expensive:** the same visit; judge each hero's composition.
- **C07 real devices:** needs the preview reachable on your Wi-Fi (`--host`); planned for Phase 4 with a one-page device test script.
- A02 (the look) was decided by you as L-34b; the register still lists it as owner-pending, to be marked at your word.

## 6. Suggestions for Phase 3 (pages)

Templates marketplace and template detail (E02, P0) first: filters, a live preview of a template, prices shown as "from admin"; then About and How it works, the Playground (customise a card live), Contact and Start (form UI only), Pricing and FAQ, category pages. Each page as its own chunk, so the homepage budget is untouched; each shown to you before the next.

## 7. The question at this gate

The master prompt asks for an independent auditor (a fresh Opus 5.5 agent with no access to the builder's claims) at the end of Phases 2, 4 and 5; your standing instruction is "koi doosra agent, subagent ya workflow mat chalao". Recommendation: no auditor agent now; a documented self-audit in this chat with the master prompt's break tests (throttled CPU, touch, reduced motion, Hindi, a weak GPU), and one independent auditor at Phase 5, the release candidate, where an outside check matters most.

## 8. After the gate (added 2026-12-03)

The owner's answer: "auditor agent alag se chalao or aghe ka work start kro". The independent audit ran on a frozen copy of this build: `AUDIT-PHASE-2.md`, scorecard 31.0 % (P0 10 of 33) against the 35.0 % above, desktop 61 of 67, touch 8 of 9, B15 pass, 25 defects A2-01 to A2-25 in `DEFECT-REGISTER.md`. The numbers in sections 2 to 4 are the builder's and stay as they were measured; the audit's findings, the fixes made after it and what is still to verify are in `DEFECT-REGISTER.md` (last section) and `NEXT_SESSION.md` §3. The questions of section 4 (P2-02, assets) and the header pills of section 3 are still to be asked.
