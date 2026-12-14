# LOVEINVITE — measured rebuild spec v2 (2026-12-13)

Source: the live page `https://loveinvite.in/`, opened in a real browser, viewport 1440×900 and 390×844.
Method: per-section `outerHTML` extracted to files, `Page.captureScreenshot` with `captureBeyondViewport` + clip
(scroll-jacked page, so `window.scrollTo` cannot be trusted), computed styles read from the live DOM, resources read from
`performance.getEntriesByType('resource')`, and the custom stylesheet `assets/tdy-story.css` (144,794 chars) saved.

**This file replaces `LOVEINVITE-REPORT.md` for build purposes.** Where the two disagree, this one wins: it was measured
twice, at two widths, with the markup in hand.

---

## 0. Why the previous build (LOVE-2) was rejected

| axis | reference (measured) | LOVE-2 (what was built) |
|---|---|---|
| hero layout | **centred**: 3-line headline, CTA, gold rule, then a **phone mockup with 6 floating stickers** | left/right split with a "constellation", no phone |
| template rail | **3D coverflow**, centre card raised and scaled, sides dimmed, 471:1022 covers | flat auto-scrolling strip |
| type | **9 families** (Cinzel 900 display, Cormorant italic, Playfair, Great Vibes, Italiana, Montserrat, Poppins) | 2 families |
| story | **pinned scroll sequence**, 2,365 px tall, left step rail + right panel that swaps | static 3-step row |
| artwork | 17 photographed covers, 6 die-cut stickers, lace phone mockup, textured ground | CSS shapes only |

The verdict "generic / AI slop" was correct: the earlier build came from a text extraction plus five partial screenshots.

---

## 1. Page skeleton (measured, **at 762×428** — see the viewport note below)

> **Viewport note (2026-12-14, ih-site's measurement, accepted by the chief).** The reference is responsive and its section
> heights change with the viewport. The table below is the **762×428** measurement (document height 12,930). At
> **1440×900** the live reference is **11,424** tall and its sections measure: hero 1244, templates 1254, inside 1240,
> story 2234, plans **1097**, atelier 723, reviews **644**, comparison **1244**, faq 1103, footer **561**. Compare
> like with like — the earlier chief table that mixed 762 reference numbers with 1440 build numbers was wrong and is
> withdrawn. Our build at 1440 is within ±8 % of every 1440 figure except the footer (483 vs 561, −13.9 %), which is
> **copy length** (our description is 2 lines against their 4, 3 social chips against 5) and is accepted as a documented
> content delta.

| # | section | top | height | padding | ground |
|---|---|---|---|---|---|
| 0 | `header` (sticky) | 0 | 81 | — | `rgba(250,246,240,.95)` + backdrop-blur, 1px bottom border |
| 1 | hero (`section`) | 81 | **1244** | 112 / 96 | `linear-gradient(#f7f2ea → …)` |
| 2 | `#templates` | 1325 | 1230 | 80 / 80 | `#faf6f0`, 1px `#ebdcc8` top+bottom |
| 3 | `#inside` | 2555 | 1325 | 80 / 80 | `#faf6f0` |
| 4 | `#how-it-works` | 3881 | **2365** | 40 / 20 | `#ffffff` (pinned story) |
| 5 | `#plans` | 6246 | 1963 | 20 / 48 | `#ffffff` |
| 6 | `#atelier` | 8209 | 723 | 80 / 80 | transparent, `max-w-4xl` |
| 7 | `#reviews` | 8932 | 754 | 96 / 96 | transparent, `max-w-7xl` |
| 8 | `#comparison` | 9685 | 1508 | 80 / 80 | `#faf6f0` |
| 9 | `#faq` | 11193 | 1103 | 80 / 80 | gradient `#faf6f0 → …` |
| 10 | `footer` | 12296 | 634 | 48 / 24 | `#ffffff` |

Total document height **12,930 px**. Section rhythm is consistent: **80 px** block padding, two sections use 96.

## 2. Type system (computed, live)

Families actually loaded (27 files): **Cinzel** 400/600/700/800/900, **Cinzel Decorative** 700, **Cormorant Garamond**
400 (+italic) / 600 / 700, **Great Vibes** 400, **Italiana** 400, **Playfair Display** 500–800 (+600 italic),
**Montserrat** 300–700, **Poppins** 300–600.

| role | measured style |
|---|---|
| h1 (hero) | **Cinzel 900**, 60/60, letter-spacing **−1.5px**, colour `#2d1407`, 3 lines; middle line **italic Cormorant with a gold→wine gradient clip**, lowercase |
| hero sub | Poppins 400, 16/26, `#57534e`, 2 lines max |
| hero CTA | pill `border-radius: 9999px`, wine gradient ground, **Great Vibes 400** white italic label, wide padding, soft shadow |
| hero gold rule | Montserrat 600, 11px, letter-spacing ~0.18em, gold `#b08d57`, with ✦ on both ends |
| section eyebrow | Montserrat 600, 11px, uppercase, wide tracking, gold, inside a hairline-bordered pill (e.g. "THE COLLECTIONS", "PRICING PLANS", "LIVE DEMO") |
| h2 | **Playfair Display**, `#1c1917`; templates **60/60 weight 400**, inside **48/48 weight 700** |
| h3 (feature cards) | Playfair Display 700, **16/24** |
| story headline | Playfair Display **400 italic**, **46/50.6**, `#2b2320`, gold overline number ("01") |
| plans section h3 | Cormorant Garamond 400, 48/48 |
| plan name | Cormorant Garamond 600, **30/36** (Essential wine `#59262f`, Premium ink) |
| body | Poppins 300–400, 14–16 px, `#57534e` |
| nav | Montserrat 600, 11px, uppercase, letter-spacing ~0.14em, ink |
| footer headings | Cinzel/Montserrat small caps, 11–13 px |

**Rule:** serif = display and headings; Poppins = body; Montserrat = labels/nav; Great Vibes = one calligraphic accent
(the CTA and the logo wordmark) and *nothing else*.

## 3. Section-by-section

### 3.1 Header (sticky, 81 px)
Cream translucent bar + blur, 1px hairline. Left: 40px circular logo mark + wordmark (script face). Centre/right:
`HOME · ALL TEMPLATES · OFFERS (₹499-) · PRICING · FAQ_`. Mobile: logo + hamburger; the menu opens as a full-width sheet.

### 3.2 Hero — centred, not split
1. Three display lines (Cinzel caps / italic gradient / Cinzel caps).
2. Poppins sub-line: what the product does, one sentence, 2 lines.
3. Wine pill CTA with the calligraphic label, ~320×58, shadow.
4. Gold hairline rule with ✦ ends: "17 Bespoke Luxury Designs · Handcrafted for Your Wedding".
5. **Phone mockup**, centred, ~380 px wide on desktop (larger on mobile, ~300 px at 390), showing a lace invitation
   photograph inside a device frame with a pause/play chip and a sound chip at the two bottom corners.
6. **Six die-cut stickers** floating around the phone, positions as fractions of the hero box (desktop 1440):
   swans → left 8 % / top 52 %; locket → right 6 % / top 58 %; envelope → left 3 % / top 74 %; rings → right 3 % / top 74 %;
   bouquet → left 10 % / bottom 6 %; villa → right 8 % / bottom 4 %. Sizes 44–86 px. Each drifts: `hero-float-a 5000 ms`,
   `hero-float-b 5600 ms`, `hero-float-c` (a third, slower one) — **linear**, translate + slight rotate.
   Mobile: the same six stickers, pulled closer to the phone; the hero stops being "wide", the phone dominates.

### 3.3 `#templates` — coverflow
Eyebrow pill "THE COLLECTIONS" between two hairlines; h2 60/60; then a **coverflow**: five visible 471:1022 covers shown
at **189×409** (scale 0.401), the centre one raised (`translateY(-24px)`, scale ~1.06, shadow), the neighbours dimmed
(~55 % opacity) and slightly rotated; a soft mask fades both edges. Under the rail: the active design's name in small caps
+ couple names, then a wine CTA "Start my Invitation", then a centred rating line **4.9 ★★★★★ 27R+ verified reviews**.
Cards advance by drag/wheel/keyboard; `transition: opacity 150ms cubic-bezier(.4,0,.2,1)`.

### 3.4 `#inside` — demo
Left: eyebrow "INSIDE YOUR INVITATION" + right-aligned "LIVE DEMO" pill. Then two columns: a **phone mockup** (portrait,
green/olive invitation with an RSVP form visible) and the copy column: h2 "Everything your guests need. Nothing they
don't." + a **numbered list 01–07** with hairline separators (cover/names, countdown, scratch-to-reveal, ceremony-map-
calendar, dress code-programme, gifts-travel-stay, real-time RSVP — each h3 16/24 + one-line body) + a "YOUR SECTIONS, IN
YOUR ORDER" label, chips for languages ("Up to 2 languages"), and a CTA.

### 3.5 `#how-it-works` — pinned story (the biggest piece of work)
Rules on top: left "HOW IT WORKS", right "THREE STEPS. NO DESIGN SKILLS NEEDED."
Layout: left column = three step rows (`01 Choose`, `02 We create it`, `03 Share one link`) with hairline rules, the
active row in ink and the others at ~40 %; right column = one panel that swaps with the active step: gold overline "01",
**Playfair 400 italic 46/50.6** headline, 3–4 lines of body, then an underlined link ("Compare plans →").
The section is **pinned**: it holds ~2.3 screens while the three panels cycle; `assets/tdy-story.css` (144 KB) owns this.
Mobile: the rail becomes a horizontal progress with the step titles, the panel stacks underneath.

### 3.6 `#plans`
Eyebrow "PRICING PLANS", h3 Cormorant 48/48 "Choose your level of personalisation.", one-line sub. Then **three tall
cards**: Essential (cream, hairline), **Premium** (warm gold gradient, badge "MOST POPULAR" at the top edge, wine CTA),
Excellence (cool ice/blue gradient, badge "BESPOKE · LIMITED", ink CTA + a second line "chat with us on WhatsApp first").
Each: plan name (Cormorant 600 30/36), italic "from ₹499 / ₹2,499 / ₹6,999+", a short line, a ticked feature list with
gold ✓, CTA at the bottom, all cards the same height on desktop and stacked on mobile (Premium in the middle, raised).

### 3.7 `#atelier`, `#reviews`, `#comparison`, `#faq`, footer
- `#atelier`: three numbered stops, `max-w-4xl`, generous line-height, hairline separators.
- `#reviews`: pill tabs (ALL / specific occasions) + a wall of quoted cards with a name and a small meta line; the rating
  block sits above, stars in gold.
- `#comparison`: two-column table "paper card vs digital link" with gold ticks and muted crosses, hairline rows.
- `#faq`: gradient ground, big serif question rows with a "+" circle that rotates to "×" on open, hairline rules.
- Footer: four columns (explore / service / company / contact), script wordmark on top, hairline top border, small-print row.

## 4. Motion inventory (measured)
| name | timing | where |
|---|---|---|
| `hero-float-a` | **5000 ms linear** | hero stickers |
| `hero-float-b` | **5600 ms linear** | hero stickers |
| `hero-float-c…` | third variant | hero stickers |
| coverflow card | **150 ms cubic-bezier(.4,0,.2,1)** | template rail |
| story pin/panel swap | scroll-driven (`tdy-story.css`) | `#how-it-works` |
| marquee/edge mask | CSS mask-image, no keyframe | rail edges |
No spring physics, no long eases: everything is either a slow linear drift or a 150 ms snap.

## 5. Assets (measured, with what we may use)
| asset | format / size | count | ours? |
|---|---|---|---|
| template covers | JPG **471×1022**, 40–222 KB | 17 | **never theirs** — our own 17, same 471:1022 slot |
| stickers | WebP ~400–480 px, 65–105 KB | 6 | **never theirs** — our own, same six motifs (swans, locket, envelope, rings, bouquet, villa) |
| phone mockup | one lace/poster image, 307 KB + a green RSVP mockup | 2 | ours: a device frame + our invitation inside |
| logo | PNG 512² → shown 40 px | 1 | ours (InvitationHub mark) |
| textured strip | JPG 3.2 MB | 1 | ours or a CSS gradient |
| fonts | 27 files, 9 families | 27 | ours in the same roles (see the owner's font decision) |

**The artwork is what carries the perceived quality.** With placeholders the page is structurally exact and visually
plain; that gap closes only when our own covers/stickers/mockups exist. That is a separate art task, not a CSS task.

## 6. Identity split (binding, from the owner)
**Theirs (mirror exactly):** section order and heights, the 80 px rhythm, the type scale and roles, the colour roles
(cream ground, ink `#1c1917`/`#2d1407`, wine `#59262f`, gold `#b08d57`, hairline `#ebdcc8`), component shapes (pill
buttons, eyebrow pills, coverflow geometry, phone frames, card trio), all motion timings, the page width and gutters.

**Ours:** the name and logo, the typeface *choice* inside those roles, every line of copy, the plan names and prices, the
feature list (from `docs/product/PRD.md`), the template names, the reviews (only if real — otherwise a marked slot), and
the artwork.

**Never:** their photographs, stickers, logo, template JPGs, lace mockup, copy or code. The story stylesheet may be
**read** to learn its timings and structure; it may not be copied into the build.

## 7. Acceptance for the rebuild
- Section heights within ±8 % of the reference at 1440; the 80 px rhythm preserved.
- Every heading's family/size/weight/letter-spacing matches the table in §2 (measured on the rebuild, pasted beside).
- Coverflow: centre card raised and scaled, sides dimmed, drag/wheel/keyboard all advance, 150 ms transition.
- Story: pinned, three panels, left rail active state, works with keyboard and with `prefers-reduced-motion` (then it
  becomes three static stacked panels).
- Hero: six stickers at the measured fractional positions, drift 5000/5600 ms linear, phone mockup centred.
- 1280 and 390 captures for every section; no horizontal overflow; console clean.
- First-load JS ≤ 200 KB; Lighthouse ≥ 90.
- **The owner's verdict is the acceptance.** Nothing is "done" until he says it looks right.
