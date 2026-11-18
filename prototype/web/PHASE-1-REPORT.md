# Phase 1 report: foundation upgrade

Written on 2026-11-17 by the build session (Opus 5.5, maximum effort, alone in the chat). Branch `claude/invitationhub-marketing-prototype-d523db` on `594786a`; nothing committed.

## 1. What changed on the site

| Area | Before (Phase 0 baseline) | Now | Evidence |
|---|---|---|---|
| Wheel scroll | 90 px per notch, 90 % in 249 ms, no cap | 100 px per notch with a 200 px cap per event, 90 % in about 180 ms, still in about 300 ms (reference: 100 px, 175 ms, 309 ms) | `qa/compare-desk-1x.md` B01, B14 |
| Keyboard | 40 px arrows, 700 px Page Down, native | 100 px arrows, one screen per Page key, smoothed like the wheel (reference the same; Space kept, see section 4) | B01 S3 rows |
| Touch (3D-tier phones, L-33) | native: glide decay 3.4 per s, 0.82 s of release speed | 1:1 follow, glide decay 2.16 per s (reference 2.14), speed-matched glide 0.28 (reference 0.27 and 0.28) | `qa/compare-touch.md` |
| Cursor | custom ring and dot, 13.6 px magnetic pull | system cursor, no pull; header button hover parts 267 ms and fill 383 ms (reference 250 and 367 ms) | B04 U1 to U4 |
| Colour | Maison, Emerald, Ruby (rejected) | four new live themes: Noir Champagne, Emerald Atelier, Midnight Sapphire, Ivory Atelier; every contrast pair passes | `src/config/themes.json`, contact sheets |
| Studio light | procedural | photographed CC0 studio (Monochrome Studio 02) on 3d-high | before and after captures |
| Fabrics | sheen only | real velvet pile and satin weave (CC0 maps) on 3d-high | before and after crops |

## 2. Scorecard

Generated (`SCORECARD.md`): weighted pass rate **12.8 %** (26 of 203; Phase 0: 11.3 %), P0 rows passed 4 of 33. A row passes only when every sub-check passes, so the row score moves slowly; the sub-checks show the progress:

| Measure | Phase 0 | Phase 1 |
|---|---|---|
| Desktop comparisons with the reference inside tolerance | 16 of 69 | **34 of 69** |
| Touch comparisons inside tolerance | 2 of 7 | **5 of 9** |
| B01 smooth scroll sub-checks | 4 of 13 | **12 of 13** (only Space, which waits for your word) |
| B14 wheel cap and settle | 2 of 4 | **4 of 4, PASS** |
| B04 cursor sub-checks | 1 of 7 | **6 of 7** (U5, the scene's pointer response, still fails) |
| C02 touch sub-checks | 2 of 7 | **5 of 9** (menu and tap feedback wait for the Phase 2 menu) |
| Automatic checks (fonts, contrast of all 308 pairs, faith-neutral scan, claims, build, sizes, console) | pass | pass |

Rows still failing are mostly Phase 2 work (text reveals, menu, page transition, hero structure, keep scrolling).

## 3. Owner checks at this gate

| ID | What | How |
|---|---|---|
| A02 | Pick the colour combination | Open `http://localhost:5174/?theme=atelier`, then `noir`, `midnight`, `ivory` in your own Chrome, or compare the four contact sheets |
| B16 | Scroll feel | In your Chrome, scroll `http://localhost:5174` with the mouse wheel and the touchpad, use the arrow keys and Page Down, and compare with lusion.co side by side |
| A04, A10 | Asset look | Hero 1 (the name), hero 3 (rings) and hero 4 (ring box, gift) now use the photographed studio light, velvet and satin |

## 4. Open items and honest limits

- Not done in this phase: the paper maps are prepared but not yet used; no licence-clean rose model was found (a different keepsake or a commissioned model); the story figure needs a decision (licensed model or silhouette).
- Sharpness: no blur filters and blacks stay black (1st percentile 16 of 255), but 8 text elements at DPR 1 and 5 at DPR 2 sit at fractional pixel offsets (fix in Phase 2). The Laplacian sharpness numbers are recorded as the baseline because no earlier build's captures exist to compare.
- U5 (how fast the 3D scene follows the pointer) still fails on a coarse screenshot measure; it will be re-measured with the 60 fps screencast.
- Touch: the maximum glide after a very fast flick differs (reference about 1,600 px in one run and 824 px in another; ours 833 px); the input timing is noisy, so it will be measured three times and the median used before tuning.
- Space key: the reference ignores it; it still scrolls one screen here for keyboard users. This is a proposed difference that needs your word.
- Structure still different from the reference (Phase 2): hero 1 in an inset frame that scrolls away, header that stays, three-card menu, text reveal timings, page transition timings, keep-scrolling bar, card bending and the ribbon.
- Measured on one laptop in headless Chrome; no real phone yet.

## 5. How to audit this phase

A fresh chat in `prototype/web` reads only `qa/register.json`, `scripts/harness/README.md` and MASTER_PROMPT section 4, re-runs the harness (README commands), `node scripts/qa/checks.mjs`, `node scripts/qa/sharpness.mjs` and `node scripts/scorecard.mjs`, and compares the results with these files.
