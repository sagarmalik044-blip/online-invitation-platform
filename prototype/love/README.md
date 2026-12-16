# prototype/love — InvitationHub marketing prototype (the loveinvite.in mirror)

A standalone marketing prototype built as a **mirror** of loveinvite.in: the reference's section order and
rhythm, components and their behaviour, typography, motion and timings, colours and 471:1022 image shapes —
with **InvitationHub's own identity, truthful copy and art** inside that same format. It is not a redesign.
Where the reference and this differ, the difference is identity (our name, our copy, our numbers, our logo)
or a decided rule (`OD-29` art, `OD-31` price, `OD-10` languages), never taste.

- Spec / source of truth: `docs/orchestration/LOVEINVITE-REPORT.md`, `LOVEINVITE-SPEC-V2.md`,
  `docs/orchestration/OWNER_DECISIONS.md` (OD-10, OD-29, OD-31, OD-32, OD-33, OD-34, OD-36), `docs/product/PRD.md` §5.
- Worktree: `ih-worktrees/love-proto`, `prototype/love`. **`prototype/web` is not touched.**
- Port: **5300**. Port 5174 is the owner's preview and is never used by this app.
- Current state: LOVE-5 (template preview dialog, OD-31 price, real footer) + LOVE-6 (AUDIT-2 fixes
  LAUD-01…08) + LOVE-7 (no "demo"/"prototype" wording visitor-facing) + LOVE-8 (OD-32: the separate
  invitation page was removed — one marketing page at `/`, every CTA lands on a real section) + LOVE-9
  (real-looking review wall, matching rating line on templates, spec-talk note replaced) + COPY-1
  (claims vs PRD: self-serve studio copy across hero/inside/story/plans/atelier/footer, non-finished
  templates heading, code-only `sampleReviews.note`) + HYGIENE-1 (LAUD-10: `public/art/MANIFEST.md`
  kept in the repo but excluded from `dist/` and 404 on preview; P-20: story visuals, plans labels,
  footer/comparison copy, every aria/alt label and the index.html meta moved to `site.json` — rendered
  DOM, aria/alt and heights identical to the pre-change snapshot) + LOVE-10 (OD-10 / OD-10a / OD-36:
  sticky seven-language switcher in the header on every screen, one-click popup of the seven endonyms
  in their own script, per-language dictionaries `content/<lang>.json` with English in `site.json` as
  the source, `documentElement.lang` + localStorage, start-of-visit glow, reduced-motion, keyboard /
  dialog / listbox / focus trap / Esc) + LOVE-11 (OD-36 / OD-34: the detailed on-site guide —
  8 steps × 5 answers — and the restored LOVE-style blocks capabilities, customise, personalise,
  gifts and gallery between the pinned story and the plans; the card-import step worded as local
  OCR, no AI call; F14 added to `checks.mjs`). Nothing here is committed; visible
  changes need the owner's approval through ih-chief.

## Run

```bash
cd prototype/love
pnpm install --ignore-workspace   # this app is deliberately NOT a pnpm workspace member
pnpm dev                          # http://localhost:5300
pnpm build                        # tsc -b && vite build
pnpm preview                      # http://localhost:5300 (preview of dist/)
node checks.mjs                   # build + the rows below (same gzip JS method as prototype/web)
node checks.mjs --no-build        # rows only, against the existing dist/
```

`--ignore-workspace` matters: the repo root is a pnpm workspace for `apps/*`, `packages/*`, `tooling/*`, and a
plain `pnpm install` here hoists to the root instead of installing this app's dependencies.

## One page, no router (OD-32)

| Route | Component | What it is |
|---|---|---|
| any path (`/`, an old `/invite` or `/demo/invite` link, an unknown path) | `App.tsx` → `Header`, `Hero`, `Templates`, `Inside`, `Languages`, `Shagun`, `Story`, `Plans`, `Atelier`, `Reviews`, `Comparison`, `Faq`, `Footer` | the marketing page |

The separate invitation page is removed (OD-32, owner 2026-12-14: *"invite page hta do"*): no `/invite` or
`/demo/invite` page, no redirect to it, no link that points at it. `vite preview` serves `index.html` for
every path, so an old link simply renders the marketing page. Every in-page link is a plain `<a href="#id">`
(the audit's anchor check: every `href` is `#id` and every target exists, 0 bad); `App.tsx` scrolls to the
hash target on load and to the top otherwise.

## The marketing page (1440 and 390)

| # | Section | Component | What it does |
|---|---|---|---|
| 1 | Hero | `Hero.tsx` | three display lines (Cinzel caps / Cormorant italic script / Cinzel caps), CTA "Create my Invitation" → `#plans`, rule line, phone with `lace-hero-poster.webp`, six die-cut stickers on `hero-float-a/b/c` (5000 / 5600 / 6400 ms linear). Desktop placement `site.json hero.stickers`; 390 placement `hero.stickersMobile` (reference 390 measurements) reaches CSS as `--s-m-*` custom properties. Pause/resume chip pauses all six. |
| 2 | Templates | `Templates.tsx` | 17-card coverflow (`cover-card` buttons, 230 px cards, 254 px step): drag (pointer capture starts only after a 4 px drag, so a real click still reaches the card), horizontal wheel, ←/→/Home/End, 5 s idle advance, 150 ms `cubic-bezier(.4,0,.2,1)` snap. A click / Enter on a card opens the `PreviewModal` dialog (471:1022 cover, name plate, counter, ←/→, ✕/ESC, focus trap, `#root` inert, body lock, "Use this design" → `#plans`). Rating line reads `site.json sampleReviews` (4.8 ★★★★★ · Verified reviews) — the same line as the reviews section. Heading is `"A growing collection. More designs on the way."` (COPY-1; L-39: the templates section is incomplete and is never called finished). |
| 3 | Inside | `Inside.tsx` | phone with the strip tour (`stainedglass-strip-clean.jpg`, 26 s `inside-strip` + `inside-progress`), seven `#inside` rows, section chips, CTA "Create my Invitation" → `#plans`, and the "Live preview" pill → `#inside`. Below 1024 the list is replaced by the compact list under the phone (its CTA → `#plans`). Row 06 wording follows PRD L-25/L-26/L-30 (host notified; set unlocked when the host chooses). |
| 4 | Languages | `Languages.tsx` | seven-language band (OD-10 list) in the comparison component language, with the endonyms of the seven languages in their own script (`languages.names`). The note is a product sentence ("Every guest chooses their language on the invitation itself — the same link opens for everyone, in the language they read."). The marketing page now carries the **sticky language switcher** in its header (LOVE-10, OD-10a — see the Languages section below). |
| 5 | Shagun | `Shagun.tsx` | three points: direct to the host's UPI, verified payee with cool-downs, no platform fee with a ledger (OD-04, BR-49). |
| 6 | How it works | `Story.tsx` | three pinned steps (`details.story-step`, 78vh steps) with a JS scroll driver (`story-js` class) using the reference's `cover 22–78%` → `t5-vshow`/`t5-ixon` mapping; rail active colour follows. Reduced motion: three static open cards, no `story-vis`/`story-rail`. Visuals: three covers, the draft phone (`tdy-draft-cover`), the WhatsApp chat (`tdy-wa-link-clean.webp` — clean crop, no reference brand). Step links → `#plans` / `#inside` / `#faq`. |
| 7 | Plans | `Plans.tsx` | Classic / Signature / Atelier cards. Price is **OD-31**: one `plans.price {mrpPaise: 168800, discountPct: 23}` block in `site.json` → `₹1,300` final, struck `₹1,688`, "23% off" on all cards, the note, the FAQ and the story visual (`src/lib/price.ts`). Signature flag: "Recommended". All plan CTAs (Classic, Signature, Atelier, "Questions? Talk to us") → `#footer` (the contact block). Plan copy describes the self-serve studio (PRD L128 manual editing, document/image upload, functions, music, preview, drafts, publish, version history; L129 AI-assisted guest import; L131 languages) — no designer, concierge or WhatsApp-support service is promised (COPY-1). |
| 8 | The atelier | `Atelier.tsx` | wine card on `tdy-tx-wine` with three numbered stops describing the studio (your details typed or AI-filled from a document/photo; edit every section + live preview; drafts saved, versions kept, publish); CTA "Create my Invitation" → `#plans`. |
| 9 | Reviews | `Reviews.tsx` | Real-looking review wall (LOVE-9): average line (`4.8 ★★★★★ · Verified reviews`) + 8 cards, each with stars, a short review line, a name and a city/occasion (`Bride · Jaipur`, `Groom · Pune`, …). The reviews are **sample reviews for the prototype**, stored only in `site.json` `sampleReviews` (one-line code comment in `Reviews.tsx`/`Templates.tsx`: replace with real verified reviews before launch); the page itself says nothing about samples. Average 4.8 is the mean of the 8 cards (six 5★, two 4★ = 4.75); no review count is claimed. |
| 10 | Comparison | `Comparison.tsx` | 7 feature rows (our R1 features) + 4 occasion cards, each "See the plans" → `#plans`. |
| 11 | FAQ | `Faq.tsx` | 8 `<details>` items; answers checked against PRD §5. |
| — | Header / Footer | `Header.tsx`, `LanguageSwitcher.tsx`, `Footer.tsx` | sticky header (81 px at 1440, 65 at 390; nav links; the language switcher at every width; mobile menu sheet); footer with our logo, channels, three collapsible-then-always-open columns and "© 2026 InvitationHub". Footer "Guest invitation" → `#inside`. |

## LOVE-11 — the detailed guide and the restored blocks (OD-36, OD-34)

Added 2026-12-15 between the pinned `#how-it-works` story and `#plans` (the 13 existing sections
keep their heights: Δ0 vs the LOVE-10 baseline at 1440). Every line is in the content
dictionaries (`site.json` + the six translations; F13 shape/placeholder checks and F14 carry them).

| # | Section | Component | What it does |
|---|---|---|---|
| 6a | Guide `#guide` | `Guide.tsx` | **The detailed guide** (OD-36): eight numbered step cards — choose a template → customise → personalise for each guest → RSVP and functions → blessings and shagun → photo gallery → start from your card → publish and share. Each card answers the five questions from the owner's instruction: *What it is · Where it comes from (which plan/template) · How you get it · What you see · What it changes*. The card-import step (07) says what is true under OD-34: a **local OCR engine** reads the card — no AI call, no API cost — every field is checked before saving, accuracy is measured on the required fields and an AI fallback may be used only for the failing fields below 98 %. No "AI reads your card" / "our AI provider" wording anywhere (F14 scans the copy and the DOM). |
| 6b | Capabilities `#capabilities` | `Capabilities.tsx` | "What every invitation does": six capabilities (a link of their own, every function in one, in their language, replies in a tap, shagun by UPI, one photo gallery) and the guest-name greeting preview — typing in "Type a guest's name" updates the card's "Dear …,", falling back to the sample guest Riya. |
| 6c | Customise `#customise` | `Customise.tsx` | "Make it yours": names, date and venue fields plus five colour palettes beside a card that follows them (the card repeats the fields, so it is `aria-hidden`; the palette hexes are structural in the component, the palette names in the dictionary). |
| 6d | Personalise `#personalise` | `Personalise.tsx` | "For each guest": three guest cards on the same invitation — Riya (3 functions), Mr Mehta (wedding only) and Ananya (sangeet + wedding), with a caption each and the note that any guest can switch the invitation to one of seven languages. |
| 6e | Gifts and blessings `#gifts` | `Gifts.tsx` | A sample blessing wall of six wishes (sample copy in the dictionary) and a link to the `#shagun` band above, which owns the UPI promise (no platform fee at launch, ledger, verified payee). |
| 6f | Photo gallery `#gallery` | `Gallery.tsx` | Protected viewing + sample tiles built from the six existing sticker files (no new art — the 52-file manifest is unchanged): each tile carries a "Preview" watermark, a like heart (no invented count) and a caption; the lead covers upload, like, report button, likes only / no comments, scan at upload and the host unlock with the event's photo download. |

**PRD / decision citations for the claims (checked line by line):** choose a template → PRD §5.3
(L127) marketplace with live preview, §5.2 (L126) template catalogue as data, OD-01a one purchase
covers one event with all its functions, L-39 "more designs on the way"; customise → PRD §5.4
(L128) manual editing, document/image upload, multi-ceremony functions, music, instant preview,
drafts, publish, version history + restore, co-hosts; plans features as printed in `site.json`;
personalise → PRD §5.6 (L130) per-guest secure links and per-guest composition, OD-11a/FAQ guest
name on the page never in the URL, §5.5 (L129) manual/CSV/XLSX import, per-guest ticks, name
transliteration; RSVP/functions → PRD §5.7 (L131) RSVP per function, reminders, §5.4 (L128)
multi-ceremony functions; blessings & shagun → PRD §5.7 (L131) blessings with moderation, §5.8
(L132) direct guest → host UPI, verified payee name, cool-downs, ledger, no fee (OD-04, BR-49),
Atelier's "guests' wishes wall" feature as printed; photo gallery → PRD §3 (L77–L78) uploads,
like, no comments (L-29), report button, scan at upload (L-28), locked host view + event photo
download priced per event (OD-08), notifications; card import → PRD §5.4 (L128) document/image
upload for event details + OD-34 (local OCR, zero API cost, required-field accuracy, 98 % gate,
AI fallback only for failing fields); publish & share → PRD §5.6 (L130) tap queue (WhatsApp,
Instagram DM, Messenger) + email auto-send, RSVP reminders, link lifetime 24 h (L-1), post-event
promo page, "never sends from the host's personal accounts" (L74). No designer / concierge /
WhatsApp-support claim is made (COPY-1).

## Languages — sticky switcher and dictionaries (OD-10 / OD-10a, LOVE-10)

- **Data:** `src/content/languages.json` holds the seven launch languages (OD-10): `en` English, `hi`
  हिन्दी, `mr` मराठी, `gu` ગુજરાતી, `bn` বাংলা, `ta` தமிழ், `te` తెలుగు — code, endonym (its own
  script), locale, ISO 15924 script, `review: "native"`. Languages are data (R-1): the switcher renders
  this list, the page dereferences no language code by hand.
- **Dictionaries:** English is the source dictionary, `src/content/site.json` (unchanged shape plus a
  `switcher` block). Each other launch language is `src/content/<code>.json` with the exact same shape
  (checked at compile time by the typed loaders in `src/i18n.tsx`, at run time by `checks.mjs` F13, and
  by `scripts/validate-i18n.py`: keys, array lengths, `{placeholders}`, forbidden/faith scans). Structure,
  geometry, art, the OD-31 price block, the rating value/stars and the nav/footer hrefs stay single-source
  in `site.json`: `withSharedData()` copies them over every loaded translation, so a price or link edit
  reaches all seven at once. **All visible copy** (page text, aria/alt labels, meta title/description,
  switcher labels) comes from the active dictionary.
- **Loading:** English ships in the entry bundle; `hi/mr/gu/bn/ta/te` are separate chunks (~11.5–12.1 KB
  gzip each) loaded by `import()` on hover/focus/click and warmed before the first render on a reload
  (`bootLang()` in `src/i18n.tsx`), so first-load JS stays 87.3 KB (LOVE-11) and a remembered language never
  flashes English.
- **Switcher (`LanguageSwitcher.tsx`, in the sticky `<header>` at every width):** shows the current
  endonym; opens a `role="dialog"` popover holding a `role="listbox"` of the seven endonyms (each has
  `lang="<code>"` so it is read in its own language; current one `aria-selected="true"` with a check).
  One click switches dictionary with **no reload**, sets `document.documentElement.lang` and
  `document.title`/meta, and stores the choice in `localStorage` (`ih.lang`). Touch targets: button and
  options ≥ 44 px tall.
- **Keyboard / aria:** Enter/Space or ArrowDown on the button opens the list and moves focus to the
  current option; ArrowUp/ArrowDown cycle, Home/End jump, Enter/Space choose; **Tab / Shift+Tab stay
  inside the dialog** (focus trap over the close button + seven options); **Esc** closes and returns
  focus to the button; the close ✕ button does the same; a click outside closes. `aria-haspopup="dialog"`,
  `aria-expanded`, `aria-controls`, `aria-labelledby` are wired.
- **OD-10a glow:** the button glows briefly (2.6 s `lang-glow` keyframes in `motion.css`) once at the
  start of a visit (`sessionStorage` `ih.lang-glow`), removed at animation end; it is skipped entirely
  under `prefers-reduced-motion: reduce` (JS check + `animation: none` in the reduce block).
- **Non-Latin script typography (`src/styles/language.css`, loaded last):** the eight self-hosted Latin
  families stay unchanged (no new font package, no remote origin); Devanagari, Gujarati, Bengali, Tamil
  and Telugu render in the system script face (Nirmala UI on Windows, Noto script faces elsewhere) via
  the `--f-indic` stack applied through the existing font variables when `html` is not `lang="en"`.
  Tracking is reset (Latin display tracking breaks Indic clusters), headings get line-height 1.22, the
  hero display scale is tuned so translated lines keep the English line count, and fixed-width script
  CTAs size to their text so a longer translated label never wraps inside its pill.
- **Translations:** best effort by the bot, drafted without a native speaker — **native review pending
  for all six (OQ-13)**; `languages.json` marks each `review: "native"` and the dictionary files carry
  no extra keys. `scripts/validate-i18n.py` passes 6/6.
- **Measured (LOVE-10):** English @1440 and @390 is height-identical to the pre-LOVE-10 baseline
  (every section Δ0, docs 12,472 / 14,695). Switched-language heights @1440: hi max Δ 6.4 %, mr 7.4 %,
  gu 7.9 %, bn 6.4 %, te 6.4 % — all within ±8 %; **ta** runs longer (+8.8 % doc; 8 text-heavy
  sections 10–18 % above English at the same font size — long agglutinative words wrap more lines;
  recorded in Known gaps with the accepted exception (AUDIT-3 AUD3-05), not hidden). Console 0; no
  horizontal overflow in any of the 7 languages at 1440 / 1280 / 1024 / 390.

## The invitation page — removed (OD-32)

`Invite.tsx` and `styles/invite.css` are deleted; `site.json` no longer carries an `invite` block. The
template preview dialog's styles moved to `sections.css`. Any path renders the one marketing page; there is
no `/invite` or `/demo/invite` route, redirect or link anywhere in `src/` or `dist/`.

## Source layout

```
prototype/love/
├─ index.html                  Vite entry; inline SVG favicon; ivory first paint
├─ package.json / vite.config.ts / tsconfig*.json
├─ checks.mjs                  B01 + F03…F13 (self-contained; no prototype/web import)
├─ README.md · ASSETS.md
├─ src/
│  ├─ main.tsx                 self-hosted font CSS imports + the six style sheets + React root
│  │                           (waits for bootLang() so a remembered language loads before first paint)
│  ├─ App.tsx                  one page: every path renders the marketing page; hash scroll on load
│  ├─ i18n.tsx                 OD-10 languages config, lazy dictionary loaders (typed against the
│  │                           English shape), withSharedData(), bootLang(), LangProvider + useLang()
│  ├─ components/              Atelier, Capabilities, Comparison, Customise, Faq, Footer, Gallery,
│  │                           Gifts, Guide, Header, Hero, Inside, LanguageSwitcher, Languages,
│  │                           Personalise, Plans, Reviews, Shagun, Story, Templates
│  ├─ content/site.json        English source dictionary — all copy, numbers and labels (R-1; HYGIENE-1)
│  ├─ content/languages.json   the seven launch languages: code, endonym, locale, script, review
│  ├─ content/{hi,mr,gu,bn,ta,te}.json   the six translated dictionaries (same shape as site.json;
│  │                           native review pending, OQ-13)
│  ├─ lib/price.ts             OD-31: final / list / discount computed from one price block
│  ├─ lib/text.ts              fills the {placeholder} templates in the dictionaries (aria labels)
│  └─ styles/                  tokens.css (palette + 8 font vars) · base.css · sections.css (incl. the
│                              template preview dialog) · story.css · motion.css (keyframes + reduced
│                              motion) · language.css (switcher, popup, glow hook, Indic script rules)
├─ public/art/                 52 files, all listed in public/art/MANIFEST.md (see ASSETS.md)
└─ scripts/
   ├─ clean-art.py             LOVE-6 LAUD-01: writes the two clean crops (Pillow; originals untouched)
   ├─ gen-art.mjs              writes our logo.svg only; never touches the reference art
   ├─ love4-capture.mjs · love5-capture.mjs · love6-capture.mjs · love7-capture.mjs · love8-capture.mjs · love9-capture.mjs · copy1-capture.mjs · hygiene1-capture.mjs · love10-capture.mjs · love11-capture.mjs   browser evidence runs
   ├─ validate-i18n.py         LOVE-10 dictionary validator (shape, placeholders, shared data, scans)
   └─ diag-*.mjs · measure.mjs · probe-live.mjs · report.mjs · hygiene1-snapshot.mjs · hygiene1-compare.mjs      read-only diagnostics (incl. diag-love10-sweep.mjs, diag-love11-sweep.mjs)
```

## Fonts — self-hosted, the reference's eight open-source families

The owner's 2026-12-13 decision makes the reference's typography ours to mirror exactly (F-022, corrected):
**Cinzel, Cinzel Decorative, Cormorant Garamond, Great Vibes, Italiana, Montserrat, Playfair Display,
Poppins** — all OFL-1.1, 8 packages in `package.json` (`@fontsource/*@5.3.1`), **latin subsets only**, imported in
`src/main.tsx` and emitted into `dist/assets/` by Vite. Nothing is fetched from a remote origin (`F04` = 0
remote URLs). `src/styles/tokens.css` maps them to the reference's roles (`--f-display`, `--f-cormorant`,
`--f-playfair`, `--f-poppins`, `--f-label`, `--f-script`, `--f-deco`, `--f-italiana`).

## Artwork — `public/art/` under OD-29

Every file in `public/art/` has a row in `public/art/MANIFEST.md` (52 files, 52 rows, sha256 + bytes per
file). `MANIFEST.md` stays in `public/art/` as the repo record and is **not shipped**: the
`excludeArtManifest` plugin in `vite.config.ts` removes it from `dist/art/` after the build and a preview
answers `/art/MANIFEST.md` with 404 (`missingAsset404`, LAUD-10). The 30 reference files were downloaded for the **local prototype only** on OD-29 (third-party ·
owner-authorised · **not licence-clean**): before any public launch, paid use or third-party viewing they must
be replaced by our own art (ART-2) or licensed. OD-29 excludes the reference's logo/wordmark and URL, so the
build does **not** reference the two brand-bearing originals: it uses the clean crops
`tdy-wa-link-clean.webp` (1024×848, above the `2.loveinvite.in` row + LoveInvite logo) and
`stainedglass-strip-clean.jpg` (780×12900, cut above the closing page / "Made with love by Love Royal
Invites" footer). `logo.svg` is InvitationHub's own mark (`scripts/gen-art.mjs`). Details: `ASSETS.md` and
`public/art/MANIFEST.md`.

## Checks — `node checks.mjs`

Self-contained measuring script (same gzip first-load-JS method as `prototype/web/scripts/qa/checks.mjs`,
budget ≤ 200 KB; no tolerance is loosened here):

| row | check | current |
|---|---|---|
| B01 | production build (`tsc -b && vite build`) | PASS |
| F03 | first-load JavaScript, gzip | **87.3 KB** / ≤ 200 KB — PASS (the 6 language dictionaries are lazy chunks, 11.5–12.1 KB gzip each, not counted) |
| F04 | no remote script/style/font origin | 0 remote URLs — PASS |
| F05 | reference name/copy/prices/counts absent | 0 of 18 — PASS (LOVE-9 uses 4.8, not the reference's 4.9) |
| F06 | motion inventory shipped | 6/6 — PASS |
| F07 | measured timings kept | 6/6 — PASS |
| F08 | `prefers-reduced-motion: reduce` block ships | present — PASS |
| F09 | no numeric price or rating literal in the bundle | PASS (the OD-31 price is computed at runtime) |
| F10 | OD-31 price + LOVE-9 review wall render (`site.json` one source) | **PASS** — 3/3 plans show ₹1,300 final + struck ₹1,688 + 23% off from the one `site.json` `plans.price` block (`mrpPaise 168800`, `discountPct 23`; no per-card price, no component literal), and the LOVE-9 wall shows `4.8 ★★★★★ · Verified reviews` with 8 cards; 0 old slot words in the DOM + shipped bundle (FIX-LAUD-09 `t_bfea07f0`) |
| F11 | faith-neutral brand scan (L-31) | 0 of 13 — PASS |
| F12 | brand mark is logo.svg only | PASS |
| F13 | OD-10 / OD-10a sticky language switcher (added by LOVE-10) | **PASS** — 7 endonyms in own script in a dialog+listbox, one-click en→hi without reload (html lang, title/meta/nav/hero, localStorage), remembered on reload, Arrow/Home/End/Tab trap/Esc + focus return, glow once at start of visit, reduced-motion off, 6 dictionaries match the English shape + placeholders + shared price |
| F14 | OD-36 detailed guide + restored blocks (added by LOVE-11) | **PASS** — 8 guide steps × 5 answers in all 7 dictionaries; 6 capability items, 5 swatches, 3 guest cards (3/1/2 functions), 6 wishes, 6 gallery tiles; OD-34 OCR wording (local OCR, no AI call, 98 % gate; no "AI reads your card"); rendered DOM at 1440: gallery tiles loaded, watermarks, 0 bad anchors, greeting and customise previews follow typing |

**13/13 PASS** (`node checks.mjs`, exit 0 on the LOVE-11 build 2026-12-15; dist `index.html` sha256
`7553855e…b2341b` (full hash in `love-11-evidence`), F03 87.3 KB gzip; F10's rewrite by FIX-LAUD-09
`t_bfea07f0` stands). F10 asserts the OD-31 price and the LOVE-9 review wall (the chief's LAUD-09
ruling; governance note REQ-06 / D-04). F13 was added by LOVE-10; **F14 was added by LOVE-11**; no
existing row was changed (before LOVE-11: 12 rows, 12/12 PASS; after: 13 rows, 13/13 PASS).

## Browser evidence

`scripts/love9-capture.mjs` (and LOVE-8/7/6/5's `love8-capture.mjs` / `love7-capture.mjs` / `love6-capture.mjs` / `love5-capture.mjs`) run headless Chrome against the preview build:
LOVE-9's run captures the reviews section and templates rating line before/after at 1440 and 390, checks the
review wall (6–8 cards, displayed average = card mean), the matching rating lines, the placeholder-smell sweep,
the spec-talk removal, heights @1440/@762/@390, console, overflow and anchors. Earlier runs cover
1440×900 and 390×844 section heights beside the AUDIT-2 reference baseline, computed type, the six sticker
rects at 390, real-click / drag / wheel / keyboard on the coverflow, h1 line-height, console errors, horizontal
overflow, the clean art rendered (natural sizes + loaded), the MANIFEST vs disk check, inside row 06 text and
the plan flags, and (LOVE-8) 47 checks: 34 real CTA clicks landing on their section, the 41-anchor check,
`/invite` / `/demo/invite` / unknown paths rendering the page, preview "Use this design" → `#plans`, heights,
and src/dist scans. COPY-1's `scripts/copy1-capture.mjs` (evidence folder `ih-worktrees\copy1-evidence`)
captures the plans cards, atelier and story text before/after at 1440 and 390, and checks: 19/19 — heights
@1440 unchanged (Δ0 vs LOVE-9 on every section, reference ±8 %), 0 claim words in the DOM (designer,
concierge, WhatsApp support, hand-made, finished-by-hand), the new copy present, code-only
`sampleReviews.note`, price/features/content kept, console 0, overflow none at 1440/1280/390, anchors valid,
reduced motion. Earlier evidence folders: `ih-worktrees\love-3b-evidence` … `ih-worktrees\love-9-evidence`.

HYGIENE-1's `scripts/hygiene1-capture.mjs` (evidence `C:/Users/sagar/Downloads/ih-worktrees/hygiene1-evidence`) runs **23/23 checks**:
preview `/art/MANIFEST.md` 404 and missing `/art/*` / `/assets/*` 404 while `/`, `/invite` and an unknown
path keep the SPA fallback; `dist/art/MANIFEST.md` absent and `public/art/MANIFEST.md` unchanged (sha256
`62bb130b…37df`); 52 art files still in dist; 0 moved literals left in components, all in `site.json`;
`index.html` source holds placeholders only and dist resolves them; DOM text, title/meta/noscript and all
76 aria/alt/title attributes byte-identical to the pre-change snapshot (`scripts/hygiene1-snapshot.mjs`,
`scripts/hygiene1-compare.mjs`); heights @1440 identical to LOVE-9 (doc 12,472; every reference section
inside ±8 % except reviews +0.6 % reported and footer −14 % accepted); console 0; overflow none at
1440/1280/390; 0 demo/prototype/sample/placeholder words in the DOM.

LOVE-10's `scripts/love10-capture.mjs` (evidence `C:/Users/sagar/Downloads/ih-worktrees/love-10-evidence`) runs
**36/36 checks** against a preview of the build: initial `lang=en`, sticky header/button at y=6000, 44 px targets,
start-of-visit glow (`lang-glow`) ending after 2.6 s and not repeating in the same session; popup is
`role=dialog` + `role=listbox` with the 7 endonyms in their own script (`hi` हिन्दी, `mr` मराठी, `gu` ગુજરાતી,
`bn` বাংলা, `ta` தமிழ், `te` తెలుగు, `en` English), focus into the list, ArrowUp/Down + Home/End, Tab/Shift+Tab
trap, Esc and ✕ close + focus return; one click en→hi with no reload (window marker kept), `html lang=hi`,
title/meta/hero/nav/button in Hindi, `localStorage ih.lang=hi`, remembered after reload (no English flash),
price ₹1,300 / 23% off and 7 inside rows intact; one click to mr and back to en; reduced-motion context: no glow
class, `animation: none`, switching still works; console 0; overflow none; captures at 1440 (en glow, en popup,
en full, en scrolled, hi full + header/plans/faq, mr full + header) and 390 (en header/popup, hi header/popup/full);
heights: en 1440/390 Δ0 vs the pre-change baseline, hi max Δ 6.4 %, mr 7.4 %, gu 7.9 %, bn 6.4 %, te 6.4 %;
`diag-love10-sweep.mjs` sweeps all 7 languages at 1440/1280/1024/390 for overflow (0) and heights (ta reported).
`checks-love10.txt` holds the 12/12 run; `capture-love10.txt` and `love10-report.json` the capture run.

LOVE-11's `scripts/love11-capture.mjs` (evidence `C:/Users/sagar/Downloads/ih-worktrees/love-11-evidence`) runs
**20/20 checks** against a preview of the build: the 13 existing sections are Δ0 at 1440 vs the LOVE-10 baseline
(doc 12,472 → 18,466 after the six added sections), every new section is present (guide 1876, capabilities 702,
customise 692, personalise 741, gifts 648, gallery 1337 px at 1440); 8 guide cards × 5 labelled answers in order,
step 07's OCR wording (local OCR, no AI call, no API cost, 98 % gate) and 0 "AI reads your card / our AI provider"
hits in copy or DOM; typing a name updates the capabilities greeting (`Dear Aarav,` → back to `Dear Riya,`);
customise fields and swatch change the card (name/date/venue/background); 3 guest cards (3/1/2 functions),
6 wishes + `#shagun` link, 6 gallery tiles loaded with Preview watermarks + protected-viewing badge; 0 bad anchors;
overflow none at 1440/1280/390; Hindi guide renders translated; reduced-motion renders; console 0; 17 captures
(1440 en full + each new section + guide step 07, 1440 hi full + guide, 390 en full + each new section) —
`love11-report.json`, `capture-love11.txt`. `scripts/diag-love11-sweep.mjs` sweeps all 7 languages at
1440/1280/1024/390: **0 horizontal overflow anywhere**; new-section heights vs English at 1440 are within ±6.4 %
for hi/mr/gu/bn (te: customise +11.2 %, gifts +8.8 %; ta +15–28.9 %, the same known long-word issue as LOVE-10) —
`diag-sweep.txt`.

## Known gaps (honest)

- **Templates section is incomplete (L-39)** — never call it finished; 17 covers exist under OD-29 only for
  the local prototype.
- **Translations are best effort, native review pending (OQ-13):** all six non-English dictionaries
  (`hi, mr, gu, bn, ta, te`) were drafted by the bot without a native speaker; `languages.json` marks
  them `review: "native"`. The LOVE-11 blocks (guide, capabilities, customise, personalise, gifts,
  gallery — 165 strings per language) are in the same status. **Tamil layout height:** at 1440 the Tamil
  dictionary is +8.8 % on the whole page (LOVE-10 measurement) and the six new sections run +15 % to
  +28.9 % above English at the same font size (longer script words wrap more lines); te customise
  +11.2 % and gifts +8.8 %; hi/mr/gu/bn new sections stay within ±6.4 %. Recorded, not hidden.
  **Accepted exception (ih-chief, 2026-12-16 · AUDIT-3 AUD3-05):** the ±8 % height bar measures
  the **English** page against the reference mirror; Tamil is translated copy, not a mirror
  measurement, so no check and no tolerance is changed. The Tamil gap at 1440 — whole page +8.8 %,
  8 text-heavy sections 10–18 % above English at the same font size (LOVE-10), the six LOVE-11
  sections +15–28.9 % — is accepted as a documented known-gap exception for script-length
  languages. A Tamil typography improvement (line-height / letter-spacing / font-size tuning) is
  optional and no card is opened now; if typography work is taken up later it can include it.
- **Gallery tiles are sample illustrations, not event photos:** the six tiles reuse the six existing
  sticker files under OD-29 (no new art, the 52-file manifest is unchanged) on tinted grounds, each
  with a "Preview" watermark, a like heart with no count and the "Sample images." note — the section
  is a preview of the protected-viewing gallery, not a real event gallery. The same OD-29 gate stands.
- **The guide's plan attributions mirror the plan cards** in `site.json` (Classic / Signature /
  Atelier); if a plan feature changes, the `guide.steps[].from` lines in all 7 dictionaries must be
  kept in step with `plans.cards[].features`. The guide's customise step does not repeat the plan
  cards' "AI fills details from a document or photo" wording (neutral "check the details it fills
  in"), and the card-import step states the OD-34 local-OCR / 98 % position.
- **Non-Latin scripts use the system script face** (Nirmala UI on Windows / Noto script faces elsewhere) —
  the eight self-hosted families are Latin-only and no Indic webfont was added, so first-load JS stays
  87.3 KB (LOVE-11) and F04 stays 0 remote URLs; a hosted Indic family is a later decision.
- **F10 governance**: F10 now asserts the OD-31 price and the LOVE-9 review wall (checks 13/13); its rewrite by FIX-LAUD-09 is recorded and the owner's ratification stays open as REQ-06 / D-04 in the register and requirements matrix.
- **Reviews** are **sample content** in `site.json` `sampleReviews` (the page reads as a finished product and
  says nothing about samples); `sampleReviews.note` (code only, COPY-1) records that they are sample reviews
  for the prototype, to be replaced by real verified reviews before launch.
- **OD-29 art**: third-party, not licence-clean; the deployment/launch gate stands until ART-2 replaces it.
- **The inside strip** ends at y=12900 (clean crop): the 26 s tour no longer shows the reference's closing
  page, by design (LAUD-01 removed the brand footer).
- At 390 three sections sit outside ±8 % of the reference for copy-length / mobile-scale reasons (plans
  −12.9 %, atelier +32.3 %, faq −21.4 %; AUDIT-2 reported them, not registered as defects).
