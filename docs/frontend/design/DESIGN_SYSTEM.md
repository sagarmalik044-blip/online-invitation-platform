# Design System

Owner: Agent 03 (tokens, specification). Agent 04 implements in `packages/ui`.

- Status: **Proposed**
- Date: 2026-11-08
- Baseline: Bible §10; ADR-015; NFR-A11Y (WCAG 2.2 AA); audit T-005 §4.

## 1. Direction

The visual direction comes from the approved vision only: premium, modern, elegant, high-quality typography, smooth scrolling and sophisticated but restrained motion (master prompt §3.2). Agent 03 sets the final palette and typography in Phase 4. **The colour and type values in sections 2 and 3 are placeholders and carry no requirement.**

Principles:

- **Depth.** Layered planes, soft real shadows, and 3D hero objects such as folded invitation cards, diyas, florals and fabric. These sit on the marketing site and in premium template tiers.
- **Light and material.** Foil, gold leaf, paper grain and silk sheen appear as *assets*: textures in 3D, and images or masked gradients in 2D.
- **Restraint.** Generous whitespace, one focal motion per viewport, and a quiet UI chrome. Ornament belongs to invitations, not to dashboards.
- **Legibility for every relative.** The minimum text size is 12 px on mobile, and body text is 16 px.

## 2. Colour tokens

> **Placeholder values.** They were drafted from the palette of the out-of-scope Katha app and will be replaced by the Phase 4 design work (ADR-017).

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

> **Placeholder values**, to be replaced by the Phase 4 design work (ADR-017).

| Role | Latin | Devanagari pairing | Notes |
|---|---|---|---|
| Display | Fraunces (variable, opsz) | Tiro Devanagari Hindi or Noto Serif Devanagari | Italic vermilion accent kept for headlines |
| UI / body | Manrope (variable) | Noto Sans Devanagari or Mukta | Body 16/24 |
| Data / mono | IBM Plex Mono | n/a | Used sparingly: codes, amounts in tables. Never below 12 px. |

Additional Indic scripts are added per template language (Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Gurmukhi, Odia). Noto families are used for coverage, and the template manifest declares its fonts.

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
- Devanagari fonts are subset to the Hindi glyph set, and per-template subsets are generated at publish time.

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

Rules:

- Animate only `transform`, `opacity` and (sparingly) `filter: blur()` on small elements. Never animate layout properties.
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
| PriceTag | Shows the server price. Strike-through only when the server sends `referencePrice` (the 30-day lowest prior price, Consumer Protection Amendment 2026). The GST-inclusive note is always visible. The screen-reader text reads "Price ₹X, was ₹Y". |
| CouponField | Server-validated; inline result; no client-side discount math |
| TemplateCard | Poster image, then a lazy animated preview on hover/visible (reduced motion: poster only). Badges (Featured / Trending / Premium) come only from server flags. "Trending" carries a tooltip with its basis ("Most purchased in the last 7 days"). |
| DeviceToggle | Mobile / Tablet / Desktop / "In-app" simulation for previews |
| GuestRow | Name (script-safe), phone (masked by default), group, ceremonies, link state, RSVP state, actions menu |
| ImportReviewGrid | Editable cells; per-cell confidence indicator (icon plus text, never colour alone); issue filter (invalid phone, duplicate, missing name); merge-duplicates action; bulk accept |
| RSVPForm | Fieldset/legend; ceremony checkboxes (only if S-05 is approved); note; deadline messaging; offline queue state |
| BlessingComposer | Message with a limit; display-name choice (public, anonymous); preview of how it appears |
| UpiPayPanel (G1) | Amount presets plus a custom amount; UPI intent button; QR; copy VPA; "paid directly to the host" disclosure |
| UploadDropzone | Keyboard-accessible "choose files"; type and size hints; per-file progress; resumable; error per file |
| MediaTile / Lightbox | Protected viewing (no download menu affordance; `draggable=false`; signed URLs refreshed); like button with count; report action |
| EmptyState, Skeleton, ErrorPanel | Standard patterns (FRONTEND_ARCHITECTURE §7). ErrorPanel shows the `requestId`. |
| ConsentBanner | Categories necessary, analytics and marketing. "Reject non-essential" is equal in prominence to "Accept" (no dark patterns). Preferences can be reopened from the footer. |
| KpiTile / Chart | Accessible data table fallback; colour-blind-safe palette (see the dataviz guidance in the analytics docs) |

## 7. Iconography and imagery

- **Icons:** Lucide (already used), at 1.5 px stroke, 20 and 24 px sizes. Decorative icons get `aria-hidden`.
- **Photography and illustration:** licensed only. The licence ID is stored in the asset registry (MR-10).
- **Alt text:** required on upload for marketing imagery. Template decorative art is marked decorative.

## 8. Governance

- Tokens live in `packages/ui/src/tokens/*.json` and are compiled to the Tailwind 4 `@theme` plus CSS variables. Changes go through Agent 03 review and visual regression.
- New components need a story, an axe pass and a review by 03 and 04. Module-specific styling must not go into `packages/ui`.
