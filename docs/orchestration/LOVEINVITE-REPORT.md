# loveinvite.in — reverse-engineering report (design + behaviour), 2026-12-08

Method: live browser, **read-only** — DOM walk, `getComputedStyle` over every text node, CSSOM `@keyframes`/`@font-face`,
image inventory for natural sizes. Nothing was downloaded, copied or executed from their code. Screenshots:
`%REFS%\loveinvite\lv_1_hero.png` … `lv_6_reviews.png`.

## 1. Page architecture (9 sections, in order)

| # | id | heading | notes |
|---|---|---|---|
| 1 | — | "Craft Your Royal / Cinematic Digital Invitations" | hero on a warm gradient `#f7f2ea → #faf6f0 → #f4eb…`, floating stickers, 4.9★ + "17 Bespoke Luxury Designs" |
| 2 | `#templates` | "17 designs. Every one made yours by hand." | a **continuous horizontal strip** (auto-scrolling, 26 s) of portrait cards **471 × 1022 px** — phone-ratio previews |
| 3 | `#inside` | "Everything your guests need. Nothing they don't." | the live demo: WhatsApp RSVP mock, section chips (RSVP, Dress code, Transport, Gifts, Schedule, FAQ…) |
| 4 | `#how-it-works` | "Choose your design & plan." | a **story-style 3-step strip** (`t5-story`) with its own keyframes (`t5-istrip`, `t5-wpop`, `t5-con1..7`) |
| 5 | `#plans` | "Choose your level of personalisation." | 3 pricing cards (Essential ₹499 / Premium ₹2,499 / Excellence ₹6,999+) with **shimmer sweep** animations |
| 6 | `#atelier` | "Handcrafted by our team" | 3 numbered steps |
| 7 | `#reviews` | "See what others are saying." | 4.9, 278 reviews, testimonial cards, pill tabs ("COUPLES" / "Verified Reviews") |
| 8 | `#comparison` | "Digital Wedding Website vs Traditional Paper Cards" | feature-by-feature table, gold ticks |
| 9 | `#faq` | "Frequently Asked Questions" | accordion, gradient ground |

## 2. Colour system (measured, most-used first)

| Hex | rgb | Role | Count seen |
|---|---|---|---|
| `#2D1407` | 45,20,7 | deep brown — the body/heading ink | 424 |
| `#59262F` | 89,38,47 | maroon/wine — secondary ink, emphasis | 169 |
| `#C9953A` | 201,149,58 | **gold** — rules, stars, icons, accents | 66 |
| `#FAF6F0` | 250,246,240 | ivory ground | 43 |
| `#EB DCC8` (`#ebdcc8`) | — | hairline borders between sections | — |
| `#1C1917` / `#2B2320` / `#44403C` / `#786F6C` / `#57534E` | — | warm stone greys for secondary text | 300+ |

Pattern: **ivory ground + deep brown ink + one gold accent + hairline gold borders**; no pure white except pricing cards,
no pure black text.

## 3. Typography (measured)

| Family | Weights seen | Sizes seen | Where |
|---|---|---|---|
| **Cormorant Garamond** | 700 | 18–48 px | the big serif display lines ("See what others are saying.") |
| **Cinzel** | 700 / 600 | 10–12 px, letter-spaced | small caps eyebrows, labels, buttons ("COUPLES", "Verified Reviews") |
| **Poppins** | 400 / 700 | 10–14 px | body, chips, UI chrome |
| **Montserrat** | 400 / 600 | 9.5–13.5 px | table/comparison, meta |

So the identity is: **a high-contrast Garamond display + tiny letter-spaced Cinzel caps + Poppins for UI**.

## 4. Motion inventory (their page)

- **Float**: `hero-float-a/b/c` — 4.6 s / 5.0 s / 5.6 s, `ease-in-out`, on the hero stickers.
- **Auto strip**: `t5-istrip` 26 s linear — the 17-design rail moves by itself; `t5-iprog` progress; `t5-iprog`/`t5-iok`/`t5-wpop` synced (word pop).
- **Connectors**: `t5-con1` … `t5-con7` — the 3-step story draws its connecting lines in sequence.
- **Sheen**: `shimmer-gold`, `shimmerEssential`, `shimmerPremium`, `shimmerExcellence`, `excellence-sheen`, `t5-sheen`, `t5-angle` — a light sweep across gold elements and pricing cards.
- **Bob**: `t5-bob` — small vertical drift on decorative marks.
- All CSS-driven; no scroll-jacking on this page.

## 5. Component inventory (what we would rebuild, not copy)

1. Ivory hero with a **sticker constellation** (6 object images: swans, locket, envelope, rings, bouquet, villa) floating.
2. **Auto-scrolling template rail** of phone-ratio cards with name plates.
3. **Inside-the-invitation demo** with a phone frame + WhatsApp RSVP card + section chips.
4. **Three-step story strip** with animated connectors.
5. **Pricing trio** with a "Most Popular" badge and shimmer.
6. **Testimonial wall** with rating block + pill tabs.
7. **Comparison table** (digital vs paper).
8. **FAQ accordion**.
9. Sticky thin header: wax-seal logo mark + wordmark + hamburger.

Their assets: `logo.png` 512², six `lri-sticker-*.webp` (≈480 px), template JPGs **471 × 1022**.

## 6. What the InvitationHub prototype would take

- **Same**: section order and rhythm, the ivory+gold+brown palette, hairline borders, the phone-ratio card rail,
  the shimmer and float motion *techniques* (re-implemented in our own CSS), the Cinzel-style letter-spaced eyebrow language.
- **Ours, not theirs**: every image, the logo, the copy, the template names, the pricing numbers, the fonts **as files**
  (we licence/own our own or use the already-decided Bricolage Grotesque / Instrument Serif pair — see the open question),
  and the code.
- **Legal line (unchanged, OD-28/L-31/L-38)**: mechanics and layout patterns are fair game; their artwork, logos, copy and
  template images are not. The prototype ships with our own art (or licence-clean placeholders) and a manifest row for each.

## 7. Build plan (for the owner's go-ahead)

- **Where**: a new prototype app, **`prototype/love`** (new Vite app), its own branch `hermes/site/love-proto`, worktree
  `ih-worktrees/love-proto`; **`prototype/web` is not touched**.
- **Port**: **5300** (`vite preview --port 5300`), never 5174.
- **Who**: ih-site (marketing/3D) builds; ih-quality reviews captures; ih-chief keeps the plan and the board.
- **Scope**: the nine sections above as static, responsive, real components — hero, rail, inside-demo, story strip,
  pricing, testimonials, comparison, FAQ, header/footer — with our own content and license-clean imagery.
- **Proof**: `checks.mjs` equivalent for the new app (build, JS budget ≤ 200 KB first load), screenshots at 1280 and 390 px,
  no console errors, Lighthouse ≥ 90, and a capture sheet for the owner's eyes.
- **Done when**: the owner says it looks right.
