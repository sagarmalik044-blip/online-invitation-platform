# InvitationHub web prototype: Home part 1, run 2 ("Maison")

A running, scroll-driven 3D prototype of the marketing site (Phase 4 design bar). It is a prototype, not production code: the production stack stays Next.js 16 with client islands (`docs/frontend/FRONTEND_ARCHITECTURE.md`); the scene and motion live in framework-agnostic modules (`src/engine/`, `src/stage/`) that can move into a client island unchanged.

Run 2 replaces the visual and motion layers of run 1 after the owner's review: new colour system, faith-neutral brand objects, a 3D "name in light" opening, four heroes on one shared canvas, cursor-origin colour wipes, a new cursor, menu and route transition. Only the font style is kept.

Run 3 (2026-11-17) was an independent visual QA with fixes and no new features: neutral studio light built for metal, real gold and pearl, no emissive glow, a stationery-grade invitation card, one composition per hero, distinct jewel colour worlds, lighter display type, soft wipes, and a governor that measures real frames. Defects, causes, status, before/after captures and asset suggestions: QA-DEFECT-REPORT.md in this folder.

## Run

```
pnpm --dir prototype/web install
pnpm --dir prototype/web dev       # http://localhost:5173 (launch config "web-prototype")
pnpm --dir prototype/web build     # tsc -b, then vite build
pnpm --dir prototype/web preview   # production build on http://localhost:5174 ("web-prototype-build")
node prototype/web/scripts/check-contrast.mjs        # WCAG check of every colour pair in themes.json
node prototype/web/scripts/build-wordmark-glyphs.mjs # regenerates the 3D letter outlines (dev only)
```

| URL switch | Effect |
|---|---|
| `?theme=maison` (default), `?theme=emerald`, `?theme=ruby` | Colour theme; remembered for the session. Also switchable in the menu ("Look"). |
| `?tier=3d-high`, `?tier=3d-low`, `?tier=2d`, `?tier=static`, `?tier=auto` | Force or re-detect the render tier |
| `?debug=1` | HUD: tier and reason, triangles (current and max), draw calls, DPR, bloom, governor steps |
| `?freeze=2.4` | Review aid: holds the opening at 2.4 s |
| `/hi`, `/hi/templates`, `/hi/about` | Hindi (AI-written copy: needs a native review) |

Console helpers: `__ihSampler.start()/stop()` (p50/p90/p99 frame times), `await __ihMeasure.scroll(from, to, pxPerSecond)`, `__ihMeasure.goto(y)`, `__ihMeasure.hero(i, occasion)`, `__ihMeasure.opening()`.

## What is built

- **Opening, "name in light"** (`src/components/Opening.tsx`, `src/stage/wordmark.ts`): obsidian screen, a hairline gold progress line and a rolling three-digit counter driven by real work (fonts, 3D chunk, glyphs, studio lighting, shader compile, texture upload). The wordmark is real extruded, bevelled letters built from the headline font's outlines (Bricolage Grotesque at opsz 96, wght 660): letters arrive from depth on curved paths and lock in one after another while the word turns from a three-quarter view into place; a light sweep rakes across; the counter reaches 100 at the lock. Then the camera pushes in, the word parts at its middle like two doors gliding apart and back, the next colour world opens through the gap, and the halves close again ahead as hero one. Same canvas, no cut. Beat 3.9 s (config, clamped 3.2 to 4.5 s), skippable by any key or click (the rest plays at speed). 2d tier: the same choreography on DOM letters. Reduced motion: a quiet fade of the 2D wordmark.
- **Four heroes, one pinned scroll journey** (`src/sections/Journey.tsx`, `src/engine/journey.ts`, `src/stage/*`): 1 the name (gold and pearl wordmark, converging gold dust); 2 the invitation opens (ivory envelope, lined flap, wax seal with the brand spark that cracks along its seam, the card rises and unfolds to "Dear Riya, you are warmly invited", light spills out); 3 two become one (champagne-gold and rose-gold rings with a stone glide into a linked pose while a strand of pearls is drawn in along a spiral into a heart); 4 every occasion (a wheel of keepsakes: ring box, heart, balloon, gift, key, rose, sparkle; each turn wipes to that occasion's colour world, labelled buttons and arrow keys drive it, each label links to its featured template row). Camera flights arc between stations; worlds change through cursor-origin wipes in the background shader. At the end the canvas contracts into a rounded card that travels up with the page (the reference's frame behaviour) while the pearl section wipes in around it.
- **Colour wipes** (`src/engine/wipe.ts`, `src/components/Backdrop.tsx`, `src/stage/background.ts`): a soft-edged disc of the next colour grows from the pointer (focused element on keyboard, touch point on touch); the second layer is a faint lift of the new colour just inside the edge. Section wipes rise from below at the pointer's x, once the reader has finished the chapter above. Sections: scrubbed by scroll and reversible; the ending chapter dims as the new colour takes over. Routes and menu: timed and interruptible.
- **Cursor and light**: custom cursor (fine pointers only) with default, interactive, label ("View", "Open", "Explore") and scroll states, magnetic buttons, hover fills from the entry edge, rolling labels, underline wipes; a damped radial glow follows the pointer and changes colour over links; in the 3D scene the pointer tilts the objects, turns the studio environment so reflections rake across the metal, attracts nearby dust (never repels), and shows a label over the envelope and the wheel.
- **Chrome**: header that tucks away on the way down and returns on the way up, adapts to the surface under it, pause-motion button (WCAG 2.2.2), language switcher, magnetic call to action; full-screen menu opened by a wipe from the menu button (links rise from masks with a slight tilt, 50 ms stagger, focus trap, Escape); route transition: wipe in the destination colour, the glowing wordmark with a light sweep, then the new page opens from the same point; the shared canvas is never torn down.
- **Rest of Home part 1**: intro statement on pearl ivory revealed word by word; featured templates on obsidian with a letter-stagger entrance, an arrow and per-letter shift on hover and a premium preview card (pearl paper, gold foil frame, motif) that follows the cursor; footer on deep wine; "keep scrolling to continue" band with a gold hairline; Templates and Our approach stub pages. Capabilities, "step into the celebration" and the closing call to action stay out of this run (keys reserved in the config).

## Owner rules applied

- **Faith-neutral brand (L-31).** No single-religion symbol in the site's own brand, objects, icons, copy or alt text. Template labels (for example the festival line "Diwali, Eid, Christmas and more") are labels and stay; placeholder previews use neutral motifs.
- **Gather, never scatter.** Every motion is a pure function of time or scroll toward a formation target (or a critically damped spring); the pointer only attracts, tilts and lights. Nothing falls or is pushed.
- **R-1, nothing hard-coded.** Words: `src/content/en.json`, `hi.json` (same shape, checked at compile time). Switches, journey lengths, frame, particle and pearl counts, bloom, opening beat, occasions, routes: `src/config/site.config.json`. Colours: `src/config/themes.json` (one source for CSS variables and 3D uniforms). Template placeholders: `src/data/templates.json`; occasion tokens: `src/data/occasions.json`. No prices, counts, offers or testimonials.
- **Claims.** Only release-1 features (personal guest links, WhatsApp-ready sending, 7 languages, RSVP, shagun by UPI, photo gallery, multi-function events, animated templates). No video invitations, no premium 3D template tier.

## Colour ("Maison", plus "Emerald" and "Ruby")

Run 3: one dominant ground, obsidian `#09080B`; ivory `#F4EFE6` for words, paper and the primary button; gold `#E4C98E` only as a hairline accent in the interface, while the 3D metals use their own reflectance tokens (`metalGold` `#F5D58E`, `metalRose` `#F1C1AB`); footer and menu in deep wine `#1E0711`. Each hero and occasion has its own jewel world (centre, edge, accent, light): obsidian for the name, peacock for the invitation, sapphire for the rings, then garnet, plum, indigo, ivory (baby shower, words flip to ink), forest, rose-garnet and amethyst for the occasions; neighbours differ clearly in hue. All text and control pairs pass WCAG AA (`scripts/check-contrast.mjs`).

## Tiers (INTERACTION_AND_3D_SPEC §4)

| Tier | Journey | Post | Scroll | Cursor | Wipes |
|---|---|---|---|---|---|
| `3d-high` | Physical materials (clearcoat, iridescence, sheen), 420 dust motes, 96 pearls, MSAA 4 | One pass: bloom on the hottest highlights only, tone mapping, light vignette (no grain) | Lenis (fine pointer) | Custom | Shader + DOM |
| `3d-low` | Standard materials, 140 motes, 40 pearls, no bloom and no glow sprites, DPR up to 1.5 | none | Native | Custom | Shader + DOM |
| `2d` | Layered CSS/SVG version of each hero in the same frame, same world wipes | none | Native | Custom | DOM |
| `static` | The four heroes stacked, final states, no pin | none | Native | System | Fades only |

Detection (reduced motion, Save-Data, in-app browsers, WebGL2, memory, cores), the governor (post-processing off, then DPR, then instances, then 3d-low, then 2d), context loss (2D layer at once, one restore, a second loss keeps 2d) and the "canvas never hides content" rule are kept from run 1. One shared canvas and renderer for the whole site.

## Engine rules followed

One shared loop (GSAP ticker) with `dt` clamped to 1/20 s; exponential damping and analytic springs everywhere; no allocations in the frame loop; instancing for pearls; dust fully on the GPU; programs compiled and textures and geometry uploaded behind the opening so no hero hitches on first view; rendering pauses when the canvas is off screen or the tab is hidden; DOM motion uses transform and opacity (the colour wipes animate masks: measured within budget).

## Dependencies

| Package | Version | Licence | Why |
|---|---|---|---|
| three | 0.187.0 | MIT | WebGL, extruded letters, PMREM studio light, RoundedBoxGeometry (addons) |
| gsap | 3.15.1 | GSAP Standard "no charge" licence | Timelines, ScrollTrigger, SplitText |
| lenis | 1.3.27 | MIT | Smooth scroll on 3d-high |
| react, react-dom | 19.3.1 | MIT | UI |
| react-router | 7.18.5 | MIT | Routes |
| @fontsource-variable/bricolage-grotesque, @fontsource/instrument-serif, @fontsource-variable/noto-sans-devanagari | 5.3.0 | OFL-1.1 | Fonts (the 3D letter outlines are generated from Bricolage Grotesque, which the OFL allows) |
| fontkit (dev) | 2.0.4 | MIT | Reads the variable font and instances it for the glyph script |
| wawoff2 (dev) | 2.0.1 | MIT | Decodes WOFF2 to TrueType for that script |
| vite, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite, typescript, @types/* (dev) | as before | MIT / Apache-2.0 | Build |

Removed: `@dimforge/rapier3d-compat` (its 1.67 MB build blew the hero payload budget; the scene now uses analytic springs and formation targets).

No 3D model, texture, image or HDRI is downloaded: every object, texture and the studio lighting are generated in code.

## Known limits

- Frame times were measured on one machine (integrated Intel Iris Xe, 60 Hz) in headless Chrome on that GPU at 1280 x 800, DPR 1.25; no phone, Safari, Firefox or high-refresh display was tested.
- The Hindi copy was written by an AI and needs a native speaker's review.
- Reduced motion was checked through Chrome's media emulation and `?tier=static`, not with the OS setting.
