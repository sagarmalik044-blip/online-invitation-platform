# Design System

Owner: Agent 03 (tokens, specification). Agent 04 implements in `packages/ui`.

- Status: **v1, written down from what is built** (task B12 of `prototype/web/PHASE-4-PLAN.md`, L-40; T-030), 2026-12-07. Revised in T-029 (2026-11-10); first drafted 2026-11-08.
- Baseline: Bible §10; ADR-015, ADR-018, ADR-019, ADR-020; owner decisions OD-10a, L-1..L-20, L-31, L-33 to L-37 (the look), L-34b (the final colour look); NFR-A11Y (WCAG 2.2 AA).
- Source of truth for every value in sections 2 to 5: the prototype's config files (`prototype/web/src/config/themes.json` for colour, `site.config.json` for motion) and style sheets (`src/index.css`, `src/studio/studio.css`). This document records them; when the two disagree, the config file wins and this document is corrected (R-1).

## 1. Direction

The visual direction comes from the approved vision: premium, modern, elegant, high-quality typography, smooth scrolling and sophisticated but restrained motion (master prompt §3.2). The owner chose the look on the built prototype, not on paper:

- **L-31:** the marketing site's design rules (faith-neutral, gather never scatter, cursor-origin colour wipes).
- **L-33 to L-37:** the reference-matched build (measured motion, the four-hero journey, the framed first hero, menu cards).
- **L-34 and L-34b:** colour as saturated pairs, one deep ground and one bright glow per hero and occasion (the "Colour Fan" look, the default). The four earlier looks stay in the file for comparison only.

The values in sections 2 to 5 are the built ones. The product (`packages/ui`) compiles the same tokens.

Principles:

- **Depth.** Layered planes, soft real shadows, and 3D hero objects. On the marketing site these are folded invitation cards, sealed envelopes, rings, pearls, roses, ribbons and silk. Premium template tiers carry their own objects and motifs for their tradition (diyas, florals, fabric and so on, as the template's faith and culture call for).
- **Faith-neutral brand (L-31).** The global website carries no single-religion symbol (no diya, kalash, marigold, om, cross, crescent and so on); the platform serves every community. Religion-specific motifs, the diya included, live inside templates of that tradition and are not restricted by this rule: templates are made per religion and culture (owner, 2026-11-16: the rule is for the main website only).
- **Gather, never scatter (L-31).** Nothing on the marketing site is pushed away, scattered, thrown or left in a heap. Objects gather, orbit, bloom, unfold and open; the cursor attracts, tilts or lights them and never knocks them away.
- **Light and material.** Foil, gold leaf, paper grain and silk sheen appear as *assets*: textures in 3D, and images or masked gradients in 2D.
- **Restraint.** Generous whitespace, one focal motion per viewport, and a quiet UI chrome. Ornament belongs to invitations, not to dashboards.
- **Legibility for every relative.** The minimum text size is 12 px on mobile, and body text is 16 px.

## 2. Colour tokens

One file holds every colour: `src/config/themes.json` (R-1: data, not code). CSS variables and the 3D uniforms are both generated from it; the default look ships on first load and the others load only when a visitor picks one (`vite.config.ts`, `splitThemes`).

Binding rules (checked on every change):

- Body text needs ≥ 4.5:1; large text (≥ 24 px, or 18.66 px bold), focus rings and control boundaries need ≥ 3:1 (`scripts/check-contrast.mjs`, every pair of every look).
- The same pairs keep the same minimum when seen with protanopia, deuteranopia and tritanopia (Machado, Oliveira and Fernandes 2009, full severity; `scripts/qa/colour-blind.mjs`). Added 2026-12-07; 550 pairs pass.
- Colour never carries meaning alone: states and bands also carry a word and a shape (risk bands ▲ ◆ ●, the verification results, the publishing steps).

### 2.1 Surfaces of the default look ("Colour Fan", `fan`)

A surface is the ground of a section or page and the colours that sit on it. `sections` in the file maps each section and page to a surface (for example intro → light, featured → emerald, footer → wine, menu → plum).

| Surface | `bg` | `raised` | `fg` | `fgSoft` | `fgMuted` | `accent` | `lineStrong` | Button (`buttonBg` / `buttonFg`) | `focus` |
|---|---|---|---|---|---|---|---|---|---|
| dark (deep navy) | #021440 | #0A2257 | #FFF6EA | #EADBD0 | #B9A9B3 | #F3BF07 | #7383B3 | #F3BF07 / #02143F | #F3BF07 |
| light (honey-dawn ivory) | #FFF4E6 | #FFFAF2 | #2A0A24 | #4F2A47 | #6E4A65 | #8A3A00 | #8C7660 | #3F0D37 / #FFF4E6 | #3F0D37 |
| wine (royal maroon, the footer) | #2A0103 | #3B0306 | #FFF1E6 | #F0CFC2 | #C99A90 | #FF8A5C | #A06A66 | #FF8A5C / #2A0103 | #FF8A5C |
| plum (midnight plum) | #3F0D37 | #4D1544 | #FFF2E2 | #F0D9C8 | #CDB0B8 | #ECBD77 | #A27C98 | #ECBD77 / #3F0D37 | #ECBD77 |
| emerald | #0F3236 | #164249 | #F4FFEA | #D3E6D5 | #A8C3B2 | #BEF188 | #6FA39A | #BEF188 / #0F3236 | #BEF188 |
| blue (royal blue) | #0A3BB8 | #1146C8 | #F6FFE6 | #DDE6FF | #D0DBF0 | #CBF01A | #A9BCF2 | #CBF01A / #0A2A85 | #CBF01A |
| honey | #ECBD77 | #F3CC90 | #3F0D37 | #55204B | #653058 | #3F0D37 | #7E4F3E | #3F0D37 / #ECBD77 | #3F0D37 |

`line` (hairlines, decorative) and `glow` / `glowHover` (the cursor-reactive light) complete each surface. The brand tokens (`brand`: gold, gold deep, rose, pearl, wine, the metals, velvet, silk and the story colours) colour the 3D scene and the invitation story, never text.

### 2.2 Hero and occasion worlds (colour pairs, L-34a)

Each hero and occasion has one pair: a deep `center` (the pool of light), an `edge`, a bright `accent` and its `light` tint. The words, lines, button and focus ring on that world are derived from the pair by `scripts/palette/pair-text.mjs` and kept in the world's `text` block; every derived ratio is the lowest of normal vision and the three colour-blind simulations.

| World | `center` | `edge` | `accent` | `light` | Surface |
|---|---|---|---|---|---|
| opening | #0D0418 | #000000 | #ECBD77 | #FFF0D8 | dark |
| name | #3F0D37 | #0E020C | #ECBD77 | #FFF0D8 | dark |
| invite (the story) | #0B2A6B | #010616 | #F3BF07 | #FFF3CF | dark |
| rings | #1C5056 | #031012 | #BEF188 | #F2FFE6 | dark |
| wedding | #7A0A10 | #160103 | #FF9A72 | #FFE6DC | dark |
| engagement | #4A1242 | #10030E | #ECBD77 | #FFF0D8 | dark |
| birthday | #0A3FC2 | #020C33 | #CBF01A | #F4FFD6 | dark |
| baby shower | #F6D9A8 | #E6BF84 | #833700 | #FFF6E6 | light |
| housewarming | #1F5A47 | #04140F | #BEF188 | #F2FFE6 | dark |
| anniversary | #6A0A16 | #140104 | #ECBD77 | #FFF0D8 | dark |
| festival | #B0060F | #2A0103 | #F4E01C | #FFF6CC | dark |

On 2026-12-07 the colour-blind rule moved three accents by the smallest step that keeps small text at 4.5:1 in every vision: wedding #FF8A5C → #FF9A72, baby shower #8A3A00 → #833700, festival #F3DE0F → #F4E01C; and the blue surface's `fgMuted` #C2CEF4 → #D0DBF0. The owner can reverse these in the file.

### 2.3 Product interface kit (the studio, the partners' portal, the staff console)

The host's studio and Website B share one quiet kit (`src/studio/studio.css`, plus `src/portal/portal.css` and `src/portal/admin/admin.css`): ornament belongs to invitations, not to dashboards.

| Token | Hex | Use |
|---|---|---|
| `--paper` | #F7F1E8 | Page ground |
| `--panel` | #FFFDF8 | Cards, tiles |
| `--card` | #FDF7EE | Inner cards |
| `--ink` | #2A0A12 | Text |
| `--muted` | #64474E | Secondary text |
| `--line` / `--line2` | #E6D8C4 / #CDB898 | Hairlines / control boundaries |
| `--maroon` | #5A0F1E | Primary buttons, current step |
| `--gold` | #C9A24A | Accents, never text |
| `--green` / `--red` | #1A6B45 / #A3242F | Success / error text and edges |
| `--wa` | #157A46 | The WhatsApp send button |

### 2.4 Template themes

Each template manifest declares its own palette as `--t-*` variables. Validation at template upload (ADR-003 publishing gate) **rejects** a palette whose text/background pairs fail AA. The guest page chrome (RSVP sheet, gift sheet, privacy footer) always uses system tokens, so those controls stay accessible whatever the template.

## 3. Typography

All fonts are SIL Open Font Licence 1.1, installed from Fontsource packages (npm) and served by the site itself (no font CDN).

| Role | Latin | Indic scripts | Built as |
|---|---|---|---|
| Display and body | Bricolage Grotesque (variable, `opsz` axis) | Noto Sans Devanagari (variable) for Hindi and Marathi | `--font-display`, `--font-body` |
| Accent words | Instrument Serif, italic | Noto Sans Devanagari (no italic: Devanagari is never slanted) | `--font-serif`, `.t-accent` |
| Product interface (studio, portal, console) | Bricolage Grotesque for text; Cormorant Garamond 600 for page headings (`.st-h2`, the invitation's own serif) | Noto Sans Devanagari for both | the kit's `font-family` |
| Invitation templates | Each template declares its own; the pilot Rajmahal: Cormorant Garamond (display), Pinyon Script (script), Marcellus SC (caps) | Tiro Devanagari Hindi | the pack's `fonts` (`--f-display`, `--f-script`, `--f-caps`) |

**Launch scripts** follow the seven launch languages (OD-10): Latin (English), Devanagari (Hindi, Marathi), Gujarati, Bengali, Tamil and Telugu. Hindi is built on every surface; the five further languages are built in the invitation and the studio (B7, 2026-12-07) and listed as not yet available on the marketing site. Faces: the product interface adds Noto Sans Gujarati, Bengali, Tamil and Telugu (variable) to its stacks; the invitation template declares a face per language (`fonts.lang`: Tiro Devanagari Hindi, Tiro Devanagari Marathi for Marathi's own forms such as `ळ`, and Noto Sans for the other four). The words of every language except English were drafted without a native speaker and wait for one (`src/config/languages.json`, `review`). A script's font loads only when that language is on the page. Further scripts are added as data when the admin adds a language (`src/config/languages.json`).

- Tamil and Telugu labels run longer than English; components wrap rather than truncate names.
- Every language name in the language switcher is shown in its own script (endonym) with the matching font and a `lang` attribute.

### Scale (built)

Fluid type with `clamp()`; the values below are the built ones (`src/index.css`).

| Token | Size | Line height | Notes |
|---|---|---|---|
| `.t-eyebrow` | 0.75rem (12 px), letter-spacing 0.16em, uppercase, weight 560 | n/a | Section labels; Hindi is set at 0.9375rem with no uppercase and 0.01em tracking |
| body | 1rem (16 px) | 1.55 | The minimum body size on a phone |
| `.t-lead` | clamp(1.0625rem, 0.95rem + 0.45vw, 1.3125rem) (17 → 21 px) | 1.55 | Lead paragraphs |
| hero subline (`.jr-sub`) | clamp(1rem, 0.95rem + 0.25vw, 1.125rem) | 1.6 | Under each hero title |
| hero title (`.jr-title`) | clamp(2.5rem, 5.6vw, 6.2rem) (40 → 99 px); Hindi clamp(2rem, 4.2vw, 4.4rem) | 0.98 | Words rise from line masks (§5) |
| `.t-display` | set per use; weight 540, letter-spacing −0.03em, `opsz` 96 | 0.98 | The opening name, hero and section titles |
| footer closing line (`.ft-big`) | clamp(2.4rem, 6vw, 6rem) | 0.98 | Two masked lines |
| product interface | 13 to 16 px text; `.st-h2` 24 px (Hindi 20 px), `.st-h3` 15 px bold | 1.2 to 1.5 | Never below 12 px |

Rules:

- No one-off sizes in components: sizes come from the type classes above or their `clamp()` tokens (in `packages/ui`, lint blocks arbitrary `text-[Npx]` classes).
- Devanagari gets its own sizes where Latin's would be too tall (hero titles, the eyebrow) and more line height, and its lines may wrap where Latin's stay on one line.
- A heading split into masked lines keeps a space between the lines in its text (find in page, copying, the accessible name).

### Loading

- Fontsource packages bundled with the site: only the weights and axes used are imported (`opsz` for Bricolage, `wght` for Noto Sans Devanagari).
- No font is preloaded; text shows in the fallback until the face arrives (`font-display: swap`). Hindi's words load on demand with the Hindi pages, which keeps the homepage's first-load JavaScript at 194.6 KB of its 200 KB budget.
- The invitation (guest runtime) loads only its template's fonts. Each Fontsource face is split by script (`unicode-range`), so a script's font file downloads only when text in that script is on the page.

## 4. Space, grid, breakpoints, shape

Built values (`src/index.css`, `src/studio/studio.css`):

- **Gutter:** `--gutter: clamp(16px, 4vw, 56px)`; sections are padded `clamp(110px, 16vw, 220px)` top and bottom; content is at most 1320 px wide (`.container`); the header is 76 px tall (`--header-h`).
- **Layouts** are checked at 12 sizes from 320 × 568 to 1920 × 1080, portrait and landscape, in English and Hindi (register row C04): no sideways scroll, no visible text past a screen edge, no overlapping words. Short landscape (height ≤ 500 px) and short portraits (≤ 760 px, ≤ 600 px) have their own rules.
- **Shape:** pills are fully round (`border-radius: 999px`; 46 px tall, 54 px for the large pill); the product kit uses 10 to 12 px corners for cards and fields and 8 px for small items.
- **Touch targets:** at least 44 × 44 px on a touch screen (house rule; WCAG 2.5.8 sets a 24 px floor), checked on every page (register row C03). Hover styles exist only under `@media (hover: hover) and (pointer: fine)`, so none sticks after a tap.

For `packages/ui`, the spacing scale stays a 4 px base (`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128`), the breakpoints `sm 480`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`, and the content widths 1320 px (marketing), 1440 px (dashboards and admin) and 720 px (reading).

## 5. Motion tokens

Motion on the marketing site is matched to the measured reference (owner decisions L-33 to L-37; `qa/compare-desk-1x.md`); every value is in `site.config.json` (`motion`, `scroll`, `route`) and can be changed there.

| Token | Built value | Use |
|---|---|---|
| `--ease-out-expo` | cubic-bezier(0.16, 1, 0.3, 1) | Reveals, fades |
| `--ease-out-quart` | cubic-bezier(0.25, 1, 0.5, 1) | UI movement |
| `--ease-in-out-quart` | cubic-bezier(0.76, 0, 0.24, 1) | Wipes, page changes |
| `--ease-ui` | cubic-bezier(0.23, 1, 0.32, 1) | Buttons, menus |
| `motion.heroWords` | each word rises 100 % of its height and un-tilts from 14.87°: y 0.969 s ease (0.25, 0.15, 0, 1), rotate 0.657 s ease (0.3, 0.15, 0, 0.95), stagger 0.05 s | Hero titles (reference T1) |
| `motion.chars` | letters rise 118 % from 9.8°, 0.618 s, stagger 0.033 s (Devanagari: by word, 0.07 s) | Featured names (T2) |
| `motion.lines` | lines rise 16 px, 0.951 s, stagger 0.05 s | Notes (T3) |
| `motion.reveal` | fade 18 px over 0.95 s, stagger 0.07 s; items 40 px over 1.1 s; `expo.out` | Sections below the journey |
| `scroll` | exponential smoothing at 12 per second; wheel steps capped at 200 px; arrows 12.9, page keys 11.2; touch glide 2.15 per second | Smooth scrolling (reference rows 13 to 17, 48 to 51) |
| `route` | the destination's colour covers the screen from the pointer in 0.5 s, the page swaps under it, then a window opens in 0.32 s | Page changes (reference B09) |
| attention glow | 2 pulses within 3 s, then stop | The language switcher at the start of a visit only (FR-EXP-07); a static ring or nothing under reduced motion |

Rules:

- Animate only `transform` and `opacity` (ADR-015). Never animate layout properties or filters.
- One cinematic motion per viewport. UI motion never delays input: content is interactive at t = 0.
- Text that waits below a mask sits on whole pixels (no soft text between device pixels; register row A05).
- **Reduced motion** (`prefers-reduced-motion: reduce`) has an equivalent for every token:
  - the site switches to the `static` tier: the heroes stacked and readable, no pin, no scrubbing, the same words (register row F01);
  - durations go to ≤ 80 ms or to an instant cross-fade;
  - parallax, scroll-linked transforms and autoplaying loops are off;
  - opening an invitation becomes a fade.
- Every animated sequence is time-based on delta time, never per-frame constants. See `INTERACTION_AND_3D_SPEC.md`.
- A pause control stops all motion on the marketing site (WCAG 2.2.2).

## 6. Component inventory (`packages/ui`)

Every component must have:

- the states default, hover, focus-visible, active, disabled, loading and error, where applicable;
- the keyboard support listed below;
- an accessible name;
- RTL-safe logical properties;
- both themes;
- a reduced-motion variant;
- a Storybook story with an axe check;
- visual regression snapshots.

| Component | Key requirements |
|---|---|
| Button / IconButton | Variants: primary, secondary, ghost, danger. `loading` keeps the width and sets `aria-busy`. An icon-only button needs `aria-label`. |
| Link | Underline on hover and focus; external icon + `rel="noopener"` for external targets |
| Input, Textarea | Label always visible (no placeholder-as-label). Error text linked via `aria-describedby`. Character counter for slot max-length. |
| Select / Combobox | Typeahead; `role=combobox` + `listbox`; async options; empty state |
| Checkbox, Radio, Switch | Native inputs, styled. A switch announces on/off. |
| Tabs | Arrow-key roving tabindex; manual activation for heavy panels |
| Dialog | Focus trap, Escape closes, focus returns to the trigger. IDs generated with `useId`, never fixed. |
| Sheet (bottom/side) | Same as Dialog. On mobile it becomes a bottom sheet with a drag handle and a back-button closes it. |
| Popover / Menu | `aria-expanded`; menus use `role=menu` with arrow keys; Escape closes |
| Tooltip | Supplementary only (never the sole label); shows on focus and hover; dismissible with Escape (WCAG 1.4.13) |
| Toast | `role=status` (polite) or `alert` for errors; persists ≥ 6 s, pauses on hover/focus, can be dismissed |
| DataTable | Virtualised (TanStack Virtual) above 100 rows; sticky header; sortable column headers are buttons with `aria-sort`; row selection by keyboard; column chooser; server pagination by cursor |
| Stepper / Wizard | `aria-current="step"`; resumable; never blocks going back |
| PriceTag | Shows the server price. MRP and strike-through only when the server sends `referencePrice` (the lowest real price of the last 30 days, L-8). The GST-inclusive note is always visible. The screen-reader text reads "Price ₹X, was ₹Y". |
| CouponField | Server-validated; inline result; no client-side discount math |
| TemplateCard | Poster image, then a lazy animated preview on hover/visible (reduced motion: poster only). Badges (Featured / Trending / Premium) come only from server flags. "Trending" carries a tooltip with its basis ("Most purchased in the last 7 days"). |
| DeviceToggle | Mobile / Tablet / Desktop / "In-app" simulation for previews |
| GuestRow | Name (script-safe), phone (masked by default), group, ceremonies, link state, RSVP state, actions menu |
| ImportReviewGrid | Editable cells; per-cell confidence indicator (icon plus text, never colour alone); issue filter (invalid phone, duplicate, missing name); merge-duplicates action; bulk accept |
| RSVPForm | Fieldset/legend; ceremony checkboxes for the guest's allowed ceremonies only (S-05, approved for launch); note; deadline messaging; offline queue state; Turnstile on submit |
| BlessingComposer | Message with a limit; display-name choice (public, anonymous); preview of how it appears |
| UploadDropzone | Keyboard-accessible "choose files"; **images only** (no other files or APKs); type and size hints; per-file progress; resumable; per-file scan state ("Checking photo…", accepted, "being reviewed", rejected). A rejection shows the admin-managed message ("This content violates the rules and cannot be shared") and an "I think this is a mistake" appeal action, except for CSAM hash matches. |
| MediaTile / Lightbox | Photos only at launch. Protected viewing (no download menu affordance; `draggable=false`; signed URLs refreshed); like button with count; `ReportButton` |
| EmptyState, Skeleton, ErrorPanel | Standard patterns (FRONTEND_ARCHITECTURE §7). ErrorPanel shows the `requestId`. |
| ConsentBanner | Categories necessary, analytics and marketing. "Reject non-essential" is equal in prominence to "Accept" (no dark patterns). Preferences can be reopened from the footer. |
| KpiTile / Chart | Accessible data table fallback; colour-blind-safe palette (see the dataviz guidance in the analytics docs) |

### 6.1 Components added in T-029

These follow every rule in the list above. Their behaviour is specified in `FRONTEND_ARCHITECTURE.md` (section given in brackets) and their layout in `WIREFRAMES.md` §15-24. All copy, positions and switches come from admin (R-1).

| Component | Key requirements |
|---|---|
| **LanguageSwitcher** (§4.6) | Sticky; visible while scrolling; position per surface from admin, never over the mute button or the sticky action bar. Two languages: a single toggle (one tap changes). More: a trigger plus a list where one tap applies at once, no confirm. `<button>` named "Language: <endonym>. Change language"; endonyms with `lang` attributes; arrow keys, Enter, Escape. `attention-glow` once per visit, then stops; reduced motion: static ring or nothing. Marketing variant renders real `<a href>` locale links (SEO); guest variant swaps in place. 44 × 44 px target. |
| **MuteButton** (§4.7) | Fixed in a bottom corner (corner from admin), inside safe-area insets and above the sticky action bar. `aria-pressed`; label "Mute music" / "Unmute music"; 44 × 44 px; icon plus state, never colour alone. Hidden when there is no track. Equaliser animation off under reduced motion. |
| **TapQueue** (§10.1) | One primary button "Send to <name>" per item; channel chips (WhatsApp, Instagram DM, Messenger); message preview; "Message copied" toast where the app cannot prefill; auto-advance when the host returns; Undo, Skip, Pause; progress `n / total` announced politely; filters; keyboard shortcuts on desktop (S send, K skip, U undo). Never shows an automatic "send all". |
| **PromoPage blocks** (§4.9) | `PromoHero`, `PromoBenefits`, `PromoOffer`, `PromoTemplateCarousel`, `PromoTestimonials`, `PromoFaq`, `PromoCta`, plus `ThankYouMemories` shown first for guests who interacted. Data-driven from the promo page version. `PromoOffer` shows a countdown only with a server end time (no reset) and a quantity only with a server counter. Testimonials render only with the consented flag. Same budgets as the 2D guest page. |
| **HookSlot** (§4.9) | Renders the server-resolved hook for one registered placement, or nothing when the hook is off. Never placed above or inside the invitation content. Social-proof tokens are filled by the server; the component has no prop for a literal number. Brand line is subtle: `caption`/`body-sm`, system tokens, one CTA link. |
| **RiskCaseView** (§11.2) | Header with score, band, subject and status; evidence panels per signal (what, when, source); timeline; linked accounts; similar cases; notes. One destructive action "Stop event" (danger button, reason required, step-up dialog). Personal data masked with per-field reveal on a stated reason. No control can schedule an automatic stop. |
| **VerificationForm** (§12.2) | Partner portal. PAN field (format hint, masked after submit), then a choice: bank account (account number twice, IFSC with bank-name lookup) **or** UPI ID. Plain-language "why we ask" (TDS needs a PAN; payouts go to an account in your name). Result states: auto-approved, mismatch ("our team will contact you"), rejected with reason. Never shows the full PAN again. |
| **MismatchTable** (§11.4) | DataTable variant: signup name, email, handles, PAN name with masked PAN, bank/UPI holder name, match score (number plus text label), failed checks as chips with text, duplicate links, contact actions. Evidence opens in a side sheet after a reason prompt. Row actions: Approve, Reject, Request details, Note. |
| **GatewaySwitchPanel** (§11.3) | Provider cards (health as icon plus text, success rate, latency, last webhook); routing table per method; "Switch" opens a request dialog that names the approver step (maker-checker); "Kill switch" is a danger action with confirm, then a persistent "review within 24 h" banner; failover log; a note that refunds and disputes stay on the original gateway. |
| **ShagunPanel** (§4.8) | Replaces the earlier UPI panel. Verified payee line "Goes to: <name>, verified" with a check icon plus text; QR code (with its text alternative "Scan with any UPI app"); "Copy UPI ID" with a copied toast; optional "Open UPI app" button only when the server enables it; disclosure "Paid directly to the host. InvitationHub charges no fee."; "I've sent shagun" opens the declaration form (amount, message, name or anonymous). Copy never says "payment successful". Renders the server's cooling or unavailable state as a calm message. |
| **ShagunLedger** (§10.4) | Host table of declarations with "Received" / "Not received" actions; declared and host-confirmed totals shown separately, never summed as received; CSV export. |
| **ReportButton** (§4.8) | On every invitation and photo. Opens a sheet with admin-managed categories, optional details, Turnstile; confirmation "Thanks. Our team will review this." |
| **CeremonyAccessPicker** (§10.6) | Per-guest and bulk-by-group ceremony ticks; summary "Sangeet, Wedding" in the guest row; changes apply on the guest's next load. |
| **TransliterationField** (§10.6) | Name per enabled language with a confidence chip (icon plus text); inline edit becomes a host override; "Reset to automatic". |
| **CoHostManager**, **ReminderScheduler** (§10.2, §10.3) | Invite by email with permission checkboxes; presence line; reminder schedule within admin limits, with status per reminder. |
| **BotCheck** (§4.10, §13) | Wraps Cloudflare Turnstile; loads on form open; accessible failure text with "Try again" and "Open in browser"; never blocks reading content. |

### 6.2 Built in the prototype (v1)

What exists today in `prototype/web`, with its check. The product builds these into `packages/ui` under the rules above.

| Component (file) | What it is | Checked by |
|---|---|---|
| Header, Menu with cards, language switcher, look switcher, pause control (`src/components/`, `src/sections/`) | The marketing frame; menu cards in the honey and plum surfaces; endonyms; attention glow once | `keyboard.mjs`, `a11y-check.mjs`, `site.mjs` |
| Opening (`src/components/Opening.tsx`) | The 3D name opening with its counter | harness row B02 |
| Journey (`src/sections/Journey.tsx`, `Journey2D.tsx`, `StoryBoards.tsx`) | Four heroes in one pinned sequence; titles by word from masks; a rail; the occasions carousel; 2d and static tiers with the same words | harness rows B03, B06; `scene-check.mjs`; register F01 |
| Pill button (`.pill`, `src/components/Micro.tsx`) | Fill from the pointer, rolling label, arrow | harness row B05 |
| Section blocks (`src/sections/`) | Intro, featured, collections row, how it works, customise, personalise, gifts, FAQ, celebrate, start, footer | `e01.json`, `layout` (C04) |
| Route wipe (`src/components/RouteTransition.tsx`) | Page change in the destination's colour from the pointer | harness row B09 |
| Page shell (`src/pages/site/Shell.tsx`) | Hero, bands and the body surface of every further page | `site.mjs` |
| Start funnel (`src/pages/site/Start.tsx`) | Three steps: design, names and date, summary | `site.mjs` |
| Template card and detail (`src/pages/market/`) | Marketplace list and page, the live preview | `market.mjs` |
| Studio kit (`src/studio/studio.css`, `st-*`) | Buttons, fields, tabs, tables, tags, dialogs, switches, checkout list | `studio-check.mjs`, `buy-check.mjs` |
| QR code (`src/invite/QrCode.tsx`) | QR with a text alternative, printable sheet | `qr-check.mjs` |
| Invitation sections (`src/invite/sections/`) | The guest's invitation website: gateway, story, functions, reply, shagun, photos, after the event | `features-check.mjs`, `photos-check.mjs` |
| VerificationForm, earnings, share (`src/portal/Partner.tsx`) | The partners' portal | `portal-check.mjs` |
| RiskCaseView, GatewaySwitchPanel, publishing stepper, price version form, flag table, approvals (`src/portal/admin/Admin.tsx`) | The staff console | `admin-check.mjs` |

## 7. Iconography and imagery

- **Icons:** Lucide, at 1.5 px stroke, 20 and 24 px sizes. Decorative icons get `aria-hidden`.
- **Photography and illustration:** licensed only. The licence ID is stored in the asset registry (MR-10).
- **Alt text:** required on upload for marketing imagery. Template decorative art is marked decorative.

## 8. Governance

- Tokens live in `packages/ui/src/tokens/*.json` and are compiled to the Tailwind 4 `@theme` plus CSS variables. Changes go through Agent 03 review and visual regression. In the prototype the same tokens live in `src/config/themes.json` and `site.config.json` (admin-editable data, R-1); a colour change re-runs `scripts/palette/pair-text.mjs` for derived pair colours, then `scripts/check-contrast.mjs` and `scripts/qa/colour-blind.mjs`.
- New components need a story, an axe pass and a review by 03 and 04. Module-specific styling must not go into `packages/ui`.
