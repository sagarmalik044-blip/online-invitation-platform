# T-005 Frontend, UX, 3D and SEO Audit

> **Out of scope (ADR-017, 2026-11-09).** This audit describes the pre-existing Katha app, which the owner ruled out of scope. It is kept as a historical record of the investigation only. Nothing in it is a requirement, a design input or a task for this project.


Agents 03 + 04 + 09. Date: 2026-11-08. Read-only audit. The production build was not run, so bundle sizes are unmeasured.

## 1. Defects found (verified)

| # | Severity | Finding | Reference |
|---|---|---|---|
| F-1 | **High (data integrity)** | The studio page reads `params.id`, but the route folder is `[eventId]`. `params.id` is `undefined`, Prisma's `findFirst({ where: { id: undefined, ownerId } })` drops the `id` filter, and the page opens **the user's first event** whatever the URL. Autosave then writes into that event. An admin with no own events falls through to `findUnique({ id: undefined })`, which throws. *Verified by the orchestrator.* | `app/studio/[eventId]/page.tsx:13-22`, `lib/session.ts:36` |
| F-2 | Medium (SEO / link previews) | `robots.ts` disallows `/i/`, so crawlers cannot see the page's `noindex`. It also blocks robots-respecting preview bots (Twitterbot, LinkedInBot) from fetching per-invite OG cards. Allow `/i/` and rely on `noindex` + `X-Robots-Tag`. *Verified.* | `app/robots.ts` |
| F-3 | Medium | `framer-motion` is a dependency but is imported nowhere. | `package.json` |
| F-4 | Medium (perf) | `SessionProvider` wraps the whole app, so every guest invite open ships the next-auth client and calls `/api/auth/session`. | `components/providers.tsx` |
| F-5 | Medium (perf) | These run on every page, and are costly on low-end Android and in-app WebViews: a fixed full-viewport `mix-blend-mode: multiply` noise layer, `backdrop-blur` on the guest header and bottom bar, `blur-3xl` in the hero, and 10+ infinite petal animations. | `globals.css:47-56`, `invite-experience.tsx:241,868` |
| F-6 | Medium (a11y) | `ink-faint` (~4.4:1) and vermilion (~4.3:1) text fails WCAG AA at small sizes, and is used 391+ times, often at 7-8px. Gift inputs remove the focus outline. Mobile menus have no Escape handling and no focus trap. The dialog uses a fixed id. | `gift-panel.tsx:226,237,248`, `ui/dialog.tsx:58` |
| F-7 | Medium (product) | The studio has no draft/published separation: autosave writes straight into the live invitation, so edits to a published invite go live immediately. There is no version history and no restore. | `app/api/events/[id]/route.ts:69-112` |
| F-8 | Low | The studio preview is a separate simplified mock, not the real invitation renderer, so the two can drift. | `components/studio/studio-preview.tsx` |
| F-9 | Low | The sitemap is hard-coded (26 URLs), and its `lastModified` is set to the request time on every request. | `app/sitemap.ts` |

## 2. Inventory

- **Pages:** 25 `page.tsx` files, all server components, with 30 client components.
- **Customer website:** marketing pages, an 8-template gallery (2 with live demos), 8 occasion SSG pages, pricing/FAQ/about/legal, the host dashboard (events, guests, wishes, check-in, billing, settings), the studio, the guest invite `/i/[slug]?g=`, and the guest pass `/checkin/[token]`.
- **Not present:** no admin portal and no influencer portal. `ADMIN` is only an ownership bypass in `lib/session.ts:41`.

## 3. Homepage against the required sections

| Section | Status |
|---|---|
| Hero | Partial: a static CSS phone mock, not 3D or interactive |
| Interactive invitation showcase | Missing |
| Animated categories | Partial: hover only. The taxonomy differs (it has nikah, housewarming and corporate; it lacks party, religious/cultural and other) |
| Featured / trending / premium | Partial: featured only |
| How it works | Present |
| Customization preview | Missing |
| AI assistant intro | Present |
| Guest personalization | Partial (one card) |
| Gifts & blessings | Partial (wish wall only) |
| Event social gallery | Missing (no media model at all) |
| Testimonials | Missing |
| FAQ | Present (+ FAQPage JSON-LD) |
| Footer | Present |

## 4. Design system

- **Visual language:** a cohesive editorial "paper and ink" look (ivory, vermilion, marigold; Fraunces, Manrope, Plex Mono, Tiro Devanagari). Tasteful and above marketplace quality, but flat and static. It is not "premium 3D interactive".
- **Templates:** all 8 share one layout, so they read as colour themes.
- **Tokens:** colours are duplicated between `tailwind.config.ts` and CSS vars, and there are 97 hard-coded hex literals. Typography is ad hoc (`text-[7px]` ×157, `text-[8px]` ×194).
- **Gaps:** no dark mode, and a thin primitive set (no Tabs, Select, Popover, Sheet or Tooltip).
- **Worth keeping:** per-template palettes injected as `--k-*` CSS vars, a good seed for template theming.

## 5. Templates and studio

- **Templates are code, not data.** `lib/templates.ts` holds 8 objects (palette, motif id, copy), with hand-written SVG React art. There is one 889-line client `InviteExperience` layout.
- **Missing pieces:** no manifest, schema, versioning, price, or per-template sections/motion. `getTemplate()` silently falls back to "gulmohar".
- **No real multi-language:** `Event.language` is stored, but the invite never reads it.
- **Studio:** instant local preview, 1.4s debounced autosave, Ctrl+S, unload guard, AI scan dialog. The editor is a 1216-line monolith with no undo, no versions and no mobile/desktop preview toggle.

## 6. Animation and 3D

- **Current app:** CSS-only animation (IntersectionObserver reveal, marquee, petals). No WebGL and no rAF. Reduced motion is handled by a blanket CSS rule only.
- **Legacy R3F/GSAP/Lenis prototype: discard the code.**
  - It re-renders the Canvas on every scroll frame.
  - Its rAF loop leaks after destroy.
  - It allocates a `Vector3` every frame.
  - It has no WebGL fallback and no context-loss handling.
  - Keep as ideas only: the tradition taxonomy, the `trending` flag, and the "GLB + timeline JSON" template-package concept.

## 7. SEO / GEO

- **Present:**
  - `metadataBase` and canonicals;
  - brand and per-invite OG images;
  - Organization, SoftwareApplication and FAQPage JSON-LD;
  - 8 occasion landing pages, a good base for programmatic SEO.
- **Missing:**
  - Product/Offer, ItemList, BreadcrumbList and HowTo structured data;
  - hreflang and locale routing;
  - DB-driven sitemap;
  - an admin-editable SEO layer;
  - llms.txt or other GEO content.
- **Duplication:** FAQ JSON-LD repeats across pages.

## 8. Verdict

- **Keep and migrate:** host dashboard flows, guest system UX (RSVP, wishes, gifts, check-in), OG/SEO scaffolding, the editorial tokens as a starting brand.
- **Rebuild:** template engine (data-driven), homepage, marketplace, studio internals (draft/version model, real-renderer preview).
- **New:** admin portal, influencer portal, 3D layer with tiering and fallbacks.

Gaps by effort: XS fixes (F-1..F-4) → a11y/perf (S) → SEO structure (S-M) → homepage sections, i18n (M) → marketplace commerce, studio versions (M-L) → admin/influencer portals, template engine (L) → 3D layer (L-XL).
