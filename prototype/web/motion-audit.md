# Motion audit: the reference site, measured behaviour only

Refreshed on 2026-11-17 (Phase 0) with the measurement harness in `scripts/harness/` (MASTER_PROMPT section 4). This replaces the estimates of 2026-11-16; section 3 lists what changed.

Method: the installed Chrome 157 in headless mode on the real GPU (ANGLE, Intel Iris Xe, Direct3D 11, 60 Hz), driven through the DevTools protocol with real input (wheel events, mouse moves and clicks, keys, touch events). Profiles: desktop 1280 x 800 at DPR 1, touch 375 x 812 at DPR 3 with touch events, a coarse pointer and an Android Chrome user agent. An in-page sampler recorded element boxes, computed transforms, opacity, colours, scroll position and input events on every animation frame; canvas-drawn behaviour was measured from DevTools screencast frames (60 fps). Durations are reported as t90 and t99: the time from the first movement to 90 and 99 percent of the travel, the same definition on both sites. Easing labels are the nearest standard curve; the curves themselves are in `qa/metrics/ref-*.json`.

Boundary: only what a visitor's browser shows was read (pixels, visitor-visible DOM state, timings). No script, shader, model, texture, image, font, copy or logo of the reference was read, copied or stored in this repository; its words are paraphrased. Raw recordings and frames are kept outside the repository (session scratchpad, folder `harness`) and can be regenerated with the commands in `scripts/harness/README.md`.

Faith-neutral and gather rules (L-31) apply to InvitationHub's main website only; templates keep their own symbols.

## 1. Desktop (1280 x 800)

| # | Behaviour | Measured | Notes |
|---|---|---|---|
| 1 | Cold load to page reveal | 10.6 s | Network and asset size; first visible loader at 1.1 s |
| 2 | Warm load to page reveal | 6.2 s | Loader visible from 0.3 s |
| 3 | Counter | Three-digit odometer at the bottom left, numerals about 112 px tall; warm: 1 at 0.64 s, 50 at 2.57 s, 70 at 2.79 s, 97 at 4.19 s, 100 at 4.79 s | Driven by loading; progress curve stored as `B02.warm.counter` |
| 4 | Last 3 percent of the counter | 0.60 s warm, 0.72 s cold | About 15 percent of the counting time |
| 5 | Odometer roll of one digit | 517 ms warm, 467 ms cold | Two stacked numerals per column roll up by one slot |
| 6 | Loader bar to brand mark | At 100 the loader bar (drawn on a canvas) has folded into the letter mark; 1.38 s from 100 to the end of the reveal | Frames `opening/f-004404` |
| 7 | Reveal of the page | 283 ms: the mark grows and turns into a window onto the page, which shows through it | Pixel method; not a cut (see section 3) |
| 8 | Counter exit | The digits roll down out of view during the reveal | Frame `opening/f-005154` |
| 9 | Header entrance | Four items rise 55 px, t99 633 ms, 100 ms stagger | After the reveal |
| 10 | Hero title entrance | 14 words rise 54 px and turn from 15 degrees to 0; rise t90 500 ms, t99 783 ms (exponential-like, rate 5.5 per s); turn t90 367 ms; 50 ms stagger; first word 67 ms after the cover is gone | Easing nearest quad-out (RMSE 0.063) |
| 11 | Corner crosses under the hero | Each turns 180 degrees in 475 ms, 100 ms stagger | |
| 12 | Scrolling model | The document never scrolls: a fixed layer 45,944 px tall holds a page container that is translated | Body overflow hidden |
| 13 | One wheel notch (deltaY 100) | 100 px; t50 32 ms, t90 175 ms, t99 366 ms; still within 2 px at 309 ms | Up notch is symmetric (-100 px, t90 182 ms) |
| 14 | Smoothing curve | One exponential: rate 11.95 per s (11.7 early, 12.0 late) | No second stage |
| 15 | Wheel delta mapping | deltaY 40 gives 40 px, 240 gives 200 px, 600 gives 200 px | 1:1 with a cap of 200 px per wheel event |
| 16 | Sustained wheel run | 16 notches 100 ms apart: 1,606 px, peak 1,615 px/s, 96 px still to travel at the last input, rate 12.0 per s after it, still 349 ms later | |
| 17 | Keyboard | Arrow Down and Up: 100 px, t90 179 and 191 ms (smoothed); Page Down: 800 px (one viewport), t90 196 ms; Space: nothing | |
| 18 | Scroll indicator | A 6 x 160 px bar at the right edge fades in within 432 ms of the first input and out 1,566 ms after the last | |
| 19 | Header while scrolling | Does not move (0 px); the logo stays black over the light sections measured | Never tucks away |
| 20 | Hero title, frame and scroll hint | Scroll away with the page (travel ratio 1.00) | The hero is not pinned |
| 21 | Hero frame | Inset 64 px at both sides, 1,152 x 564 px, top at 186 px; corners are drawn in WebGL (no CSS radius) | |
| 22 | Reel title lines | Move slightly faster than the page (1.05) | Mild parallax |
| 23 | Reel description | Faster than the page (1.15) | |
| 24 | Reel video card | Slower than the page (0.95; its own offset grows from 0 to 46 px); its title slower still (0.89) | |
| 25 | Card bending (B13) | The reel video card, drawn in WebGL, bends into a curved, tapered shape during and just after fast scrolling and flattens again | Frame `fast/f-001721`; confirmed |
| 26 | Ribbon across sections (B13) | A glossy blue 3D tube enters from the left edge and continues between sections like a thread | Frames `fast/f-000521`, `f-001721`; confirmed |
| 27 | Featured title letters | Rise 102 px and turn from 9.8 degrees to 0; t90 350 ms, t99 533 ms (rate 8.3 per s); 33 ms stagger; first letter 166 ms after the scroll input | Time-based once triggered |
| 28 | Featured note lines | Rise 16 px; t90 500 ms; 50 ms stagger; first line 316 ms after the input | |
| 29 | Journey title words | No movement in the measured window | Re-measure in Phase 2 |
| 30 | Cursor | System cursor (auto, pointer over buttons); no custom cursor element; nothing follows the pointer | |
| 31 | Magnetic buttons | None (0 px of pull) | |
| 32 | Header button hover | Arrow slides in 35 px (t99 250 ms, starts after 30 ms), label shifts 21 px (250 ms), dots shrink to nothing (100 ms), fill colour changes (367 ms) | Leave is the exact reverse with the same timings |
| 33 | 3D scene and the pointer | Pixel change reaches 63 percent of its final value about 1.46 s after a pointer move | Screenshot method, about 100 ms resolution; the scene also moves by itself |
| 34 | Featured list hover: arrow | Slides in 38 px, t99 233 ms after a 113 ms delay, quad-out | Leave: 217 ms, quad-in |
| 35 | Featured list hover: name letters | Shift 57 px in 317 to 325 ms; later letters lead (the last letter is half way 34 ms before the first) | Leave: 283 ms, quad-in |
| 36 | Menu open | Three stacked cards at the top right rise 88 to 124 px, turn from -3.4 degrees to 0 and fade in; t99 400 to 417 ms; about 33 ms stagger | Starts 18 to 60 ms after the click |
| 37 | Menu wash | A light wash behind the cards fades to 20 percent in 334 ms | |
| 38 | Menu button | Label rolls from Menu to Close in 250 ms; the dots icon turns | |
| 39 | Menu close | Cards drop back together, t99 400 ms after an 80 ms delay; the wash fades after 429 ms over 333 ms | |
| 40 | First menu open | A main-thread stall of about 0.43 s before the cards move (on this machine) | Not something to copy |
| 41 | Page transition: start | An open menu folds first; the cover starts about 1.04 s after the click | URL changes at the click |
| 42 | Page transition: cover | Black, with the brand mark; closes in about 0.45 s (0.25 s by the dark-pixel method) | Canvas overlay |
| 43 | Page transition: wait | Covered while the next page loads: 3.7 to 3.8 s here | Network dependent |
| 44 | Page transition: reveal | Opens in 0.20 to 0.27 s; the main 3D canvas stays mounted | |
| 45 | Keep scrolling to the next page | At the end, each wheel notch fills the next-page bar by about 3.4 percent (54 percent after 16 notches); without input it drains (54 to 22 percent in 1.8 s); full after 39 notches, then the page transition opens the next page | |
| 46 | Frame timing on this machine | p50 16.7 ms, p90 16.8 ms, p99 33.4 ms; 2.3 percent of frames late; 7 stalls over 100 ms, longest 417 ms | The sampler adds work per frame |

## 2. Touch (375 x 812, DPR 3)

| # | Behaviour | Measured | Notes |
|---|---|---|---|
| 47 | Loading | Cold 8.9 s, warm 6.8 s; last 3 percent 0.62 to 0.65 s | Same counter and mark |
| 48 | Scrolling model | Virtual scroll on touch too: body overflow hidden, the document does not scroll natively | Conflict with our baseline: section 4 |
| 49 | Finger follow | 1:1 while the finger is down (ratio 1.01 to 1.04) | |
| 50 | Momentum | After release the page glides with an exponential decay of 2.13 to 2.18 per s (time constant about 0.47 s); still 2.0 to 2.7 s after release | Same rate for slow drags and flicks |
| 51 | Momentum distance | 0.13 to 0.28 s of the release speed (shorter for very fast flicks) | Release speed is smoothed or capped |
| 52 | Tap feedback | The menu button's fill colour changes in 333 ms, 28 ms after the touch | |
| 53 | Menu under touch | Same cards: t99 400 ms, about 33 ms stagger, 60 ms after the tap; wash 350 ms | |
| 54 | Pointer media | Coarse pointer and no hover reported | Hover effects do not fire on touch |

## 3. Corrections to the audit of 2026-11-16

- Wheel (old row 8): one notch moves 100 px, not 200 px; 200 px is the cap per wheel event. The decay is one exponential at about 12 per second. Page Down does move (one viewport); Space does nothing.
- Reveal (old row 4): not a cut; the brand mark grows into a window onto the page in about 0.28 s.
- Featured hover (old row 12): arrow 233 ms after 113 ms (not 350 ms after 100 ms); letters 317 to 325 ms (not 400 ms).
- Menu (old row 19): cards about 400 to 417 ms with about 33 ms stagger (not 450 ms and 50 ms).
- Card bending and the ribbon (old rows 10 and 11) exist and are now confirmed with frames; the earlier QA note listed them as missing in our build, which is correct: they are still to be built (B13).
- Cursor: the reference home page has no custom cursor (old row 12 noted the system cursor on the list only; it is the same everywhere measured).

## 4. Conflicts and decisions this audit raises

1. Touch scrolling (C06): the reference uses its own virtual scroll with momentum on touch; our baseline (INTERACTION_AND_3D_SPEC section 1.2) keeps native scrolling on touch. Matching exactly needs the owner's decision before Phase 1 changes the baseline.
2. Cursor (B04): the requirement says "custom cursor ... match"; the reference has none. Exact match means the system cursor with the same hover micro-interactions and a pointer-reactive scene (attract, never push, L-31).
3. Hero structure (B03): the reference hero scrolls away with the page inside an inset frame, and the long pinned 3D journey comes later; our four heroes are pinned from the top. Resolved 2026-11-18: the owner chose the reference's frame (L-36); hero one now sits in a frame 64 px in from both sides and its block moves up 1:1 with the page, while the pinned journey continues to hero two (B03 rows C1 to C3 pass).
4. Header (B10) and menu (B08): the reference header never tucks away and its menu is three stacked cards, not a full-screen layer. Resolved 2026-11-18: the header no longer tucks away (DEFECT-REGISTER P2-12), and the owner chose the reference's stacked cards (L-35); on phones the reference's wash covers the page in its own colour (touch recording: wash opacity 1), which the prototype follows in the menu's colour.

## 5. Not measured yet (to do in the phase that builds them)

About, Projects, a project page, Labs and Contact pages and their own entrances; the 35,433 px pinned journey (camera path, tunnel colour changes, giant letters); the closing statement and its rolling title letters; idle ambient motion timings; the scrollbar drag; keyboard focus behaviour; the touch overscroll at the page end; landscape phone; 120 Hz behaviour.

## 6. What this means for InvitationHub (targets for Phase 1)

- Smooth scroll: wheel delta 1:1 with a 200 px cap per event, one exponential at 12 per second (t90 about 175 ms, still at about 310 ms), keyboard 100 px arrows and one-viewport Page Down with the same smoothing; Space kept by the owner for keyboard users (L-37, 2026-11-18; the reference ignores it).
- Text: words rise about 54 px and turn from 15 degrees with 50 ms stagger (t90 500 ms); letters rise and turn from about 10 degrees with 33 ms stagger (t90 350 ms); lines rise about 16 px with 50 ms stagger.
- Hover: arrow 233 ms after about 110 ms; letters 320 ms with the last letters leading; buttons 250 ms parts and a 367 ms fill, reversed on leave.
- Menu: three stacked cards, 400 ms, 33 ms stagger, -3.4 degree tilt, 20 percent wash.
- Transitions: cover about 0.45 s, reveal about 0.25 s, canvas kept; the cursor-origin colour wipe stays as the owner's chosen difference (L-31).
- Keep scrolling: about 3.4 percent per notch, drains when idle, opens the next page when full.
- Touch: 1:1 follow and an exponential glide at about 2.15 per second, if the owner chooses to match it (section 4).
