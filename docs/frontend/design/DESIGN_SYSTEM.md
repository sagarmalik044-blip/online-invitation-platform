# Design System

Owner: Agent 03 (tokens, specification). Agent 04 implements in `packages/ui`.

- Status: **Proposed**, revised in T-029 (2026-11-10)
- Date: 2026-11-08
- Baseline: Bible §10; ADR-015, ADR-018, ADR-019, ADR-020; owner decisions OD-10a, L-1..L-20; NFR-A11Y (WCAG 2.2 AA).

## 1. Direction

The visual direction comes from the approved vision only: premium, modern, elegant, high-quality typography, smooth scrolling and sophisticated but restrained motion (master prompt §3.2). Agent 03 sets the final palette and typography in Phase 4. **The colour and type values in sections 2 and 3 are placeholders and carry no requirement.**

Principles:

- **Depth.** Layered planes, soft real shadows, and 3D hero objects. On the marketing site these are folded invitation cards, sealed envelopes, rings, pearls, roses, ribbons and silk. Premium template tiers carry their own objects and motifs for their tradition (diyas, florals, fabric and so on, as the template's faith and culture call for).
- **Faith-neutral brand (L-31).** The global website carries no single-religion symbol (no diya, kalash, marigold, om, cross, crescent and so on); the platform serves every community. Religion-specific motifs, the diya included, live inside templates of that tradition and are not restricted by this rule: templates are made per religion and culture (owner, 2026-11-16: the rule is for the main website only).
- **Gather, never scatter (L-31).** Nothing on the marketing site is pushed away, scattered, thrown or left in a heap. Objects gather, orbit, bloom, unfold and open; the cursor attracts, tilts or lights them and never knocks them away.
- **Light and material.** Foil, gold leaf, paper grain and silk sheen appear as *assets*: textures in 3D, and images or masked gradients in 2D.
- **Restraint.** Generous whitespace, one focal motion per viewport, and a quiet UI chrome. Ornament belongs to invitations, not to dashboards.
- **Legibility for every relative.** The minimum text size is 12 px on mobile, and body text is 16 px.

## 2. Colour tokens

> **Placeholder values.** They carry no requirement and will be replaced by the Phase 4 design work. Only the contrast rules below are binding.

All pairs listed as "text" were measured against WCAG 2.x relative luminance (script output kept in the T-014 working notes).

- Body text needs ≥ 4.5:1.
- Large text (≥ 24 px, or 18.66 px bold) and UI boundaries need ≥ 3:1.

### 2.1 Light theme (default)

| Token | Hex | Use | Contrast (on `surface` #F6F0E4) |
|---|---|---|---|
| `surface` | #F6F0E4 | Page background | n/a |
| `surface-raised` | #FBF7EF | Cards, sheets | n/a |
| `surface-sunken` | #EFE5D3 | Wells, table stripes | n/a |
| `text` | #1D1812 | Primary text | 15.5:1 |
| `text-soft` | #4C4338 | Secondary text | 8.5:1 |
| `text-muted` | **#655A4C** (replaces `ink-faint` #7A6E5F, 4.38:1, which fails) | Captions, meta | 5.9:1 (5.4:1 on sunken) |
| `accent` | #C7462D | **Decorative and large text only** (4.26:1) | 4.26:1, large text only |
| `accent-text` | **#A93A24** | Links, small accent text, primary button fill | 5.6:1 (white on it: 6.3:1) |
| `accent-strong` | #9E3320 | Hover/pressed | 6.3:1 |
| `gold` | #E7A23A | Decorative fills, 3D/foil highlights, never text | n/a |
| `gold-text` | **#8A5A12** | Gold-toned text and badges | 5.2:1 |
| `indigo` | #2A3550 | Focus ring, info emphasis | 10.7:1 |
| `sage-text` | #5C644C | Tertiary accent text | 5.5:1 |
| `border` | #D9CCB8 | Hairline dividers (decorative, not a boundary) | 1.4:1 |
| `border-strong` | **#857560** | Input and control boundaries (needs 3:1) | 3.9:1 (3.6:1 on sunken) |
| `success` | #2F6B3A | Success text and icons | 5.6:1 |
| `danger` | #A32B1F | Error text and icons | 6.3:1 |
| `info` | #2E4A7D | Info text | 7.7:1 |
| `focus` | #2A3550 | 2 px focus ring plus 2 px offset in `surface` | 10.7:1 |

### 2.2 Dark theme (new; follows `prefers-color-scheme`, user override in settings)

| Token | Hex | Contrast (on `surface` #16120E) |
|---|---|---|
| `surface` | #16120E | n/a |
| `surface-raised` | #211B15 | n/a |
| `surface-sunken` | #0F0C09 | n/a |
| `text` | #F6F0E4 | 16.4:1 |
| `text-soft` | #D8CDBB | 11.9:1 |
| `text-muted` | #AFA28E | 7.4:1 |
| `accent-text` | #F08A6F | 7.6:1 |
| `accent` | #E36A50 | 5.7:1 |
| `gold` / `gold-text` | #E7A23A | 8.5:1 (gold is legible on dark) |
| `border-strong` | #7D6F5E | 3.8:1 (3.5:1 on raised) |
| `success` / `danger` / `info` | #7FC48B / #FF8A7A / #9DB7E8 | 9.0 / 8.1 / 9.2 |
| `focus` | #E7A23A | 8.5:1 |

Primary button: light theme `accent-text` fill with white label (6.3:1); dark theme `gold` fill with `surface` label (8.5:1).

### 2.3 Template themes

Each template manifest declares its own palette as `--t-*` variables. Validation at template upload (ADR-003 publishing gate) **rejects** a palette whose text/background pairs fail AA. The guest page chrome (RSVP sheet, gift sheet, privacy footer) always uses system tokens, so those controls stay accessible whatever the template.

## 3. Typography

> **Placeholder values**, to be replaced by the Phase 4 design work. Only the script coverage and size rules are binding.

| Role | Latin | Devanagari pairing | Notes |
|---|---|---|---|
| Display | Fraunces (variable, opsz) | Tiro Devanagari Hindi or Noto Serif Devanagari | Italic vermilion accent kept for headlines |
| UI / body | Manrope (variable) | Noto Sans Devanagari or Mukta | Body 16/24 |
| Data / mono | IBM Plex Mono | n/a | Used sparingly: codes, amounts in tables. Never below 12 px. |

**Launch scripts** follow the seven launch languages (OD-10): Latin (English), Devanagari (Hindi, Marathi), Gujarati, Bengali, Tamil and Telugu. Noto families give the baseline coverage, and the template manifest declares its own fonts per language. Further scripts are added as data when the admin adds a language.

- Marathi uses Devanagari with Marathi-specific forms (for example `ळ`); the font must cover them.
- Tamil and Telugu labels run longer than English; components must wrap rather than truncate names.
- Every language name in the language switcher is shown in its own script (endonym) with the matching font.

### Scale

Fluid type with `clamp()`. Minimum sizes apply at a 320 px viewport.

| Token | Mobile → desktop | Line height |
|---|---|---|
| `caption` | 12 → 13 px | 1.4 |
| `body-sm` | 14 → 14 px | 1.5 |
| `body` | 16 → 17 px | 1.55 |
| `lead` | 18 → 21 px | 1.5 |
| `h4` | 18 → 22 px | 1.3 |
| `h3` | 22 → 28 px | 1.2 |
| `h2` | 28 → 44 px | 1.1 |
| `h1` | 36 → 72 px | 1.0 |
| `display` | 44 → 128 px | 0.92 |

Rules:

- No arbitrary `text-[Npx]` classes. Lint blocks them in `apps/*`.
- Uppercase eyebrow labels: `caption` with letter-spacing 0.08em, minimum 12 px.
- Devanagari gets about 10% more line height than Latin at the same size, and its own `font-size-adjust` to match the x-height.

### Loading

- `next/font` with `display: swap`.
- Only `display` and `body` fonts are preloaded on marketing routes. The guest runtime preloads only the template's fonts.
- Each script is subset per language (for example Devanagari for Hindi and Marathi), and per-template subsets are generated at publish time. A script's font loads only when that script is on the page.

## 4. Space, grid, breakpoints, shape

- **Spacing:** a 4 px base. Tokens `0, 1(4), 2(8), 3(12), 4(16), 5(20), 6(24), 8(32), 10(40), 12(48), 16(64), 20(80), 24(96), 32(128)`.
- **Breakpoints:** `sm 480`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`. Layouts are designed for 320 px through 2560 px (NFR-CP-03).
- **Grid:** 4 columns on mobile (16 px gutters, 16 px margins), 8 on tablet, 12 on desktop (24 px gutters). Content max widths are 1280 px for marketing, 1440 px for dashboard and admin, and 720 px for reading.
- **Radii:** `xs 2`, `sm 6` (inputs), `md 10` (cards), `lg 16` (sheets), `full` (pills, avatars). Marketing keeps sharp 2 px editorial edges. Interactive controls use 6 px so they read as tappable.
- **Elevation:**
  - `e0` flat with hairline;
  - `e1` `0 1px 2px rgba(29,24,18,.08)`;
  - `e2` `0 8px 24px -12px rgba(29,24,18,.25)`;
  - `e3` `0 24px 64px -32px rgba(29,24,18,.45)`.
  - In dark mode, elevation is expressed through lighter surfaces rather than shadows.
- **Touch targets:** at least 44 × 44 px (WCAG 2.5.8 sets a 24 px floor; 44 is the house rule), with 8 px between targets.

## 5. Motion tokens

| Token | Duration | Easing | Use |
|---|---|---|---|
| `instant` | 80 ms | linear | Pressed states |
| `quick` | 160 ms | `cubic-bezier(.2,0,0,1)` | Hover, toggles |
| `base` | 240 ms | `cubic-bezier(.2,0,0,1)` | Menus, popovers, toasts |
| `gentle` | 400 ms | `cubic-bezier(.16,1,.3,1)` | Sheets, dialogs, reveals |
| `cinematic` | 800-1600 ms | `cubic-bezier(.65,0,.35,1)` | Hero and invitation open only |
| `spring-soft` | spring(stiffness 170, damping 26) | n/a | Drag, card lift |
| `attention-glow` | 2 pulses within ≤ 3 s, then stop | `cubic-bezier(.4,0,.2,1)` | Language switcher at the start of a visit only (FR-EXP-07). Never loops; stays under the 5 s limit of WCAG 2.2.2. Reduced motion: a static highlight ring for the same time, or nothing (admin setting). |

Rules:

- Animate only `transform` and `opacity` (ADR-015). Never animate layout properties or filters.
- One cinematic motion per viewport. UI motion never delays input: content is interactive at t = 0.
- **Reduced motion** (`prefers-reduced-motion: reduce`) has an equivalent for every token:
  - durations go to ≤ 80 ms or to an instant cross-fade;
  - parallax, scroll-linked transforms and autoplaying loops are off;
  - 3D drops to the `2d` tier with static camera poses or the `static` tier (ADR-015);
  - opening an invitation becomes a fade.
- Every animated sequence is time-based on delta time, never per-frame constants. See `INTERACTION_AND_3D_SPEC.md`.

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

## 7. Iconography and imagery

- **Icons:** Lucide, at 1.5 px stroke, 20 and 24 px sizes. Decorative icons get `aria-hidden`.
- **Photography and illustration:** licensed only. The licence ID is stored in the asset registry (MR-10).
- **Alt text:** required on upload for marketing imagery. Template decorative art is marked decorative.

## 8. Governance

- Tokens live in `packages/ui/src/tokens/*.json` and are compiled to the Tailwind 4 `@theme` plus CSS variables. Changes go through Agent 03 review and visual regression.
- New components need a story, an axe pass and a review by 03 and 04. Module-specific styling must not go into `packages/ui`.
