# QA defect report: Home part 1 ("Maison"), run 3

Independent visual QA of the run-2 prototype, 2026-11-17. Sections 1 to 4 were written from the rendered site before any fix. Section 2 has a status for every defect; sections 3 and 5 record what was seen in the browser after the fixes.

## How this was inspected

- Production build (port 5174) in headless Chrome 157 on this machine's real GPU (ANGLE, Intel Iris Xe, Direct3D 11, confirmed with `WEBGL_debug_renderer_info`), driven through the DevTools protocol with real mouse, wheel and keyboard input and the page's own measuring helpers.
- Sizes: 1440 x 900 at device factor 2 (exposes blur), 1280 x 800 at factor 1, 1536 x 864 at factor 1.25 (a typical 1080p laptop), 375 x 812 mobile at factor 2. Also Hindi, the three themes, the tiers 3d-high, 3d-low, 2d and static, and emulated reduced motion.
- 1:1 device-pixel crops of metal, letters, paper, type and pearls were cut from lossless captures and measured (luminance percentiles, mean colour).
- Captures live in the session scratchpad folder `qa`: `before-NN-*` (taken before any change), `after-NN-*` (same steps on the fixed build), side-by-side pairs and crop pairs in its `pairs` subfolder. They are not part of the repository.
- Nothing was judged from source code alone. Every cause below was found in the code after the defect was seen.

## 1. What every visual element really is

| Element | Kind | Where |
|---|---|---|
| Opening screen, odometer counter, status, hairline progress | DOM and CSS | `Opening.tsx`, `.op-*` |
| 3D wordmark (opening and hero 1) | Real 3D: 13 extruded, bevelled letter meshes from the Bricolage Grotesque outlines; metal faces and walls, pearl faces on "Hub". Run 3: inset 4-segment bevel, smooth wall normals, softly domed faces, no emissive | `stage/wordmark.ts`, `stage/geometry.ts`, `stage/materials.ts` |
| Studio lighting | Procedural environment captured by PMREM; a key and a rim light and a weak pointer light on the camera; no shadows. Run 3: neutral softboxes with black gaps instead of a dim gold-tinted room | `stage/env.ts`, `stage/Stage.ts` |
| Hero backgrounds, journey wipes, pointer response | Full-screen shader quad (one radial light pool per world, soft wipe disc) | `stage/background.ts` |
| Gold dust | GPU point sprites (run 3: 420 on 3d-high, 140 on 3d-low, fine only) | `stage/dust.ts` |
| Bloom, vignette, tone mapping | One post pass on 3d-high (run 3: bloom only above 2.2, no canvas grain, vignette 0.14) | `stage/post.ts`, `config/site.config.json` |
| Paper grain overlay | Static noise image, fixed. Run 3: under the canvas and the words, soft-light | `App.tsx` (`Grain`), `.grain` |
| Hero 2 envelope and card | Real geometry: back panel and edges as thin boxes, pocket front, flap, a wax seal (extruded disc, rim, gold spark); the card is two halves of real thickness. Canvas 2D textures for paper, lining and card faces; run 3 adds foil maps (metalness and roughness), a contact shadow plane, no glow sprite, no spill light | `stage/envelope.ts`, `stage/textures.ts` |
| Hero 3 rings and pearls | Real geometry: two lathe bands, a faceted round stone with four prongs, 96 instanced pearls (40 on 3d-low). Run 3: no glint sprites | `stage/rings.ts` |
| Hero 4 keepsakes | Real geometry, procedural: ring box, heart, balloon, gift, key, rose, sparkle | `stage/occasions.ts` |
| Journey frame contraction | CSS `clip-path` on the canvas | `StageHost.tsx` |
| Section colours and wipes, menu and route wipes | CSS gradients and CSS mask circles | `Backdrop.tsx`, `engine/wipe.ts`, `Menu.tsx`, `RouteTransition.tsx` |
| Cursor glow over sections | Two radial-gradient divs following the pointer (run 3: toned to near-background colours) | `Backdrop.tsx`, `.bd-glow` |
| 2d tier journey | CSS and SVG (gradient-clipped wordmark, CSS 3D envelope, SVG rings, pearls and motifs) | `Journey2D.tsx`, `art/Motifs.tsx` |
| Static tier | The same CSS and SVG, stacked | `Journey.tsx` |
| Intro, featured list, footer, keep-scrolling band, menu, header, stub pages | DOM text and CSS | `sections/*`, `components/*` |
| Featured hover preview | CSS card with an SVG motif. Run 3: generated card-stock texture, foil double rule, square corners, physical shadow | `Featured.tsx`, `.pc*` |
| Logo, icons, favicon | Inline SVG | `Logo.tsx`, `Arrow.tsx`, `index.html` |

No photograph, downloaded texture, HDRI or model is used anywhere.

## 2. Defects and status

Severity: S1 makes the page look cheap or broken at first sight; S2 clearly visible; S3 polish. Status: **Fixed, verified** = seen fixed in the rendered browser; **Improved** = better but not at the standard; **Partly fixed**; **Not fixed**.

| ID | Sev | Component (file) | Evidence (before / after) | Root cause | Fix | Status |
|---|---|---|---|---|---|---|
| QA-01 | S1 | All gold: wordmark, rings, key, star (`env.ts`, `materials.ts`, `wordmark.ts`) | before-07a / crop-07a, pair-03, pair-19 | Dim studio whose softboxes were tinted with the theme's gold and rose: gold reflected gold light (khaki, olive); one flat frontal panel made each letter face a single painted tone | Neutral studio built for metal (strips with black gaps, horizon falloff on the wall behind the camera), metal colours from new theme tokens `metalGold` and `metalRose`, polished faces over satin walls | Fixed, verified |
| QA-02 | S1 | Artificial glow (`materials.ts` `withGlow`, bloom, `rings.ts` glints, `envelope.ts` spill, 3d-low halo, `background.ts` glow, DOM drop-shadows) | before-03, -08, -12, -40 / after-03, -12, -40 | Emissive fresnel rim and emissive sweep painted light onto the letters; bloom from 1.05; additive star sprites; glow sprite plus a point light of 28 inside the envelope; yellow cursor glow; drop-shadow glows | All removed; the opening's sweep is now a real light (the studio turns through it); bloom from 2.2 at 0.16 (only the hottest glints); the pointer moves the world's own light pool | Fixed, verified |
| QA-03 | S2 | Haze over the frame (`post.ts`, `Grain`, `background.ts`) | before-07b / crop-07b | Two grains (animated WebGL grain and a 4 % noise layer over all text), vignette 0.42, plus or minus 8 % noise in the gradients | No canvas grain; CSS grain under the words in soft-light; vignette 0.14; noise 1.5 % | Fixed, verified |
| QA-04 | S2 | Hero copy layers (`Journey.tsx`, `.jr-par`) | measured `translate3d(0, 12.7px, 0)` | Text on promoted layers at fractional offsets | Offsets snapped to device pixels (measured after: 12.5 px, -39.5 px at factor 2), no permanent `will-change` | Fixed, verified |
| QA-05 | S2 | Quality governor (`governor.ts`, `ticker.ts`, `StageHost.tsx`) | perf runs at factor 2 | It never stepped back up (the headroom test, p90 below 0.8 of a frame, cannot pass with refresh-locked frames) and it measured callback times, which smooth dropped frames away: 11 to 21 % late frames at factor 2 went unnoticed | Measures the rAF vsync timestamp; over budget also when more than 5 % of frames are late (spec: 95 % on time); one probe back up after 10 s on time, locked if it fails | Fixed, verified (log: post-off, dpr 2 to 1.75, one probe, locked; then p90 16.8 ms, 0 % late) |
| QA-06 | S3 | Opening counter (`Opening.tsx`) | before-01 / after-01 (pair-01) | Fallback font shown before the display font loads | Counter and status appear once the font is ready | Fixed, verified |
| QA-07 | S1 | Faceted extrusions: letters, heart, star, seal (`geometry.ts`) | before-23a / crop-23a | Non-indexed extrusions keep flat face normals: stair-stepped bevels; the letter bevel was 1.5 % of the cap height | Creased smooth normals, flat caps, larger 4-segment bevel, softly domed faces | Fixed, verified |
| QA-08 | S2 | Opening doors (`wordmark.ts`) | before-04 / after-04 | The word split at letter 7 of 13 ("Invitat ionHub") | Splits between the two words; the world opens through that gap | Fixed, verified |
| QA-09 | S2 | First flight blow-out (`Stage.ts`) | before-08 / after-08 | Letters passed a point light of 2.5 in front of the camera | Weak short-range pointer light (0.6, 8 units), bloom fix | Fixed, verified |
| QA-10 | S2 | "Hub" in pearl (`wordmark.ts`) | before-07 / after-07 | Pearl under warm light read as cream plastic | Neutral light; whiter pearl face with gold walls | Fixed, verified |
| QA-11 | S1 | Card "pasted" on the envelope, seal over the card text (`envelope.ts`) | before-12 / after-12 (pair-12) | The card was drawn in front of the pocket from its first move; the seal half stayed on the body | Card stays inside until it clears the opening, then comes forward; one seal on the flap; exact 180-degree fold (a 0.004 rad error pushed the card through the pocket front) | Fixed, verified |
| QA-12 | S2 | Hero 2 composition (`envelope.ts`, `Stage.ts`) | before-14 / after-14, after-43, after-56 | Card stacked above the envelope, touching the top, covering the rail label | Portrait card resting in front of the opened envelope inside the right half; centred on phones | Fixed, verified |
| QA-13 | S1 | Pearls cross the headline (`rings.ts`) | before-17, -18 / after-17 (pair-17) | Gathering spiral started 7.5 to 13 units out | Strand starts in an arc on the left; paths bend only leftward; smaller heart with a clear gap | Fixed, verified |
| QA-14 | S1 | Keepsakes overlap text and each other (`occasions.ts`, `Stage.ts`) | before-22, -23, -27 / after-21..28 | Wheel radius put neighbours on the copy | One large focal keepsake above the words; others small on an arc above | Fixed, verified |
| QA-15 | S2 | Empty mid-flight frames (`Stage.ts`) | before-09 / after-09 | Stations 40 units apart | 30 units | Improved (the arriving object is only slightly larger) |
| QA-16 | S3 | Two identical gold buttons in hero 1 (`Header.tsx`) | before-07 / after-07 | Header and hero both used the gold pill | Header button is an outline; the hero button is the one primary action | Fixed, verified |
| QA-17 | S1 | Pearls read beige (`materials.ts`, `rings.ts`) | before-19a / crop-19a | Warm light on a cream base, no highlight | Neutral light; white pearl with clear coat and faint orient | Fixed, verified |
| QA-18 | S1 | Heart reads as chocolate (`occasions.ts`) | before-23a / crop-23a | Dark studio, faceted normals, faces tilted toward the floor | QA-01, QA-07, domed face, faces lean up | Fixed, verified |
| QA-19 | S2 | Stones read as grey paper kites | before-19b / crop-19a | Squashed octahedron, metalness 0.15 | Faceted round brilliant, clear high-index dielectric | Fixed, verified |
| QA-20 | S2 | Balloon reads as a dull cream egg | before-24 / after-24 | Pearl material in a warm dim light | Ivory glossy balloon, set a little smaller | Improved |
| QA-21 | S2 | Ring box reads as red clay | before-21a / after-21 | Velvet sheen invisible in the dim studio | Ink velvet with a visible sheen; QA-01 | Improved |
| QA-22 | S2 | Rose reads as a brown blob on a stick | before-27 / after-27 | Sphere-segment petals in dark metal | Porcelain blush petals on a gold stem | Improved; needs a modelled asset (section 4) |
| QA-23 | S2 | Paper reads as tan cardboard | before-14b / after-14 | Cream key light on ivory paper | Near-neutral key | Fixed, verified (mean colour of the card 206, 170, 140 before; 239, 232, 218 after) |
| QA-24 | S1 | Invitation card (`textures.ts`, `envelope.ts`) | before-14a / crop-14a, crop-43a | Double border per half, zero thickness, no shadow, bold sans line, illegible emissive RSVP line, foil as glow | One foil frame across the fold; foil as metal with a letterpress edge; serif italic name, spaced capitals; thickness; contact shadow; natural 8-degree open fold | Fixed, verified |
| QA-25 | S2 | Seal left a red "crown" on the envelope | before-14b / after-10 | Cracked seal halves | One seal on the flap tip, raised rim, gold spark | Fixed, verified |
| QA-26 | S2 | Envelope flat, flap unreadable | before-10, -11 / after-10 | Zero thickness, warm key | Edges, neutral key, folded-paper shading | Improved |
| QA-27 | S2 | Featured preview card was flat CSS | before-34 / crop-34a | Navy app card with inset-shadow "foil" | Printed card stock (generated fibre texture), foil double rule, square corners, physical shadow, caption outside | Fixed, verified |
| QA-28 | S1 | Colour worlds repeat (`themes.json`) | before-10, -16, -21, -23, -27 / after-same | Hero 2 and the first occasion were the same colour; five of ten worlds were the same wine | Jewel worlds: obsidian, peacock, sapphire, then one hue per occasion; adjacent worlds differ by Lab difference 21 or more in Maison | Fixed, verified |
| QA-29 | S2 | Palette reads brown-burgundy and beige | before-31, -34, -35 / after-same | Aubergine mid-tones, khaki edges, brown glows | True obsidian ground, clean ivory, glows toned to near-background | Fixed, verified |
| QA-30 | S2 | Gold used as a UI fill | before-07d, -34 / after-07, -34 | Gold gradient pill and cursor disc | Ivory primary button and cursor disc; gold stays a material and a hairline | Fixed, verified |
| QA-31 | S2 | Display type touches, heavy | before-07b, -38 / crop-07b, after-38 | Tracking -0.045 to -0.05 em at 600 to 640 | 540 to 500 weight, -0.03 em | Fixed, verified |
| QA-32 | S3 | Hindi three-line headlines | before-52, -53 / after-52, -53 | Large Hindi display size | Smaller Hindi sizes | Partly fixed: hero 1 now two lines; hero 2 still three lines at 1440 px (measured [2, 3, 2, 2]) |
| QA-33 | S2 | Hard beige wipe circles | before-05, -09, -22, -31 / after-09, -33, -40 | 0.006-wide champagne band and a 20 px gold mask band | Soft 36 px edge (wide in the 3D shader); second layer is a faint lift of the new colour | Fixed, verified |
| QA-34 | S1 | Section wipe covers the text being read | before-31, -33 / after-31, -33 | Wipe started as soon as the next section appeared, from the cursor over the words | Later window (60 % to 10 % of the viewport), origin rises from below, outgoing words fade early | Fixed, verified |
| QA-35 | S2 | Header illegible during section wipes | before-33 / after-75 | Header flipped at the wipe's halfway point | Flips when the disc reaches the header strip | Partly fixed: the buttons are readable; for a moment the logo can sit on the old colour while the buttons sit on the new one |
| QA-36 | S3 | Featured hover letter shift never ran | measured `translate: none` / after-34 | GSAP writes an inline `translate: none` on the split letters | Hover translate wins | Fixed, verified |
| QA-37 | S2 | Dust too many, too bright, blurry blobs | before-07, -27 / after-07 | 1500 motes, 3 % large bokeh | 420 / 140 fine motes, dimmer, slower twinkle | Fixed, verified |
| QA-38 | S3 | 3d-low halo smudge | before-65 / after-65 | Additive halo sprite | Removed | Fixed, verified |
| QA-39 | S2 | Baby-shower world khaki with dark corners | before-25 / after-25 | Vignette and grain on a light ground | Cleaner light world, QA-03 | Fixed, verified |
| QA-40 | S2 | After a WebGL context restore the CSS envelope stayed drawn over the 3D scene (found in run 3) | check-contextloss / after-73, -74 | 2D scenes keep an inline `visibility: visible` that overrides the hidden layer | Hidden with their layer | Fixed, verified |
| QA-41 | S3 | Context restore logged 37 WebGL warnings (found in run 3) | console | The lost context's environment was deleted in the new context | Dropped without deleting | Fixed, verified (console: only three.js's own "Context Lost / Restored" lines) |
| QA-42 | S3 | Longest loading stall rose from about 300 ms to about 400 ms (introduced in run 3) | perf: opening max 300 ms before, 400 to 417 ms after | Extra geometry work at start (smooth normals for 13 letters, heart, star, seal) | Pre-bake the smoothed glyph geometry at build time or move it to a worker | Not fixed (under the counter screen, not inside the animation; the animation itself holds p90 16.8 ms) |

Gaps against the reference reported before and not built (no new features in this run): no card bend with scroll speed, no ribbon across sections, "keep scrolling" is a scroll zone and not an overscroll gesture, no 200 px wheel cap. Known small artefact: pearls bunch at the heart's top cusp (present before and after).

## 3. Implemented versus visually verified

| Promised experience | Implemented | Verified before run 3 | Verified after run 3 (rendered) |
|---|---|---|---|
| Opening: counter, letters gather and lock, light sweep, doors, camera push, re-gather as hero 1 | Yes | Yes (with defects QA-06, -08, -02) | Yes: frames at 0.45, 0.9, 2.1, 2.85, 3.35, 3.7 s |
| Hero 1, the name | Yes | Yes | Yes |
| Hero 2, the invitation opens | Yes | Yes (QA-11, -12) | Yes: u 0.02, 0.25, 0.5, 0.7, 0.95 |
| Hero 3, two become one | Yes | Yes (QA-13) | Yes: u 0.05, 0.4, 0.6, 0.97 |
| Hero 4, every occasion | Yes | Yes (QA-14) | Yes: all seven occasions |
| Four distinct colour worlds | Partly before, yes after | Repeating wines | Yes |
| Journey wipes (cursor origin, scrubbed) | Yes | Yes (hard ring) | Yes: flights at 30 and 50 %, occasion wipe 50 % |
| Section wipes | Yes | Yes (over the text) | Yes: intro to featured; header partly (QA-35) |
| Cursor dot, ring, labels | Yes | Partly | Labels and ivory disc seen; magnetic pull not measured |
| Pointer moves the light (background pool, studio turn) | Yes | Partly | Seen in captures with the pointer placed; not filmed as motion |
| Themes Maison, Emerald, Ruby | Yes | Yes | Yes: hero 1, envelope, rings |
| Menu: wipe, links, focus trap, Escape | Yes | Open and Escape | Yes: keyboard open, focus on "Home", Tab stays inside, Escape returns focus |
| Language switcher by keyboard | Yes | Not in this run | Yes: Enter opens, Escape closes and returns focus |
| Occasion carousel by keyboard | Yes | Not in this run | Yes: ArrowRight moved Engagement to Birthday |
| Route transition | Yes | Yes (glow blob) | Yes: cover, mark, Templates page |
| Featured hover | Partly before | Arrow and card only | Yes: arrow, letter shift, printed preview |
| Keep scrolling | Yes (zone) | Seen | Seen |
| Tiers 3d-high, 3d-low, 2d, static | Yes | Yes | Yes |
| Reduced motion (emulated media) | Yes | Yes | Yes |
| Context loss and restore | Yes | Not re-tested | Yes (QA-40, -41 fixed) |
| Hindi | Yes | Yes | Yes (QA-32 partly) |
| Mobile 375 px | Yes | Yes | Yes |
| Governor steps down and back up | Partly | Down only | Yes (QA-05) |

## 4. What cannot reach a luxury standard without better assets

Nothing below was downloaded. Each needs the owner's approval and a licence check (MR-10). Links checked on 2026-11-17.

| Item | Why code alone falls short | Licence-safe option (exact file) |
|---|---|---|
| Studio light for metal | A procedural studio gives clean but visibly synthetic reflections | Poly Haven "Monochrome Studio 02", CC0 (octabox and two tall softboxes under a dark ceiling): https://polyhaven.com/a/monochrome_studio_02 . For the web, the 1K HDR `monochrome_studio_02_1k.hdr` (the page links the 4K EXR, 81 MB: https://dl.polyhaven.org/file/ph-assets/HDRIs/exr/4k/monochrome_studio_02_4k.exr ; the 1K link follows Poly Haven's pattern `.../HDRIs/hdr/1k/monochrome_studio_02_1k.hdr` and must be confirmed on the page) |
| Rose (anniversary keepsake) | A believable rose needs sculpted, curled petals | No CC0 rose found in the part of Poly Haven's model list that was checked. Commission one low-poly (about 5k triangles) rose with baked normals, or a Sketchfab model under CC-BY with attribution after a licence check |
| Paper fibre and deckle | Generated fibres read as noise up close | ambientCG "Paper 001", CC0: `Paper001_1K-JPG.zip`, https://ambientcg.com/get?file=Paper001_1K-JPG.zip (5 MB; colour and roughness maps at 1K) |
| Velvet of the ring box | Sheen alone gives no pile | Poly Haven "Velour Velvet", CC0: https://polyhaven.com/a/velour_velvet (1K maps) |
| Satin ribbon of the gift | Same | Poly Haven "Crepe Satin", CC0: https://polyhaven.com/a/crepe_satin (1K maps) |

## 5. Verification after the fixes

Same machine, production build, headless Chrome on the Iris Xe, 60 Hz. Frame times are rAF intervals in ms (p50 / p90 / p99).

| Run | Before | After |
|---|---|---|
| 1280 x 800, factor 1.25: each hero idle 3 s | 16.7 / 16.8 / 16.9 | 16.7 / 16.8 / 16.9, 0 % late |
| 1280 x 800, factor 1.25: wipe of flight 1 at 500 px/s | p90 16.8 | p90 16.8, 0 % late |
| 1280 x 800, factor 1.25: full journey at 1500 px/s | p90 16.8, max 83 ms, 0.8 % late | p90 16.8, max 17 ms, 0 % late |
| 1536 x 864, factor 1.25: heroes, wipe, full scroll | not measured | p90 16.8, 0 % late |
| 3d-low 1280 x 800: heroes, wipe, full scroll | not measured | p90 16.8, 0 % late |
| 1440 x 900, factor 2: hero idle and full scroll | p90 33.3, 11 to 21 % late, governor stuck after bloom off | after the governor settles (bloom off, factor 1.75): p90 16.8, 0 % late |
| Opening including loading | p99 116.7, max 300 | p99 116.7 to 133, max 400 to 417 (QA-42) |

- Triangles: peak 51,214 on 3d-high (budget 60k; 63,374 before the pearl and band segments were trimmed), 13,558 on 3d-low (budget 15k).
- Bundle (gzip): lazy 3D chunk 180.45 KB (reported as 181 KB in run 2), main chunk 170.18 KB, CSS 11.90 KB. `pnpm build` passes with no type errors.
- Contrast script: all pairs pass. Cross-reference check: 72 errors, none in the prototype. Single-religion symbol search over the marketing source: no hits (the only match is a vector `cross()` call in code).
- Console on a full run: only governor info lines and, after a forced context loss, three.js's own "Context Lost / Restored" lines.

Tried and reverted or changed:

1. A champagne metallic balloon reflected the black studio and read as a black balloon: replaced by ivory gloss.
2. A 90 px soft wipe edge read as a grey smudge on ivory: reduced to 36 px.
3. A wipe window of 85 % to 25 % still dimmed the intro while it was being read: moved to 60 % to 10 %.
4. Bloom from 1.6 gave every letter a halo in the opening: raised to 2.2 at strength 0.16.
5. A card fold of 180 degrees minus 0.004 rad pushed the card's edge through the envelope front: exact 180.
6. Smoother pearls (16 x 12) took the peak to 63k triangles: 14 x 10.
7. Rose-gold metal petals stayed a brown blob: porcelain glaze.
8. One flat light wall behind the camera made the letters look painted: horizon falloff plus domed face normals.
