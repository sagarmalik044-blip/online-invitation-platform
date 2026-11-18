# Phase 0 report: preparation (no build changes)

Written on 2026-11-17 by the build session (Opus 5.5, maximum effort, working alone in the chat per the owner's override, MASTER_PROMPT section 0b). Branch `claude/invitationhub-marketing-prototype-d523db` on `594786a`; nothing committed.

## 1. What Phase 0 delivered

| Deliverable (MASTER_PROMPT section 8) | Where |
|---|---|
| Files read | PROGRESS.md lists them, and what was not read in full |
| Reference audit refreshed with numbers and touch (54 rows) | `motion-audit.md` |
| Capture and measurement harness for both sites | `scripts/harness/` (README with commands and rules) |
| Requirements register (53 rows) and scorecard generator | `qa/register.json`, `scripts/scorecard.mjs`, `SCORECARD.md` |
| Reference versus ours comparison | `qa/compare-desk-1x.md`, `qa/compare-touch.md`, metrics in `qa/metrics/` |
| Automatic checks (fonts, contrast, symbols, claims, build, sizes, console) | `scripts/qa/checks.mjs`, `qa/results/checks.json` |
| Existing build runs | `pnpm build` passes; preview on port 5174 runs; console clean in English and Hindi |
| Planned downloads and tool installs | Section 6 |
| Palette research and contact sheet plan | Section 5, `qa/palette/research.json` |
| Defect register | `DEFECT-REGISTER.md` |

## 2. The most important findings about the reference

1. **No custom cursor.** The reference home page uses the normal system cursor (arrow, hand over buttons), no ring or dot, no magnetic buttons. Its "cursor feel" is the hover micro-interactions (button parts move in 250 ms, fill in 367 ms) and a 3D scene that reacts slowly to the pointer.
2. **Scroll is virtual and fast-settling.** One wheel notch moves exactly as far as the wheel says (100 px for a normal notch) with a cap of 200 px per wheel event, settling as one exponential at about 12 per second (90 percent in 175 ms, still in about 310 ms). Arrow keys move 100 px, Page Down one screen, Space nothing. The old audit's "200 px per notch" was the cap, not the step.
3. **On phones it is virtual too**: 1:1 finger follow, then a glide that decays at about 2.15 per second (2 to 2.7 s to stop). Our baseline keeps native scrolling on touch (conflict C06, section 7).
4. **The hero is not pinned.** Title, scene frame (inset 64 px) and hint scroll away with the page; the long pinned 3D journey comes later. The header never hides; the menu is three small stacked cards, not a full screen.
5. **Card bending and the ribbon exist** (frames captured): the reel card bends with fast scrolling and a glossy 3D tube runs between sections. B13 is therefore a build item.
6. **Opening**: a rolling odometer counter (each digit rolls in about 0.5 s, the last 3 percent takes about 0.6 s), the loading bar folds into the brand mark at 100, then the mark grows into a window onto the page in about 0.28 s (not a cut). Our opening is the 3D name (owner decision L-31); its counter and reveal timing can still follow the reference.
7. **Text reveals**: words rise about 54 px from 15 degrees with 50 ms stagger (90 percent in 500 ms); letters rise and turn from about 10 degrees with 33 ms stagger (90 percent in 350 ms); lines with 50 ms stagger.
8. **Page transition**: an open menu folds first, a black cover with the mark closes in about 0.45 s, waits while the next page loads, opens in about 0.2 to 0.27 s; the 3D canvas is never torn down.
9. **Keep scrolling**: about 3.4 percent of the bar per wheel notch, draining when idle, 39 notches to open the next page (ours opens after 12, with no drain).

## 3. Where our prototype stands against the reference (baseline, before any change)

Desktop: **16 of 69** comparisons inside tolerance (one more is an owner-decided difference). Touch: **2 of 7**. Full tables: `qa/compare-desk-1x.md`, `qa/compare-touch.md`.

| Area | Reference | Ours now | Gap |
|---|---|---|---|
| Wheel notch | 100 px, 90 % in 175 ms | 90 px, 90 % in 249 ms | slower smoothing (rate 8.2 vs 12 per s), no 200 px cap |
| Keyboard | 100 px arrows, 800 px Page Down, smoothed; Space ignored | 40 px arrows, 700 px Page Down, Space 700 px | different steps |
| Cursor | system cursor, no magnet | custom ring and dot, 13.6 px magnetic pull | different |
| Hero | scrolls away in an inset frame | pinned full-bleed journey | different structure |
| Text rise | 54 px, 15 degrees, t90 500 ms | 64 px, 4 degrees, t90 367 ms | different values |
| Letters | t90 350 ms, 33 ms stagger | t90 317 ms, 33 ms stagger | close; easing curve differs (RMSE 0.107) |
| List hover | arrow 233 ms after 113 ms; letters 57 px, last letters lead | arrow 317 ms after 15 ms; letters 52 px | close on letters, arrow differs |
| Menu | 3 cards, 400 ms, -3.4 degree tilt, 20 % wash | full-screen wipe, links 533 ms, +4 degree tilt | different |
| Page transition | cover 0.45 s, reveal 0.2 s | cover 0.05 s, reveal 0.13 s | faster, different |
| Keep scrolling | 39 notches, drains | 12 notches, no drain | different |
| Touch glide | decay 2.13 per s, 0.13 s of release speed | native: decay 3.41 per s, 0.82 s | different |
| Frame time | p90 16.8 ms | p90 16.8 ms, 0.5 % late; 3 stalls over 100 ms (first hover on the featured list about 330 ms) | stalls to fix |

## 4. Scorecard (generated)

See `SCORECARD.md`. Summary at the time of writing: weighted pass rate **11.3 %** (23 of 203 weight points); P0 rows passed 4 of 33 (OWNER rows excluded); PASS 5, PARTIAL 1, FAIL 13, NOT-RUN 28, OWNER-PENDING 6. Passing now: A01 fonts, A03 contrast of the current themes (partial: the new palettes must pass it again), A08 faith-neutral scan, F03 build, sizes and console, F04 claims.

Most rows are NOT-RUN because Phase 0 builds nothing: pages, heroes, assets, palettes, tiers, accessibility and mobile performance are measured in the phases that build them.

## 5. Palette research and the contact sheet plan

**Research (section 5.1).** The first screen of 22 home pages was captured at 1280 x 800 and reduced to colour clusters with k-means in CIELAB (`scripts/palette/research.mjs`; numbers in `qa/palette/research.json`, captures outside the repository). 14 loaded; 8 refused automated browsers (Cartier, Tiffany, Bulgari, Rolex, Dior, Chanel, Maison Francis Kurkdjian, Four Seasons, HTTP 403) and were skipped, not bypassed. The reference itself was still on its black loader at capture time.

| Site | Ground | Structure | Accent |
|---|---|---|---|
| Patek Philippe | warm black #0D0805 (L 3) | 64 % dark, no chroma | bronze and grey in the imagery |
| Valentino | green-black #141E21 (L 10) | 54 % dark | one emerald #1F6B4C |
| The Leela | olive #404D1B with cream #E2CCB3 | warm, 48 % chromatic (photography) | bronze #A08466, orange #D8793D |
| Graff | white #F6F8FA (L 97) | 66 % light | rose copper #D2956F, warm skin tones |
| Byredo | warm grey #BDB3AB | quiet | antique gold #D5B16B |
| Oberoi | white with black type | 72 % light, 27 % dark | navy #242158 |
| Aman | stone grey #545253 and ivory #F3EEE7 | muted, no chroma | none |
| Van Cleef & Arpels, Elie Saab, Sabyasachi, Manish Malhotra | photography-led greys and greige | 0 to 1 % chromatic | none in the interface |

What reads as expensive, from these numbers: (1) the interface carries almost no colour (0 to 9 % chromatic pixels on most sites); colour lives in the photography and the materials; (2) grounds are either very light (L 89 to 100) or very dark (L 3 to 10), never muddy mid-tones; (3) the dark grounds are not neutral black but lean warm (Patek) or green (Valentino); (4) one disciplined accent at most, usually a metal (antique gold, rose copper) or one jewel tone; (5) gold appears as light on objects, never as a flat fill. The reference site follows the same logic: a light lavender-white page with dark 3D windows.

**Four directions to build live in Phase 1** (one token file, `?theme=` switch, each with its own page grounds, hero worlds, metals, paper, interface, wipes and 3D light tint):

| Theme | Ground and raised | Text | Metals | Accent | Hero worlds |
|---|---|---|---|---|---|
| Noir Champagne | warm black #0C0907, #16110D | ivory #F2ECE2 | champagne gold, rose gold | none (metal only) | one warm family, changed by light, not by hue |
| Emerald Atelier | emerald-black #07140F, #0B1F18 | cream #EFE7D6 | antique gold | one emerald #1F6B4C for focus and the active state | deep greens to forest and bottle, gold light |
| Midnight Sapphire | ink #070A16, #0E1428 | porcelain #F1F0EC | platinum and champagne | one sapphire #2E4FD8, once per screen | night blues with silver light |
| Ivory Atelier | warm ivory #F4EFE7, #FBF8F3 | charcoal #1A1714 | rose copper, antique gold | none | dark 3D windows inside a light page, like the reference |

These values are starting points from the research; Phase 1 tunes them on the rendered site, then the tests run: contrast of every pair, colour-blind simulation of the main actions, luminance steps (ground, raised, text), hue count per screen, and a check that metals still read as metal.

**Contact sheet plan.** For each theme the harness captures the opening (three moments), every hero (two moments), intro, featured list with a hover, the open menu, the footer and the phone view; the captures are joined into one sheet per theme plus one side-by-side sheet, and each theme gets a live link. You compare them on the running site and pick one (A02). My recommendation follows after seeing them rendered; on the research alone, Emerald Atelier (green and gold reads rich and celebratory without any religious symbol) and Noir Champagne are the strongest candidates.

## 6. Planned downloads (Phase 1) and tool installs

Nothing has been downloaded yet. Licences were read on the source sites on 2026-11-17 (Poly Haven licence page: CC0; ambientCG licence page: Creative Commons CC0 1.0). Originals will stay outside the repository; only optimised files go in, each with a row in `ASSET-MANIFEST.md`.

| # | Asset | Source | Licence | Files and size | Use |
|---|---|---|---|---|---|
| 1 | Monochrome Studio 02 (studio light) | polyhaven.com/a/monochrome_studio_02 (Grzegorz Wronkowski) | CC0 | `monochrome_studio_02_2k.hdr` 5.94 MB (1K: 1.49 MB) | Reflections on gold, rose gold, pearl, glass |
| 2 | Paper 001 | ambientcg.com, Paper001 | CC0 | `Paper001_1K-JPG.zip` 4.80 MB | Card and envelope paper |
| 3 | Velour Velvet | polyhaven.com/a/velour_velvet (colormass, Rico Cilliers) | CC0 | 1K JPG diffuse 0.70, normal 0.66, roughness 0.90 MB | Ring box |
| 4 | Crepe Satin | polyhaven.com/a/crepe_satin (colormass, Rico Cilliers) | CC0 | 1K JPG diffuse 0.58, normal 0.66, roughness 0.79 MB | Ribbon and gift |
| 5 | Venue props | Poly Haven chandeliers (Chandelier_01 to 03) | CC0 | to confirm (1K glTF) | Hero 2 story, the venue entrance |
| 6 | Rose | Not on Poly Haven; to search on Poly Pizza, Quaternius, Kenney (CC0) | to verify | under 5 MB | Anniversary keepsake (QA-22); fallback: another keepsake |
| 7 | Person or hands for the story | Quaternius base characters (CC0) to check; MakeHuman needs a system install | to verify | under 10 MB | Hero 2 story beat 4; fallback: silhouette |

Expected total about 20 to 30 MB; no single file over 50 MB, so no extra confirmation is needed under L-32. Poly Haven also lists a lamp model tied to one religion: it will not be used anywhere on the marketing site (L-31).

Tool installs (project-local npm dev dependencies, no system install): `@gltf-transform/cli` (MIT, model compression with Meshopt), `sharp` (Apache-2.0, WebP and AVIF textures), `pixelmatch` (ISC, image diffs), `axe-core` (MPL-2.0, Phase 4). Already added in Phase 0: `playwright-core` 1.65.1 (Apache-2.0) and `pngjs` 7.0.0 (MIT). Not planned unless you agree: KTX-Software (system install for KTX2 textures; the prototype can use WebP instead) and Playwright's own WebKit and Firefox builds (Phase 4, sizes stated then).

## 7. Decisions and conflicts (asked one at a time)

| # | Item | Why it needs you | Recommendation |
|---|---|---|---|
| 1 | **C06 touch scrolling** | The reference glides with its own momentum on phones; our baseline (INTERACTION_AND_3D_SPEC 1.2) keeps native scrolling on touch. Changing the baseline is your decision (change control). | Match the reference on phones that get the 3D tiers; keep native scrolling on weak phones and inside WhatsApp, Instagram and Facebook browsers (they already get the 2d tier) |
| 2 | Cursor | Your instruction is an exact match; the reference has no custom cursor. Plan: system cursor, the reference's hover micro-interactions, the pointer-reactive scene (attract, never push), cursor-origin colour wipes kept (L-31). Say so if you want to keep the ring cursor. | Exact match |
| 3 | Hero, header, menu structure | Exact match means: hero 1 in an inset frame that scrolls away, the pinned journey after it, a header that stays, a three-card menu. Your earlier rules (several heroes, 3D name opening, cursor-origin wipes) stay. | Exact match, built in Phase 2 |
| 4 | Space key | The reference ignores Space; keyboard users expect it to scroll. | Keep Space scrolling (an accessibility-based difference, to record) |
| 5 | Hero 2 "by transport" | Still open from the gap list: a path of light (assumed) or a vehicle. | Ask before Phase 2 |
| 6 | Independent audit | You asked for no other agent, so section 10.4's auditor is replaced by a "how to audit me" step (section 9). | As you asked |

## 8. Owner checks (only you can judge these)

| ID | What to check | How |
|---|---|---|
| A02 | The new palette | Phase 1 gate: open the site with each `?theme=` value and the contact sheet; pick one |
| B16 | Smoothness in your own Chrome | Each gate: open `http://localhost:5174`, scroll with your mouse wheel and touchpad, compare with lusion.co side by side |
| C06 | Touch scrolling choice | Section 7, item 1 |
| C07 | Real phones | Phase 4: a one-page device test script and a link on the same Wi-Fi |
| D06 | Heroes feel expensive | Phase 2 gate |
| F05 | Production stack note | Phase 5 |

## 9. How to audit this phase (owner override, section 0b)

Open a fresh chat in `prototype/web` and ask it to read only `qa/register.json`, `scripts/harness/README.md` and MASTER_PROMPT section 4, then re-run the harness commands in that README with its own out folder (outside the repository), run `node scripts/qa/checks.mjs` and `node scripts/scorecard.mjs`, and compare the new SCORECARD.md and `qa/compare-*.md` with these. The builder never grades its own taste: only harness numbers and your checks count.

## 10. Honest limits

- Measured on one laptop (Intel Iris Xe, 60 Hz) in headless Chrome; no real phone, Safari, Firefox, 120 Hz display, screen reader or native Hindi review.
- Feel is judged from time series and frame strips, not watched live; your own review in Chrome is the real gate (B16).
- The harness sampler adds work to every frame; frame-time numbers are an upper bound.
- The checks were refined once in this phase before any build change: the symbol scan returned 7 hits, all reviewed as false positives (the verb "crosses", the word "cross-section", a font kerning pair O+m); "cross" and "om" are now searched only in user-facing content. Listed here so the change is visible.
- Pages not yet measured on the reference: About, Projects, a project page, Labs, Contact, and the 35,433 px pinned journey in detail.
