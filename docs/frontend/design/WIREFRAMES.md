# Wireframes (low fidelity)

Owner: Agent 03. Status: **Proposed**, revised in T-029 (2026-11-10). Date: 2026-11-08.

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
│ LOGO  Templates  Occasions  How it works  Pricing [EN ▾] [Sign in][Start]│ sticky, solid bg; [EN ▾] = language switcher (§24)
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
│  Blessing wall sample + "Shagun goes straight to the host's UPI,     │
│  no fee"                                                             │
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
│         Cookie preferences · Grievance · Partners login              │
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
 Total incl. GST           ₹1,799        [Pay ₹1,799]  → gateway checkout (server-chosen)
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
│ ☰ Shagun   │                                          │ [✨ Fill from document]    │
│ [+ section]│  [View as guest ▾ ceremonies · language] │ [💬 Ask assistant] (P2)    │
│ ♪ Music    │                                          │ Music: Shehnai dawn ▾ [▶] │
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

## 7. Links and sending (`/dashboard/events/[id]/links` and `/send`)

```
Published version v3 · 212 guests · Sent 120 · Opened 86 · RSVP 54
Tabs: (Send)(All links)(Revoked)
SEND → opens the tap queue (§23): [WhatsApp] [Instagram DM] [Messenger]
       [Email auto-send to 64 guests with an email address]
ALL LINKS: table · state chip · last opened · [QR] [Copy] [Revoke] [Regenerate]
 Link shown as invite.invitationhub.store/aarav-weds-meher/Ab3…   (no guest name in the URL)
 Revoke → confirm dialog "Old link will show 'no longer valid'".
Other channels: [Share sheet] [Copy link] [Download QR sheet (PDF)]
```

## 8. Guest invitation (mobile in-app WebView, `invite.invitationhub.store/{eventSlug}/{token}`)

```
┌───────────────────────────────┐
│                     [हिं ▾] ✦ │ ← sticky language switcher (glows briefly, §24)
│ ▒ cover (2D tier)             │ ← generic greeting first, then
│ "Priya ji, aapko sādar        │   name swaps in when guest JSON loads
│  nimantran…"                  │   (name in the invitation's script)
│ Aarav & Meher                 │
│ [Open invitation ▸]           │ ← tap gate: starts music and 3D
├───────────────────────────────┤
│ Story · Hosts                 │ ← common sections
├───────────────────────────────┤
│ ✿ Sangeet section (animated)  │ ← only this guest's ceremony sections,
│   12 Dec · 7pm · venue 📍     │   composed with no gap (Mehendi excluded:
│ ✿ Wedding section (3D tier)   │   its section and assets are never fetched)
│   13 Dec · 6pm · venue 📍     │
│ [Add to calendar] [Directions]│
├───────────────────────────────┤
│ Dress code · Venue            │
├───────────────────────────────┤
│ Blessings wall (approved)     │
├───────────────────────────────┤
│ Gallery (if enabled) ▒▒▒      │
├───────────────────────────────┤
│ Made with InvitationHub →     │ ← footer_brand hook slot (if on)
│ Privacy · Report              │
└───────────────────────────────┘
 Sticky bottom bar (solid, no blur): [RSVP] [Bless] [Shagun]      [🔊] ← MuteButton in a
                                                                      bottom corner
 RSVP sheet: (Attending)(Maybe)(Can't come) · ceremonies ☑ (allowed only) · note · bot check
   → after submit: post_rsvp_cta hook slot
 Shagun sheet: Goes to: Rohan Mehta ✓ verified
   ▒ QR   [Copy UPI ID]   ([Open UPI app] only if the admin enables it)
   "Paid directly to the host. InvitationHub charges no fee."
   [I've sent shagun] → amount {₹} · message · name/anonymous → "Declared" (host confirms)
   → after declaring: post_gift_cta hook slot
 Report sheet: category ▾ · details {…} · bot check · [Send report]
 Link-state pages: revoked / replaced / unavailable (admin stop) — designed, friendly.
 After the link lifetime: the post-event promo page on the same URL (§15).
```

## 9. Gallery (`/{eventSlug}/{token}/gallery` and the host view)

```
Guest: masonry grid (watermarked previews) · ♥ like (name shown on long-press "Liked by …")
 [Upload photos] → picker (images only) → per-file progress → "Checking photo…"
   ✓ accepted  → in the gallery at once (no host approval, L-28)
   … uncertain → "Your photo is being reviewed"
   ✕ rejected  → "This content violates the rules and cannot be shared."
                 [I think this is a mistake] → appeal sent to the admin
 Lightbox: swipe, like, [Report]; [Delete my photo] on the guest's own photos (L-28). No comments (L-29).
 No download/save affordance; context menu suppressed on img.
 Reported photo → hidden for everyone pending review (admin toggle, default on).
 gallery_brand hook slot below the grid (if on), with real-data social proof only.
Host (dashboard): locked view until bought (L-25): photo count · blurred tiles · price tag (admin) ·
 [Unlock and download all] → server quote → checkout → unlocked grid · [Remove] per photo ·
 prepared zip with an expiring link and a download log ·
 settings: visibility (guests only / link holders) · uploads (on/off) · notices per channel
Host on a guest link of their own event (viewer hint, L-27): the gallery shows the same locked view.
Notices (L-26, L-30): badge on the dashboard ("Guests added 12 photos to your event's memories") ·
 notice list · email · web push: [Notify me on this device] asks the browser only after this tap;
 on iPhone the button explains "Add to Home Screen first".
```

## 10. Admin dashboard (`admin.`)

```
Filters: Date ▾  Campaign ▾  Category ▾  Template ▾  Country ▾  [Compare period]
KPI tiles: Users · New regs · Active users · Active events · Purchases · Revenue (gross/net)
 · Refunds · Payment failures · Influencer sales · Shagun (declared) · Photo download sales
 · Conversion · Open risk cases · Gateway health
Charts: Revenue trend · Purchase funnel · Send→Open→RSVP funnel · Traffic sources · Device
Each tile → drill-down table → CSV export (formula-safe). Data "as of" timestamp per tile.
```

## 11. Admin template workflow

```
Templates ▸ Royal Marigold ▸ v1.3.0 (Draft)
Stepper: ① Upload package ② Validate ③ QA matrix ④ Review ⑤ Canary ⑥ Published
② Validation: schema ✓ · assets ✓ · licences (fonts, art, music) ⚠ 1 font missing licence · budgets ✓ · contrast ✓
③ Automatic QA: devices × in-app browsers × 7 languages × long/short names × slow network
   × ceremony combinations × tier · size and speed budgets · screenshots · defect report
   Any failure → [Publish] disabled with the defect list
④ Review: approver ≠ uploader · comments · [Approve] [Request changes]
⑤ Canary: visible to 5% / internal only · [Promote] [Roll back]
Version list: v1.2.0 (live, 1,204 events pinned) · v1.1.0 (archived)
Metadata: categories, languages, styles, featured/trending flags (trending = data-backed toggle)
```

## 12. Pricing toolkit and coupon editor

```
Template price ▸ Royal Marigold
 Current: v4 MRP ₹1,999 · sale ₹1,499 (Diwali sale, ends 15 Nov 23:59) ·
  strike-through shown: ₹1,999 = lowest real price of the last 30 days (computed, not editable)
 [New price version] → base {…} sale {…} valid from {…} to {…} · reason {required}
 Scheduled rises: early-bird ₹1,299 until 1 Dec → ₹1,499 from 2 Dec (shown to buyers as dates)
 Region / language pricing: table of overrides (versioned)
 History table (immutable versions) · audit link
Offers ▸ New: type ▾ (% · flat · bundle · first purchase · flash/festival sale · limited quantity)
 Flash sale: end time {required} · countdown shown to buyers (never resets)
 Limited quantity: total {500} → live server counter; no free-typed "only N left"
Coupon ▸ New
 Code {DIWALI10} · Type (%)(Fixed) · Value {10} · Max discount {₹300} · Min order {₹999}
 Valid {from}{to} · Global limit {1000} · Per user {1} · Scope: templates/categories ▾
 First purchase only ☐ · Stackable with influencer code ☐ (BR rules) · Influencer ▾ (optional)
 [Save as draft] [Activate] (marketing role; finance approval if value > threshold)
Not available by design: typed reference price, resetting timer, fake stock.
```

## 13. Influencer dashboard (`partners.`)

```
Hello, Priya · Tier: Silver · Leaderboard #14 this month
Verification: not needed yet (asked at your first payout)
Tiles: Clicks · Unique visitors · Signups · Purchases · Conversion · Attributed revenue
      · Pending ₹ · Approved ₹ · Payable ₹ · Paid ₹          (real-time)
Links & codes: [New deep link] · code PRIYA10 · QR · copy · "Add #ad disclosure" reminder
Campaigns: "Follow InvitationHub on Instagram" · [View brief] [Submit post link]
Marketing kit: posters/reels/captions with the disclosure label pre-applied
Earnings table: order date · product (template / photo download) · base · rate (agreement v2)
 · commission · status
Attribution rules (plain language) · Agreement PDF
```

## 14. Payout request

```
Payable balance ₹12,450
 TDS (2%)            −₹249
 Transfer fee        −₹5     (deducted from your payout)
 You receive         ₹12,196
Minimum payout ₹1,000 · Paid to: UPI priya@bank (verified) [Change → step-up re-auth]
 First payout? → verification form (§21) before the request is accepted
[Request payout ₹12,450]  (disabled if an active request exists)
History: request id · amount · fee · TDS · status (Requested → Verified → Approved
 → Processing → Paid / Failed) · UTR
Statement download (PDF) per payout · TDS certificate when available
Admin view: mode (AUTO)(MANUAL) toggle (maker-checker) · queue · proof bundle per payout
 (captured + reconciled ✓ · refund window passed ✓ · no chargeback ✓ · attribution ✓
  · fraud checks ✓ · PAN/bank verified ✓ · TDS ✓) · [Approve] [Reject + reason]
 · provider payout reference
```

## 15. Post-event promo page (same guest URL after the link lifetime)

```
invite.invitationhub.store/aarav-weds-meher/Ab3…   (noindex; served after the link lifetime)
┌───────────────────────────────┐
│                      [हिं ▾]  │ ← language switcher
│ THANK YOU, PRIYA JI 🙏        │ ← ThankYouMemories: only for guests who interacted
│ ▒▒▒ 6 memories from the event │   (shagun, photo upload, social features)
│ [View memories]               │
├───────────────────────────────┤
│ PromoHero                     │ ← every block from the admin promo page builder
│ "Loved this invitation?       │   (per language, A/B variant chosen by the server)
│  Make one for your function"  │
│ [Start in 5 minutes ▸]        │
├───────────────────────────────┤
│ PromoBenefits                 │
│ ✓ A personal link per guest   │
│ ✓ RSVP and shagun in one page │
│ ✓ 7 languages                 │
├───────────────────────────────┤
│ PromoOffer                    │
│ "Guest offer: 15% off with    │ ← guest_offer; the host earns platform credit
│  code PRIYA-AM15"             │   when it is used
│ Ends 30 Nov (real end time)   │
├───────────────────────────────┤
│ PromoTemplateCarousel ▒ ▒ ▒   │
├───────────────────────────────┤
│ PromoTestimonials (consented) │ ← hidden if none
├───────────────────────────────┤
│ PromoFaq                      │
├───────────────────────────────┤
│ PromoCta [Choose a template ▸]│
└───────────────────────────────┘
Funnel (on invitationhub.store/start?ref=…): ① Choose template → ② Customise → ③ Pay
Never a raw 404. Guests who did not interact see the promo blocks only.
```

## 16. Admin Risk tab (`admin./risk`)

```
Risk · Open 7 · Watching 3 · Stopped this month 2          Filters: Band ▾ Signal ▾ Date ▾
┌──────┬──────────────────────────┬───────┬──────┬─────────────────────────────┬──────┬────────┐
│ Band │ Subject                  │ Score │ Age  │ Top signals                 │ Opened│ Status │
├──────┼──────────────────────────┼───────┼──────┼─────────────────────────────┼──────┼────────┤
│ High │ Event "SBI KYC Mela"     │ 91    │ 2 h  │ sensitive name · UPI name ✕ │ 10:42│ Open   │
│      │  host acct 3 days old    │       │      │ · 2 reports · link velocity │      │        │
│ Med  │ Event "Rahul weds Sita"  │ 58    │ 9 d  │ new account · external link │ 09:10│ Watch  │
└──────┴──────────────────────────┴───────┴──────┴─────────────────────────────┴──────┴────────┘
Band shown as text plus icon, never colour alone. Row → case view (§17).
Banner: "The system never stops an event by itself. Only an admin can stop one."
[Rules & thresholds] → /risk/rules (soft limits, sensitive-name list, weights; admin-set)
```

## 17. Risk case and deep investigation (`admin./risk/cases/[id]`)

```
Case R-1042 · Event "SBI KYC Mela" · Score 91 (High) · Open        [Watch] [Clear] [Stop event]
EVIDENCE
 ① Sensitive name: title matches "SBI" (bank list, v12) — 10:31
 ② UPI payee name "R K Traders" ≠ host name "Ravi Kumar" (match 0.22) — 10:35
 ③ Reports: 2 (phishing ×2) — 10:40, 10:41
 ④ Link velocity: 400 links in 6 min (p99 for new hosts: 60) — chart ▁▃█
 ⑤ External link blocked: bit.ly/… (not on allow-list) — 10:33
 ⑥ Turnstile bot score 12 at signup
TIMELINE  signup → event created → payee added → links generated → reports …
LINKED    2 accounts share the payee UPI ID · 1 earlier stopped case (R-0977, similar text 0.83)
INVESTIGATE (deep analytics)  opens by hour · geo (coarse) · devices (class) · sends by channel
 · shagun declarations (count) · payments (IDs masked)          [Export CSV — reason required]
PII masked by default · [Reveal phone] → reason prompt → audited
NOTES  {add note}
Stop event → dialog: reason ▾ {details} → step-up → events.suspend → guests see "unavailable"
```

## 18. Admin mismatch tab (`admin./influencers/mismatches`)

```
Verification mismatches · 4 open                              Filters: Check ▾ Age ▾
┌───────────────┬────────────────┬────────────┬───────────────┬───────┬──────────────────┬────────┐
│ Signup name   │ Contact        │ PAN (name) │ Bank/UPI name │ Match │ Failed checks    │ Action │
├───────────────┼────────────────┼────────────┼───────────────┼───────┼──────────────────┼────────┤
│ Priya Sharma  │ priya@… ✉ ☎    │ XXXXX1234F │ PRIYA S VERMA │ 0.61  │ PAN-bank name    │ [⋯]    │
│ @priyastyle   │                │ PRIYA      │               │       │                  │        │
│               │                │ SHARMA     │               │       │                  │        │
│ Aman K        │ aman@… ✉       │ XXXXX9876K │ AMAN KHANNA   │ 0.95  │ duplicate bank   │ [⋯]    │
│               │                │ AMAN KHANNA│               │       │ (2 influencers)  │        │
└───────────────┴────────────────┴────────────┴───────────────┴───────┴──────────────────┴────────┘
[⋯] → Approve (maker-checker if configured) · Reject + reason · Request new details · Note
[Evidence] → reason prompt → side sheet: check results, provider reference IDs, timestamps
PAN always masked. Full values never shown in the list.
```

## 19. Gateway switch panel (`admin./payments/gateways`)

```
Checkout gateways                                   Payout providers (tab)
┌ Cashfree  PRIMARY ┐ ┌ Razorpay  WARM ┐ ┌ PayU  OFF ┐
│ ● Healthy         │ │ ● Healthy      │ │ ○ Not started (needs signed 0% quote) │
│ 98.6% · 1.9 s     │ │ 98.1% · 2.2 s  │ │                                       │
│ webhook 20 s ago  │ │ webhook 3 m    │ │ [Start…]                              │
└───────────────────┘ └────────────────┘ └───────────────────────────────────────┘
Routing by method          UPI → Cashfree ▾   Cards → Cashfree ▾   Netbanking → Razorpay ▾
Auto-failover on health checks (on) · thresholds (admin-set)
[Switch…] → "Move UPI to Razorpay" → request created → second admin approves → live at once
[Kill switch: disable Cashfree now] → confirm → banner "Review required within 24 h" (until reviewed)
Failover log: 12 Nov 21:04 UPI Cashfree → Razorpay (health: success 71%) · back 21:31
Note: refunds and disputes always stay on the original gateway.
```

## 20. Influencer instant signup (`partners./signup`)

```
Mobile
┌───────────────────────────────┐
│ Earn by sharing InvitationHub │
│ [Continue with Facebook]      │
│ ─── or ───                    │
│ Email {…}  Password {…}       │
│   or [Email me a link]        │
│ Name {…}                      │
│ Social handles (optional)     │
│  Instagram {@…} Facebook {…}  │
│  YouTube {…}  Other {…} [+]   │
│ ☐ I accept the partner terms  │
│ bot check                     │
│ [Get my promo code]           │
└───────────────────────────────┘
          ↓ (seconds, no KYC)
┌───────────────────────────────┐
│ You're in, Priya!             │
│ Promo code  PRIYA10  [Copy]   │
│ Referral link  …/r/priya [⧉]  │
│ ▒ QR  [Download]              │
│ [Share on WhatsApp] [Kit ▸]   │
│ "We ask for PAN and bank      │
│  details only at your first   │
│  payout."                     │
└───────────────────────────────┘
```

## 21. Payout verification (`partners./payouts/verify`)

```
Before your first payout
 Why: tax (TDS 2%) needs your PAN; we pay only to an account in your name.
 PAN {ABCDE1234F}
 Pay me by: (UPI ID)(Bank account)
   UPI ID {priya@bank}          |  Account no. {…} Confirm {…} IFSC {…} → "HDFC Bank, Pune"
 [Verify]
States
 Checking… (PAN · name on account · PAN-bank name match · duplicates · self-referral)
 ✓ Verified. Your payout is on its way.               (AUTO_APPROVED)
 ⚠ We could not match the names. Our team will contact you at priya@….   (MISMATCH)
 ✕ Not approved: <reason>. [Contact support]          (REJECTED)
After submit: PAN shown as XXXXX1234F only.
```

## 22. Hooks manager and promo page builder (`admin./growth`)

```
Hooks · placements: preview_card_brand ● · post_rsvp_cta ● · post_gift_cta ● · footer_brand ●
 · gallery_brand ○ · guest_offer ●                                      [+ New placement]
post_rsvp_cta ▸ Variants: A "Celebrating soon? Make one in 5 minutes →" (EN ✓ HI ✓ MR ✓ GU ⚠ …)
 · B "…" · split 50/50 · schedule {from}{to} · audience ▾ · tokens: {invitations_sent_this_month} ✓
 [Preview in guest frame] [Publish] · results from rollups: impressions, clicks, CTR, purchases
Promo pages ▸ "Wedding season" v3 · blocks: Hero · Benefits · Offer · Carousel · Testimonials · FAQ · CTA
 drag to reorder · per-language versions · A/B · [Preview mobile / in-app] [Publish]
 Validation: countdown needs a real end time · testimonials need the consented flag
```

## 23. Tap queue (host, mobile, `/dashboard/events/[id]/send`)

```
┌───────────────────────────────┐
│ Send invitations   48 / 212   │
│ Channel: (WhatsApp)(Insta DM) │
│          (Messenger)          │
│ Filter: Not sent ▾ Group ▾    │
├───────────────────────────────┤
│ Rohan Mehta · Friends         │
│ "Namaste Rohan, you're        │
│  invited… invite.invitation-  │
│  hub.store/aarav-weds-meher/  │
│  Ab3…"         Language: हिं  │
│                               │
│ [  Send to Rohan  ▸ ]         │ ← one tap: opens WhatsApp with the message prefilled
│ [Skip]  [Edit message]        │   (Insta DM/Messenger: "Message copied, paste and send")
├───────────────────────────────┤
│ Next: Priya S. · Family       │ ← when the host returns, Rohan is marked sent (Undo)
│ Missing Instagram handle: 6   │   and Priya is ready for one tap
│  [Add handles]                │
└───────────────────────────────┘
[Pause] · progress saved (resume on any device) · desktop: S send · K skip · U undo
Email: [Auto-send to 64 guests with email] → status: queued · delivered · bounced
Every send is a host tap. Nothing is sent from the host's personal account automatically.
Reminder mode: same queue, filtered to non-responders, with the reminder text.
```

## 24. Language switcher (states)

```
Two languages (guest invitation with EN + HI enabled):
  [ EN | हिं ]   ← single toggle: one tap changes the language in place

Seven languages (marketing site):
  closed:  [हिं ▾]                       sticky, top-right (position from admin)
  open:    ┌────────────┐
           │ ✓ हिन्दी     │ ← one tap on a language applies it at once (no confirm)
           │   English  │   each name in its own script, with lang attribute
           │   मराठी     │
           │   ગુજરાતી    │
           │   বাংলা     │
           │   தமிழ்     │
           │   తెలుగు     │
           └────────────┘
Visit start:  [हिं ▾] ✦✦  two soft pulses within 3 s, then still for the rest of the visit
Reduced motion: static highlight ring for 3 s (or nothing, admin setting); no pulse
Mobile: stays visible while scrolling; never overlaps the MuteButton corner or the action bar
```
