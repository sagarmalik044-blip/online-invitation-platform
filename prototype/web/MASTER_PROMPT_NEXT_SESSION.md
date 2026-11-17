# MASTER PROMPT for the next session: upgrade the InvitationHub marketing prototype to match the owner's requirements and the reference site

Written on 2026-11-17 by Agent 00 at the owner's request. It is meant to be pasted into, or followed by, a fresh session. English for the agent; the agent talks to the owner in Hinglish (owner rule).

## 0. Owner's message (Hinglish, kept as the owner wrote it in meaning)

"Assets ki download ijazat hai. Mujhe colour combination aur assets change karwane hain. Mujhe sab cheezein upgrade karni hain: reference website se animation, scroll effects, smoothness, cursor aur mobile screen touch effects exact match ho. Saare zaroori tools aur skills istemal karo. Kuch bhi miss nahi hona chahiye, kuch bhi galat nahi; meri requirements se 99.9% match. Pehle hi attempt mein saari achievements ho jaayein. Recheck karo, score karo, na hon to dobara theek karo aur improve karo."

Starter text the owner pastes into the new session:

> Read CONTEXT_CHECKPOINT.md, then prototype/web/MASTER_PROMPT_NEXT_SESSION.md and prototype/web/REQUIREMENTS-GAP-LIST.md, and follow the master prompt end to end. Talk to me in Hinglish. Use Opus 5.5 at maximum effort for all build and design work. Start with Phase 0 and stop at every phase gate to show me the result, the scorecard and your suggestions.

## 1. Mission, and what "99.9 percent" means here

Upgrade the running prototype in the prototype folder (Vite, React 19, TypeScript, three.js, GSAP, Lenis) into the owner's marketing website for InvitationHub: the motion language, scroll feel, smoothness, cursor behaviour and mobile touch behaviour of the reference site (https://lusion.co) re-created exactly in mechanics, timing and feel, with every piece of content, object, colour and story redesigned for an online invitation platform, in a new premium colour combination and with real downloaded assets (approved).

Honest definition of "99.9 percent": no human or tool can measure "feel" as one number, so success is defined by a requirements register (section 3) in which every item has a written acceptance test and evidence, plus measured reference-match metrics (section 4) and a defect register (section 10). The release gate is: every P0 requirement passes, the weighted pass rate is at least 99.9 percent (in practice every requirement), the reference-match metrics are inside tolerance, and no S1 or S2 visual defect is open. Items that only the owner can judge (taste, feel in their hands) are marked OWNER, are shown to the owner with evidence, and are never self-certified. You may not mark anything PASS without an artefact (a capture, a number, a log) that proves it. Say plainly what you could not verify.

The intellectual-property boundary stays: you re-create the reference's behaviour, timing and feel (mechanics are observable and not copyrightable); you never read, copy, deobfuscate or download its code, shaders, models, textures, images, fonts, copy or logo, and its name never appears in product code or content.

## 2. Project context and binding rules (read the files; they beat this summary)

Read first: CONTEXT_CHECKPOINT.md (sections 1 to 3 and 4 items 15 to 24, section 5 A), docs/orchestration/OWNER_DECISIONS.md rows R-1 to R-4, L-31 and L-32, docs/frontend/design/INTERACTION_AND_3D_SPEC.md (whole), docs/frontend/design/DESIGN_SYSTEM.md sections 1 to 3, docs/frontend/FRONTEND_ARCHITECTURE.md sections 1 and 2, MASTER_BUILD_BIBLE.md section 3, and in the prototype folder: README.md, motion-audit.md (the reference study), QA-DEFECT-REPORT.md (42 defects and causes) and REQUIREMENTS-GAP-LIST.md.

Binding rules:
1. Faith-neutral MARKETING site (L-31): no diya, kalash, marigold, om, swastika, lotus, cross, crescent, star of David, khanda or other single-religion symbol in the site's own brand, heroes, logo, icons, copy, alt text or downloaded assets. Templates are made per religion and keep their own symbols; never scrub religion-specific template labels (Hindu, Muslim, Christian, Sikh weddings; Diwali, Eid, Christmas).
2. Gather, never scatter (L-31): nothing is pushed away, scattered, shattered, thrown or dropped. Objects gather, orbit, bloom, unfold, open, glide. The cursor attracts, tilts or lights; it never knocks things away. This overrides any reference behaviour that pushes objects.
3. R-1: nothing hard-coded: user-facing text in the content files (English and Hindi, structure ready for the other five launch languages), switches in the config file, no invented prices, discounts, counts, testimonials or claims. Prices read "from admin". Claim only release-1 features (Bible section 3); video invitations and the premium 3D template tier at scale are not promised.
4. Fonts kept (the one thing the owner liked): Bricolage Grotesque, Instrument Serif italic, Noto Sans Devanagari. Tune weights, optical size and tracking only.
5. Do not use any pre-existing design system (the owner: "Bulava nahi, sirf naye looks").
6. Tier model and budgets from the spec stay: 3d-high, 3d-low, 2d, static, reduced motion, context-loss fallback, canvas never hides content, at most 60k triangles (high) and 15k (low) in any frame, hero payload within the spec's budget, p90 frame time within one frame of the display refresh. Geometry compressed with Meshopt or Draco, textures KTX2 where the toolchain allows.
7. Change control: any decision or baseline text change is recorded in OWNER_DECISIONS.md, the Bible change log and AGENT_COMMUNICATION_LOG.md in the same change. Commit only when the owner asks; never push; merging into main is a separate ask. Do not edit docs outside what a decision requires. `python -I tools/xref_check.py` must keep reporting 72 errors (none in the prototype); if the number changes for a reason outside your files, say so.
8. Models: build and design work runs on Opus 5.5 at maximum effort (owner instruction). Run at most one build agent at a time on the same files. The model-router mod keeps Opus for these tasks (check its log in the user's .claude folder after each spawn). Each maximum-effort run costs about 0.8 to 1 million tokens and may hit the five-hour usage limit: split work into runs that each end in a saved, verifiable state, write progress into the files so any run can resume, and resume a rate-limited agent with SendMessage (a user-stopped agent cannot be resumed).
9. Work with the owner page by page: after each phase gate show the result (running site, screenshots, scorecard), give suggestions, ask one question at a time with a recommendation, and wait for input before the next phase.

## 3. Requirements register (the thing you are scored on)

Priority: P0 must pass, P1 important, P2 polish. Method: AUTO (script or measurement), VISUAL (rendered capture inspected by you, evidence file named), OWNER (the owner decides; you present evidence). Every row needs an evidence artefact in the scorecard.

### A. Brand, colour, materials, sharpness
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| A01 | Keep the three fonts | P0 | Computed fonts in rendered DOM; Hindi renders in Noto Sans Devanagari | AUTO |
| A02 | New colour combination replaces Maison and the jewel worlds the owner rejected; extraordinary premium; a visitor should decide to buy on first sight | P0 | Section 5 process completed; three live palettes switchable by URL; recommended palette shown on every hero and page in a contact sheet; the owner picks | OWNER |
| A03 | WCAG 2.2 AA contrast on every text and control pair in every palette and every hero world | P0 | Contrast script lists all pairs, zero failures | AUTO |
| A04 | Premium materials: real polished gold and rose gold, pearl, silk, paper, glass, wax; no emissive yellow glow, no flat fills posing as metal | P0 | Material audit table per object; renders show reflections with range (bright strips against dark gaps); no emissive rim on metals | VISUAL |
| A05 | Everything sharp, never faded or blurry | P0 | 1:1 crops at pixel ratio 1 and 2 of type, letter edges, UI and metal; edge-sharpness metric (Laplacian variance) not below the sharpest earlier build; no CSS blur or backdrop blur on content; no film grain above text; DOM text on integer device pixels; antialiasing on in every render path | AUTO and VISUAL |
| A06 | No artificial haze: grain, vignette and bloom restrained; blacks stay black | P0 | Black-point measurement in captures; bloom only on true highlights | AUTO |
| A07 | Website name "InvitationHub" as a 3D glowing opening in premium rich colours, new logo and wordmark lockup, no low-quality logo transition | P0 | Opening capture sequence at fixed timestamps; wordmark meshes are extruded, bevelled, smooth-normalled | VISUAL |
| A08 | Faith-neutral marketing site | P0 | Search of source, content, alt text, asset names and manifest and a scan of rendered text: zero hits | AUTO |
| A09 | Gather, never scatter | P0 | Code review of every pointer and scroll handler: no repulsion, impulse or fall; capture sequences show no scattering | VISUAL |
| A10 | Imagery and assets: real assets replace procedural stand-ins where the register in section 6 says so | P0 | Asset manifest complete; each replaced item before and after | VISUAL |

### B. Reference-match: scroll, smoothness, cursor, transitions, effects (measured against the reference; section 4)
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| B01 | Smooth scroll: the response to one wheel notch, a sustained wheel run and a keyboard scroll match the reference curves | P0 | Section 4 metrics S1 to S4 inside tolerance | AUTO |
| B02 | Opening sequence: counter and reveal structure, timing and sync match the reference, adapted to the 3D name | P0 | Event timeline of the reference versus ours, durations within tolerance | AUTO |
| B03 | Hero scroll-down choreography: frame, text lines and 3D scene respond to scroll like the reference (travel, parallax ratios, pinning, rounded frame behaviour) | P0 | Metrics C1 to C4 | AUTO |
| B04 | Custom cursor: states, lag, magnetism, labels, scale and colour changes match | P0 | Metrics U1 to U5 | AUTO |
| B05 | Cursor-origin colour transitions for sections, menu and routes, plus cursor-reactive background colour | P0 | Wipe capture at 10 fixed progress points; origin equals pointer position; reversible while scrubbing | VISUAL and AUTO |
| B06 | Text reveals (lines, letters, words, masks) match the reference timings and easing | P0 | Metrics T1 to T3 | AUTO |
| B07 | Featured list hover: letter motion, preview behaviour and timing | P1 | Metrics L1 to L3 | AUTO |
| B08 | Menu open and close, stagger, wipe | P1 | Timeline comparison | AUTO |
| B09 | Page transition sequence and canvas continuity | P0 | Frame series across a route change; canvas not torn down; durations within tolerance | VISUAL and AUTO |
| B10 | Header behaviour on scroll, colour adaptation, no flicker | P1 | Capture series | VISUAL |
| B11 | Footer "keep scrolling to the next page": a true overscroll-style progress that continues into the next page | P0 | Behaviour parity with the reference on wheel, keyboard and touch | AUTO |
| B12 | Ambient motion when idle | P2 | Observed timings | AUTO |
| B13 | Card bending with scroll speed and a ribbon running across sections (reference behaviours that were missing) | P1 | Built if the refreshed audit confirms them in the reference; otherwise state why not | VISUAL |
| B14 | Wheel step cap and settle time of the smooth scroll (about 200 px per notch in the reference audit; re-measure) | P1 | Metric S1 | AUTO |
| B15 | No jank: p90 frame time within one frame of refresh through every transition, scroll and wipe | P0 | Frame sampler report | AUTO |
| B16 | Smoothness feel as judged by the owner in their own Chrome | P0 | Owner review | OWNER |

### C. Mobile and touch (owner: "mobile screen touch effects exact match")
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| C01 | Touch behaviours of the reference documented from a touch-emulated session: tap, press feedback, drag, swipe, momentum, overscroll, menu, carousel, text reveals under touch | P0 | Touch audit file with measurements, same method as section 4 | AUTO |
| C02 | Our touch behaviour matches the documented one (timings, feedback, momentum, wipe origin at the touch point) | P0 | Metrics M1 to M6 inside tolerance | AUTO |
| C03 | No hover-only features; pointer-coarse styling correct; 44 px minimum targets; no sticky hover; no tap-highlight flash | P0 | Emulated touch captures and a DOM audit | AUTO |
| C04 | Layout works from 320 to 1920 px, portrait and landscape; safe areas; dynamic viewport height; no horizontal scroll | P0 | Captures at 320, 375, 390, 412, 768, 1024, 1280, 1440, 1920 | VISUAL |
| C05 | Mobile performance: the 3d-low tier holds p90 within one frame at 60 Hz on the emulated mid device; 2d tier for weak devices; in-app browsers force 2d | P0 | CPU-throttled runs (4x and 6x) with reports | AUTO |
| C06 | Smooth scroll behaviour on touch follows the reference as observed. Conflict to flag: the baseline spec says smoothing is off on touch; if the reference smooths touch scrolling, record the conflict and ask the owner instead of silently changing the baseline | P0 | Written conflict note and the owner's answer | OWNER |
| C07 | Real devices (mid-range Android, iPhone in Safari, Firefox, a 120 Hz display) | P1 | Cannot be done by the agent: provide a one-page device test script and a QR or URL way for the owner to open the preview on their phone on the same network; record results the owner reports | OWNER |

### D. Heroes and the story
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| D01 | Several unique hero sections (at least four), each with its own composition, camera move and colour world, all text in DOM, no overlap between objects and copy at any scroll position | P0 | Capture at 12 positions per hero; overlap test of object bounds against text boxes | VISUAL and AUTO |
| D02 | Hero 1: the glowing 3D name, sharp, premium | P0 | Section A checks | VISUAL |
| D03 | Hero 2 story (the owner's brief, section 7) | P0 | Section 7 beat table, every beat captured | VISUAL |
| D04 | Rings and pearls hero: gold and rose-gold rings, pearl strand that never crosses text, heart or infinity formation | P1 | Capture series | VISUAL |
| D05 | Occasions hero: a clear focal keepsake at strong scale per occasion, distinct colour worlds, labels link to template rows | P1 | Capture of all seven occasions | VISUAL |
| D06 | Heroes feel expensive: scale hierarchy, negative space, balanced composition; not dull | P0 | Owner review against the contact sheet | OWNER |
| D07 | Continuity: opening, heroes and wipes flow with no popping, cuts or jumps | P0 | Frame series at every hand-over | VISUAL |

### E. Whole-site pages (every page shown to the owner after it is built)
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| E01 | Home complete: hero journey, intro, featured templates, capabilities with the guest-name personalisation phone, "step into the celebration" scene, closing call to action, collections, how it works, customisation preview, gifts and blessings, gallery showcase, FAQ, footer. Testimonials only if real ones exist (otherwise a clearly marked placeholder slot) | P0 | Section checklist against the spec's homepage table | VISUAL |
| E02 | Templates marketplace and template detail with live preview, filters, prices "from admin" | P0 | Page captures, filter behaviour test | VISUAL and AUTO |
| E03 | About and How it works | P1 | Page captures | VISUAL |
| E04 | Playground: customise a card live (guest name, theme swatches) | P1 | Interaction test | AUTO |
| E05 | Contact, Start and partner enquiry (form UI only; no data sent) | P1 | Page captures | VISUAL |
| E06 | Pricing and FAQ pages (content from admin placeholders; no invented numbers) | P1 | Page captures | VISUAL |
| E07 | Category and occasion landing pages | P2 | Page captures | VISUAL |
| E08 | English and Hindi complete; the other five launch languages (Marathi, Gujarati, Bengali, Tamil, Telugu) scaffolded with fonts and a language-switch test; Hindi flagged for a native review | P1 | Language test | AUTO |

### F. Platform quality
| ID | Requirement | Pri | Acceptance test | Method |
|---|---|---|---|---|
| F01 | Tiers 3d-high, 3d-low, 2d, static and reduced motion, each with the same content; WebGL failure and context loss fall back cleanly | P0 | Captures and forced context-loss test per page | AUTO |
| F02 | Accessibility: keyboard operable everywhere, visible focus, skip link, labelled controls, canvas aria-hidden with all meaning in DOM, WCAG 2.2.2 pause control for anything looping over 5 s, axe-core run with zero serious or critical findings | P0 | axe report and keyboard script | AUTO |
| F03 | Build: type check passes, console clean, bundle and asset sizes within the spec budgets | P0 | Build log and size report | AUTO |
| F04 | R-1 and release-1 claims audit | P0 | Content scan for numbers, prices, claims | AUTO |
| F05 | Production readiness notes: what moves to Next.js client islands in Phase 5; decision needed on plain three.js versus React Three Fiber | P2 | Short note | OWNER |

## 4. Reference-matching protocol (how "exact" is measured)

Principle: observe the reference as a black box, record numbers, re-create the behaviour, then measure ours the same way and compare.

1. Harness. Drive the system Chrome (or Edge) through the DevTools protocol with a Node script (playwright-core or puppeteer-core as dev dependencies, using the installed browser) at 1440x900 with device scale factor 2, 1280x800 with factor 1, and a touch-emulated mobile profile (375x812, factor 3, touch events, coarse pointer). Use real input events: Input.dispatchMouseEvent, mouse wheel events with realistic deltas, Input.dispatchTouchEvent sequences, keyboard events. Run the reference and our site through the same harness. Keep reference captures outside the repository (scratchpad folder), because they are third-party pages.
2. What may be read from the reference page: rendered pixels, DOM state (element boxes, computed transforms, opacity, colours, class changes), scroll position, timing. Sample requestAnimationFrame-synchronised snapshots at 60 Hz or higher and store time series. What may not be read: its JavaScript, shaders, assets (see section 1).
3. Time-series extraction. For each behaviour record: trigger, start time, end time, the property curves (position, scale, rotation, opacity, colour) normalised to 0 to 1 over the travel, and the pointer or scroll input that caused them. Derive duration, delay, stagger, easing (fit to cubic-bezier or an exponential/spring model), lag constants and decay constants.
4. Metrics and tolerances (all inside tolerance counts as a match):
 - S1 wheel step: displacement after one notch, and time to reach 90 percent of the displacement, within 10 percent. S2 sustained wheel run: velocity decay constant within 10 percent. S3 keyboard and scrollbar: same response shape. S4 end-of-page behaviour: same.
 - C1 to C4 hero choreography: for each pinned or scrubbed element, position, scale and opacity at 0, 25, 50, 75, 100 percent of its scroll range within 6 percent of travel; parallax ratios within 8 percent.
 - U1 to U5 cursor: position lag time constant within 15 percent; scale, colour and label changes at the same triggers; magnetic radius and pull within 15 percent; hide and show rules identical.
 - T1 to T3 text reveals: duration and stagger within 10 percent and 15 percent; easing curve normalised RMSE at most 0.06.
 - L1 to L3 list hover: same measurements for per-letter and row motion.
 - Page, menu and section transitions: total duration, layer overlap offsets and easing within 10 percent; the origin and direction rules identical or an intentional, recorded difference (the cursor-origin colour wipe is an intentional, owner-requested difference).
 - M1 to M6 touch: tap feedback delay and scale, drag follow ratio, momentum decay constant, carousel snap threshold and settle, wipe origin at the touch point, menu behaviour under touch, all within 10 to 15 percent.
5. Refresh motion-audit.md: re-observe the whole reference site (home, about, projects, a project page, labs entry, contact, menu, every pinned section, footer next-page mechanic, and the same on touch) and extend it to the measured form above (numbers, not adjectives). Expect at least 40 rows. The audit file is a deliverable of Phase 0.
6. Our implementation exposes the same sampling hooks (a measuring helper in the page) so the harness can run on both and produce a comparison table: behaviour, reference value, our value, error, within tolerance (yes or no). Failing rows block the gate. A behaviour that cannot be matched (for example because of rule A09 or a licence) is listed as an intentional difference with the owner's approval recorded.
7. Do not trust still frames for motion. Judge motion from the time series and from frame strips at fixed intervals, say plainly that feel can only be confirmed live by the owner, and give the owner exact steps (URL, what to do, what to notice) to confirm each OWNER item in their own Chrome.

## 5. Colour system change (the owner rejected the current combination)

The current Maison palette (obsidian, wine, ivory, champagne gold) and the peacock, sapphire and ruby worlds are NOT approved and are to be replaced by a new, richer and more premium combination. Method:
1. Palette research with evidence: capture the home pages of luxury and award-winning references (for example fine jewellery and watch houses, couture, fine perfume, premium wedding and hospitality brands, and the reference site itself), extract dominant and accent colours and luminance structure from the captures (k-means in a script), and write what makes them read as expensive: restraint, luminance hierarchy, one disciplined accent, metals as light not fill, saturated deep darks rather than muddy mid-tones, controlled use of colour per section.
2. Produce at least four genuinely different directions as live themes through the one token file and a URL switch (for example: obsidian with platinum and rose gold; ivory atelier with charcoal and antique gold; deep midnight with champagne and a single vivid jewel accent; deep emerald with antique gold; you may propose better ones). Each theme defines the page grounds, the per-hero colour worlds, the metal colours, the paper, the UI, the wipes and the 3D lighting tint from the same tokens. No muddy mid-tones; no flat yellow.
3. Show the owner a contact sheet (every hero and section in every theme) and the live switch, recommend one with reasons, and wait for the pick (A02 is OWNER). Until the pick, build everything token-driven so the choice is a one-line change.
4. Tests: contrast pairs (A03), colour-blind simulation for primary actions, luminance-step check between ground, raised surfaces and text, hue count per screen, and a check that the metals still read as metal in every theme.

## 6. Assets (the owner approved downloads on 2026-11-17)

Scope of approval: assets for this prototype (HDRI and studio lights, PBR textures, 3D models, fabric and paper materials, images) from sources whose licence you verify on the page itself. Allowed: CC0, public-domain and licences that allow commercial use without share-alike (CC-BY only with attribution kept in the credits; record it). Not allowed without asking the owner: non-commercial, share-alike, editorial-only or "personal use" licences, stock sites that require payment or an account tied to terms the owner has not seen, and anything whose licence you cannot read. Candidates to check (verify every licence on the page; do not rely on this list): Poly Haven (HDRIs, textures, models), ambientCG (PBR materials), Quaternius and Kenney (CC0 low-poly models), Poly Pizza, Sketchfab with the CC0 filter, MakeHuman exports for a human base mesh (confirm its licence text), Blender Studio assets. Candidates named earlier: Poly Haven Monochrome Studio 02 HDRI; ambientCG Paper 001; Poly Haven Velour Velvet and Crepe Satin; confirm file names, resolutions and sizes on the pages before downloading.

Rules:
1. Safety: put each download in its own new, empty directory outside the repository (scratchpad), never run anything from it, verify file type by header and extension, inspect archive listings before extracting, keep your scripts in a different directory, run Python with -I. Total over 500 MB or any single file over 50 MB needs a one-line confirmation from the owner first.
2. Manifest: keep an asset manifest in the prototype folder (a Markdown table): file, source URL, author, licence name and link, retrieval date, original size, SHA-256, transformations, where it is used. No asset without a row. Credits shown in the site footer or a credits page where the licence requires.
3. Optimise for the web: resize and compress textures (KTX2 or WebP/AVIF per the budget), compress models with Meshopt or Draco (gltf-transform or similar, MIT), bake what can be baked, use instancing, keep the spec's triangle and payload budgets. Originals stay outside the repository; only optimised files go in. Dispose of resources not on screen.
4. Asset register (replace procedural stand-ins where a real asset lifts quality; keep procedural where it already reads expensive): studio HDRI for metal reflections; paper and card textures; velvet for the ring box; satin for ribbons and the gift; a convincing rose; a human figure or hands for the story (see section 7; if no licence-clean model looks right, use the silhouette fallback and say so); optional generic phone model (or keep the procedural phone if it is better); venue and architecture props; wax seal and fabric normal maps. For each, show before and after captures.
5. Faith-neutral rule applies to every downloaded asset.

## 7. Hero 2 story (owner's brief, binding)

A mobile phone interface; inside it a WhatsApp-style chat; an invitation link arrives showing a beautiful template; as soon as the template opens, the phone animates into the hands of a beautiful person; the animation then moves forward and that person, "by transport", enters that function (the event). Everything sharp, never faded.
Beats: (1) the phone floats in, screen showing the chat; (2) typing indicator, message and link preview card (template thumbnail, title, personal-link domain line from content); (3) tap opens an animated invitation template inside the phone (gate or reveal, premium type, personalised guest greeting, names, date and venue placeholders, RSVP row; a faith-neutral showcase template); (4) camera pulls back and the phone passes into the hands of an elegant person (stylised or modelled; thumbs on the bezel so the screen stays unoccluded); (5) transport: the build assumes a luminous path of light carries the guest forward; keep it a replaceable module and confirm the meaning with the owner in the first review (alternative: a vehicle); (6) the person enters the venue's luminous entrance and a wipe hands over to the next hero.
Sharpness: the phone screen text is DOM aligned to the 3D screen plane through a projected-corner CSS matrix3d (the spec recommends DOM overlays for screens) or a render-to-texture at device resolution with mipmaps and anisotropy 16; no blur, depth of field, haze or bloom wash in this sequence. Chat UI is WhatsApp-style without the official logo or glyph; flag a brand-guideline check before launch. A run (run 4) already wrote first code for this (a story folder in the stage code, a phone screen component, story boards) that has never been viewed: inspect it first, keep what scores, regenerate what does not. 2d tier: a crisp SVG and DOM storyboard of the same story; static and reduced motion: stacked panels; Hindi chat and template strings.

## 8. Phases and gates

Phase 0 (prepare, no build): read the files; refresh the reference audit with numbers and touch (section 4); write the full requirements register as a living scorecard file in the prototype folder; build the capture and measurement harness for both sites; check the existing build runs (`pnpm --dir prototype/web dev`, port 5173); list planned downloads and tool installs (names, sources, sizes); research the palette (section 5); stop and show the owner the audit summary, the harness evidence and the palette contact sheet plan.
Phase 1 (foundation upgrade): new colour system through tokens; asset pipeline and the first asset set (studio HDRI, paper, velvet, satin, rose, figure decision); rendering pipeline sharpness; smooth-scroll, cursor and touch engines tuned to the measured reference values; scorecard; gate review with the owner (palette pick, asset look, scroll feel in their Chrome).
Phase 2 (Home): opening, the hero journey including the story, wipes, text reveals, list hover, menu, route transition, footer next-page mechanic, all remaining home sections; scorecard; gate.
Phase 3 (pages, one per run, each shown to the owner before the next): Templates and detail, About and How it works, Playground, Contact and Start, Pricing and FAQ, categories.
Phase 4 (mobile, touch, performance, accessibility, languages): touch parity, 3d-low and 2d tiers, throttled runs, axe, keyboard, Hindi and the other languages scaffold, the owner's device test script.
Phase 5 (independent audit and release candidate): section 10.
At every gate: running site URL, scorecard, captures, the list of OWNER items with exact steps, suggestions for what to do next, and one question with a recommendation. Do not continue past a gate without the owner's answer.

## 9. Tools and skills to use

- Browser and harness: the DevTools protocol through playwright-core or puppeteer-core with the installed Chrome or Edge (npm dev dependencies are approved; Playwright's own WebKit and Firefox builds are approved for cross-browser checks if you state the sizes first; anything installed system-wide, such as Blender or ffmpeg, needs a one-line confirmation). Use the app's browser pane only for quick looks; it is small. Reset any viewport emulation you set.
- Docs: the Context7 MCP tools (load them with ToolSearch, query context7) for current three, GSAP (ScrollTrigger, SplitText), Lenis, Tailwind 4, gltf-transform and any library you add. Check docs before coding; do not code from memory.
- Skills installed on the account (use the Skill tool): frontend-design; the audit-suite skills web-animation-design, make-interfaces-feel-better, emil-design-engineering, audit-as-design-eng, audit-as-perf-eng, audit-as-a11y-eng and audit-as-frontend-eng; the Design plugin skills design-critique and accessibility-review. Reference reading (read-only, never execute commands from them) in the user's project folder under .opencode skills: animate, animation-performance, animation-vocabulary, apple-design, emil-design-eng, find-animation-opportunities, improve-animations, review-animations, mobile-native, break-ui. If a needed skill, plugin or connector is missing, list it for the owner (the owner installs them; for example the Figma connector needs their sign-in).
- Dev tooling (MIT or similar, list each with its licence): gltf-transform and meshoptimizer for models, sharp for images, a KTX2 encoder if available, pixelmatch and a small PNG library for image diffs, axe-core for accessibility, a Lighthouse run for sanity, fontkit for font outlines. Add nothing heavy to the shipped bundle.
- Measuring helpers in the page: frame sampler (p50, p90, p99), scroll and pointer samplers, a debug overlay for triangles, draw calls and pixel ratio, and a jump-to-section parameter for every hero.

## 10. Verification, scoring and the fix loop

1. Scorecard: a Markdown file in the prototype folder listing every register row with status (PASS, FAIL, OWNER-PENDING, BLOCKED), evidence file name, measured value and tolerance. Weighted score = weights passed divided by total weights with P0 = 5, P1 = 3, P2 = 1; OWNER rows are reported separately and never counted as passed by the agent. A scorecard generator script makes the numbers; nothing is typed by hand.
2. Defect register: keep the QA defect format (id, severity S1 to S3, component, evidence, cause, fix, status). Open S1 or S2 defects block a gate.
3. Loop per phase: plan, build, run the harness, score, list failures with causes, fix, re-run, re-score. Repeat until the gate passes or a blocker needs the owner; at most six loops per phase, then report the blocker plainly. Never lower a tolerance or reword a requirement to pass; never edit the harness to make a failing row pass; any change to the register or a tolerance is listed in the gate report for the owner.
4. Independent audit: at the end of Phases 2, 4 and 5 spawn a fresh Opus 5.5 auditor with no access to the builder's claims. It re-runs the harness from scratch, re-captures, re-scores, tries to break things (break-ui, worst-case content, weak GPU, throttled CPU, touch, reduced motion, Hindi), and returns a signed scorecard and a defect list. The builder fixes and the auditor re-checks. The owner sees both scorecards.
5. First attempt: aim for every acceptance test to pass on the first full run by reading the register before building, writing the tests first (the harness for each behaviour exists before its implementation), building each behaviour against its measured target, and self-checking each piece before moving on.
6. Honest reporting: separate implemented from verified; list what was not run (real phone, Safari, Firefox, high-refresh display, screen reader, native Hindi, live feel); name what you tried and reverted; give exact numbers; never claim anything you did not see or measure.

## 11. Failure modes seen in runs 1 to 4 (do not repeat)

- Objects scattered by the cursor and religious symbols in the hero (rules A08, A09).
- Palettes chosen without a research step and a live comparison (section 5).
- Glow, grain, vignette and bloom used to hide weak materials (A05, A06).
- Compositions where objects crossed text; colour worlds that repeated; a card pasted in front of an envelope.
- Calling features "done" without watching them rendered; judging motion from stills.
- A quality governor that never recovered, which blurred the site on high-resolution screens.
- Very large single runs that hit the usage limit; unsaved progress.
- Briefing agents from memory of the reference instead of measured behaviour.
