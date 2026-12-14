# HERO TWO — reference sheet (step 2 of F-020: references before anything is built)

**Part 1 (now): the direction, beat by beat, with candidate references and what we take from each.**
**Part 2 (next): real screenshots** of these references and of our current hero two, captured on the local browser the
moment S6 stops measuring frame timing (a capture run during a measurement would corrupt its numbers). Nothing is built
before the owner says haan.

Owner's answer that started this (recorded as **OD-27/F-021/OD-28**): hero two "bhot bhadda lag raha hai" → rebuild it in
place, same idea, done properly. Reference first, then he approves, then the tool plan, then the build.

---

## The six beats that must survive the rebuild (from `src/stage/story/Story.ts`)

| # | What the visitor sees | What has to be right | Reference direction | We take / we do not take |
|---|---|---|---|---|
| 1 | **the phone** — a premium phone floats in, its screen shows a chat | It must read as a real object: metal edge, glass, reflection, weight. Today it reads plastic | Product-render language: Apple/Google product pages, `lusion.co` | Take: material/lighting discipline, camera framing. Not: their models, scenes, copy |
| 2 | **the message** — a chat message arrives: "Your personal invitation is here. Tap to open." | The idea of the whole product in one line; the screen must be crisp and legible | Chat-UI references (iMessage-style bubbles, dark, one incoming message) | Take: layout and type scale. Not: any app's trade dress, logos or name (content already says "generic messenger") |
| 3 | **it opens** — the tap; the invitation opens behind a gate inside the phone | The magic moment: gate opens, invitation reveals, name on it | Invitation-card references (opening card, wax seal, gate doors), e.g. `dsignature.co.in/the-celestine`; `mohamedgado.com/projects/amr-suzan-wedding` (gold arch draws itself as an SVG stroke) | Take: reveal mechanics, gold line work. Not: their art or layouts |
| 4 | **into her hands** — the phone glides into the guest's hands, camera rises | Scale and lighting continuity; the hand must look real, not a mannequin | Product-in-hand photography (free-licence sources), cinematic camera moves | Take: framing, depth of field, rim light. Not: a photo as a texture if it cannot be licensed cleanly |
| 5 | **transport** — a ribbon of light runs from the phone to the venue door | Motion that feels physical, not a particle effect | Motion references: `lusion.co`, `activetheory.net`; light-trail photography | Take: timing and easing, the "thread" idea. Not: their shaders or scenes |
| 6 | **the function** — she reaches the arch of roses and greenery and steps into its light → hero three | A venue that looks premium: roses, greenery, warm light, depth | Real venue photography (free licence), e.g. floral-arch photos on Unsplash/Pexels; CC0 HDRI/atlas from Poly Haven | Take: composition and palette. Not: an unlicensed photo as shipped art |

**Materials and lighting sources (licence-clean by construction):** Poly Haven (CC0 HDRIs, studio lights, PBR textures),
ambientCG (CC0), plus project-owned procedural geometry. The project already works this way (L-32 approval + MR-10
conditions: licence read, manifest row, originals outside the repo, one-line confirmation before a single file over
50 MB or a total over 500 MB).

## The copy question — the owner's permission, recorded exactly
The owner said (2026-12-08): copying **code, models, art** is acceptable **with his permission** (recorded as OD-28).
What that means in this project, stated plainly so no bot guesses:

- **Techniques and mechanics are always fair game** — camera moves, scroll scrubbing, reveal timing, lighting ratios,
  material response. That is what makes a hero feel like the reference, and it is what we copy.
- **Licence-clean assets are the default** — CC0 / public domain / commercial-use sources with the licence read, version
  pinned, Defender scan and a manifest row. No exceptions.
- **A literal copy of a named third-party site's code, model or artwork** is a copyright risk to the business and
  contradicts the owner's own **L-31** ("only the mechanics are re-created, never that site's code, models, copy or
  name") and **L-38** ("a 1:1 copy … is not possible (third-party copyright, a legal risk for the business)"). It needs
  **his per-item written permission plus the lawyer's view (OQ-13)** — never a general licence to take.
- Nothing is downloaded or shipped on the strength of "he said copying is fine" alone. The item, the source and the
  permission get written down first.

## What the owner is being asked now (one line each)
1. **Direction haan/na** — this six-beat structure with the reference directions above is what we rebuild.
2. **His own references** — any site/video/image he wants this to look like (optional but the strongest input).
3. Then, and only then: **Part 2**, real screenshots of the references and of the current hero, and after that the
   **tool plan** (what gets downloaded, which skills/plugins, which bot, what it proves).

---

## VERIFIED third-party references (captured 2026-12-08, real screenshots)

Local files (openable): `C:\Users\sagar\AppData\Local\hermes\profiles\ih-chief\cache\browser-use\workspace\local-fbe335c7a435810412aaf31f432e43fb4cb7466a5d6523d4c079ee5041ff0d81`
- `thirdparty\04_invitima.png`, `10_invitima_scroll.png` — **invitima.com/templates**
- `thirdparty\11_zola.png` — **zola.com/wedding-websites**
- `thirdparty\12_withjoy.png` — **withjoy.com** (Joy Wedding)

What each one is, and what we would take:

| Reference | What it shows | Take | Do not take |
|---|---|---|---|
| **invitima — templates** | pink/ivory marketplace, template cards with a **phone mock-up** of each invitation, feature tags ("Live Monogram Cover", "Unrolling Ceremony Scrolls", "Peacock Gate Opening", "3D Immersive"), price ₹999 + "Live demo" / "Use theme" | the **phone-as-preview** idea for hero two's beat 1–3, the feature-tag language, the live-demo button | their artwork, their template names, their pink brand colour |
| **Zola — wedding websites** | illustrated, playful hero (cake + dog), pastel peach, big friendly type | proof that a warm illustrated look reads premium without 3D | their illustrations, mascots, copy |
| **WithJoy / Joy** | photographic full-bleed hero, couple walking, "Plan your forever, better.", brand bar on top, feature tabs pinned at the bottom (Website / Registry / Guest List / Save the Dates / Invitations) | the **photo + one-line promise + feature rail** structure, and the calm type over photography | their photo, their copy, their purple |

**Could not be captured (says so rather than pretending):** lusion.co, activetheory.net, dogstudio.co — all three sat on
their loading screens in this environment (WebGL intro never completes in the capture session). Links for the owner to
open himself: `https://lusion.co`, `https://activetheory.net`, `https://dogstudio.co`.
