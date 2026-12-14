# prototype/love — InvitationHub marketing prototype (the loveinvite.in mirror)

A standalone marketing prototype built as a **mirror** of loveinvite.in: the reference's section order and
rhythm, components and their behaviour, typography, motion and timings, colours and 471:1022 image shapes —
with **InvitationHub's own identity, truthful copy and art** inside that same format. It is not a redesign.
Where the reference and this differ, the difference is identity (our name, our copy, our numbers, our logo)
or a decided rule (`OD-29` art, `OD-31` price, `OD-10` languages), never taste.

- Spec / source of truth: `docs/orchestration/LOVEINVITE-REPORT.md`, `LOVEINVITE-SPEC-V2.md`,
  `docs/orchestration/OWNER_DECISIONS.md` (OD-10, OD-29, OD-31, OD-32), `docs/product/PRD.md` §5.
- Worktree: `ih-worktrees/love-proto`, `prototype/love`. **`prototype/web` is not touched.**
- Port: **5300**. Port 5174 is the owner's preview and is never used by this app.
- Current state: LOVE-5 (template preview dialog, OD-31 price, real footer) + LOVE-6 (AUDIT-2 fixes
  LAUD-01…08) + LOVE-7 (no "demo"/"prototype" wording visitor-facing) + LOVE-8 (OD-32: the separate
  invitation page was removed — one marketing page at `/`, every CTA lands on a real section) + LOVE-9
  (real-looking review wall, matching rating line on templates, spec-talk note replaced). Nothing
  here is committed; visible changes need the owner's approval through ih-chief.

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
| 2 | Templates | `Templates.tsx` | 17-card coverflow (`cover-card` buttons, 230 px cards, 254 px step): drag (pointer capture starts only after a 4 px drag, so a real click still reaches the card), horizontal wheel, ←/→/Home/End, 5 s idle advance, 150 ms `cubic-bezier(.4,0,.2,1)` snap. A click / Enter on a card opens the `PreviewModal` dialog (471:1022 cover, name plate, counter, ←/→, ✕/ESC, focus trap, `#root` inert, body lock, "Use this design" → `#plans`). Rating line reads `site.json sampleReviews` (4.8 ★★★★★ · Verified reviews) — the same line as the reviews section. |
| 3 | Inside | `Inside.tsx` | phone with the strip tour (`stainedglass-strip-clean.jpg`, 26 s `inside-strip` + `inside-progress`), seven `#inside` rows, section chips, CTA "Create my Invitation" → `#plans`, and the "Live preview" pill → `#inside`. Below 1024 the list is replaced by the compact list under the phone (its CTA → `#plans`). Row 06 wording follows PRD L-25/L-26/L-30 (host notified; set unlocked when the host chooses). |
| 4 | Languages | `Languages.tsx` | seven-language band (OD-10 list) in the comparison component language. The note is a product sentence ("Every guest chooses their language on the invitation itself — the same link opens for everyone, in the language they read."); the old spec-talk sentence is gone (LOVE-9). The page has **no interactive sticky switcher** — the reference has none and the spec asked for the band + copy. |
| 5 | Shagun | `Shagun.tsx` | three points: direct to the host's UPI, verified payee with cool-downs, no platform fee with a ledger (OD-04, BR-49). |
| 6 | How it works | `Story.tsx` | three pinned steps (`details.story-step`, 78vh steps) with a JS scroll driver (`story-js` class) using the reference's `cover 22–78%` → `t5-vshow`/`t5-ixon` mapping; rail active colour follows. Reduced motion: three static open cards, no `story-vis`/`story-rail`. Visuals: three covers, the draft phone (`tdy-draft-cover`), the WhatsApp chat (`tdy-wa-link-clean.webp` — clean crop, no reference brand). Step links → `#plans` / `#inside` / `#faq`. |
| 7 | Plans | `Plans.tsx` | Classic / Signature / Atelier cards. Price is **OD-31**: one `plans.price {mrpPaise: 168800, discountPct: 23}` block in `site.json` → `₹1,300` final, struck `₹1,688`, "23% off" on all cards, the note, the FAQ and the story visual (`src/lib/price.ts`). Signature flag: "Recommended". All plan CTAs (Classic, Signature, Atelier, "Talk to us first") → `#footer` (the contact block). |
| 8 | The atelier | `Atelier.tsx` | wine card on `tdy-tx-wine` with three numbered stops; CTA "Create my Invitation" → `#plans`. |
| 9 | Reviews | `Reviews.tsx` | Real-looking review wall (LOVE-9): average line (`4.8 ★★★★★ · Verified reviews`) + 8 cards, each with stars, a short review line, a name and a city/occasion (`Bride · Jaipur`, `Groom · Pune`, …). The reviews are **sample reviews for the prototype**, stored only in `site.json` `sampleReviews` (one-line code comment in `Reviews.tsx`/`Templates.tsx`: replace with real verified reviews before launch); the page itself says nothing about samples. Average 4.8 is the mean of the 8 cards (six 5★, two 4★ = 4.75); no review count is claimed. |
| 10 | Comparison | `Comparison.tsx` | 7 feature rows (our R1 features) + 4 occasion cards, each "See the plans" → `#plans`. |
| 11 | FAQ | `Faq.tsx` | 8 `<details>` items; answers checked against PRD §5. |
| — | Header / Footer | `Header.tsx`, `Footer.tsx` | sticky header (81 px at 1440, 65 at 390; nav links; mobile menu sheet); footer with our logo, channels, three collapsible-then-always-open columns and "© 2026 InvitationHub". Footer "Guest invitation" → `#inside`. |

## The invitation page — removed (OD-32)

`Invite.tsx` and `styles/invite.css` are deleted; `site.json` no longer carries an `invite` block. The
template preview dialog's styles moved to `sections.css`. Any path renders the one marketing page; there is
no `/invite` or `/demo/invite` route, redirect or link anywhere in `src/` or `dist/`.

## Source layout

```
prototype/love/
├─ index.html                  Vite entry; inline SVG favicon; ivory first paint
├─ package.json / vite.config.ts / tsconfig*.json
├─ checks.mjs                  B01 + F03…F12 (self-contained; no prototype/web import)
├─ README.md · ASSETS.md
├─ src/
│  ├─ main.tsx                 self-hosted font CSS imports + the five style sheets + React root
│  ├─ App.tsx                  one page: every path renders the marketing page; hash scroll on load
│  ├─ components/              Atelier, Comparison, Faq, Footer, Header, Hero, Inside, Languages,
│  │                           Plans, Reviews, Shagun, Story, Templates
│  ├─ content/site.json        every string and number on the page (R-1)
│  ├─ lib/price.ts             OD-31: final / list / discount computed from one price block
│  └─ styles/                  tokens.css (palette + 8 font vars) · base.css · sections.css (incl. the
│                              template preview dialog) · story.css · motion.css (keyframes + reduced motion)
├─ public/art/                 52 files, all listed in public/art/MANIFEST.md (see ASSETS.md)
└─ scripts/
   ├─ clean-art.py             LOVE-6 LAUD-01: writes the two clean crops (Pillow; originals untouched)
   ├─ gen-art.mjs              writes our logo.svg only; never touches the reference art
   ├─ love4-capture.mjs · love5-capture.mjs · love6-capture.mjs · love7-capture.mjs · love8-capture.mjs · love9-capture.mjs   browser evidence runs
   └─ diag-*.mjs · measure.mjs · probe-live.mjs · report.mjs      read-only diagnostics
```

## Fonts — self-hosted, the reference's nine open-source families

The owner's 2026-12-13 decision makes the reference's typography ours to mirror exactly (F-022, corrected):
**Cinzel, Cinzel Decorative, Cormorant Garamond, Great Vibes, Italiana, Montserrat, Playfair Display,
Poppins** — all OFL-1.1, installed from `@fontsource/*@5.3.1`, **latin subsets only**, imported in
`src/main.tsx` and emitted into `dist/assets/` by Vite. Nothing is fetched from a remote origin (`F04` = 0
remote URLs). `src/styles/tokens.css` maps them to the reference's roles (`--f-display`, `--f-cormorant`,
`--f-playfair`, `--f-poppins`, `--f-label`, `--f-script`, `--f-deco`, `--f-italiana`).

## Artwork — `public/art/` under OD-29

Every file in `public/art/` has a row in `public/art/MANIFEST.md` (52 files, 52 rows, sha256 + bytes per
file). The 30 reference files were downloaded for the **local prototype only** on OD-29 (third-party ·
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
| F03 | first-load JavaScript, gzip | **79.6 KB** / ≤ 200 KB — PASS |
| F04 | no remote script/style/font origin | 0 remote URLs — PASS |
| F05 | reference name/copy/prices/counts absent | 0 of 18 — PASS (LOVE-9 uses 4.8, not the reference's 4.9) |
| F06 | motion inventory shipped | 6/6 — PASS |
| F07 | measured timings kept | 6/6 — PASS |
| F08 | `prefers-reduced-motion: reduce` block ships | present — PASS |
| F09 | no numeric price or rating literal in the bundle | PASS (the OD-31 price is computed at runtime) |
| F10 | unset price and rating ship as marked slots | **FAIL 0/2** — the row still requires the strings `price not set` (removed by OD-31, LOVE-5) and `none published yet` (removed by LOVE-9); the check is not edited (hard rule) |
| F11 | faith-neutral brand scan (L-31) | 0 of 13 — PASS |
| F12 | brand mark is logo.svg only | PASS |

**10/11 PASS at the time of writing.** F10 is a stale pre-OD-31 / pre-LOVE-9 row waiting for a ruling/update by
the check's owner; it is not a defect in the build and this card does not edit the check.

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
and src/dist scans. Evidence folders: `ih-worktrees\love-5-evidence` … `ih-worktrees\love-9-evidence`.

## Known gaps (honest)

- **Templates section is incomplete (L-39)** — never call it finished; 17 covers exist under OD-29 only for
  the local prototype.
- **F10** above is stale relative to OD-31 and LOVE-9 (`checks.mjs` 10/11, check untouched).
- **Reviews** are **sample content** in `site.json` `sampleReviews` (the page reads as a finished product and
  says nothing about samples); they must be replaced by real verified reviews before launch.
- **Sticky language switcher**: the band copy describes the guest-side sticky switcher; the marketing page
  itself has no interactive switcher, matching the reference (and there is no separate invitation page, OD-32).
- **OD-29 art**: third-party, not licence-clean; the deployment/launch gate stands until ART-2 replaces it.
- **The inside strip** ends at y=12900 (clean crop): the 26 s tour no longer shows the reference's closing
  page, by design (LAUD-01 removed the brand footer).
- At 390 three sections sit outside ±8 % of the reference for copy-length / mobile-scale reasons (plans
  −12.9 %, atelier +32.3 %, faq −21.4 %; AUDIT-2 reported them, not registered as defects).
