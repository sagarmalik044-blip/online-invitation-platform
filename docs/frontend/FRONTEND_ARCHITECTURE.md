# Frontend Architecture

Owners: Agent 04 (Frontend), with Agent 03 for design. Status: **Proposed**, for review in T-020. Date: 2026-11-08.

Baseline: Bible v0.9 sections 10 and 17; ADR-001, ADR-002, ADR-003, ADR-012, ADR-014, ADR-015; NFR-PF, NFR-FT, NFR-CP; audit T-005.

## 1. Deployables and shared packages

| Unit | Stack | Hostnames | Notes |
|---|---|---|---|
| `apps/web` | Next.js 16 App Router, React 19, Tailwind 4 | `www.<domain>` (marketing, marketplace, dashboard, studio) and `invite.<domain>` (guest runtime, see 4.1) | Customer website |
| `apps/admin` | Next.js 16 | `admin.<domain>` (staff realm), `partners.<domain>` (influencer realm) | One build. Middleware routes by hostname to route groups `(staff)` and `(partner)`. |
| `packages/ui` | React + Tailwind preset | n/a | Tokens and accessible primitives (see `design/DESIGN_SYSTEM.md`) |
| `packages/template-runtime` | React (RSC-compatible) + JSON schema validator | n/a | The **single renderer** used by the studio, guest runtime, marketplace preview, admin preview and OG images |
| `packages/contracts` | zod 4 + generated OpenAPI client | n/a | The only way frontends reach data |
| `packages/analytics-client` | TypeScript | n/a | Consent-aware `track()`; catalogue-typed events |

Hard rules:

- Frontends **never import** `packages/core` or `packages/db` (ADR-001). This is enforced by dependency-cruiser.
- The client never computes a price, discount, commission, fee or tax. It only displays server quotes.

## 2. Route maps

Rendering codes:

- **S**: static at build
- **ISR(n)**: revalidate every n seconds, plus on-demand revalidation tag
- **D**: dynamic per request
- **E**: edge-cached shell keyed by version
- **C**: client-only island

### 2.1 apps/web, public (no session required)

| Route | Purpose | Rendering | Cache | FR |
|---|---|---|---|---|
| `/` | Homepage (section 4 of the PRD) | ISR(3600) + client 3D island | CDN 1 h; tag `home` | FR-EXP-01..03 |
| `/templates` | Marketplace list, search, filters (URL-driven) | ISR(300) for the base list; client fetch for filter/search results | Results `s-maxage=60` | FR-MKT-01..03 |
| `/templates/[slug]` | Template detail, live preview, price | ISR(300) for content; **price fetched fresh** (D island, `no-store`) | Content tag `template:{id}` | FR-MKT-04,05,09 |
| `/categories/[slug]`, `/occasions/[slug]` | Category and occasion landing pages | ISR(3600) | tag `seo:{page}` | FR-SEO-07 |
| `/pricing`, `/faq`, `/about`, `/legal/[slug]` | Content | ISR(3600) | tag | FR-EXP-06 |
| `/login`, `/signup`, `/verify`, `/reset` | Customer realm auth | D | `no-store` | FR-AUTH |
| `/checkout/[orderId]` | Checkout (Razorpay Checkout.js) | D | `no-store` | FR-PAY |

### 2.2 apps/web, host (customer session)

| Route | Purpose | Rendering |
|---|---|---|
| `/dashboard` | Overview: events, drafts, purchases, KPIs | D (RSC) + client islands |
| `/dashboard/templates` | My templates (entitlements) | D |
| `/dashboard/events/new` | Wizard: template → basics → guests → preview → publish | D + client |
| `/dashboard/events/[id]` | Event overview and readiness | D |
| `/dashboard/events/[id]/guests` | Guest CRM (virtualised table), import, groups, ceremonies | D + client |
| `/dashboard/events/[id]/import/[batchId]` | AI/CSV import review grid | D + client |
| `/dashboard/events/[id]/links` | Links and sharing (assisted WhatsApp queue, QR, revoke/regenerate) | D + client |
| `/dashboard/events/[id]/rsvps`, `/wishes`, `/gifts`, `/gallery`, `/analytics`, `/checkin`, `/settings`, `/billing` | Event modules | D |
| `/studio/[eventId]` | Studio editor | D shell + client editor |
| `/dashboard/settings`, `/dashboard/privacy` | Account, consents, export/delete | D |

### 2.3 apps/web, guest runtime (token capability, no account)

| Route | Purpose | Rendering |
|---|---|---|
| `/i/[token]` | Personal invitation | **E** shell keyed by `invitation_version` + client fetch of guest JSON |
| `/i/[token]/rsvp` | RSVP (in-page sheet; the route exists for deep links) | Same shell |
| `/i/[token]/gallery` | Event gallery (signed media) | E shell + client |
| `/i/[token]/gift` | Blessing and UPI gift (G1) | E shell + client |
| `/e/[publicCode]` | Public event link (generic greeting) | E |
| `/i/[legacySlug]?g=…` | Legacy Katha links | 301 to `/i/[token]` (ADR-002 §10) |
| `/pass/[passToken]` | Check-in pass. A separate credential from the invite token (fixes S-8). | D |

### 2.4 apps/admin, staff realm (`admin.`; MFA required)

Every route needs the listed permission. A missing permission renders 403, never a hidden button only.

| Route | Purpose | Permission |
|---|---|---|
| `/` | KPI dashboard with filters | `analytics.read` |
| `/templates`, `/templates/[id]`, `/templates/[id]/versions/[v]` | Template management and publish workflow | `templates.*` |
| `/pricing`, `/promotions`, `/coupons` | Prices (versioned), promotions, coupons | `pricing.*` (marketing/finance) |
| `/users`, `/users/[id]` | Users, history, suspension, deletion workflow | `users.*` (support) |
| `/events/[id]` | Read-only event inspector (reason prompt, audited) | `events.inspect` |
| `/orders`, `/refunds`, `/reconciliation` | Finance | `finance.*` |
| `/influencers`, `/influencers/[id]`, `/commissions`, `/payouts` | Partner programme | `partners.*`, `payouts.approve` |
| `/features` | Feature flags and versions | `features.*` |
| `/seo`, `/seo/pages`, `/seo/redirects`, `/seo/health` | SEO/GEO control centre | `seo.*` |
| `/moderation` | UGC reports queue with SLA timers | `moderation.*` |
| `/audit` | Audit log viewer | `audit.read` |
| `/settings/roles` | Role grants (step-up re-auth) | `super_admin` |

### 2.5 apps/admin, partner realm (`partners.`)

`/` (dashboard), `/links`, `/codes`, `/assets`, `/analytics`, `/earnings`, `/payouts`, `/payouts/new`, `/profile`, `/kyc`, `/agreements`.

All partner routes render D, with server-side checks that the session is an approved influencer.

## 3. Data fetching, caching and state

- **Server components** call the API through `packages/contracts` client (`api.v1.*`), forwarding the session cookie or a service token.
  - Errors map to the error-boundary taxonomy (section 7).
  - Request IDs are propagated in the `X-Request-Id` header.
- **Client data:** TanStack Query against the same typed client. Query keys come from the contract (`['events', id]`). Mutations send an `Idempotency-Key` (UUIDv7) where the contract requires one.
- **Cache classes:**

| Class | Examples | Policy |
|---|---|---|
| Public content | Home, categories, template content | ISR + on-demand `revalidateTag` from admin publish events |
| Public dynamic | Prices, availability, coupon quotes | `no-store`; never cached at the CDN |
| Private | Dashboard, studio, admin | `no-store`, `Cache-Control: private` |
| Guest shell | `/i/*` HTML | CDN-cached by `invitation_version` (Vary only on locale). **Never contains guest data.** |
| Guest data | `GET /v1/guest-view/{token}` | `private, no-store`; rate-limited |

- **State:**
  - server state goes in TanStack Query;
  - URL state (filters, tabs, pagination cursor) goes in the search params;
  - editor state lives in a local store (Zustand) with a command history;
  - no global client store for business data.
- **Realtime:** SSE from the API for host RSVP/open counters and admin KPI tiles. Polling is the fallback, and nothing depends on a socket.

## 4. Guest runtime

### 4.1 Origin isolation

Serve `/i/*` from a dedicated guest origin (`invite.<domain>`, OD-11).

- That origin has no customer session cookies, so XSS on a guest page cannot reach host sessions (fixes S-3).
- It also keeps the guest bundle free of auth code (F-4).

### 4.2 Load sequence

1. **Shell from the CDN** (≤ 150 KB JS gz):
   - template theme CSS variables;
   - section skeletons;
   - generic greeting.
2. **Guest data fetch.** `fetch('/v1/guest-view/{token}')` returns:
   - `{ firstName, salutation, group, ceremonies[], rsvp, locale, gifting: {enabled, upi?}, galleryAccess }`
   - **Timeout 2.5 s.** On failure keep the generic greeting and show a quiet retry. Never show a blank page.
3. **Hydrate personalisation.** Render with `template-runtime`. Escape all values (React default), so a guest named `<script>` renders as text.
4. **Defer the heavy parts.** Audio, video and 3D load only after a user tap (the "open invitation" gate). That makes autoplay rules irrelevant.
5. **Track the open asynchronously.** Send `invitation_opened` with `sendBeacon` after first render. The server de-duplicates per guest and filters bots (S-18).

### 4.3 In-app browser handling

Detection uses UA tokens for WhatsApp, Instagram, FBAN/FBAV and Telegram, plus feature detection.

| Concern | Strategy |
|---|---|
| Heavy effects | `2d` tier forced. No `backdrop-filter`, fixed blend overlays or infinite animations (F-5). |
| Downloads | Not offered in WebViews (unreliable). Show "Open in browser" hint with copy-link. |
| UPI intent (G1 gifts) | Primary: `upi://pay?pa=<vpa>&pn=<name>&am=<amt>&tn=<note>&cu=INR` link. Fallback 1: QR code (scan from another phone). Fallback 2: copy VPA. All three always visible after a 2 s failed-intent timeout. Tested per NFR-CP-02. |
| Calendar | `.ics` download falls back to a Google Calendar URL in WebViews. |
| Maps | Maps URL (no key) as the primary action; the embed iframe only in full browsers. |
| Cookies | No dependence on third-party cookies. Guest identity = token in the path. |
| Back button | RSVP and gift are sheets with history entries, so "back" closes the sheet and doesn't leave the invite. |

### 4.4 Link states

The resolver returns a typed state. Every non-active state renders a designed page, never a raw 404 (ADR-002 §5):

`active | revoked | superseded | expired | event_ended (→ memories/gallery if enabled) | unknown (uniform page)`.

## 5. Studio editor architecture

| Concern | Design |
|---|---|
| Data model | `invitation_draft` (one per invitation, mutable, `revision` integer) → `invitation_revision` (append-only snapshot per save) → `invitation_version` (immutable, created on publish). Guest links pin a version. |
| Form | Generated from the pinned template version's `schema.json` (ADR-003): typed slots with max length, fallback text, required flags. |
| Preview | `template-runtime` renders the draft in the same React tree (no iframe for 2D). Updates are debounced to ≤ 300 ms (FR-CUST-02). A 3D-tier preview runs in a sandboxed iframe with the tier forced. Toggle: Mobile 390 / Tablet 768 / Desktop 1440, with a "WebView simulation" (2D tier). |
| Autosave | 1.2 s debounce plus Ctrl/Cmd+S. `PATCH /v1/invitations/{id}/draft` with `If-Match: <revision>`. On 409, show a merge dialog (mine / theirs / view diff); never silently overwrite (FR-CUST-09). Unload guard plus local-storage draft buffer for crash recovery. |
| Undo/redo | Command pattern in the editor store (field set, section reorder, visibility toggle, asset swap). 100-step history per session. Server revisions provide cross-session restore. |
| Version history | A panel lists revisions (autosave points collapsed per 10 minutes) and published versions. "Restore" creates a new draft revision from the snapshot; it never mutates history. |
| Publish | Validation (required slots, asset licences, budgets) → diff view vs the last published version → warning "N guests already have links; they will see this version after republish" (FR-CUST-05) → publish creates `invitation_version`. |
| Assets | Upload via presigned URL (ADR-010); images are private until publish. |
| AI assist | "Fill from document" (FR-CUST-08) and the conversational assistant (P2, FR-AI-06) produce **suggestions** applied to the form through the same commands, so undo works. See `docs/ai/AI_ARCHITECTURE.md`. |
| Code shape | Split the Katha 1216-line monolith into: `EditorShell`, `SlotForm` (schema-driven), `SectionList`, `ThemePanel`, `PreviewPane`, `HistoryPanel`, `PublishDialog`, `AiAssistPanel`. |

## 6. Internationalisation

- **Locale routing.** `/{locale}/...` for marketing and marketplace pages (`en` default, unprefixed; `hi` prefixed). Dashboard locale comes from a user preference.
- **Strings.** All UI strings go through ICU message catalogues (`next-intl` or equivalent). Lint fails on hard-coded user-facing strings in `apps/*`.
- **Invitation language** is a property of the invitation (template supports `languages[]`), independent of UI locale. The guest can switch between the languages the host enabled.
- **Formatting.** Dates, numbers and currency use the `Intl` APIs with the `en-IN` / `hi-IN` locales. Lakh/crore grouping comes from `Intl.NumberFormat('en-IN')`.
- **Fonts.** Latin and Devanagari stacks with subsets (see Design System section 3). Names in another script render with a fallback stack; transliteration is P2 (MR-07).
- **hreflang:** see `docs/analytics/SEO_GEO.md`.

## 7. Error, loading and empty states

| State | Pattern |
|---|---|
| Loading | Skeletons that match the final layout (CLS ≤ 0.1). No spinners longer than 300 ms without a skeleton. |
| Empty | Each list has an empty state with a primary action (e.g. "Import guests"). |
| Validation | Inline field errors from the server's `details`, mapped by field path. The summary at the top receives focus. |
| Recoverable error | Toast plus retry. Mutation state is preserved. |
| Route error | `error.tsx` boundary per segment, showing `requestId` ("Reference: …") for support. |
| Not found / forbidden | Designed 404 and 403 pages. Guest links use the link-state pages (4.4). |
| Offline / slow | Guest runtime keeps the shell. RSVP submit queues locally and retries with the same idempotency key. |
| Dependency down | Feature-level banners driven by kill switches (ADR-012), e.g. "Payments are temporarily unavailable". |

## 8. Bundle and performance budgets

Numbers are from NFR-PF; they are enforced by Lighthouse CI and `@next/bundle-analyzer` budgets in CI.

| Route class | JS (gz) first load | Other |
|---|---|---|
| Guest invite (2D tier) | ≤ 150 KB | ≤ 600 KB total before interaction; 3D/audio/video after tap |
| Homepage (no 3D) | ≤ 200 KB | 3D chunk lazy on viewport; ≤ 1.5 MB (mid) / ≤ 4 MB (high) assets |
| Marketplace / detail | ≤ 200 KB | Preview renderer chunk lazy |
| Dashboard / studio | ≤ 300 KB | Editor chunks split per panel |
| Admin | ≤ 350 KB | Charts lazy-loaded per tile |

Practices:

- RSC by default and `"use client"` only for islands.
- `next/image` with AVIF/WebP and `sizes`.
- Fonts with `display: swap` and subsets.
- No global providers on guest routes.
- Virtualise lists above 100 rows.
- Use `React.memo` and selectors to avoid re-render storms in the studio.

## 9. Migration from Katha components

| Katha artefact | Verdict | Notes |
|---|---|---|
| `components/dashboard/*` (shell, tabs, stat-card, panel, events-browser, checkin-desk, wishes-moderation) | **Keep → refactor** into `apps/web` dashboard. Replace data calls with the typed client. | Good UX; fix the a11y issues (F-6) |
| `components/dashboard/guests-workspace.tsx` (1077 lines) | **Refactor** into GuestTable (virtualised), GuestEditor, ImportLauncher, ExportButton | Fix CSV formula injection (C-8) in shared util |
| `components/studio/*` (editor 1216 lines, preview mock) | **Rewrite** around draft/revision model and `template-runtime` | Preview mock removed (F-8) |
| `components/invite/invite-experience.tsx` (889 lines) | **Decompose** into registered sections in `template-runtime` (hero, story, schedule, venue, dress code, RSVP, wishes, gift, gallery, countdown, footer) | Becomes the pilot section library |
| `components/invite/rsvp-form.tsx`, `wishes-wall.tsx`, `gift-panel.tsx` | **Keep → refactor**: RSVP becomes token-only (S-6); gift panel switches to UPI G1 | Remove the hardcoded "5% fee" (C-6) |
| `components/art/template-art.tsx` (8 SVG motifs) | **Convert** to template assets (SVG files) referenced by manifests | Pilot set for ADR-003 |
| `components/marketing/*` | **Rewrite** for the new homepage; reuse copy and occasion glyphs where they fit | |
| `components/ui/*` | **Replace** with `packages/ui` primitives; keep the visual language | |
| `components/providers.tsx` (global SessionProvider) | **Remove** from guest routes; scope to dashboard layouts | F-4 |
| `app/robots.ts`, `app/sitemap.ts` | **Rewrite** (DB-driven; allow `/i/` with noindex) | F-2, F-9 |
| `framer-motion` dependency | **Remove**; use Motion only where needed | F-3 |
| `legacy/src/3d/*` | **Discard** | T-005 §6 |
