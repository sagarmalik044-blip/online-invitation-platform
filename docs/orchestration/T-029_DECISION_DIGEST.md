# T-029 Decision Digest and Module Contract

Owner: Agent 00. Date: 2026-11-10. This is the input to every agent for T-029, which propagates owner decisions into the detail docs ahead of the baseline v1.0 freeze.

The authoritative sources are `docs/orchestration/OWNER_DECISIONS.md`, `docs/product/PROPOSED_ADDITIONS.md`, ADR-002 Amendment 4, ADR-007 Amendments 2-3, ADR-010 Amendment 1, ADR-013 Amendments 2-3, ADR-014 Amendment 2, and ADR-017. If this digest and those files disagree, the files win. Report any disagreement you find.

## 1. Decisions every document must reflect

**Scope and identity**
- Brand **InvitationHub**. This is a new build: the pre-existing Katha app is out of scope and has been moved out of the repository. Never reference it as a source.
- Hosts and URLs:

  | Host | Serves |
  |---|---|
  | `invitationhub.store` | Website, marketplace, host login, dashboard, studio, checkout |
  | `invite.invitationhub.store` | Guest invitations; sets no cookies |
  | `admin.invitationhub.site` | Staff portal |
  | `partners.invitationhub.site` | Influencer portal |
  | `api.invitationhub.store` | Webhooks only |
  | `media.invitationhub.store` | Signed media |

- Guest link: `https://invite.invitationhub.store/{event-slug}/{token}`. The slug is decorative; `/i/{token}` is a short alias. Guest names never appear in URLs.
- Guest link lifetime: the link is live until **24 h after the event day ends**. The value is an admin setting, read at request time, so a change applies live to existing events. After that the link shows a dynamic, admin-managed **promotional page**: benefits, offers, and a few-step purchase funnel that keeps the referral chain going. Never a raw 404.

**Money**
- Exactly **two revenue streams** at launch: template purchases and **photo** downloads. No subscriptions.
- Media downloads: no host or uploader share, so no royalties. All revenue goes to the platform.
- Influencer commission applies to both streams, **only for hosts referred** through an influencer link, referral, coupon or promo code. Rates differ per influencer, template and campaign, and are versioned. Otherwise 100% goes to the platform.
- Influencer shares are recorded in the ledger at capture and paid by payout. They are **not** split at payment time (RBI PA Directions).
- Shagun / gifts: the guest pays **directly to the host's UPI** (QR or copied UPI ID). The platform holds no gift money and charges **no fee or commission** on gifts at launch. The dashboard keeps a **shagun ledger** of guest-declared gifts confirmed by the host, as a record only. Gift earnings are deferred until after scale and need counsel.
- Gateways: **Cashfree primary, Razorpay secondary (warm), PayU optional** third UPI route, used only with a signed 0% quote.
  - All gateways sit behind `PaymentProvider`.
  - The admin can switch or start a gateway in one click, with maker-checker; a one-person kill switch must be reviewed within 24 h.
  - Per-method routing and automatic failover on health checks.
  - Refunds and disputes stay on the original gateway.
- Influencer payouts:
  - **AUTO or MANUAL mode**, toggled by the admin.
  - Paid only after automated verification that produces a proof bundle (captured and reconciled payment, refund window passed, no chargeback, attribution valid, fraud checks, PAN and bank verified, TDS 2%). The admin can cross-verify the proof bundle.
  - The ₹3-5 transfer fee is **deducted from the influencer's payout**.
- Influencer verification happens **just in time**:
  - signup is instant with no KYC, and returns a promo code and referral link immediately;
  - at the first payout the influencer provides PAN + bank account or UPI ID, which are checked automatically (PAN check, bank/UPI name check, PAN-bank name match, duplicate PAN/bank, self-referral);
  - the influencer is auto-approved when the names match and fraud checks pass;
  - **mismatch cases** go to a separate admin tab that shows the signup and verification details, so the admin can contact them;
  - the evidence is encrypted and the PAN is shown masked.
- Influencers can be anyone. Signup optionally asks for social handles (Instagram, Facebook, YouTube or any other). A **collaboration system** lets influencers promote InvitationHub's own social channels, and a world-class affiliate suite is included (marketing kit, deep links and QR, campaigns, tiers, leaderboards, bonuses, ASCI disclosure helper, analytics).
- **Pricing toolkit** (admin-managed): MRP and strike-through, % and flat discounts, coupons, promo codes, flash or festival sales with real countdowns, early-bird and scheduled price rises, bundles, first-purchase offers, referral and influencer codes, real limited-quantity offers, and region/language pricing. **Not built:** fake reference prices (the strike-through must be the lowest real price of the last 30 days), timers that reset, fake stock.
- GST invoices are generated automatically. A grievance officer is named on the site, with an automatic complaint system.

**Experience**
- Launch languages: **English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu**. Languages are data, and new ones are added from admin.
- **Sticky language switcher** visible on every page while scrolling; one click to change; a brief glow at the start of a visit, then it stops (WCAG 2.2.2); respects reduced motion; configurable from admin.
- **Multi-ceremony at launch:**
  - the host ticks, per guest, which functions they are invited to;
  - each guest sees only those template sections, composed per guest, including the animated/3D sections;
  - details and assets of excluded functions are never sent to that guest.
- **Name transliteration** into the invitation's script at launch; the host can correct it.
- **Photos only** in the gallery at launch. Video is a later option behind a flag.
- **Music:** a copyright-free music library; the host can change the template's music; guests get a mute button in a bottom corner. A licence check runs automatically before any template is published.
- **Template QA:** the system tests every template automatically (devices, in-app browsers, 7 languages, long and short names, slow network, function combinations, size and speed budgets) and reports the defects. Templates that fail cannot be published.
- **Thank-you and memories** are sent automatically by the platform, only to guests who interacted (gift/shagun, photo upload, social features). They are shown on the page; a WhatsApp or email message is sent only if the guest ticked consent.
- **Co-hosts** with scoped permissions, and **RSVP reminders**, both at launch.
- **Sending:** a fast tap queue for WhatsApp, Instagram DM and Messenger with personal links, plus email auto-send. The platform never sends automatically from a host's personal WhatsApp, Instagram or Facebook. The platform WhatsApp API is a later option.
- **Guest-to-customer hooks**, all admin-managed (edit, translate, A/B test, toggle, add new): preview-card brand line, call-to-action after RSVP or shagun, footer and gallery branding with real-data social proof, guest offer + host reward. The host reward is closed-loop platform credit and cannot be withdrawn.
- WhatsApp, Instagram, **Facebook** and Telegram in-app browser compatibility, with per-guest Open Graph preview cards.

**Trust and safety**
- **Login:** email (password or magic link) and Facebook only. No phone OTP. Google sign-in and phone OTP are admin toggles. Staff MFA is unchanged. Cloudflare Turnstile protects signup, login, RSVP and report forms.
- **Upload-time photo scan:** nudity or violating content is rejected with a clear message. A report button sits on every invitation and every photo. Reported photos are hidden pending review by default (admin can toggle this), within the IT Rules timelines.
- **No file or APK uploads** (verified images only). External links in invitation text are restricted to an allow-list and safety-checked. The host's UPI name is verified and shown to guests ("goes to: <name>, verified"). Changing the UPI ID needs step-up re-authentication, then a 24 h cooling period and alerts. New events get a gifting cool-down.
- **Smart soft limits:** genuine hosts are never blocked. Unusual activity raises the risk score and alerts the admin. Only bot-like speed is blocked at once. All thresholds are admin-set.
- **Automatic fraud detection:**
  - risk scoring from account age, link velocity, sensitive names (celebrity, bank, government), UPI-name mismatch, external links, reports and bot score;
  - an admin **Risk tab** with evidence;
  - **deep-investigation analytics** for the admin;
  - one-click stop by the admin.
  - **The system never stops an event by itself**, and host links are never delayed.
- **Children's data:** analytics and ads profiling for hosts and adult guests, with consent; no profiling or ads based on a child's data; a parental consent tick that records responsibility with the parent.
- **Guest opt-out list: not built now** (owner). Revisit before the DPDP core obligations (~13 May 2027) or before any platform-sent bulk messaging. Consent for platform messages is still captured per message type.
- AI crawlers may read **marketing pages** (full GEO), with an admin on/off. Guest and app pages are always blocked.
- **Defaults**, all admin-changeable within legal minimums: guest data kept 180 days after the event, 7-day template refund if no link was sent, raw analytics kept 13 months.

**Hosting**
- Production starts **near-free on Oracle Cloud Always Free** (Pay-As-You-Go account, Mumbai or Hyderabad):
  - one ARM VM with Docker Compose running the web (Next.js on Node), API, worker, Valkey, Postgres 17, and an analytics database;
  - Cloudflare (Pro recommended) in front, with Cloudflare Tunnel;
  - R2 for photos;
  - pgBackRest every 60 s to two encrypted backup stores in India (Oracle storage + S3 Mumbai in a separate account);
  - a nightly restore test;
  - IaC that can rebuild on Oracle or Lightsail.
- Accepted risk until M1-HA: a VM failure stops RSVP, payments and the dashboard for 1-2 h, while cached guest pages stay up.
- Upgrade path: second VM and load balancer, then M1-HA, then lean managed or AWS, triggered as defined in `docs/devops/HOSTING_COMPARISON.md` §9.9-9.10.
- On-call: the owner + one more person.

## 2. Module contract (new and changed modules; owners in brackets)

| Module | Owns (tables) | Notes |
|---|---|---|
| `growth` [05; content 09] | `growth_hooks`, `growth_hook_variants` (per language, A/B), `growth_experiments`, `promo_pages`, `promo_page_blocks`, `host_reward_credits` | Hook placements: `preview_card_brand`, `post_rsvp_cta`, `post_gift_cta`, `footer_brand`, `gallery_brand`, `guest_offer`. Social proof reads from analytics rollups only. |
| `risk` [10 design, 05 implementation] | `risk_signals`, `risk_scores`, `risk_cases`, `risk_case_notes`, `soft_limit_rules` | Score + Risk tab + investigation views. The only action is an admin stop through `events.suspend`. |
| `trust-safety` [05/10] | adds `moderation_scans` | Upload-time scan uses the `ai` module's image classifier plus CSAM hash matching. |
| `influencers` + `payouts` [05/08] | adds `influencer_social_profiles`, `influencer_verifications` (status `NOT_REQUIRED, PENDING, AUTO_APPROVED, MISMATCH, APPROVED, REJECTED`), `verification_evidence`, `collab_campaigns`, `collab_submissions` | Mismatch tab view. `payout_fee_rules` lives in `payouts`. |
| `localization` [04/05] | `languages`, `translation_entries`, `name_transliterations` | Transliteration through the `ai` module; the host can override. |
| `media` [05] | adds `music_tracks` (with licence refs), `template_music_defaults`, `event_music` | Photos only; video tables stay behind a flag. |
| `notifications` [05] | adds `reminder_schedules`, `thank_you_dispatches` | Thank-you goes only to interacting guests, and only with consent for messages. |
| `payments` [08] | adds `provider_configs`, `routing_rules`, `provider_health` | One-click switch, failover, kill switch. |
| `gifts` [08] | `shagun_ledger` (guest-declared, host-confirmed), `host_upi_payees` (verified name, cooling period) | No fee and no journal at launch; G2 fields kept for later. |
| `events` [05] | adds `link_lifetime` (an admin setting read at request time) | Post-event promo page served by `growth`. |
| removed | `royalties`, the media-owner share in `revenue_share_rules`, `media_owner` payables, royalty TDS | Per OD-07. |

## 3. Rules for agents

- Edit only your assigned folders. Keep every decision above.
- Mark items still needing counsel with ⚖.
- Remove stale content: royalty, media owner, 60% share, gift fee or commission at launch, phone OTP at launch, Google as a default login, "remove me" / opt-out list as built, `?g=` links, Katha references.
- Keep IDs stable. Add new IDs at the end of their group.
- Report: files changed, new IDs, and any conflict you found.
