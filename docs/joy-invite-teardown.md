# Competitive teardown — Joy Invite (`app.joyinvite.com`)

**Research date:** October 2026  
**Method:** black-box review of the public site, its shipped JavaScript bundles, visible network requests, public pricing and the invitation-delivery flow. No private APIs, accounts or source repositories were accessed. Findings describe what a normal visitor or buyer can observe.

This document is research commentary. Katha does not copy Joy Invite's code, templates, copy or assets.

---

## 1. Executive summary

Joy Invite is a digital-invitation product with a polished marketing surface and a fairly traditional delivery model: pick a template, pay, receive a video/file, share it on WhatsApp. The public site is a Next.js frontend backed by a separate Express-style API documented with OpenAPI. Authentication is phone-number OTP with JWT sessions. Payments run through Razorpay.

The important gap is not visual. It is structural: **the invitation is treated as a deliverable file, not as a living event page with a guest system behind it.** There is no hosted RSVP surface, no guest CRM, no check-in desk and no persistent guest-level relationship in the parts a buyer can reach. That is the opening Katha is built around.

---

## 2. What the public product does well

- **Fast first impression.** The landing page leads with a clear promise, a dense template gallery and a mobile-first layout.
- **Occasion breadth.** Wedding, nikah, engagement, birthday, baby shower and related occasion pages make the product legible to many buyers.
- **Template merchandising.** The gallery is the product. Thumbnails, previews and category filters do most of the selling.
- **Low-friction checkout intent.** Razorpay is familiar to Indian buyers, and the pricing is presented as a one-time purchase rather than a subscription.
- **WhatsApp-native distribution.** The output is designed to be forwarded in the place where Indian families actually plan events.
- **Clear mobile emphasis.** The invitation preview and purchase flow are built for a phone screen, which matches the audience.

These are real strengths. Katha keeps the mobile-first discipline and the template-led discovery, but changes the unit of value from “a file” to “a living page plus a guest system”.

---

## 3. Observed architecture

| Layer | Observation |
| --- | --- |
| Frontend | Next.js application with client-side routing and a component-heavy marketing site |
| API | Separate Express-style backend, exposed under an API host and described by an OpenAPI document |
| Auth | Phone-number OTP flow issuing a JWT; no password-first account model in the observed flow |
| Payments | Razorpay checkout and server-side order/payment verification |
| Templates | Around 15 invitation templates across wedding and other occasions |
| Delivery | Paid output delivered as a video/MP4 asset rather than a hosted invitation page |
| Hosted invite API | No public, documented endpoint for a persistent invitation page, RSVP collection or guest list |
| Data model visible to buyers | Order/template-centric; guest-level CRM is not part of the observed product surface |

### Why the split matters

A separate API is not a flaw by itself. It becomes a product constraint when the frontend is mostly a storefront and the API is mostly an order/template service. The invitation itself is assembled and rendered as a media asset, so the host cannot change a detail after delivery and have every guest see the update. The guest cannot RSVP into the same system. The host cannot see who opened the invite, who is coming, what they eat or who arrived at the door.

Katha's architecture deliberately keeps the invitation, guest identity, RSVP, wishes, gifting and check-in in one application and one database. That is a heavier build, but it is the only way the “living invitation” promise is true.

---

## 4. Pricing observations

- The public pricing surface showed **₹99-style entry pricing** in more than one place, but the exact scope of what that price buys was not consistently clear across the marketing copy and the purchase flow.
- The buyer has to infer whether the price is per template, per invite, per event or per video, and what happens after delivery.
- There is no obvious per-guest or guest-management tier because guest management is not the product.
- The commercial model is transactional: pay once, receive the asset. That is simple, but it leaves the host to run the actual event in WhatsApp and spreadsheets.

### The lesson for Katha

Do not make the buyer decode the price. Katha uses three plans, one event per purchase, explicit guest limits and a comparison table that only lists shipped features. The free tier is genuinely usable, not a teaser that hides the invitation behind a card.

---

## 5. Product gaps a buyer feels

### 5.1 The invitation stops being editable

Once the video is delivered, the date, venue, schedule or dress code cannot be corrected in the same artifact. In real Indian weddings, details change constantly. A living page solves this; a file does not.

### 5.2 No guest-level RSVP

There is no hosted reply surface tied to the invitation. The host still chases replies in WhatsApp, manually updates a spreadsheet and reconciles plus-ones and meals by hand.

### 5.3 No guest list or household model

A wedding guest list is a set of households, sides, groups and plus-one allowances. A video or a template purchase has no concept of a household. The host cannot ask “who is coming from Meher's side?”, “how many Jain meals?” or “which cousin has not opened the invite?”.

### 5.4 No check-in

The door is the highest-stress moment of the event. Without a guest list and a pass, the venue team works from a printout or a phone gallery. There is no arrival timestamp, no undo and no live headcount.

### 5.5 No memory layer

Wishes, photos and messages after the event are not part of the delivered file. The emotional value of the invitation ends at delivery instead of continuing through the celebration.

### 5.6 Weak post-purchase relationship

Because the product is a one-time asset, there is little reason for the host to return. A living invitation creates natural return visits: replies, meal counts, wishes, check-in and the memory wall.

---

## 6. UX observations

These are patterns worth avoiding, not personal criticisms of the team:

- **Pricing ambiguity.** Entry prices and inclusions need to be readable without opening a modal or starting checkout.
- **Template-first navigation.** A large gallery is useful, but buyers need a clear path from “occasion” to “a page that does the job”, not just “a video that looks nice”.
- **Mobile preview parity.** The preview must match the final output; a video preview can hide how the invitation behaves in a real chat window.
- **Trust cues.** Phone OTP is familiar, but buyers still need to know what data is stored, who can see the guest list and how refunds work.
- **Accessibility.** Marketing pages should keep readable contrast, keyboard navigation and reduced-motion support. A beautiful invitation is not exempt from basic accessibility.
- **No dead ends.** Every “choose this template” action should end in a next step that is obvious on a phone.

Katha's QA pass explicitly checks 390px and 1440px layouts, keyboard focus, horizontal overflow, console errors, watermark behaviour and the full invite → RSVP → check-in loop.

---

## 7. Where Katha deliberately differs

| Dimension | Joy Invite (observed) | Katha |
| --- | --- | --- |
| Core unit | Template + delivered media asset | Living invitation page + host studio |
| Editing after purchase | Not in the delivered asset | Editable until the event |
| Guest identity | Not part of the public product | Guest Lens tokenised link per guest |
| RSVP | Handled outside the product | Built-in, with meals and plus-ones |
| Guest CRM | Not observed | Search, groups, sides, notes, import/export |
| Wishes | Not part of the delivered asset | Moderated wish wall |
| Gifting | Not observed | Razorpay gifting with demo fallback |
| Check-in | Not observed | Door desk, QR pass, undo, printable roster |
| Pricing | Entry price clarity issues | Explicit one-time plans and guest limits |
| Design language | Template gallery | Editorial Heritage system, original art direction |
| Data ownership | Asset-centric | Exportable guest list, deletable event |

---

## 8. What not to copy

- Do not reuse template artwork, thumbnails, copy, code or brand assets.
- Do not reproduce the pricing ambiguity or the “pay and receive a file” model.
- Do not promise features that are not in the shipped build.
- Do not make the guest install an app or create an account.
- Do not hide the guest list behind a public page.

Katha's visual direction is intentionally different: ivory paper, sindoor vermilion, marigold, indigo and brass; editorial serif typography; jaali and mandala geometry used as structure, not clip-art; and a calm host studio rather than a template marketplace.

---

## 9. Research limitations

- The review is based on publicly observable behaviour, not internal analytics, revenue or conversion data.
- Some backend details are inferred from shipped bundles, endpoint shapes and the public OpenAPI description; they may change.
- Pricing and feature availability can differ by campaign, city or date.
- No attempt was made to bypass authentication, scrape private data or access non-public APIs.

---

## 10. Bottom line

Joy Invite proves that Indian celebration buyers will pay for a beautiful digital invitation and that WhatsApp is the distribution channel. The opportunity is to keep the beauty while owning the **whole event relationship**: the guest, the reply, the meal, the wish, the gift, the door and the memory. That is the product Katha is building.
