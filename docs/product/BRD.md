# Business Requirements Document (BRD)

| Field | Value |
|---|---|
| Owner | Agent 01 — Product Discovery & Business Analyst |
| Status | DRAFT v0.1 |
| Rule | **Every number in this document is "configurable, owner to confirm".** No number here may be hard-coded; all live in versioned admin configuration (prompt 15.3). |

---

## 1. Business model summary

The platform earns from four streams, all computed server-side and recorded in an append-only ledger:

| ID | Stream | Who pays | When | Katha state |
|---|---|---|---|---|
| RS-01 | Template sales | Host | Checkout before using a premium template | NEW (Katha sells per-event plans, not templates) |
| RS-02 | Gifting revenue (staged, BR-40/41) | G1: host buys a flat gifting-feature entitlement. G2 only: % commission via licensed split settlement (OD-04) | G1: entitlement purchase. G2: each settled gift | PARTIAL (Katha takes env `PLATFORM_GIFT_CUT_PCT` into the platform account, to be disabled at G0) |
| RS-03 | Paid event-media downloads | Host (and optionally guests — OD-07) | Purchase of download access for an event's media | NEW |
| RS-04 | Subscriptions / entitlements / add-ons (optional) | Host, planners | Recurring or one-time | PARTIAL (one-time per-event plans exist) |

Influencer commissions are a **cost** against RS-01 (and optionally RS-03/RS-04 — OD-09), never against gifts unless the owner explicitly decides otherwise (legacy prototype separated gift and sale ledgers; recommended to keep).

## 2. Revenue streams in detail

### RS-01 Template sales (CONFIRMED prompt 4.2, 5.2, 5.3)
- Each template has a base price and optional sale price, both versioned with validity windows.
- Discounts: percentage, fixed amount, coupon codes, promo codes, referral discounts, influencer-specific discounts, campaign offers (prompt 5.3).
- Limits: validity window, global usage limit, per-user redemption limit, minimum order amount.
- Free templates allowed (price 0); a free template still creates a zero-value order for entitlement and analytics (PROPOSED).
- Licence scope of a purchase (OD-01): **PROPOSED default = one purchase unlocks the template for one event, unlimited guests, with free edits until the event ends + 30 days.**
- Tax: GST on digital goods applies; rate, invoicing and HSN/SAC handling require CA review (see compliance brief from research agent).

### RS-02 Gifting revenue: staged (prompt 4.6; ADR-007; BR-40..BR-49)
- **G0 (now):** real-money gifting is off in the current app. No gift revenue.
- **G1 (R2):** the guest pays the host directly by UPI intent/QR to the host's own VPA. The platform never holds the money, and the gift is a declaration ("unverified") until the host marks it received. Revenue is a **flat gifting-feature fee** the host buys as an entitlement (price configurable, owner to confirm, OD-05). There is no % of gifts, no gateway fee on gifts, and the platform cannot refund gifts (BR-46).
- **G1 safeguards (gate for R2):** VPA change needs step-up re-auth plus a 24-hour cooling period; new-account cool-down; report-and-suspend; UPI fallback to QR/copy-VPA in in-app browsers (BR-49).
- **G2 (gated on OD-04):** % commission via licensed split settlement, only after written provider approval and counsel sign-off. The fee bearer (OD-05) and refund policy (OD-06) apply then.
- Rules stay configurable and versioned in `gift_fee_rules` (flat fee + bps); the bps rate applies only at G2.
- Guests choose a preset or custom amount within configurable bounds (BR-43) at every stage.

### RS-03 Paid event-media downloads (CONFIRMED prompt 4.7)
- Protected media in the gallery is view-only by default. The host can buy download access (full resolution, zip export).
- Revenue share is configurable (prompt example: 60% to the configured host/media-owner share, remainder per platform rules).
- **Open question:** if the host is the buyer and also the media-owner recipient, a 60% "host share" is a rebate on the host's own purchase. The meaningful case is when the uploader (guest / professional photographer) is the media owner. OD-07 must define who the "media owner" is per media item. **PROPOSED default:** media owner = uploader; the host is the buyer; a photographer account type is P3.
- Payouts to media owners use the same payout pipeline as influencers (KYC, minimums, approval) — this makes guests potential payees, which brings KYC friction (risk R-07).

### RS-04 Subscriptions / entitlements (PROPOSED, optional)
- Keep the entitlement engine generic (feature flags + entitlement checks) so plans like "Planner Pro" (multiple events, co-hosts, white-label) can be sold later without rework.
- The existing Katha per-event plans (Free / Utsav ₹1,999 / Atelier ₹4,999 with guest caps and watermark) could become add-on entitlements (guest-limit upgrade, watermark removal) on top of template purchases — OD-02.

## 3. Cost drivers (owner to supply real rates; all PROPOSED placeholders)

| ID | Cost | Driver | Control |
|---|---|---|---|
| CD-01 | Payment gateway fees | % of every order (incl. gifting-feature entitlements); gifts add gateway/transfer fees only at G2 | Fee allocation rule (OD-05, G2); reconciliation |
| CD-02 | WhatsApp Business messaging | Per message by category (marketing vs utility), per country | P1 uses assisted `wa.me` send (zero cost); API send is metered per host with caps |
| CD-03 | SMS | Per SMS + DLT registration; Indian SMS requires DLT templates | P2; per-host caps |
| CD-04 | Email | Per email above free tier | Transactional only by default |
| CD-05 | Media storage | GB-month per event gallery; retention period | Retention policy BR-61; compression; tiered storage |
| CD-06 | Media egress / CDN | GB served; video is dominant | Signed URLs, preview resolution, adaptive streaming |
| CD-07 | Video transcoding | Minutes processed | Max upload duration and size per plan |
| CD-08 | AI processing | Tokens per import/chat; vision calls per image/PDF page | Per-event AI quota; cache; cheaper model for simple CSV |
| CD-09 | Malware scanning / moderation | Per file | Async queue; sampling for low-risk types |
| CD-10 | Infrastructure | Compute, DB, cache, queue, observability | Autoscaling, budgets, alerts |
| CD-11 | Influencer commissions + payout fees | % of attributed sales; per payout fee | Minimum payout threshold; batch payouts |
| CD-12 | Support | Tickets per event | Self-serve help, good error states |

Unit economics to be measured per event (P2 exit criterion): revenue (RS-01..04) − (CD-01..CD-12 attributable).

## 4. Conflicts with the existing Katha model

| ID | Existing Katha | Master prompt | Impact | Recommendation |
|---|---|---|---|---|
| CF-01 | Monetization = per-event plan (Free/Utsav/Atelier), all templates available on every plan | Monetization = per-template purchase with prices, discounts, coupons | Pricing pages, `Order.plan`, `Event.plan`, billing UI and tests (`tests/plans.test.ts`) all assume plans | OWNER DECISION OD-02. PROPOSED: template purchase is primary; keep a free tier (limited free templates, watermark) and convert guest-cap/watermark to optional entitlements. Migrate existing orders read-only. |
| CF-02 | Plan prices hard-coded in `lib/plans.ts` (`PLAN_PRICES`) | No hard-coded prices (prompt 15.3) | Code change + data migration | Move all prices to versioned DB configuration managed in admin |
| CF-03 | Gift platform cut from env var `PLATFORM_GIFT_CUT_PCT` | Configurable from admin, versioned, historical records keep their rule | Changing env silently changes all future and possibly recalculated gifts | Retire the env var. Versioned `gift_fee_rules` (G1 flat fee; G2 bps), separate from media `revenue_share_rules` |
| CF-04 | Gift money captured by the platform's Razorpay account and never paid out to hosts (confirmed by the payments audit) | No informal wallet; licensed settlement | Regulatory exposure (PA-like activity) | G0 hotfix disables it now; G1 direct guest → host UPI; G2 split settlement only after OD-04 approvals |
| CF-05 | Guest cap per plan (25/300/3000) | Not mentioned; scale to millions | Product decision | Keep caps as configurable entitlements, not plan constants |
| CF-06 | Watermark on free plan | Not mentioned for invitations; watermarks mentioned for media | Product decision | Keep as entitlement; reuse watermark service for media previews |
| CF-07 | Single Next.js app | Two independently deployable websites | Architecture | Monorepo with shared domain packages (architect owns) |
| CF-08 | Templates defined in TypeScript (`lib/templates.ts`, 8 designs) | Admin creates/uploads/versions templates | Rewrite of template system | Templates become data (manifest + schema + assets) with a renderer; migrate the 8 designs as the first data-defined templates |
| CF-09 | "No subscriptions, no per-guest fees" marketing promise (README) | Prompt allows subscriptions/entitlements | Marketing copy and trust | Do not change public promises for existing customers without notice |
| CF-10 | Check-in desk, QR passes exist | Not mentioned in prompt | Risk of being dropped | Keep (EXISTS); fold into Event module; P1 retain as-is |

## 5. Business constraints (CONFIRMED unless marked)

- BC-01 All financial calculations server-side; frontend displays only server quotes.
- BC-02 Never trust frontend payment status; only verified webhooks/server verification change payment state.
- BC-03 Financial ledger is immutable (append-only; corrections are reversing entries).
- BC-04 Commission rules are versioned; historical transactions keep the original agreement.
- BC-05 No informal wallet or unlicensed money transfer.
- BC-06 KYC, payout, tax and provider compliance must be implemented before real money (finance + legal sign-off).
- BC-07 Admin configuration changes never mutate existing events or financial records.
- BC-08 AI cannot initiate or modify financial transactions.
- BC-09 No business model or financial rule changes without owner approval (prompt 16).
- BC-10 Legal claims (DPDP, RBI, GST, consumer protection) are documented as "requires qualified review" until reviewed.

## 6. Reporting needs by stakeholder

| Stakeholder | Reports |
|---|---|
| Finance | Daily settlement reconciliation (gateway vs ledger), GST summary, commission payable, payout register, refunds/chargebacks, gift volume and platform commission |
| Marketing | Campaign/coupon performance, influencer performance, funnel, traffic sources, SEO |
| Product | Funnels (purchase, publish, send→open→RSVP), template performance, AI import accuracy |
| Host | Event-level: sends, opens, RSVPs, gifts (gross/commission/net), blessings, media |
| Influencer | Clicks, unique visitors, registrations, conversions, revenue, commissions by state, payouts |

## 7. Business risks

| ID | Risk | Mitigation |
|---|---|---|
| R-01 | Regulatory exposure on gift collection | G0 now; G1 direct UPI (platform never holds money); G2 only with provider + counsel approval |
| R-11 | G1 gift fraud (hijacked host account changes the VPA; fake events collect money) | BR-49 safeguards; declared/unverified labelling; report-and-suspend |
| R-02 | WhatsApp number bans from spam-like sending | Assisted send by default; caps; opt-out; host attestation |
| R-03 | Template piracy (clean assets leaked before purchase) | Watermarked previews; server-side gated asset URLs |
| R-04 | Coupon/referral/commission fraud | Velocity limits, self-referral blocks, refund-window holds, manual payout review |
| R-05 | Guest data breach | Minimization, encryption, access control, retention deletion |
| R-06 | Media storage costs grow unbounded | Retention + tiering + per-event quotas |
| R-07 | Media-owner payouts to guests create KYC friction | Clarify media-owner model (OD-07) |
| R-08 | Scope explosion delays launch | Phase gates; P1 core loop first |
| R-09 | Business model change (CF-01) confuses existing users | Migration plan; grandfather existing paid events |
| R-10 | Inappropriate/illegal UGC in galleries | Moderation default on, takedown process, grievance officer |
