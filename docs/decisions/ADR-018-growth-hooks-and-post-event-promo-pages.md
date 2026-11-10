# ADR-018: Growth hooks and post-event promotional pages

- Status: **Accepted** (owner decisions GH-1, L-1; 2026-11-09)
- Date: 2026-11-10
- Deciders: business owner, Agent 00, Agents 05 and 09

## Context

The owner wants every guest who sees an invitation to be impressed and to become a customer. Every promotional element must be fully admin-managed (owner rule R-1). Guest links stay live until 24 h after the event day ends. After that, the same URL must show an attractive promotional page that leads into a short purchase funnel, so the chain keeps going.

## Decision

1. **A `growth` module owns hooks, experiments, promotional pages and host reward credits.** These are the hook placements:

| Placement | Where | Example (admin-editable, per language) |
|---|---|---|
| `preview_card_brand` | Open Graph description and image corner | "Made on InvitationHub ✨" |
| `post_rsvp_cta` | After a guest submits an RSVP | "Celebrating something soon? Make an invitation like this in 5 minutes →" |
| `post_gift_cta` | After a shagun or blessing | "Thank you! 🙏 See designs for your own function →" |
| `footer_brand` | Invitation footer | "Made with InvitationHub: a personal invitation for every guest" |
| `gallery_brand` | Photo gallery | Brand line plus real-data social proof |
| `guest_offer` | Any CTA | Guest discount code; host earns closed-loop reward credit when it is used |

   - Every placement can be switched on or off.
   - Each placement has variants per language and A/B experiments, with schedules and audience rules.
   - The admin can add new placements without a code change, because placements are data rendered by registered slot components.

2. **The invitation content always comes first.** Hooks appear after the main content or after an action, never above the invitation itself.

3. **Social proof uses real data only.** It reads from analytics rollups, and the system never shows a number it cannot back. No fake scarcity (CCPA dark-pattern rules).

4. **Link lifetime.**
   - `events.link_lifetime` (default 24 h after the end of the event day) is a global admin setting with an optional per-event override.
   - It is **read at request time**, so changing it applies immediately to existing events.
   - When the lifetime expires, the guest URL serves the promo page. The CDN cache is purged by a scheduled job.
   - Guests who interacted see their thank-you and memories first (L-4), then the promo content.

5. **Promotional pages.**
   - Pages are built from admin-managed blocks: hero, benefits, offers, template carousel, testimonials (real and consented), FAQ, call-to-action.
   - Pages support per-language versions and A/B tests.
   - The call-to-action deep-links into a few-step purchase funnel (choose template → customise → pay), with attribution to the originating event and its host (for the guest-offer reward).

6. **Host reward credit** is platform credit: closed-loop, non-withdrawable and usable only for InvitationHub purchases. It is not stored value under PPI rules ⚖ (confirm with counsel).

7. **Privacy.**
   - Hook impressions and clicks are analytics events that need consent, except for essential counters.
   - Pages for children's events never profile the child (L-9).

## Consequences

- The admin portal needs a hooks manager, an experiments view and a promo page builder.
- Promo and guest pages on `invite.invitationhub.store` stay `noindex`. Public marketing pages carry the SEO.
