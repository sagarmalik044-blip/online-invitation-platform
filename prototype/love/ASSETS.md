# ASSET-MANIFEST — prototype/love (current build, after LOVE-11)

Every asset this prototype ships, with its origin and licence. House rules apply (L-32 downloads, OD-28 /
L-31 / L-38): the licence is read at the source, versions are pinned, every shipped file has a row in a
manifest, and nothing is fetched from a remote origin at runtime (checks row F04). This file covers the
**fonts, the artwork and the icon**; the artwork itself has its own row-per-file manifest,
`public/art/MANIFEST.md` (52 files, 52 rows, sha256 + bytes each).

## 1. Fonts — eight families, self-hosted, OFL-1.1

The owner's 2026-12-13 decision (F-022, corrected) makes the reference's typography ours to mirror exactly.
These are eight open-source Google Fonts families installed from the npm registry (`@fontsource/*@5.3.1`, 8
packages pinned in `package.json` / `pnpm-lock.yaml`) and imported in `src/main.tsx`; **only the latin subsets ship**. Vite emits
them into `dist/assets/` (29 faces as `.woff2` with a `.woff` fallback each; no remote font origin — F04 = 0
remote URLs).

| # | Family | Package @ version | Faces shipped (latin) | Licence | Used for |
|---|---|---|---|---|---|
| 1 | Cinzel | `@fontsource/cinzel@5.3.1` | 400, 600, 700, 800, 900 | OFL-1.1 (`node_modules/@fontsource/cinzel/LICENSE`, "SIL Open Font License, Version 1.1") | display caps: hero lines, eyebrows, nav, plan flags, labels |
| 2 | Cinzel Decorative | `@fontsource/cinzel-decorative@5.3.1` | 700 | OFL-1.1 (`…/cinzel-decorative/LICENSE`) | decorative display accents (`--f-deco`) |
| 3 | Cormorant Garamond | `@fontsource/cormorant-garamond@5.3.1` | 400, 400 italic, 600, 700 | OFL-1.1 (`…/cormorant-garamond/LICENSE`) | serif display and names: hero script line, plan names/price, story numbers |
| 4 | Great Vibes | `@fontsource/great-vibes@5.3.1` | 400 | OFL-1.1 (`…/great-vibes/LICENSE`) | script CTA text (`--f-script`) |
| 5 | Italiana | `@fontsource/italiana@5.3.1` | 400 | OFL-1.1 (`…/italiana/LICENSE`) | Italiana role (`--f-italiana`) |
| 6 | Montserrat | `@fontsource/montserrat@5.3.1` | 300, 400, 500, 600, 700 | OFL-1.1 (`…/montserrat/LICENSE`) | letter-spaced UI caps, rules, counters |
| 7 | Playfair Display | `@fontsource/playfair-display@5.3.1` | 400, 400 italic, 500, 600, 600 italic, 700, 800 | OFL-1.1 (`…/playfair-display/LICENSE`) | section headings, story headlines, inside list titles |
| 8 | Poppins | `@fontsource/poppins@5.3.1` | 300, 400, 500, 600, 700 | OFL-1.1 (`…/poppins/LICENSE`) | body, UI and table text |

`src/styles/tokens.css` maps the families to the reference's roles (`--f-display`, `--f-deco`,
`--f-cormorant`, `--f-playfair`, `--f-poppins`, `--f-label`, `--f-script`, `--f-italiana`). No font file was
downloaded from loveinvite.in; the packages are the same open-source distribution everyone can install.

## 2. Artwork — `public/art/` (all 52 files listed in `public/art/MANIFEST.md`)

| Group | Files | Origin | Rights | Used in |
|---|---:|---|---|---|
| Template covers (`52 slide images/`, rows 1–17) | 17 | downloaded from loveinvite.in under **OD-29** | third-party · owner-authorised (OD-29) · **not licence-clean** | source copies; `covers/` are used by the UI |
| `covers/01..17.jpg` (rows 33–49) | 17 | byte-identical copies of the 17 covers for clean `/art/covers/` URLs | same as the covers (third-party · OD-29 · not licence-clean) | coverflow, preview dialog, story deck |
| Die-cut stickers (rows 18–23) | 6 | downloaded under OD-29 | third-party · OD-29 · not licence-clean | hero sticker constellation (desktop + 390) |
| Phone / invitation images (rows 24–29) | 6 | downloaded under OD-29 | third-party · OD-29 · not licence-clean | `lace-hero-poster.webp` (hero phone), `tdy-draft-cover` (story), `tdy-wa-reply` (story), `tdy-tx-wine` (atelier card), `tdy-covers-sprite` + `tdy-wa-link-beatriz` (kept, not referenced — see below) |
| Textured strip original + ART-1B derivatives (rows 30–32) | 3 | downloaded / resized under OD-29 | third-party · OD-29 · not licence-clean | **not referenced by the build** (their bottom carries the brand footer — see below) |
| `logo.svg` (row 50) | 1 | drawn for this project by `scripts/gen-art.mjs` | **ours** — no third-party content | header + footer mark, `F12` |
| Clean derivatives added by LOVE-6 (rows 51–52) | 2 | cropped locally by `scripts/clean-art.py` (Pillow) from rows 25 and 31 | third-party · OD-29 · not licence-clean | `tdy-wa-link-clean.webp` → story chat; `stainedglass-strip-clean.jpg` → inside phone strip |

Counts match the disk: **52 files, 52 rows** (excluding `MANIFEST.md` itself), 11,881,419 bytes.
Every reference row is **third-party · owner-authorised (OD-29) · not licence-clean**; `logo.svg` is ours.
`MANIFEST.md` is the repo record only and is **not shipped**: the `excludeArtManifest` plugin in
`vite.config.ts` deletes it from `dist/art/` after the build (LAUD-10), so `dist/art/` holds the 52 art
files and no `.md`, and a preview answers `/art/MANIFEST.md` with 404 (`missingAsset404`).

### LAUD-01 — the reference brand is not in the shipped build's pixels

OD-29 excludes the reference's logo/wordmark and URL. Two downloaded images carried them:

- `tdy-wa-link-beatriz.webp` (row 25, 1024×1024) shows `https://2.loveinvite.in/` and the LoveInvite logo in
  its bottom band (y ≥ 856). **Clean crop used by the build:** `tdy-wa-link-clean.webp` (row 51) = rows
  0–848, WebP q90, 1024×848, 164,280 B — stops in clear rows above the link row and the logo.
- `stainedglass-strip-780w.jpg` (row 31, 780×17432) ends with a closing page whose footer reads "Made with
  love by Love Royal Invites". **Clean crop used by the build:** `stainedglass-strip-clean.jpg` (row 52) =
  rows 0–12900, JPEG q82 progressive, 780×12900, 957,959 B. The cut is in the blank gap just above the
  hotel-card border (border starts at y≈12915; the audit's crop of the brand area was y 13000–17432).

The manifest-listed originals are **unchanged** (sha256 of rows 25, 31, 32 and 30 verified against their rows
after the crops were written). `Inside.tsx` and `Story.tsx` reference only the clean crops; no component or
stylesheet references the brand-bearing files. Regenerate the crops with `python scripts/clean-art.py`
(Pillow is a local dev tool, not a shipped dependency). The crops were scanned with Windows Defender
`MpCmdRun -Scan -ScanType 3` on 2026-12-14: "no threats".

**OD-29 gate (stays in force):** the reference art may sit on the owner's machine for approval only. Before
any public launch, paid use or third-party viewing it must be replaced by our own art (ART-2) or licensed.
The templates section is **incomplete (L-39)**.

## 3. Other shipped assets

| Asset | Source | Licence | Used in |
|---|---|---|---|
| `index.html` favicon (inline SVG data URI) | this project's own mark | ours | browser tab |
| `src/styles/*.css`, `src/components/*.tsx`, `src/i18n.tsx`, `src/lib/price.ts`, `src/lib/text.ts` | this project | ours (no reference code) | the page, sticky language switcher (OD-10a), detailed guide + restored blocks (LOVE-11: `Guide.tsx`, `Capabilities.tsx`, `Customise.tsx`, `Personalise.tsx`, `Gifts.tsx`, `Gallery.tsx`) |
| `src/content/site.json` + `src/content/languages.json` + `src/content/{hi,mr,gu,bn,ta,te}.json` | written for this project — English source dictionary, the seven-language config and the six best-effort translations (native review pending, OQ-13) | ours (no reference copy) | every visible string through `src/i18n.tsx`; no external data file (LOVE-11 adds `guide`, `capabilities`, `customise`, `personalise`, `gifts`, `gallery` — 165 strings per dictionary) |

No new font package, image, remote URL or npm dependency was added by LOVE-10 or LOVE-11: the non-Latin scripts use
the system script face through the `--f-indic` stack in `src/styles/language.css` (Nirmala UI on Windows /
Noto script faces elsewhere), so the eight self-hosted Latin families and F04 (0 remote URLs) stay as they
were. **LOVE-11's gallery tiles reuse six existing sticker files** (`lri-sticker-swans/locket/envelope/rings/
bouquet/villa.webp`) on CSS tinted grounds — no new art file, `public/art/` stays at 52 files = 52 manifest
rows, and `MANIFEST.md` is still excluded from `dist/`.

No image is imported through JS/CSS bundling: every art file lives in `public/art/` and is served from
`/art/...` (so each has a manifest row by construction). `checks.mjs` F05 proves the reference's name, copy,
prices and counts are absent from the shipped bundle; F12 proves the brand mark is `logo.svg` only.

## 4. Development tools (not shipped to the visitor)

| Tool | Version | Source / licence | Used for |
|---|---|---|---|
| `playwright-core` | 1.65.1 (devDependency) | npm, Apache-2.0 | `scripts/love4…love10-capture.mjs`, `copy1-capture.mjs` and diagnostics (captures, console, geometry) |
| Python + Pillow + numpy | Python 3.14.9, Pillow 13.0.0, numpy 2.5.4 (Hermes environment) | PSF / HPND / BSD | `scripts/clean-art.py` (LAUD-01 crops); this script is optional and documented in the manifest |
| Python stdlib (`scripts/validate-i18n.py`) | Python 3.14.9 (Hermes environment) | PSF | LOVE-10 read-only dictionary validator: shape, `{placeholders}`, shared structure, forbidden/faith/rupee scans for the six translated dictionaries |
| Windows Defender (`MpCmdRun.exe`) | system | Windows | scans of the new files (2026-12-14): clean |

## 5. Notes that belong with the rows

- **All copy, numbers and labels live in the content dictionaries** (R-1, HYGIENE-1 / P-20, LOVE-10): the
  English source is `src/content/site.json`, and each other launch language is `src/content/<code>.json`
  with the same shape (`hi, mr, gu, bn, ta, te`). Seven inside
  rows, languages, shagun, comparison, FAQ, plans (with one `plans.price` block — OD-31), stickers
  (including the 390 placement `stickersMobile`), the story visuals (`story.visualLabels` +
  `story.visuals.brief` / `.chat`: brief fields, draft buttons, chat link card, RSVP rows; the tier row
  reads the plan names from `plans.cards`), `plans.currencySymbol`, `plans.listPriceLabel`,
  `plans.offLabel` (`src/lib/price.ts` reads the symbol from the dictionary it is given), `footer.contactLabel`,
  `comparison.featureLabel` + `tableAria`, the `switcher` labels, and every `aria-label` / `alt` (header, hero,
  inside, templates, reviews). Structural values — sticker geometry, template `id`/`art`, plan `id`, the
  `plans.price` block, `currencySymbol`, rating value/stars and nav/footer `href`s — are single-source in
  `site.json` and copied over every loaded translation by `withSharedData()` in `src/i18n.tsx`.
  `index.html` keeps only `%SITE_TITLE%` / `%SITE_DESCRIPTION%` / `%SITE_NOSCRIPT%`
  placeholders; the `siteMeta` plugin in `vite.config.ts` fills them from `brand.metaTitle` /
  `brand.metaDescription` / `brand.noscript` at build time (English first paint), and
  `LangProvider` updates `document.title` + the meta description for the active language. **One-line
  exemption:** the decorative glyphs (`✦`, `→`, `✓`, `✕`) and the inline favicon SVG stay in
  components/styles — they are `aria-hidden` ornaments, not copy.
- **Languages (OD-10 / OD-10a, LOVE-10):** `src/content/languages.json` lists the seven launch languages in
  their own script — English, हिन्दी, मराठी, ગુજરાતી, বাংলা, தமிழ், తెలుగు — with code, endonym, locale,
  ISO 15924 script and `review: "native"`. `src/components/LanguageSwitcher.tsx` sits in the sticky header
  on every screen, opens a `role="dialog"` + `role="listbox"` popup, switches dictionary with one click
  (no reload), sets `documentElement.lang`, stores the choice in `localStorage` (`ih.lang`), glows once at
  the start of a visit (`sessionStorage` `ih.lang-glow`, skipped under `prefers-reduced-motion`), and is
  keyboard operable (Arrow/Home/End, Enter/Space, Tab/Shift+Tab focus trap, Esc + ✕ close and return focus,
  click-outside close). Translations are best effort with native review pending for all six (OQ-13).
- **OD-31 price:** `plans.price = { mrpPaise: 168800, discountPct: 23 }` → `src/lib/price.ts` computes
  ₹1,300 final, ₹1,688 list, "23% off". `F09` sees 0 price literals in the bundle because they are computed
  at runtime; `F10` asserts the OD-31 price and the LOVE-9 review wall (13/13 PASS after LOVE-11; see README).
- **LOVE-11 (OD-36 / OD-34) detailed guide blocks:** `site.json` (and the six translations, same shape —
  F13/F14) carry `guide` (8 steps × `what`/`from`/`how`/`preview`/`impact` + `fields` labels + `note`),
  `capabilities` (6 items, 3 function chips, greeting templates `{name}`), `customise` (5 swatch names, 3
  sample field values, card wording), `personalise` (3 guests + captions, functions + when, greeting/foot
  `{name}` templates), `gifts` (6 sample wishes + link) and `gallery` (6 alt/caption pairs + badges).
  Structural values stay in the components: the five palette hexes (`Customise.tsx`), the three guests'
  function sets (`Personalise.tsx`), the wish card tilts (`Gifts.tsx`) and the six gallery tile files/tones
  (`Gallery.tsx`). The card-import step says **local OCR, no AI call, no API cost, 98 % gate** (OD-34); no
  "AI reads your card" wording ships. Plan attributions in `guide.steps[].from` mirror `plans.cards[].features`
  as printed; no price, art, inside-row or shagun-band copy changed.
- **Sample reviews (LOVE-9):** the review wall's average line (`4.8 ★★★★★ · Verified reviews`) and its eight
  cards live in `site.json` `sampleReviews` — sample reviews for the prototype, flagged by a one-line code
  comment in `Reviews.tsx`/`Templates.tsx` and by `sampleReviews.note` (code only, never rendered: "Sample
  reviews for the prototype — to be replaced by real verified reviews before launch", COPY-1); they must be
  replaced by real verified reviews before launch. The
  page says nothing about samples. The templates rating line reads the same block (one source; the two agree).
  The average is the mean of the eight cards (six 5★, two 4★ = 4.75 → 4.8); no review count is claimed. The
  reference's own rating `4.9` is not used (`F05` keeps reference numbers out).
- **Copy claims match the self-serve studio (COPY-1):** hero, inside lead, story steps, plans, atelier and
  footer contact describe the host choosing a design and plan, filling details in the studio (typed or
  AI-filled from a document/photo, FR-CUST-08 P1), editing sections with a live preview, saving drafts and
  publishing a per-guest link (PRD L128–L132); no designer, concierge or WhatsApp-support service is
  promised. The templates heading is `"A growing collection. More designs on the way."` (L-39: never
  finished). All of it stays in `site.json` (R-1).
- **No reference copy, code or logo file is shipped:** the eight font families are open-source OFL packages;
  the art is under OD-29 with the brand cropped out of everything the build references; our logo is
  `scripts/gen-art.mjs`'s SVG.
