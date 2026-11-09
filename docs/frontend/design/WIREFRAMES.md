# Wireframes (low fidelity)

Owner: Agent 03. Status: **Proposed**. Date: 2026-11-08.

These are text wireframes that fix structure, content order and states. Visual design follows in Phase 4 (hi-fi on the canvas tool). Mobile is drawn first where the primary audience is mobile.

Notation:

- `[ ]` button
- `( )` radio or toggle
- `{ }` input
- `▒` image or media
- `◆3D` 3D island, with its fallback in brackets

---

## 1. Homepage (`/`): required sections in order

```
┌──────────────────────────────────────────────────────────────────────┐
│ LOGO   Templates  Occasions  How it works  Pricing   [Sign in] [Start]│  sticky, solid bg (no blur)
├──────────────────────────────────────────────────────────────────────┤
│ 1 HERO                                                               │
│  "Every celebration has a story."  (display)                         │
│  Sub: invitations each guest opens by name.                          │
│  [Browse templates]  [See a live invitation]                         │
│  ◆3D folded invitation card opens on scroll, florals drift           │
│     [2d: layered PNG planes with transform parallax]                 │
│     [static: hero poster image]                                      │
├──────────────────────────────────────────────────────────────────────┤
│ 2 INTERACTIVE INVITATION SHOWCASE                                    │
│  ┌────────── phone frame ──────────┐  Tabs: (Wedding)(Birthday)(Baby)│
│  │ live template-runtime render    │  {Type a guest name: "Priya"}   │
│  │ "Priya, you're invited…"        │  → preview personalises live    │
│  └─────────────────────────────────┘  ◆3D tilt on pointer [2d: none] │
├──────────────────────────────────────────────────────────────────────┤
│ 3 CATEGORIES (animated grid, 8)                                      │
│  Wedding | Engagement | Birthday | Anniversary | Baby | Party |      │
│  Religious & cultural | Other  → each tile: poster, hover/visible    │
│  loop preview (reduced motion: poster only)                          │
├──────────────────────────────────────────────────────────────────────┤
│ 4 COLLECTIONS  [Featured] [Trending*] [Premium]   carousel of cards  │
│  *Trending tooltip: "Most purchased, last 7 days" (real data only)   │
├──────────────────────────────────────────────────────────────────────┤
│ 5 HOW IT WORKS  ① Choose ② Personalise ③ Add guests ④ Share ⑤ Track  │
│  scroll-stepped, one step highlighted at a time                      │
├──────────────────────────────────────────────────────────────────────┤
│ 6 CUSTOMISATION PREVIEW                                              │
│  Split: mini editor (3 fields, colour swatches) | live preview       │
├──────────────────────────────────────────────────────────────────────┤
│ 7 AI ASSISTANT INTRO                                                 │
│  Chat bubble demo: "Upload your card photo → details filled"         │
│  Notice: "Your file is processed by our AI provider" (link)          │
├──────────────────────────────────────────────────────────────────────┤
│ 8 GUEST PERSONALISATION                                              │
│  Three phones side by side: same invite, three names, three          │
│  ceremony sets (mehendi / sangeet / wedding)                         │
├──────────────────────────────────────────────────────────────────────┤
│ 9 GIFTS & BLESSINGS                                                  │
│  Blessing wall sample + "Shagun goes straight to the host via UPI"   │
├──────────────────────────────────────────────────────────────────────┤
│ 10 EVENT SOCIAL GALLERY SHOWCASE                                     │
│  Masonry of sample photos, like counts; "Protected viewing:          │
│  downloads off, previews watermarked"                                │
├──────────────────────────────────────────────────────────────────────┤
│ 11 TESTIMONIALS (real, consented only; hidden if none)               │
├──────────────────────────────────────────────────────────────────────┤
│ 12 FAQ (accordion; FAQPage JSON-LD)                                  │
├──────────────────────────────────────────────────────────────────────┤
│ 13 FINAL CTA  [Start your invitation]                                │
├──────────────────────────────────────────────────────────────────────┤
│ FOOTER  Company · Legal (Terms, Privacy, Refunds, Grievance officer) │
│         Cookie preferences · Language (EN/हिं) · Partners login       │
└──────────────────────────────────────────────────────────────────────┘
```

Section 4 renders only when the server returns non-empty lists. Section 11 renders only when consented testimonials exist (FR-EXP-04).

## 2. Marketplace list (`/templates`)

```
Mobile                                   Desktop
┌──────────────────────────┐             ┌──────────┬──────────────────────────────────┐
│ {Search templates…    🔍}│             │ FILTERS  │ {Search…}            Sort: (Popular)│
│ [Filters (3)]  Sort ▾    │             │ Event ▾  │ 128 results · chips: Wedding × Hindi ×│
│ chips: Wedding× Hindi×   │             │ Language▾│ ┌────┐┌────┐┌────┐┌────┐            │
│ ┌──────┐ ┌──────┐        │             │ Price ▭▭ │ │card││card││card││card│            │
│ │ card │ │ card │        │             │ Style ▾  │ └────┘└────┘└────┘└────┘            │
│ └──────┘ └──────┘        │             │ Format:  │ … infinite scroll w/ "Load more"   │
│ …                        │             │ (2D)(3D) │   button fallback                   │
└──────────────────────────┘             │ (Animated)│                                    │
 Filters = bottom sheet                  └──────────┴──────────────────────────────────┘
Card: ▒poster (animated on visible) · name · category · languages · ₹price [₹ref] · badge
Empty: "No templates match" + [Clear filters] + category suggestions; typo-tolerant search
```

Filter state lives in the URL (shareable, FR-MKT-03).

## 3. Template detail (`/templates/[slug]`)

```
┌───────────────────────────────────────────┬──────────────────────────┐
│ PREVIEW  [Mobile][Tablet][Desktop][In-app]│ Royal Marigold           │
│ ┌───────────────────────────────────────┐ │ Wedding · Hindi, English │
│ │ template-runtime with sample data     │ │ 2D + 3D tier · animated  │
│ │ {Try a guest name}  ( ) reduce motion │ │                          │
│ │ watermark: "PREVIEW"                  │ │ ₹1,499   ~~₹1,999~~*     │
│ └───────────────────────────────────────┘ │ incl. GST                │
│ Variations: ●○○○  Languages: EN | हिं      │ *Lowest price in last 30 │
│                                           │  days: ₹1,999 (tooltip)  │
│ What's included · Sections · Licence      │ {Coupon code} [Apply]    │
│ scope (OD-01) · FAQ                       │ → server result line     │
│                                           │ [Buy & customise]        │
│ Similar templates (P2)                    │ Refund policy (link)     │
└───────────────────────────────────────────┴──────────────────────────┘
```

Pricing rules for this page:

- Strike-through appears only if the server sends `referencePrice`.
- There is no countdown timer and no "only N left".
- A promo end date is shown only if it is real and server-provided.

## 4. Checkout (`/checkout/[orderId]`)

```
Order summary (server snapshot)          Pay
 Royal Marigold template   ₹1,999        Billing name {…}  State ▾ (GST place of supply)
 Discount (DIWALI10)       −₹200         GSTIN (optional, business) {…}
 Total incl. GST           ₹1,799        [Pay ₹1,799]  → Razorpay Checkout
 GST included ₹274.42                    UPI · Cards · Netbanking · Wallets
 Influencer code applied: PRIYA (BR-22)  Terms + refund policy acknowledgement (not pre-ticked)
States: pending (polling order status from server) → success (entitlement link) | failed [Retry]
Never show "success" until the server confirms PAID.
```

## 5. Studio (`/studio/[eventId]`)

```
┌ top bar: ← Event · "Draft · saved 2s ago" · [History] [Preview ▾ Mobile] [Publish] ┐
├────────────┬──────────────────────────────────────────┬───────────────────────────┤
│ SECTIONS   │            LIVE PREVIEW                  │ FIELDS (schema-driven)    │
│ ☰ Hero   👁│   (device frame per toggle)              │ Title {………} 42/60        │
│ ☰ Couple 👁│                                          │ Hosts {…} [+]             │
│ ☰ Story  👁│                                          │ Ceremonies:               │
│ ☰ Schedule │                                          │  Mehendi  date/time/venue │
│ ☰ Venue    │                                          │  [+ ceremony]             │
│ ☰ RSVP     │                                          │ Theme: swatches · fonts   │
│ ☰ Gifts    │                                          │ [✨ Fill from document]    │
│ [+ section]│                                          │ [💬 Ask assistant] (P2)    │
├────────────┴──────────────────────────────────────────┴───────────────────────────┤
│ Undo ⌘Z  Redo ⇧⌘Z                                     Conflict banner (409) if any │
└────────────────────────────────────────────────────────────────────────────────────┘
Mobile: preview full-screen with bottom tabs [Fields][Sections][Theme][Preview].
History panel: revisions list → [Preview] [Restore as new draft]; published versions marked.
Publish dialog: validation results → diff → "48 guests hold links; they see this after publish".
```

## 6. Guest import review grid (`/dashboard/events/[id]/import/[batchId]`)

```
Import from "guests_final.xlsx" · 212 rows · ✓ 180 ready · ⚠ 24 need review · ✕ 8 invalid
Filters: (All)(Needs review)(Duplicates)(Invalid phone)(Missing name)
┌───┬──────────────┬───────────────┬─────────┬────────┬──────────┬─────────────────────┐
│ ☐ │ Name         │ Phone (E.164) │ Group   │ +1s    │ Ceremony │ Issues              │
├───┼──────────────┼───────────────┼─────────┼────────┼──────────┼─────────────────────┤
│ ☐ │ Rohan Mehta  │ +91 98xxxxxx10│ Friends │ 1      │ All      │ —                   │
│ ☐ │ ⚠ Priya S.   │ +91 98xxxxxx22│ Family  │ ?      │ Wedding  │ low confidence: +1s │
│ ☐ │ Anil Kumar   │ ✕ 98765       │         │ 0      │          │ invalid phone       │
│ ☐ │ ⧉ Rohan Mehta│ +91 98xxxxxx10│ Friends │ 1      │          │ duplicate of row 1  │
└───┴──────────────┴───────────────┴─────────┴────────┴──────────┴─────────────────────┘
Cell edit inline · source tooltip ("page 2, line 14") · [Merge duplicates] [Accept selected]
Attestation ☐ "I know these people and am inviting them to my event" (required)
[Discard import]                                         [Add 180 guests] (commit = 1 txn)
```

Confidence is shown as an icon plus text, never colour alone. The source file is deleted after commit or discard (ADR-009).

## 7. Links and sharing (`/dashboard/events/[id]/links`)

```
Published version v3 · 212 guests · Sent 120 · Opened 86 · RSVP 54
Tabs: (Send queue)(All links)(Revoked)
SEND QUEUE (assisted WhatsApp)
 Message template ▾ "Namaste {first_name}, …{link}"  [Edit message]   Language ▾
 ┌────────────────────────────────────────────────────────────────┐
 │ 1/92  Rohan Mehta · +91 98xxxxxx10                             │
 │ Preview: "Namaste Rohan, you're invited… invite.x/i/Ab3…"      │
 │ [Open WhatsApp ↗]  [Copy]  [Skip]   ☐ mark sent automatically  │
 └────────────────────────────────────────────────────────────────┘
 Daily cap notice · Opt-out list respected (3 suppressed)
ALL LINKS: table · state chip · last opened · [QR] [Copy] [Revoke] [Regenerate]
 Revoke → confirm dialog "Old link will show 'no longer valid'".
Other channels: [Share sheet] [SMS link] [Email via platform] [Download QR sheet (PDF)]
```

## 8. Guest invitation (mobile in-app WebView, `/i/[token]`)

```
┌───────────────────────────────┐
│ ▒ cover (2D tier)             │ ← generic greeting first, then
│ "Priya ji, aapko sādar        │   name swaps in when guest JSON loads
│  nimantran…"                  │
│ Aarav & Meher                 │
│ [Open invitation ▸] (tap gate │ ← unlocks audio/video/3D
│  for media)                   │
├───────────────────────────────┤
│ Your ceremonies               │ ← only the guest's ceremonies
│  Sangeet · 12 Dec · 7pm  📍   │
│  Wedding · 13 Dec · 6pm  📍   │
│ [Add to calendar] [Directions]│
├───────────────────────────────┤
│ Story · Dress code · Venue    │
├───────────────────────────────┤
│ Blessings wall (approved)     │
├───────────────────────────────┤
│ Gallery (if enabled) ▒▒▒      │
├───────────────────────────────┤
│ Privacy · Remove me · Report  │ ← DPDP notice link + "remove me"
└───────────────────────────────┘
 Sticky bottom bar (solid, no blur): [RSVP] [Bless] [Shagun]
 RSVP sheet: (Attending)(Maybe)(Can't come) · ceremonies ☑ (only if S-05 is approved) · note
 Shagun sheet (G1): ₹501 ₹1,100 ₹2,100 {other} · message · name/anonymous
   [Pay with UPI app] → fallback after 2s: QR + [Copy UPI ID] · "Paid directly to host"
 Link-state pages: revoked / replaced / ended (→ memories) — designed, friendly.
```

## 9. Gallery (`/i/[token]/gallery` and the host view)

```
Guest: masonry grid (watermarked previews) · ♥ like (name shown on long-press "Liked by …")
 [Upload photos/videos] → picker → per-file progress → "Waiting for host approval" chip
 Lightbox: swipe, like, report. No download/save affordance; context menu suppressed on img.
Host (dashboard): tabs (Pending 12)(Approved)(Removed) · bulk approve/remove ·
 settings: visibility (guests only / link holders) · uploads (on/off/approval) ·
 [Buy downloads] → pack quote (server) → checkout
```

## 10. Admin dashboard (`admin.`)

```
Filters: Date ▾  Campaign ▾  Category ▾  Template ▾  Country ▾  [Compare period]
KPI tiles: Users · New regs · Active users · Active events · Purchases · Revenue (gross/net)
 · Refunds · Payment failures · Influencer sales · Gift (declared) · Media sales · Conversion
Charts: Revenue trend · Purchase funnel · Send→Open→RSVP funnel · Traffic sources · Device
Each tile → drill-down table → CSV export (formula-safe). Data "as of" timestamp per tile.
```

## 11. Admin template workflow

```
Templates ▸ Royal Marigold ▸ v1.3.0 (Draft)
Stepper: ① Upload package ② Validate ③ QA matrix ④ Review ⑤ Canary ⑥ Published
② Validation: schema ✓ · assets ✓ · licences ⚠ 1 font missing licence · budgets ✓ · contrast ✓
③ QA matrix: device × language × name-length × tier grid with screenshots, pass/fail
④ Review: approver ≠ uploader · comments · [Approve] [Request changes]
⑤ Canary: visible to 5% / internal only · [Promote] [Roll back]
Version list: v1.2.0 (live, 1,204 events pinned) · v1.1.0 (archived)
Metadata: categories, languages, styles, featured/trending flags (trending = data-backed toggle)
```

## 12. Pricing and coupon editor

```
Template price ▸ Royal Marigold
 Current: v4 ₹1,999 base · sale ₹1,499 (valid 1–15 Nov) · ref (30-day low) ₹1,999
 [New price version] → base {…} sale {…} valid from {…} to {…} · reason {required}
 History table (immutable versions) · audit link
Coupon ▸ New
 Code {DIWALI10} · Type (%)(Fixed) · Value {10} · Max discount {₹300} · Min order {₹999}
 Valid {from}{to} · Global limit {1000} · Per user {1} · Scope: templates/categories ▾
 First purchase only ☐ · Stackable with influencer code ☐ (BR rules) · Influencer ▾ (optional)
 [Save as draft] [Activate] (marketing role; finance approval if value > threshold)
```

## 13. Influencer dashboard (`partners.`)

```
Hello, Priya · Status: Approved · KYC ✓ · Payouts enabled
Tiles: Clicks · Unique visitors · Signups · Purchases · Conversion · Attributed revenue
      · Pending ₹ · Approved ₹ · Payable ₹ · Paid ₹
Links & codes: [New campaign link] · code PRIYA10 · QR · copy · "Add #ad disclosure" reminder
Assets library: posters/reels with disclosure label pre-applied
Earnings table: order date · template · base · rate (agreement v2) · commission · status
Attribution rules (plain language) · Agreement PDF
```

## 14. Payout request

```
Payable balance ₹12,450 (after TDS estimate ₹249 → net ₹12,201)
Minimum payout ₹1,000 · Bank ••••4821 (verified) [Change → step-up re-auth]
[Request payout ₹12,450]  (disabled if an active request exists)
History: request id · amount · status (Requested → Approved → Processing → Paid / Failed) · UTR
Statement download (PDF) per payout · TDS certificate when available
Admin view: queue with maker-checker (approver ≠ creator), eligibility check results,
 linked commissions, [Approve] [Reject + reason], provider payout reference
```
