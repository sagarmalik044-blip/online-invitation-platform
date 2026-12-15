# Templates research — market now & next, engine taxonomy, package anatomy, copy path, customisation layer, purchase flow

| | |
|---|---|
| Card | TPL-RESEARCH-1 `t_65d5dbae` — ih-templates |
| Date | **2026-12-15** (IST). All web fetches and screenshots in this file were made on 2026-12-15 between **11:57 and 12:35 UTC** (17:27–18:05 IST). |
| Status | **Research only. No product code, no decision, no card created.** Nothing here overrides `docs/orchestration/OWNER_DECISIONS.md` or `docs/decisions/ADR-*`. Where a line is my proposal it is marked **PROPOSED**; where the owner has not decided it is marked **OPEN**. |
| Commit | Written in the working tree **not committed** — the standing rule is commit only on the owner's word (through ih-chief). |
| Evidence | Raw captures + text extracts + screenshots: `C:\Users\sagar\Downloads\ih-worktrees\tpl-research-evidence\` (outside the repo), with `CAPTURE-MANIFEST.md` (bytes + sha256 per file). No artwork, font, model, music or executable was downloaded into the repo by this card. |

## 0. What was read first (whole files) and how the scan was measured

**Repo files read whole for this report:** `docs/decisions/ADR-003-template-package-schema-and-versioning.md`; `docs/orchestration/OWNER_DECISIONS.md` (OD-35, OD-29, L-38, L-39, L-39a and the surrounding rows); `docs/product/PRD.md` (§3, §5); `docs/api/ENDPOINT_CATALOGUE_R1.md` (§3 templates, §6 customization, §10 guest runtime, §15 admin templates, §24 music); `docs/database/DATA_MODEL.md` (§2 catalogue, §3 commerce, §5 invitations, §8 media/music, §10a localization, §13 not modelled yet); `docs/orchestration/PHASE6-PLAN-2026-12-15.md` (P6-03, P6-15, P6-28 and §5–§6); `docs/orchestration/LOVEINVITE-SPEC-V2.md`; plus `docs/decisions/ADR-015-3d-motion-and-device-tiered-rendering.md`, `docs/product/FUNCTIONAL_REQUIREMENTS.md` rows FR-REN-01…14, `packages/db/prisma/schema.prisma` (Template / TemplateVersion / TemplateAsset / License / ProductKind / AssetKind), `prototype/web/src/invite/templates/rajmahal.json`, `prototype/web/src/invite/config.json`, `prototype/web/src/invite/model.ts`, `prototype/love/public/art/MANIFEST.md`, `prototype/web/L38-GAP-LIST.md`.

**How the market was measured (2026-12-15):**
1. **Direct HTTP fetch with `curl`** (browser-like UA), one page at a time, saved as raw HTML in the evidence folder; every page listed in §8 was HTTP **200** unless marked otherwise. Text extracts were made from the saved bytes with a small parser (`html2txt.py` in the evidence folder).
2. **Real Chrome via `browser_exec`** for visual checks and screenshots (`shot-*.png` in the evidence folder); the screenshots I looked at are named in the table.
3. **Search-engine snippets** were used only where a direct fetch was blocked (marked **snippet-only**); they are not presented as measured page text.
4. No claim about a site's price, steps or features is made without either its capture file in the evidence folder or an explicit "snippet-only / blocked" note.

**Where sites blocked us (honest notes):**
- `web_extract` refused `https://invitima.com/templates` with *"Blocked: URL targets a private or internal network address"*; a real browser and `curl` both reached it (HTTP 200). The report uses the browser + curl captures.
- Invitima **template detail pages** (`/templates/<slug>`) open the full live invitation demo; the headless browser's main thread stopped answering script evaluation (heavy animated page). A screenshot of `/templates/royal-gateway` was captured (`shot-invitima-royal-gateway.png`) and the static HTML was read (`invitima-royal-gateway.html`); the interactive detail page was not driven.
- `everafterly.com.au` returned HTTP 200 to `curl` (full text captured) but the browser showed a **"Checking your browser before accessing everafterly.com.au"** interstitial (`shot-everafterly.png`), so its screenshot shows the wall, not the page.
- `greenvelope.com` returned **HTTP 403** to `curl` for `/pricing`, `/resources/how-much-does-greenvelope-cost` and `/knowledge/product/pricing.md`; its figures below are **snippet-only** from Greenvelope's own indexed pricing pages dated 25 Oct 2026.
- `joy.com` did not respond (`curl` exit 000) on 2026-12-15 — no direct evidence; listed as unverified.
- `canva.com/invitations/templates/` first returned 403, a second attempt returned 200 (803,459 B captured).
- Currency: Aira shows a LKR/INR/USD selector but the default rendered symbol is `Rs.`; Everafterly shows `$` (Australian site). I report the symbol as displayed and do not assume a country/currency conversion.

---

## 1. Market scan — template types selling now and emerging

### 1.1 What sells today (summary)

| Kind seen in the market | What the buyer gets | Named examples (measured 2026-12-15) | Price level seen |
|---|---|---|---|
| **Web-3D invitation website** | A mobile website whose opening is a real-time 3D or layered-3D scene (gate, peacock, envelope, palace) then the invitation sections | Invitima "3D Immersive"/Royal 3D; Invito Studio "Ivory Peacock" (real-time 3D); Aira Premium ("3D door reveals, curtains"); Piklo 3D; ShaadiMode "3D films" | ₹299–₹1,499 (Invitima); LKR 4,500 / USD 75 (Invito Studio); Rs. 4,999–6,999 (Aira); ₹800 once to publish (Piklo, snippet); ₹4,999 for a 3D film (ShaadiMode) |
| **Web-2D animated invitation website** | Complete invitation page in the browser: tap-to-open gate/envelope, painted art, guest name, sections, music, RSVP | Invitima (most of its 30 templates); loveinvite.in (17 covers); Everafterly (41 openings); TapToPromise (20); Occavia (76); Veiloria; Invito Studio (49); InviteForYou; Digital Invite (13); Wishly (78); Gulabi Card (25); Invifest (43); ShaadiMode (39) | ₹49–₹4,999 self-serve India; ₹2,499–₹15,999 designer-led India; $59–$129 self-serve global; $199–$999 designer-led; USD 75 (Invito) |
| **Video invitation (vertical MP4)** | 25–60 s 9:16 video for WhatsApp Status/chat; per-function scenes; your song; sometimes also a live link and PDF | MyNimantran; Saath Studio; PixerInvite; Evatril; ShubhLink (video designs); ShaadiMode 3D/Gaana/caricature films; Pikaaso/SeeMyMarriage; Invifest (video invitations) | ₹149–₹299 (MyNimantran); ₹199–₹299 + ₹6/guest (Evatril); ₹499–₹1,999 (Saath add-on); ₹999 (PixerInvite); ₹999–₹1,699 (Invifest video invitations, 7 designs); ₹1,999–₹2,999 (ShubhLink); ₹999–₹4,999 (ShaadiMode "Most loved" invitations block: websites and films) |
| **PDF / e-card / printable** | A designed card as PNG/PDF (often also print-ready), or a PDF included with the website | Invitima (PDF included); MyNimantran (PDF included); ShubhLink (PDF for card designs); Digital Invite (11 cards ₹99–₹149, PNG+PDF); MyInvitations.io (60+ PDF designs, from ₹59); Saath (PDF ₹199 add-on); Invifest (PDF add-on ₹599); Evatril (PDF from ₹9) | ₹49–₹299 typical; ₹59–₹199 PDF designs; ₹199–₹599 PDF add-ons |
| **Hybrid / 3-in-1 bundle** | One publish produces website + short video + PDF (or video + link + PDF) | Invitima ("3-in-1: website + video + PDF", included); PixerInvite (video + link + card image + PDF); ShubhLink (PDF **or** MP4 + link); Wishly "All-in-One Combo" ₹2,999; Saath (video + PDF); Digital Invite (cards + video invites) | included in Invitima ₹299–₹1,499; ₹2,999 combo (Wishly); ₹999 (PixerInvite) |
| **WhatsApp-first shareable** | Delivery designed around a WhatsApp link/card; tap-queue or link; personal links; RSVP | InviteForYou; ShaadiMode ("make your invite on WhatsApp"); PixerInvite; ShubhLink; Evatril (official WhatsApp/RCS sender); all website products above | as above |
| **Designer-led studio** | Designer redraws / writes the invitation around the wedding, with revisions and a proof | Veiloria; Occavia Atelier; Invifest; Wishly Bespoke; loveinvite.in ("no fixed template"); ShaadiMode Signature; Invitima Business | $199–$999; ₹2,499–₹15,999; loveinvite ₹499/₹2,499/₹6,999 |
| **Established per-guest / per-mailing platforms** | Email/Text/SMS sending by guest count or coins; animated envelope; RSVP | Greenvelope (snippet-only); Paperless Post; Evite; Canva (DIY); Joy (unverified) | Greenvelope $19–$249 per mailing (snippet); Paperless Post Coins per recipient; Evite free + $249.99/yr Pro; Canva free/Pro |

### 1.2 Named examples in detail

Every entry below was read on **2026-12-15** from the capture file named; "Seen" names the exact capture. Where a field is not stated by the site it says *not stated* (not "not offered").

#### 1. Invitima — `https://invitima.com/templates` (L-38 reference; starts the scan)
- **Seen:** `invitima_templates.html/.txt`, `invitima_pricing.html/.txt`, `invitima_home.html/.txt`, `invitima-royal-gateway.html`, `shot-invitima-royal-gateway.png`; `invitima-templates-cards.json` (30 template links from the live `/templates` DOM).
- **Type:** web-2D and web-3D animated invitation websites; each template is "a complete, working invitation website — illustrated borders, animated reveals, and type set for both Hindi and English" (templates page copy).
- **Templates & categories:** 30 template links on `/templates` (16 priced ₹999, 10 priced ₹499, 3 priced ₹1,499, 1 priced ₹299 in the captured page text). Filter chips: All Templates · Hindu Wedding · Royal Heritage · 3D Immersive · Muslim Wedding · Floral · South Indian · Punjabi · Vintage · Maharashtrian · Festival Wishes. Three **"SWIPE-THROUGH STORY"** templates are new at ₹1,499: *Sadi ka ghar*, *Jodhpur Blue City*, *Udaipur Lake Palace* — "a painted storybook invitation guests swipe through sideways".
- **What makes it premium (seen):** each template has a painted, full-bleed opening scene and a physical metaphor — peacock gateway, rose-and-bell cover with a "live monogram", temple doors with trishul seal, wax-seal envelope, palace doors, lotus cover; inside: framed portraits in jharokha/temple arches, velvet scrolls that unroll per ceremony, 3D photo carousel, fanned gallery, banana-leaf ritual timeline, tear-off calendar countdown, lotus-pond finale. One template declares "cinematic palace gate opening video … Shehnai & Tanpura sound engine".
- **Sections seen across descriptions:** cover/gateway opening, hero with couple names, invitation card/letter, countdown ("tear-off calendar", "jharokha countdown"), couple & families in frames, love-story timeline, one card/scroll per ceremony, mandap, gallery (3D carousel, coverflow, polaroid wall), venue cards with live maps, RSVP, blessings/wishes wall, family contacts, finale; scratch-to-reveal date on every plan; wishes wall from "Premium" up.
- **Motion:** tap-to-open gate/door/cover, "3D parallax depth", "3D tilt cards", falling petals/pushp varsha, floating peacocks, animated reveals; template copy claims interactive 3D reveals and scratch cards; a live demo page loaded in the browser showed the painted peacock gateway with "The wedding of Rahul & Priya" and a tap control (`shot-invitima-royal-gateway.png`).
- **Music:** background music is listed in the template page's description and FAQ ("music"); "Shehnai Audio Engine" on one template; the 3-in-1 video is "with your song". No per-template track listing captured.
- **Languages:** the Royal Gateway page's embedded data lists **`["en","hi","gu","mr","ta","te","ur"]`**; home copy says "type set for both Hindi and English" on every theme; FAQ implies language switch; no language count per template captured.
- **Customisation:** register → claim a link (own subdomain like `groom-bride.invitima.com`), choose a theme, add story/events/photos; template can be switched from the dashboard before or after going live "your content carries over automatically"; edits stay free; payment by PayU (UPI/cards/netbanking); unused plans refundable within 24 h before going live.
- **Buying steps (measured, home page):** **1 Register** (free account, <1 min) → **2 Claim your link** (names; availability checked instantly) → **3 Customise** (theme, story, events, photos) → **4 Publish & share** (live, send link on WhatsApp). Free 7-day draft preview, no credit card needed; free 3-day preview mentioned in FAQ for scratch reveal. So: **4 steps**, with a free preview before payment.
- **Price level (pricing page, 2026-12-15):** Single Invitation **from ₹299 per invitation**, "Designs range from ₹299 to ₹1,499", live 3 months (renewable), own subdomain, RSVP tracking + wishes wall, up to 30 photos, unlimited events, no watermark. **Business:** ₹999/month or ₹799/month billed yearly (₹9,588/yr): 20 % off ₹999 designs, own domain/no Invitima name, own ad, RSVP PDF, priority WhatsApp support. Every invitation is **3-in-1: website + 30-second video with your song (MP4) + PDF**, downloadable from the dashboard at no extra cost; after expiry a 7-day grace then a soft thank-you page with renew.
- **Proof they measure quality:** "See the whole page before you pay — Real screens from live invitation websites, not mockups."

#### 2. LoveInvite — `https://loveinvite.in/` (the earlier measured reference)
- **Seen:** `loveinvite.html/.txt` (2026-12-15, HTTP 200, title *"LoveInvite.in — Wedding Invitation Websites India | From ₹499"*) and the repo's measured spec `docs/orchestration/LOVEINVITE-SPEC-V2.md` (measured 2026-12-13 on the live page at 1440×900 and 390×844).
- **Type:** web-2D invitation websites with painted 471:1022 covers in a 3D coverflow rail; 17 designs; designer-led after purchase ("There is no fixed template to fill in. Your designer writes every section around your wedding: the ones you want, in the order you want, in your languages. One link holds it all.").
- **Premium (measured in SPEC-V2):** 5 visible covers at 189×409, centre raised `translateY(-24px)` scale ~1.06, neighbours dimmed ~55 %, soft edge mask, 150 ms cubic-bezier(.4,0,.2,1); hero phone mockup with 6 die-cut stickers floating on 5000/5600 ms linear drifts; 9 type families (Cinzel/Cinzel Decorative, Cormorant Garamond, Great Vibes, Italiana, Playfair Display, Montserrat, Poppins); cream `#FAF6F0`, ink `#2D1407`, wine `#59262F`, gold `#B08D57`, hairline `#ebdcc8`; pinned 3-step story (2,365 px tall); plan cards Essential/Premium/Excellence.
- **Sections:** "Up to 2 languages: each guest reads it in theirs"; cover/names, countdown, scratch-to-reveal, ceremony-map-calendar, dress code-programme, gifts-travel-stay, real-time RSVP (SPEC-V2 §3.4); hero, coverflow, inside demo, pinned how-it-works, plans, atelier, reviews, comparison, FAQ, footer (SPEC-V2 §1).
- **Motion:** slow linear drift (5000 ms / 5600 ms) and 150 ms snap; scroll-driven pinned story (`tdy-story.css`); no spring physics (SPEC-V2 §4).
- **Music / languages:** music control on the phone mockup (pause/play + sound chips, SPEC-V2 §3.2); "Up to 2 languages" (live page, 2026-12-15).
- **Buying steps (live page):** three steps — "Choose your design & plan" → fill a guided briefing (designer crafts it, private draft review, 1–4 days for Max/High priority or 1–7 days for Medium/Low, up to 7 customisation rounds) → publish link. Free 7-day draft not stated. Plans: **Essential from ₹499 · Premium from ₹2,499 · Excellence ₹6,999** (one-time, designer-led; live page 2026-12-15; SPEC-V2 measured ₹499 / ₹2,499 / ₹6,999+).
- **Price level:** ₹499–₹6,999 one-time.

#### 3. Invito Studio — `https://invitostudio.com/`
- **Seen:** `invitostudio.html/.txt` (pricing), `invitostudio3d.html/.txt` (3D features), HTTP 200.
- **Type:** animated web invitation websites, including **real-time 3D** ("Ivory Peacock": white peacock fans tail behind a blooming white lotus, rendered live in the guest's browser, camera glides into the flower before the invitation appears).
- **Premium:** 49 animated templates; 3D wax seals, envelope reveals, petals; background music and animation included; Google Maps; RSVP tracking dashboard; no watermark; 1-year hosting; priority WhatsApp support.
- **Sections:** invitation site with countdown, story, venues/maps, gallery, built-in RSVP (search excerpt of `features/3d-wedding-invitations`, 2026-12-15); `ivory-peacock` demo page (search excerpt).
- **Customisation:** "Choose any design and make it yours"; login to dashboard and edit event details, photos or music any time, changes appear on the live link; unlimited free edits after purchase; 49 templates; custom design USD 100 (designed around your theme/colours/wording; arranged on WhatsApp).
- **Buying steps:** choose template → add details → share one link on WhatsApp; checkout shows local price by country; Visa/Mastercard via PayHere; custom design requested on WhatsApp.
- **Price:** **LKR 4,500** in Sri Lanka, **USD 75** everywhere else, one-time, unlimited guests and sends; **USD 100** custom design; "some designs are free to publish".
- **Languages:** footer offers Sinhala · Tamil · Bahasa Melayu · العربية · Français · Italiano · Español · English; invitation-level language count not stated on the pricing page.

#### 4. Aira — `https://airainvites.com`
- **Seen:** `airainvites.html/.txt`, HTTP 200.
- **Type:** animated web invitation website (Classic) with a premium cinematic tier.
- **Premium:** "3D door reveals, curtains, sparkles"; luxury curtain 3D reveal; cinematic hero backgrounds; custom photo slideshow; premium motion storytelling (Premium plan).
- **Sections/features listed:** scratch-to-reveal date, live countdown, guest messaging inbox, background music with elegant mute toggle, Google Maps, custom images/slideshow, RSVP tracking with live counts, "1 invitation webpage".
- **Customisation:** fill names/date/venue → transforms instantly; unlimited edits; upload own photos; one link for WhatsApp/email.
- **Buying steps:** **4 steps** — Choose Template → Fill Details → Share Instantly → Track RSVPs. One-time payment, no subscription.
- **Price:** **Rs.4,999** Classic, **Rs.6,999** Premium (page has LKR/INR/USD selector; the rendered symbol is `Rs.` — currency tab default not proven), one-time incl. taxes; unlimited guests; no per-guest fee; priority support on Premium.
- **Languages:** not stated.

#### 5. Everafterly — `https://everafterly.com.au/animated-wedding-invitations`
- **Seen:** `everafterly.html/.txt` (HTTP 200), `shot-everafterly.png` shows the browser's "Checking your browser" wall (not the page).
- **Type:** web animated invitation websites with 41 animated openings: **16 Cinematic photographic films ($129)**, **21 Signature** designs — 4 3D films and 17 hand-illustrated animations — **($99)**, **4 Classic** designs **($59)**. Signature is "cinematic 3D films rendered live on each guest's phone, or hand-illustrated animations".
- **Premium:** real stationery shoots (wax seal, silk, peonies, snow, vineyard), slow camera moves with natural light and film grain; hand-illustrated animations where "your names become part of the artwork"; tap-to-open with music on cue; "your names composed into the film as a title sequence".
- **Sections included:** opening animation; story & photos (cover, portrait, gallery up to 24 photos); schedule & venues with animated timeline + maps; countdown & calendar (Apple/Google/Outlook); details (dress code, gifts, FAQs, hashtag, music); RSVPs (meal choices, dietary needs, song requests, notes); personal guest links that greet by name and "see exactly how many seats you've reserved"; email invites, WhatsApp/SMS/messenger sharing; reminders; CSV export.
- **Music:** upload an MP3 that plays softly once the invitation opens ("only use music you have the rights to share").
- **Languages:** not stated on the page.
- **Buying steps:** **4 steps** — Choose a design → Check out (account and Invitation Studio created automatically) → Design in the studio with live phone/desktop preview → Publish & invite (import guest list, send personal links). Can upgrade Classic → Signature by paying the difference; switch designs at any time; stay online beyond the wedding.
- **Price:** $59 / $99 / $129 one-time; no subscription, no per-guest fees (displayed `$`, Australian site).

#### 6. TapToPromise — `https://taptopromise.com`
- **Seen:** `taptopromise.html/.txt` (HTTP 200), `shot-taptopromise.png`.
- **Type:** web-2D animated invitation websites, 20 templates, each with its own animation; **8 templates open with a short film** on tap (Noor, Mehndi, Yasmine, Midad, Zahra, Qamariya, Nacre, Babylonian Splendor); others animate in the browser (e.g. Riviera Post's 3D postcard turn, Midnight Royale drawing an Art Deco gate).
- **Premium:** film intro per design ("the film is part of the template; you don't need to film or supply anything"), live text names in the artwork ("always sharp and exactly as you typed them"), RTL Arabic "written by people, never machine-translated", the couple's names in Arabic beside Latin.
- **Sections:** invitation website, RSVP (meals, +1 names, messages, dietary), add-to-calendar, seating (round, oval, long tables), map, guest list; Save the Date interactive cards (scratch foil, photo develop, calendar tear, boarding pass, ring box) at $29 with invitation or $49 alone.
- **Music:** guests add music; page copy says "names, date, venues, photos and music".
- **Languages:** choose any **3 of English, Arabic, Swedish, Spanish, French** with Standard, all 5 with Customizable; guests switch on the invitation; Arabic RTL.
- **Buying steps:** **3 steps** — Pick a design → Add details & photos (live preview) → Share one link (WhatsApp, email, text; no app).
- **Price:** **Standard $249 one-time** (all 20 templates, 3 languages, full RSVP, up to 200 guests — +150 guests for $15, online until 12 months after the wedding); **Customizable from $499** (done-for-you setup, analytics dashboard, all 5 languages, custom palette, unlimited guests, 30-day money-back guarantee). One-time, no subscription.

#### 7. PixerInvite — `https://pixerinvite.com/wedding-invitation-video`
- **Seen:** `pixerinvite.html/.txt` (HTTP 200), `shot-pixerinvite.png`.
- **Type:** **video invitation** (vertical MP4) **+ live invitation link + card image + PDF** — one payment.
- **Premium:** design's own opening, card with names/photo, a page per function (Haldi, Mehndi, Sangeet, Baraat, Pheras, Reception) with date/time/venue, family names, end card with hashtag, music the buyer chose; "about a minute" for a wedding with many functions; vertical MP4 made for WhatsApp Status/Instagram Stories/Reels; changes to venue/time update the link, video re-made in a minute.
- **Sections/languages:** Hindi, Punjabi, Tamil, Bengali, Gujarati or English; RSVP on the live link with maps, add-to-calendar; "free designing and previewing, no sign-up".
- **Buying steps:** **3 steps** — Choose a design → Add details (names, parents, every function, photo, music) → Download & share (video, card image, PDF; send the link).
- **Price:** **C$99.99 · US$79.99 · ₹999 one-time**, any number of guests; video, live link with RSVPs, card image, PDF all included; video carries a small "Made with www.PixerInvite.com" end-card line.

#### 8. MyNimantran — `https://mynimantran.in/wedding-invitation`
- **Seen:** `mynimantran.html/.txt` (HTTP 200), `shot-mynimantran.png`.
- **Type:** **video + PDF + images** from a template; 24 designs (current prices ₹149–₹299 against struck ₹199–₹999; two ₹299/₹999 listed first).
- **Premium:** vertical **1080×1920 MP4** "the shape WhatsApp status, Instagram reels and stories expect", print-ready PDF, per-ceremony animated scene (Haldi, Mehendi, Sangeet, Pheras, Reception; Roka, Sagai, Nikah, Anand Karaj), own song upload with trim and fade-out; "no app, no account".
- **Sections/languages:** all ceremonies; **9 languages** — English, Hindi, Gujarati, Marathi, Punjabi, Bengali, Tamil, Telugu, Kannada; Devanagari/Gurmukhi/Gujarati/Tamil/Telugu scripts.
- **Buying steps:** **3 steps** — Pick a design → Add details (preview updates as you type) → Download & share (MP4 or PDF; no login). Design/preview free; pay only to download.
- **Price:** **₹199 for the MP4 + PDF + images** (some designs up to ₹299; some templates free); one payment however many people; no per-guest cost.

#### 9. Saath Studio — `https://saath.studio/wedding-invitation-video`
- **Seen:** `saath.html/.txt`, `saath_pricing.html/.txt` (HTTP 200), `shot-saath.png`.
- **Type:** video invite + PDF, tied to a wedding website; the pricing page lists "20+ painted themes that open like the real thing" (Premium) and "25+ walk-throughs, films and our finest painted themes" (Royal); "video leads to your website … ends on a QR code".
- **Premium:** tap-to-open design openings (Ivory seal, Jharokha haveli doors with diyas and marigolds, Sheesh Mahal mirror palace lamp, Pichwai lotus, Paithani antarpat, temple lamp, etc.); add/drop scenes; "everything in a minute or two"; HD 1080p + lighter WhatsApp copy; PDF card with a page per function and venue map; email delivery + page.
- **Languages:** English, Hindi, Marathi, Gujarati, Bengali, Punjabi, Urdu, Telugu, Tamil, Assamese.
- **Buying steps:** **4 steps** — Pick design → Add names/date (live preview, no sign-up) → confirm email to receive HD video + PDF → send to family group; changes 5 times (Premium) / 10 times (Royal) in 30 days.
- **Price (pricing page, 2026-12-15):** start at **₹11** then subscription **₹299/₹399/₹399 per week**, or one-time **₹2,499 / ₹2,999 / ₹3,499** (Together Forever); **video invite alone ₹499–₹1,999**; **PDF ₹199**; card per function ₹399; logo ₹99; Forever Plus +₹1,499 (done-for-you); all incl. GST; "Premium/Royal/Signature" tiers.

#### 10. ShubhLink — `https://shubhlink.com/pricing`
- **Seen:** `shubhlink.html/.txt`, `shubhlink_home.html/.txt` (HTTP 200). Page says "Updated 15 December 2026".
- **Type:** web invitation cards + video invitations + PDF/MP4 downloads with one WhatsApp link.
- **Counts/prices (live page):** Wedding 28 designs ₹999–₹3,499; Engagement 26 designs ₹999–₹1,499; Baby Shower 20 designs ₹449–₹999 (1 free); **Video invitations 8 designs ₹1,999–₹2,999**; other occasions ₹499; Save the Date 3 designs ₹799–₹1,499; 1 design free to use.
- **What the price includes:** design with every line edited by you, in any language; one WhatsApp link (opens in phone browser, no app); same link updates after sending; **PDF download for card designs, MP4 for video designs**; GST included; no subscription.
- **Customisation/buying:** open any template, edit every line and preview on the phone free **without signing up**; pay only to download or share; AI credits sold separately (10 free/day standard designs; packs ₹70/₹399/₹899).
- **Languages:** "any language" (claim); exact list not enumerated on this page.

#### 11. ShaadiMode — `https://shaadimode.com/templates`
- **Seen:** `shaadimode.html/.txt` (HTTP 200); page "Updated 4 December 2026".
- **Type:** four invitation kinds — "a website, a 3D film, a sung Gaana film or a caricature film" — **39 website designs** named on the page, "158 designs" total with "122 more designs are inside" behind a free sign-up; the "Most loved" invitations block is **₹999–₹4,999** (websites, 3D films, sung Gaana and caricature) and the save-the-dates block **₹499–₹2,499** (e.g. *Royal Rajasthan* from ₹4,999, *Mughal Arches* from ₹1,499, *Save the Groom* from ₹499). Each design "opens like a short film on the guest's phone, then shows every function with its venue, map and RSVP."
- **Prices:** the "Most loved" invitation block is priced **₹999–₹4,999** across websites, 3D films, Gaana and caricature (e.g. *Lantern Nights* from ₹999, *Royal Rajasthan* 3D film from ₹4,999); 3D film *Royal Rajasthan* from **₹4,999**; plans **Simple ₹1,999** (2 invitations, 2 save-the-dates, replies from 100 guests), **Plus ₹4,999** (5 invitations, 9 save-the-dates, countdown film, each family by name), **Signature ₹8,999** (as many as you like, wedding day rooms/pickups/seating); paid once per wedding.
- **Customisation:** names, dates, every function, story, photos are yours; every preview free and no watermark; switching the look after starting is not self-serve — the team moves details by hand on WhatsApp.
- **Languages/traditions:** 39 designs cover Tamil, Bengali, Marathi, Sikh, Kerala, Christian, royal Hindu, destination; "All 39 carry any tradition — your functions, your names, your language".
- **Premium:** "Gaana" sung films (e.g. *Padharo Sa* Rajasthani folk duet, *Mahal Romance* Bollywood duet), caricature films, 3D films (Ganesh blessing + palace scene per function), save-the-date games (Shaadi Cricket, Panditji, Runaway Ghodi).

#### 12. Occavia — `https://occavia.com/templates` + `/pricing`
- **Seen:** `occavia.html/.txt`, `occavia_pricing.html/.txt` (HTTP 200).
- **Type:** web-2D animated invitation websites with layered/pop-up/3D-scene openings; **76 templates** (16 weddings, 45 birthdays, 4 party, 3 gaming, 8 save-the-dates).
- **Premium:** hand-crafted scene per design ("a white embroidered stage … silk curtains parting on an orangery garden", "a rose gate opens on a Sicilian garden by the sea", "a storybook birthday card that opens into a 3D scene"); animated envelope and music; seating plan with a 3D room view, table cards and find-your-seat QR; written guestbook; guest photo/video wall (up to 8K, live wall, voice/video wishes; Signature includes it, or $29); digital guestbook.
- **Languages:** **all 72 languages**, each guest switches in one tap.
- **Buying steps:** preview free before paying; pay when you publish; edit reopens the same builder, same link; "One payment per invitation, no subscription, nothing to renew."
- **Price:** Wedding **Essential $79**, **Signature $149**, **Atelier $219** (from scratch, pay after you approve), one-time per event; Birthday $24.99; Save the Date $29; unlimited guests, no per-guest fees; bulk guest import (Excel/Sheets/Numbers/CSV) and export.

#### 13. Veiloria — `https://veiloria.app/pricing`
- **Seen:** `veiloria.html/.txt` (HTTP 200).
- **Type:** designer-led animated invitation websites (hand-designed openings; Essential is a collection design personalised, Premium is redrawn around the wedding, Bespoke from scratch).
- **Premium:** animated cover & music; hand-painted venue illustration; monogram; "every invitation arrives with an envelope with your initials"; real proofs and revisions before sharing; personal portal; matching Save the Date; own domain option.
- **Languages:** Essential 2 included; Premium up to 3; Bespoke as many as you need; site UI in 8 languages incl. العربية.
- **Buying steps:** choose plan/design → pay once (Stripe: card, Apple Pay, Google Pay, Klarna, local methods) → portal opens → design 7–14 days (Express 1–4 days +$99) → approve → share; changes until the big day.
- **Price:** **Essential $199 · Premium $599 · Bespoke $999** one-time; extras: animated cover+music from $19, Save the Date $79, guest list $65, own domain $75; unlimited guests/sends; revisions 2/4/7 rounds; online at least 12 months after the wedding.

#### 14. Digital Invite (India) — `https://digitalinvite.in/templates` + `/cards`
- **Seen:** `digitalinvite_templates.html/.txt`, `digitalinvite_cards.html/.txt` (HTTP 200).
- **Type:** web invitation websites (13 designs), digital cards (11 designs, PNG & PDF download), video invites (24–48 h, delivered on WhatsApp).
- **Price:** website templates list **₹1,599–₹2,349**, sale **₹1,279.20–₹1,879.20 incl. GST**; cards **₹99–₹149**; video invite price not captured in the page text.
- **Steps:** **1 Choose → 2 Pay → 3 Edit → 4 Share**; open any design before paying; pay once per design.
- **What's included:** every ceremony with date/time/venue/map link; reply form with dashboard; reply list downloadable as PDF or Excel; photos/gallery; **11 languages** in own script (English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi, Urdu); edits while live; own web address; no watermark; GST invoice.
- **Positioning on its own page:** "A card is a file. A website is a link … Most families send the website to the guests they need a headcount from, and a card or a video invite to the wider circle."

#### 15. InviteForYou — `https://inviteforyou.in`
- **Seen:** `inviteforyou.html/.txt` (HTTP 200).
- **Type:** web-2D animated invitation websites (Tamil & English), including 3D designs.
- **Price (launch offer shown):** live invitation **₹49** (struck ₹299), **Premium 3D ₹99** (struck ₹599), free cards; offer says "ends Dec 31 — then ₹299 and ₹599"; 3D designs *Beach Mandap*, *Kalyana Mandapam*, *Kerala Backwaters*, *Seaside Sunset*, *Mughal Garden*.
- **Features:** opening animation (temple doors, wax seal, pearl curtain, 3D palace), Tamil & English wording, Google Maps directions, add-to-calendar, RSVP & private guest list, personal links that greet each family by name, WhatsApp reminders, invitation card image with QR, unlimited guests and views.
- **Steps:** **3 steps** — Pick a design → Make it yours → Share on WhatsApp.
- **Occasions:** wedding, engagement, birthday, house-warming, baby shower, baby celebration, anniversary, Valentine's, proposal, corporate.

#### 16. Established / DIY platforms (shorter entries; flagged evidence)
- **Greenvelope** — **snippet-only (direct fetch 403 on 2026-12-15)**: own indexed pricing pages (verified 25 Oct 2026 per the page text) give single mailing **$19 (up to 20 guests) … $99 (up to 100) … $249 (up to 250)**, annual membership from **$125/yr**; animated envelope with liner/stamp/wax seal addressed by name; RSVP tracking, meal survey, reminders; event languages English, Spanish, German, French, Dutch; upload own artwork; no subscription required for a single mailing.
- **Paperless Post** — `paperlesspost.html/.txt` (HTTP 200): pay-per-event with **Coins**; design price is Coins per recipient × recipients; free designs exist; free first 50 recipients by email/text (per Paperless Post's help-centre text; the pricing page itself states Coins are credits and many free designs); Paperless Pro annual subscription exists (guest-count based); Cards/Flyers support animated GIFs on Flyers; RSVP tracking included.
- **Evite** — `evite.html/.txt` (HTTP 200): free online invitations + Premium; **Evite Pro $249.99/year** for unlimited Premium invitations & greeting cards; custom design upload (Premium); send by email, text or link; RSVP tracking; shared photo album on free invitations.
- **Canva** — `canva_invites.html/.txt` (HTTP 200 on second attempt): DIY invitation template gallery (free and Pro templates); downloads/print; it is a design tool, not an invitation delivery/RSVP flow (external comparison excerpt classifies it as DIY, no RSVP).
- **Joy** — `https://joy.com` did not respond on 2026-12-15 (curl exit 000); third-party comparison excerpts describe it as a free wedding-website planner with premium designs extra — **unverified here**.

### 1.3 Cross-market patterns — what "premium" means in the measured pages

1. **The opening is the product.** Every premium template makes the guest perform one tactile gesture — tap the gate/door/envelope/seal/ribbon/lantern/lotus — before showing content. The artwork is painted, full-bleed screen art, not a card image with text over it.
2. **A physical metaphor carries through the whole page:** jharokha frames, unrolling velvet scrolls, banana-leaf timelines, hanging rose cards, polaroid walls, 3D carousels.
3. **Live demo before buying is standard.** "Preview free", "see the whole page before you pay", "open any demo before you decide" appear on Invitima, InviteForYou, MyNimantran, PixerInvite, ShubhLink, Occavia, ShaadiMode, Saath, TapToPromise, Digital Invite.
4. **Free to design / free preview; pay to publish or download.** Invitima: free 7-day draft, no card; MyNimantran/ShubhLink: edit and preview free, pay to download; PixerInvite: preview free, video downloads after payment; Occavia: pay when you publish; Piklo 3D (snippet): free to create, ₹800 once to publish.
5. **One price per invitation/event, no per-guest fees** is a headline promise of nearly every new Indian/global site — the older email platforms are the exception (Greenvelope per mailing by guest count; Paperless Post Coins per recipient).
6. **Video and PDF are sold as part of the same invitation.** Invitima calls it "3-in-1"; PixerInvite bundles video + link + card image + PDF; ShubhLink gives PDF *or* MP4; Wishly and Saath bundle website + video + PDF. PDF is explicitly justified for elders and printing on Invitima, Saath and ShubhLink.
7. **Languages are a headline feature, not a settings row.** 72 (Occavia), 11 Indian languages in own script (Digital Invite), 9–10 (MyNimantran, Saath), RTL Arabic with "written by people, never machine-translated" (TapToPromise), 7 on one Invitima template (`en, hi, gu, mr, ta, te, ur`), 2 on loveinvite.in.
8. **Music is expected** — background music with a mute control (Aira, Invito Studio, Occavia), template sound engines (Invitima "Shehnai & Tanpura"), own-song upload (MyNimantran, Everafterly MP3 with rights, PixerInvite, TapToPromise).
9. **Personalisation beyond the host:** personal guest links that greet by name and carry reserved seats (Everafterly, TapToPromise, InviteForYou), per-ceremony scenes or pages (MyNimantran, Saath, PixerInvite), family-side variants (Saath: "each family can have its own video, with the bride's or groom's name first").
10. **Post-publish editing on the same link** is promised everywhere; "unlimited edits" (Aira, Invito), "changes until the big day" (Veiloria), "same link always shows the latest version" (ShubhLink), content carries over if template switched (Invitima).
11. **Designer-led tiers sit at the top of the ladder** (Veiloria $199/$599/$999; Occavia $79/$149/$219; Invifest ₹2,499–₹15,999; loveinvite ₹499/₹2,499/₹6,999; ShaadiMode ₹1,999–₹8,999).
12. **Emerging, seen in the 2026 captures:**
    - **Swipe-through story websites** (Invitima's new ₹1,499 "Swipe-Through Story" class — sideways chapters instead of one scroll).
    - **Real-time 3D scenes rendered in the browser** (Invito Studio "Ivory Peacock", Invitima "3D Immersive", Piklo 3D; Aira's "luxury curtain 3D reveal").
    - **AI video invitations** charged per second (Evatril: "AI video invitation ₹40 a second"; AI couple photoshoot on Saath; caricature films on ShaadiMode).
    - **Sung "Gaana" films** and **caricature films** — two of ShaadiMode's four invitation kinds (its page lists e.g. *Padharo Sa* and *Mahal Romance*).
    - **Save-the-date as its own product** — interactive scratch/ring-box cards $29 with invitation or $49 alone (TapToPromise), $29 (Occavia), ShaadiMode's separate save-the-dates block ₹499–₹2,499, ₹799–₹1,499 (ShubhLink).
    - **Guest experience beyond RSVP** — photo/video walls up to 8K and voice wishes (Occavia), seating studio with 3D room view and find-your-seat QR (Occavia), Event Report/QR pass (Evatril), wedding planner (Occavia), guest messaging inbox (Aira).
    - **WhatsApp as the delivery surface** — official WhatsApp/RCS sender with two buttons and ₹6/guest (Evatril), "make your invite on WhatsApp" (ShaadiMode), WhatsApp-first sharing everywhere.
    - **Subscription / hybrid pricing** alongside one-time: Saath ₹299–₹399/week after ₹11; Invitima Business ₹999 or ₹799/month; Evite Pro $249.99/yr; Paperless Pro; Greenvelope annual membership.

### 1.4 Price bands observed (one place, all dated 2026-12-15)

| Band | India (₹, one-time unless noted) | Global (displayed currency) |
|---|---|---|
| e-card / PDF only | ₹49–₹299 (MyNimantran ₹149–₹299 incl. video+PDF; Digital Invite cards ₹99–₹149; MyInvitations PDF from ₹59; ShubhLink PDF-only designs ₹799–₹3,499 for card designs) | $29 Save the Date (Occavia, TapToPromise); $59 Everafterly Classic |
| Instant self-serve invitation website | ₹49–₹99 launch (InviteForYou); ₹299–₹1,499 (Invitima); ₹999 (PixerInvite incl. video); ₹999–₹1,999 (Gulabi Card, snippet); ₹1,279–₹1,879 (Digital Invite sale); ₹2,499–₹3,499 (ShubhLink wedding); ₹2,499–₹3,499 (Saath one-time) | $59–$129 (Everafterly); $79–$149 (Occavia); $75 (Invito Studio); $249 (TapToPromise); ₹800 (Piklo 3D, snippet) |
| Video template | ₹149–₹299 (MyNimantran); ₹199–₹299 + ₹6/guest (Evatril); ₹499–₹1,999 (Saath add-ons); ₹999 (PixerInvite); ₹1,999–₹2,999 (ShubhLink video designs) | $79.99 / C$99.99 (PixerInvite); $249 Standard incl. site (TapToPromise) |
| Designer-led website / redrawn | ₹2,499–₹15,999 (Invifest); ₹499/₹2,499/₹6,999 (loveinvite); ₹1,999–₹8,999 plans (ShaadiMode); ₹2,999 combo (Wishly) | $199/$599/$999 (Veiloria); $79/$149/$219 (Occavia); $249–$499+ (TapToPromise Customizable); $249.99/yr (Evite Pro) |
| Per-guest / per-mailing established | — | Greenvelope $19–$249 per mailing (snippet); Paperless Post Coins per recipient |

---

## 2. Taxonomy for our engine — the template kinds we must be able to build now and later

Engine rules that bind every kind (already decided): templates are **data, not code**; sections come from a **registered, versioned component library**; a template **never ships arbitrary JavaScript**; **one renderer** serves marketplace preview, studio preview, guest runtime and OG generation; published versions are **immutable**; typed slots; capability tiers; automatic QA gates publishing (ADR-003; FR-REN-01…11). Per-kind answers below are **PROPOSED** taxonomy; the release of each format and what video/PDF contain is **OPEN — L-39a**, and FR-REN-13 states the same ("Wanted; release of each format open").

| Kind | Guest receives | Assets needed | Runtime / renderer | Fallback | QA checks | R1 stack status |
|---|---|---|---|---|---|---|
| **`web-2d`** (core) | Mobile invitation website: tap-to-open gate/envelope, painted hero, guest name, sections, music, RSVP | Painted art (AVIF/WebP, phone-first 2×), SVG motifs/frames, OFL fonts subset per script, optional music track from licensed library, preview cover | React/Vite web app + section registry + CSS/WAAPI/SVG motion; one renderer for studio/preview/guest/OG | `static` tier (images + text, reduced motion) is the floor; no WebGL dependency | 7 languages + script fonts; long/short/empty names; 390 px & desktop; in-app browsers; JS ≤150 KB gz, ≤600 KB before interaction (NFR-PF-05); LCP ≤2.5 s (NFR-PF-01); axe 0 serious/critical; ceremony exclusion (FR-REN-09); audio after tap + mute (FR-REN-10) | **YES** — this is the R1 kind; `prototype/web/src/invite` (Rajmahal) is an existence proof, not a product template |
| **`web-3d`** | Invitation website whose opening/hero is a real-time 3D scene (gate, peacock, mandala, petals) with depth/parallax. Two levels: **(a) 3D layer on a web-2d template** (rings/petals/objects over the 2D page) and **(b) full 3D template** whose scene is the page | GLB models (Draco/Meshopt), KTX2/Basis textures, environment/lighting (or procedural), preview still; mid tier ≤1.5 MB / high tier ≤4 MB (NFR-PF-07) | three.js via React Three Fiber + drei, dynamic `import()` after first paint, only when canvas enters view (ADR-015 §2); tier detection: WebGL2/context success, deviceMemory/cores, reduced motion, Save-Data, in-app browser, 1–2 s frame probe; `3d-high`/`3d-low`/`2d`/`static` | In-app browsers default to `2d` (ADR-015 §1); WebGL context loss drops to `2d`; 3D failure never hides content/RSVP | Frame-time targets per tier (low-end 16.7 ms ≥95 % 2D frames; etc., ADR-015 §5); context-loss test; payload; photos/audio lazy after tap; axe; reduced-motion; in-app browser pass | **PARTIAL** — kind (a) can ship in R1 as progressive enhancement (the prototype's `formats/layer3d.ts` gates three.js rings/petals on WebGL2 ∧ ¬reduced-motion ∧ ¬data-saver); kind (b) full 3D invitation websites = later card; **3D level is OPEN (L-39a)** |
| **`pdf`** | A print-ready / forwardable PDF card (or multi-page PDF) from the same template data + event data | Print-resolution art (≈300 dpi at final trim: A5 = 148×210 mm → 1748×2480 px, or vector), fonts licensed for embedding (OFL allows), event photos at print resolution, QR to live link (optional), no music | Static layout renderer from the same content JSON; first version = browser print CSS (prototype has `&format=card`, `size: "A5"` in `invite/config.json`); server-side PDF is a later worker job | Static by definition; must not depend on animation/music; fonts embedded; text selectable | Long names in Indic scripts (font coverage, overflow), page size/bleed, image effective dpi, file size when sent on WhatsApp, parity with the web invitation's details | **FEASIBLE NOW** for a single-page print card from the same renderer; server-rendered PDF and multi-page contents = later; **contents/sale OPEN (L-39a)** |
| **`video`** | Vertical 9:16 MP4 (1080×1920, ~30–60 s) — opening scene, card with names, a scene per function, end card; optional music; for WhatsApp Status/chat | Template art at video resolution, fonts, licensed audio track, optional host song (rights); no new art strictly needed if composed from template art | **Offline** renderer: worker/job captures scenes (headless browser frames or programmatic canvas) → encoder H.264/AAC → MP4 + lighter WhatsApp copy; not interactive; music synced | If render fails/queued, the web invitation still works; download later | Duration, aspect ratio, frame rate, file size, audio levels/clipping, text legibility at phone size, script fonts (11+ languages), music licence check (L-5), watermark policy per plan (R-1) | **NO (later)** — needs server render pipeline (no product server code yet), video job/tables are "not modelled yet" (DATA_MODEL §13), FR-REN-08 stays behind a disabled flag until L-39a |
| **`hybrid`** | One template/event that publishes **website + PDF (+ video later)** from one customisation; market calls it 3-in-1/combo | Union of the above; outputs share the same manifest/data_schema | Same renderer family; each format adapter reads the same content JSON (FR-REN-13: "one customisation feeds every format") | Each output stands alone; failure of one never blocks the website | Parity of names/dates/functions across formats; one purchase → correct entitlements; format filters in marketplace | **PARTIAL** — website + PDF card feasible in R1; video later; whether formats are included in one price or sold apart is **OPEN (L-39a)**; schema has `products.kind` incl. `BUNDLE` and `bundle_items` but no format-level entitlement kind |
| **`static-card`** (sub-kind) | 1080×1350 / 1080×1920 PNG/JPEG card or e-card for WhatsApp | Same as PDF at screen resolution | Same static renderer | Always | Text legibility, compression, no PII leak | **YES** — cheap output of the `pdf` static renderer |

**What the R1 stack can actually ship (as of 2026-12-15):** `web-2d` (full), `web-3d` layer as progressive enhancement, `pdf`/`static-card` from the same renderer, with `hybrid` = website + PDF. `video` waits on a server render pipeline and L-39a. The current repo has **no product frontend or server renderer yet** (PHASE6-PLAN §0 G11: no `apps/web`, `apps/studio` etc.; only `apps/api`, `apps/worker`, `packages/*`), so "ship" here means "the stack called for by ADR-001/ADR-003/ADR-015 supports it", not "built".

---

## 3. Anatomy of a template package (feeds ADR-003)

ADR-003 defines a version as three parts: `template.json` (manifest), `schema.json` (JSON Schema for event data), `assets/` (images, fonts, audio, optional GLB — content-hash referenced). The 143-model schema already has the landing tables: `template_versions.manifest jsonb`, `data_schema jsonb`, `languages text[]`, `styles text[]`, `tiers text[]`, `perf_budget jsonb`, `content_hash`, `patch_compatible`; `template_assets` (kind, storage_key, content_hash, bytes, mime, license_id); `licenses`; `template_qa_runs` / `template_qa_findings`; `template_music_defaults` + `music_tracks`; `templates` + `template_categories` + `template_category_links`; commerce `products` / `product_prices` / `entitlements`; event-side `invitations` / `invitation_drafts` / `invitation_versions`.

### 3.1 Field-by-field mapping

| Package field (ADR-003 / TPL-ENGINE-1) | What it holds (example from our current pilot pack) | Where it lives today | Gap / note |
|---|---|---|---|
| Identity & version | `id`, `slug`, `semver`; manifest is immutable once published | `templates.slug`, `templates.status`, `templates.current_version_id`; `template_versions.semver/status/manifest` | none |
| **`kind`** (`web2d \| web3d \| video \| pdf \| hybrid`) and **`formats[]`** | Which outputs the template offers; filters in marketplace (FR-REN-13) | **Only inside `template_versions.manifest`** proposal; `tiers text[]` today is the capability tier (`3d-high/3d-low/2d/static`), not format | **No dedicated column**; the 143-schema has no format/kind field; a filterable column or reference table needs an ADR-003/data-model ruling before marketplace filters (do not silently add) |
| Categories | `category[]` — wedding, engagement, birthday, … | `template_categories` + `template_category_links` (reference tables, admin-managed); `template_versions.styles text[]` | none |
| Languages | `languages[]`; actual template copy per language | `template_versions.languages text[]`; `languages` registry; `translation_entries(namespace,key,language_code,version,status)`; `name_transliterations` for names | **No template-copy namespace convention** defined yet; propose `namespace = template:<id>:<semver>` |
| Styles | `styles[]` (e.g. royal, floral, minimal) | `template_versions.styles text[]` | none |
| Capability tiers | `tiers {3d?, 2d, static}` or tier list | `template_versions.tiers text[]` ("3d-high" \| "3d-low" \| "2d" \| "static" per schema comment) | ADR-003's `tiers {3d?,2d,static}` vs ADR-015's four tiers — manifest must record the four-tier mapping |
| **Sections** | ordered list of registry section ids, optional-section list, allowed order rules; Rajmahal pack: `sections: [cover, hero, letter, countdown, scratch, couple, story, family, ceremonies, gallery, venues, rsvp, blessings, memories, shagun, contacts, finale]`, `sectionsOptional: [countdown, scratch, couple, story, family, gallery, venues, blessings, memories, shagun, contacts]` | in manifest jsonb (proposal); runtime component registry in `packages/template-runtime` (not built yet) | ADR-003 requires sections come from a **registered, versioned component library**; registry does not exist yet (TPL-ENGINE-1/next card) |
| **Slots / typed personalisation** | `{{guest.first_name}}`, `{{guest.name_in_script}}`, `{{event.title}}`; fallback text, max length, escaping; long/short/Indic/emoji QA | `template_versions.data_schema jsonb` (JSON Schema generated from zod); host content `invitation_drafts.content jsonb`, snapshots `invitation_versions.content jsonb`; guest fields from `guests`, `guests.salutation`, `name_transliterations.output_text` | data_schema exists as a column; **no canonical slot vocabulary yet** (proposal in §3.2) |
| Theme tokens | Palette roles: maroon/maroonDeep/blue/blueDeep/emerald/emeraldDeep/gold/goldSoft/ivory/ink/rose/night; fonts: display/script/caps + per-language faces (hi, mr, gu, bn, ta, te) + ui stack; surface geometry: `coverOpening {x,y,w,h,archRadius}`, `frames.jharokha/portraitFrame {ratio,hole,bleed}`, `parchmentFrame {ratio,slice,pad}`, `scroll {rodRatio,bodyTop,bodyBottom,bodySide}` | manifest jsonb `theme` (proposal); prototype `rajmahal.json` top-level fields (`palette`, `fonts`, `coverOpening`, `frames`, `parchmentFrame`, `scroll`) | Real template manifest should nest these so R-1 theming is data; fonts must reference `template_assets` FONT rows + `licenses` |
| Motion presets | `coverWaitSec 4`, `doorsSec 1.7`, `coverFadeSec 0.9`, `petals 22`, `petalFallSec [7,13]`, `toranSwaySec 6`, `scrollUnrollSec 1.1`, `revealSec 0.9`, `scratchClearShare 0.45`; variant: `layer3d {ringsSec, holdSec, fadeSec, ringScale, ringY, petals, petalsSec}` | manifest jsonb `motion` (proposal); prototype `motion` + `invite/config.json` `formats.layer3d` | Reduced-motion values must be a preset field (ADR-015 §6) |
| Variations | colour variations: `maroon` (default), `sapphire`, `emerald` with `swatch` + partial `palette` override; host selects one (FR-REN-04) | manifest jsonb `variations[]`; event choice in draft `content.variation` | none |
| Performance budget | JS/asset limits per tier; e.g. 2D JS ≤150 KB gz, total ≤600 KB before interaction; 3D mid ≤1.5 MB/high ≤4 MB; fonts ≤120 KB/script | `template_versions.perf_budget jsonb` | none |
| Music default | template default track (`dawn` / `festive` generated presets in the pilot; real product = `music_tracks` row); host may change; mute button | `template_music_defaults (template_version_id, music_track_id, start_offset_ms, volume_bps, fade_in_ms)`; `music_tracks (license_id NOT NULL, status APPROVED/BLOCKED…)`; `event_music` (TEMPLATE_DEFAULT / HOST_CHOICE / NONE) | Prototype's browser-generated tracks are not recordings and have no `music_tracks` row; real templates need licensed tracks (L-5) |
| Assets | `art` key→path map: cover wall, doors, seal, hero palace, toran, petal, parchment, jharokha, gold foil, portrait frame, scroll rod, velvet, 5 function vignettes (haldi/mehndi/sangeet/wedding/reception), courtyard, night palace finale, peacock, divider, corner filigree, pattern tile; 3 SVG macro-defences | `template_assets (template_version_id, kind IMAGE/FONT/AUDIO/MODEL_GLB/PREVIEW_IMAGE/PREVIEW_VIDEO, storage_key, content_hash, bytes, mime, license_id)`; object storage referenced by content hash | `AssetKind` has no PDF/ SVG-specific kind (SVG can be IMAGE); no event-level video/PDF render table (DATA_MODEL §13 "video templates and renders not modelled yet") |
| Licences | per asset/ font/ music: source, terms URL, allowed use, attribution, expiry | `licenses` (source, terms_url, allowed_use, attribution, expires_at); `template_assets.license_id` (NOT NULL for publishable kinds — MR-10 gate); `music_tracks.license_id NOT NULL` | **No structured clearance flag**: for OD-29/OD-35 third-party art `allowed_use` text must carry "third-party · owner-authorised · not licence-clean — local prototype only"; publish gate needs a machine-readable clearance state (proposal: field or convention — needs ADR-003 ruling) |
| Preview media | cover image, preview video, live demo | `template_assets` PREVIEW_IMAGE / PREVIEW_VIDEO; `GET /templates/{slug}/preview-data?variation&locale`; `templates.is_featured/featured_rank/editorial_pick/trending_score` | none |
| QA | automatic QA matrix + defect report per version; latest run PASSED required to publish (L-6) | `template_qa_runs (template_version_id, matrix jsonb, status QUEUED/RUNNING/PASSED/FAILED/ERROR…)`; `template_qa_findings (run_id, check_type, context jsonb, severity BLOCKER/MAJOR/MINOR/INFO, message, artifacts jsonb)` | Runner/report not built yet (prototype has dev scripts only, L38-GAP-LIST A8) |
| Publishing workflow | draft → validating → QA → approved → published → retired; approver ≠ submitter; canary | `template_versions.status` enum; `approved_by`, `published_at`; endpoints `POST /admin/templates…validate / submit-qa / approve / reject / publish`; audit log | none |

### 3.2 Proposed canonical slot vocabulary (PROPOSED — feeds TPL-ENGINE-1; not a decision)

| Slot group | Slots (typed, with fallback) | Source today |
|---|---|---|
| Couple | `couple.groom.name`, `couple.bride.name`, `couple.groom.full_name`, `couple.bride.full_name`, `couple.initials`, per-language overrides (`i18n.<lang>`) | `invitation_drafts.content` / `invitation_versions.content`; `events.title`; prototype `EventData.groom/bride` |
| Families | `families.groom[].{role,names}`, `families.bride[].{role,names}`, `families.text` | draft content jsonb; prototype `familyMembers` |
| Functions | `ceremonies[].{id,name,kind,startsAt,venue,dressCode,vignette,art}` | `ceremonies`, `venues`, `events`; prototype `EventItem` |
| Story | `story[].{when,title,text,photo}` | draft content jsonb; prototype `story[]` |
| Venues/contacts | `venues[].{name,address,mapsUrl}`, `contacts[].{name,role,phone}` | `venues`; draft content jsonb |
| Media | `gallery[]` (asset ids; preview only to guests) | `media_items`; draft `assets[]` |
| Gifts / RSVP | `shagun.{upi,payee}`, `rsvpBy`, `blessingApproval`, `privacy/passcode` | `host_upi_payees`, `invitations` columns, draft content |
| Music / look | `music.trackId \| templateDefault \| none`, `variation`, `order[]`, `hidden[]` | `event_music`, draft content; FR-REN-04 |
| **Per-guest** | `guest.first_name`, `guest.full_name`, `guest.name_in_script`, `guest.salutation`, `guest.locale`, `guest.group`, `guest.ceremony_ids[]`, `guest.rsvp_state`, `guest.party_size`, `viewerIsHost` | `guests`, `name_transliterations`, `guest_ceremony_access`, `guest_links`, `rsvps`, `/v1/guest-view/{token}` |

The runtime rule for per-guest composition is already decided: only the ticked ceremonies' sections are rendered, the scroll timeline is rebuilt without gaps, and excluded ceremonies' sections **and assets are never fetched** (ADR-003 Amendment 1; FR-REN-09 lists HTML, API payload, OG card, cache entry and signed-asset list).

### 3.3 What is missing from the 143-model schema for the formats (flag, do not invent)

1. **Format/kind is not a column.** `template_versions` has `tiers` but no `kind` or `formats[]`. A manifest-only field cannot support a marketplace format filter/index cleanly; needs an ADR-003 amendment (field or reference table) before P6-28 builds filters.
2. **No event-level render/artifact table.** DATA_MODEL §13 lists "video templates and renders (OD-13)" as not modelled; a video/PDF output per event/version has no table yet (storage key, bytes, hash, status, template_version_id, invitation_version_id, format).
3. **No structured licence clearance state.** `licenses.allowed_use` is free text; OD-35/OD-29 third-party files need a publish gate that can distinguish "third-party, owner-authorised, local only" from "licence-clean for public use". Proposal needs a ruling.
4. **Format sale model (L-39a).** `products.kind` in schema has `TEMPLATE_LICENSE`, `MEDIA_DOWNLOAD`, `BUNDLE`; `entitlements.kind` has `TEMPLATE_LICENSE, GUEST_CAP, NO_WATERMARK, MEDIA_DOWNLOAD, PREMIUM_FEATURE`. There is no format-specific entitlement; if formats are sold apart, mapping needs a decision; if included with a template purchase (3-in-1), one `TEMPLATE_LICENSE` covers the event (OD-01a) and nothing new is needed for the web/PDF pair.
5. **Template copy translations** need a `translation_entries` namespace convention (proposal in §3.1).
6. **QA runner/defect report** exists as tables only; the runner and publish gate are not built (L38-GAP-LIST A8).

---

## 4. Copy path (OD-35) — how third-party template design and artwork come in

### 4.1 What the owner decided, in his words

- **OD-35 (2026-12-15):** *"mujhe abhi dusro ki templates copy kr ke apne platform pr run krwani hai or vo templates har ek host or guest ke liye personally customized bhi ho sake. unke design or art work copy krna hai or customization platform apna rakhna hai. or dhiyan rahe UI/UX premium ho or template purchasing steps bhot chote or simple ho."*
- **Recorded in OWNER_DECISIONS:** copying third-party template **design and artwork** onto the platform is authorised; this **supersedes L-38's "original art" for the templates** and carries the same risk already recorded in OD-29 — **third-party · owner-authorised · not licence-clean**; **public launch still needs own/licensed art (ART-2) or the owner's explicit acceptance**; the **customisation layer (per-host and per-guest) is ours**; UI/UX premium; buying very short and simple.
- **OD-29 (2026-12-13)** already records the same status for the loveinvite prototype art (30 files, manifest rows marked "third-party · owner-authorised (OD-29) · not licence-clean"; local prototype only; logo/wordmark, copy and code excluded; deployment cards must not promote an edge with third-party art).
- **OD-28 (2026-12-08)** is the earlier caution: per-item written permission + lawyer's view (OQ-13) before copying; OD-29 explicitly overrode its "lawyer first" condition for that prototype, and OD-35 now authorises template designs/artwork generally. **OQ-13 (lawyer) is still open in `OWNER_QUEUE.md`.** This is a record of the facts, **not legal advice**.

### 4.2 What is technically copied vs what must be rebuilt

| Layer | Copy or rebuild? | Detail |
|---|---|---|
| **Layout / composition** | **Copy** (owner-authorised design) | Section order, screen sequence, opening metaphor, geometry (arch opening box %, frame ratio + hole box + bleed, scroll rod/body ratios), element placement. Captured as measurements, re-expressed as our manifest data (sections list, geometry tokens). |
| **Artwork** | **Copy** (owner-authorised, not licence-clean) | Painted covers/backgrounds, frame art, stickers, textures, vignettes, dividers/patterns. Downloaded one at a time into a quarantine folder, content-hashed, Defender-scanned, manifest row with source URL + bytes + sha256 + pixels + date + rights = *third-party · owner-authorised (OD-35) · not licence-clean*. |
| **Motion timings** | **Copy** (mechanics/timings) | Gate wait, doors duration, fade, petal count/fall range, scroll unroll, reveal, scratch clear share, 3D layer beats. Stored as our motion presets; re-coded with our stack. |
| **Colour roles / typography roles** | **Copy the role structure; licence the fonts** | Palette roles (ground/deep/accent/ink/soft) and role-based type scale are data. Fonts themselves must be OFL (e.g. Cinzel, Cormorant Garamond, Great Vibes, Playfair Display, Montserrat, Poppins, Italiana are open-source per LOVEINVITE-SPEC-V2 §2) or licensed; never copy a font file without a licence row. |
| **Music** | **Do not copy; licence or use library** | Template default music must come from the licensed, copyright-free `music_tracks` library (L-5, ADR-003 Amendment 1); host can change it; guest mute. New tracks need `license_id` + `licence_check_result`. |
| **Code (HTML/CSS/JS/React, shaders, SVG source)** | **Rebuild — never copy** | A template never ships arbitrary JavaScript (ADR-003) and is data only; the renderer, section components and engine are ours. Reading a public stylesheet to learn timings is what LOVEINVITE-SPEC-V2 did; copying it into the build is forbidden (LOVEINVITE-SPEC-V2 §6). |
| **Copy / text / names** | **Never copy** | OD-29 excludes copy; website copy is ours/truthful. (Template names and couple names inside artwork pixels must not be lifted into our copy — MANIFEST §Build-integration notes.) |
| **Logo / wordmark** | **Never theirs** | OD-28/L-31: name and logo are ours; OD-29 excludes their logo/wordmark. |
| **Purpose-built extras (countdown, scratch, RSVP, shagun, gallery, per-guest composition, languages, transliteration, share links, analytics)** | **Ours — rebuild in our engine** | The customisation layer stays ours (OD-35); every template uses the same engine features. |

### 4.3 Technical copy path, step by step (PROPOSED pipeline; no art copied in this research card)

1. **Reference capture** (read-only, no download): URL + date + viewport; screenshots; DOM text note for structure; measured geometry & timings (LOVEINVITE-SPEC-V2 is the model: per-section outerHTML read, computed styles, resource list, timing table).
2. **Asset inventory**: list only the image/font/music URLs the page actually paints; exclude logo/wordmark, copy, code, their high-res download variants unless needed.
3. **Quarantine download** (one file at a time, trusted source, HTTPS 200): save outside `public/`; record source URL, bytes, sha256, dimensions, date; **Defender `MpCmdRun -Scan -ScanType 3`**; manifest row (`ASSET-MANIFEST.md`) with rights string *third-party · owner-authorised (OD-35) · not licence-clean* (the ART-1B procedure is the precedent: 30 files, 32/32 scan clean, rows in `prototype/love/public/art/MANIFEST.md`).
4. **Rebuild as a template package** (ours): manifest (id/slug/version/kind/sections/theme tokens/motion presets/variations/languages), `data_schema` (slots), section composition using the registered section library, geometry tokens measured in step 1; art referenced by content hash; no third-party code.
5. **Licence/risk registration**: `licenses` row per asset/source with `allowed_use` = the OD-35 risk text (not licence-clean, local/prototype only); `template_assets.license_id` points to it; template flagged **not publishable to public** until cleared.
6. **Publish gate**: the licence check (FR-REN-12) blocks publication when the record is not licence-clean; OD-29/OD-35 say public launch needs **ART-2 own artwork** or a licence or the owner's explicit acceptance. Deployment cards (P5-14/15/16) must not promote an edge with third-party art.
7. **Replacement path (ART-2)**: the same manifest/section contract accepts our own painted art; swapping art files by content hash must not require a template rewrite — that is the test that the package is truly data.

**What OD-35 does not change:** the templates section stays **INCOMPLETE (L-39)**; L-31's faith-neutral rule applies to the main marketing site only — templates keep their own religious/cultural symbols (L-31 scope); no legal advice is given here and counsel's view (OQ-13) remains open.

---

## 5. Customisation layer (ours) — host-side and per-guest

**Principle:** the template supplies art, look, motion and which sections exist; **our engine** supplies everything a host or guest touches — the studio, validation, per-language copy, music choice, per-guest composition, RSVP/shagun/gallery, share links. "The template never contains business logic" (TPL-ENGINE-1; ADR-003).

### 5.1 Host-side (event-level) model

| Host control | What changes | Stored in (today) | Template or ours? |
|---|---|---|---|
| Buy/bind template | `template_id` + purchased version; one purchase = one event incl. all functions (OD-01a) | `entitlements (kind=TEMPLATE_LICENSE, template_id, purchased_template_version_id, event_id)`; `invitations.template_id` | ours |
| Colour variation | palette override entries only (art unchanged) | draft `content.variation`; template `variations[]` must whitelist ids | template defines; host picks |
| Names / families / story / contacts / venues / ceremony details | text, dates (UTC + timezone), maps URL (https allow-list), dress code, vignette choice | draft content jsonb validated by `data_schema`; `ceremonies`, `venues` | template slots; ours validates |
| Sections on/off & order | which optional sections show and in what order; opening/hero/closing fixed by template | draft `content.hidden[]`, `content.order[]`; `sectionOrder()` rule (prototype) | template allows; host chooses; engine composes |
| Music | template default / another library track / off; mute always shown to guest | `event_music (source TEMPLATE_DEFAULT\|HOST_CHOICE\|NONE)`; `template_music_defaults` | ours library; template default |
| Languages | event languages (launch: 7, OD-10), main language first; per-language overrides | draft `content.langs[]`, `content.i18n{}`; `languages` registry; `translation_entries` | ours |
| Photos / assets | cover, gallery, story photos (upload scan pipeline) | `media_items`; draft `assets[]` | ours |
| RSVP / blessings / shagun settings | deadline, openness, passcode, UPI payee, presets | `invitations` columns; `host_upi_payees`; draft content | ours |
| Publish | immutable `invitation_versions` snapshot; link lifetime computed live; free edits until link ends (OD-01c, L-1) | `invitation_versions` (content, content_hash), `invitation_drafts` (autosave, If-Match, revisions) | ours |
| Formats | whether PDF/video outputs are requested/downloaded | (no table yet — §3.3 gap) | ours output adapters |

### 5.2 Per-guest model (personally customised for every guest)

| Per-guest field | Example | Source | How the renderer uses it |
|---|---|---|---|
| Name | `first_name`, `last_name`, `display_name` | `guests` | `{{guest.first_name}}` in the invitation card/hero; greeting |
| Name in the invitation's script | Hindi/Marathi/Gujarati/Bengali/Tamil/Telugu form; host can correct | `name_transliterations (output_text, method AI/DICTIONARY/HOST_OVERRIDE)`; `GET/PUT …/transliterations/{script}` | `{{guest.name_in_script}}`; fallback to Latin name |
| Salutation | "Shri", "Smt", family greeting | `guests.salutation` | opening line ("Priya ji, aapko…" precedent in the pilot) |
| Language | guest's locale | `guests.locale`; `guest-view.locale` | words + script fonts + number/date formatting; switcher |
| Function ticks | which ceremonies this guest may see | `guest_ceremony_access`; `PUT/POST set-ceremonies` | **composition**: only ticked sections rendered; unticked ceremony data/assets never fetched (FR-REN-09) |
| Group / party | household or custom group; party size | `guest_groups`, guest `party` in prototype | RSVP wording / group link / seats (design choice) |
| RSVP / interactions | current RSVP per ceremony, blessings, shagun declared, gallery likes | `rsvps`, `blessings`, `shagun_ledger`, `media_likes` | guest page state; thank-you/memories only for interacting guests (L-4) |
| Viewer flag | `viewerIsHost` (host hint cookie) | computed from `ih_vh` cookie (L-27) | switches gallery to locked host view; grants nothing |

Everything above is fed by one payload, `GET /v1/guest-view/{token}` (`firstName`, `nameInScript?`, `salutation`, `group?`, `ceremonies[]` ticked only, `rsvp{state,deadline}`, `blessingsEnabled`, `shagunEnabled`, `galleryEnabled`, `musicEnabled`, `locale`, `viewerIsHost`), with the cached shell holding no guest-specific data (P6-08; ADR-002).

### 5.3 What stays ours on top of any copied template

Engine + renderer, section registry + component versions, data schema + typed slots + escaping/max lengths, studio edits with If-Match revisions and publish, per-guest composition + transliteration, 7 launch languages + fonts per script, music library + licence checks + mute, asset pipeline (hash/manifest/scan/licence), QA matrix + defect report, marketplace preview/demo, purchase → entitlement → event pin, share links + WhatsApp tap queue, RSVP/blessings/shagun/gallery, analytics/growth hooks. **Nothing in the template package can execute code or touch money/identity.**

---

## 6. Purchase UX — the shortest buying flow (owner: "bhot chote or simple")

### 6.1 What the market does (measured step counts, 2026-12-15)

| Site | Steps to buy | Signup wall before seeing preview? | Free preview before paying? |
|---|---|---|---|
| Invitima | 4: Register → Claim link → Customise → Publish & share | Register is step 1, but "free 7-day draft preview, no credit card" | yes |
| InviteForYou | 3: Pick design → Make it yours → Share on WhatsApp | no | preview any design |
| MyNimantran | 3: Pick design → Add details → Download & share | no (no login at all) | yes, edit/preview free |
| PixerInvite | 3: Choose design → Add details → Download & share | no | yes, no sign-up |
| TapToPromise | 3: Pick design → Add details & photos → Share one link | create flow; demos open without account | live demos |
| Saath | 4: Pick design → Add names/date → confirm email → send | no sign-up to watch | yes |
| Digital Invite | 4: Choose → Pay → Edit → Share | preview before pay | yes |
| Occavia | build → preview free → pay when you publish | no | yes |
| ShubhLink | edit & preview free → pay to download/share | no | yes |
| Piklo 3D (snippet) | create free → pay once to publish (₹800) | no | yes |
| Aira | 4: Choose template → Fill details → Share → Track RSVPs | not stated | not stated |
| Everafterly | 4: Choose design → Check out → Design in studio → Publish & invite | checkout creates account | designs have live demo |
| Veiloria | choose plan/design → pay → designer builds 7–14 days (approval) | yes (pay before design) | live demos |
| loveinvite.in | choose design & plan → guided briefing → private draft review | pay before briefing | — |

**Read:** the shortest measured flows are **three steps with preview-first and no login before payment**; Indian self-serve tools let you design and preview free and pay only at download/publish. Designer-led services are slower by nature (proof → revisions).

### 6.2 PROPOSED flow for InvitationHub — **3 screens, no account wall, preview first** (proposal only; product logic needs the owner's decision)

**Screen 1 — Choose.** Marketplace card or template page opens a live demo (the real invitation with sample names, music, mobile/desktop toggle, "Reduce motion" switch — FR-MKT-04). One primary button: **"Use this design"**; price (server-computed, honest) is visible beside it. No sign-up; filters/page state only.

**Screen 2 — Make it yours (quick).** One screen, four required fields only: **bride/groom names** (or host + event title for other occasions), **date**, **city/venue**, **language**; optional one-tap colour variation. Live invitation preview beside/below updates as they type (same renderer). Sticky bottom bar: total price **and** "Continue to pay". A quiet link: **"More details later in the studio"** — family, story, ceremonies, photos, music and section order are not in the purchase path.

**Screen 3 — Pay & go live.** One page: one-line summary (template, event, price, what is included); email field (receipt + link; this is the account identity); payment via the gateway combo (UPI first; Cashfree primary/Razorpay secondary per OD-23, one-click switching is admin-side); one primary button **"Pay ₹…"**. On success: **link live immediately**, with WhatsApp share (copy prepared message / `wa.me`), QR and "Open studio". Account is created/attached from the email (magic link or set password later — login methods remain L-15 email/password/magic-link + Facebook).

**After purchase (not a purchase step):** Share sheet + optional studio. Free edits until the guest link lifetime ends (OD-01c); 7-day refund window only if no link was sent (BR-08, admin setting); GST invoice automatic (FR-PAY-08).

**Rules the flow must keep:**
- price, discount and taxes computed by the server from `product_prices`/quote, never in the client (money is server-truth; BR-01…09);
- no fake reference price, no resetting timer, no fake stock (L-8; the 30-day reference low is real, BR-101);
- one purchase covers one event and all functions (OD-01a); guests unlimited at launch (OD-01b);
- every word/toggle/language admin-managed (R-1); WCAG 2.2 AA; 7 languages; works in WhatsApp in-app browser (mobile-first);
- if "3-in-1" is promised at checkout, the included formats must actually be built and downloadable; **which formats are included/sold apart is OPEN (L-39a)**.

**Premium look notes (measured bar: LOVEINVITE-SPEC-V2 + the market pages above):**
- the **template's own art is the hero** of screen 1 and 2 — full-bleed cover, phone mockup/coverflow like loveinvite.in (5 visible 471:1022 covers, centre raised ~1.06) and Invitima's "real screens from live invitation websites, not mockups";
- one accent colour pulled from the template palette; quiet cream/dark ground; serif display + clean body type roles; hairline borders (the measured loveinvite bar: cream `#FAF6F0`, ink `#2D1407`, wine `#59262F`, gold `#B08D57`, hairline `#ebdcc8`);
- motion small and meaningful (150–400 ms snaps, one tap-to-open demo), never blocking, reduced-motion respected;
- payment screen: single column, large legible price, no badge clutter, no dark patterns, visible "secure payment", invoice line, support contact; confirmation screen shows the live link + WhatsApp share + QR as the main visual;
- tap targets ≥ 24×24 CSS px (FR-REN-10 for mute; apply to all), accessible names, keyboard reachable.

---

## 7. Recommended next cards for the engine (ih-chief creates — none created by me)

**Already on the board and READY:** `TPL-ENGINE-1` `t_f2a4b731` — contract v0 + renderer + per-host/per-guest customisation layer (P6-03, any template kind). It is the right first card; this report is its input (§2, §3, §5). Do **not** create a duplicate P6-03 card. Sequence proposal:

| Order | Proposed card title | Goal / deliverable | Depends on | Gate |
|---|---|---|---|---|
| 1 | **TPL-ENGINE-1** (`t_f2a4b731`, exists) | Package contract v0 (manifest incl. `kind`, `data_schema`, sections/slots, per-guest fields), fixture renderer, customisation layer, a short `ENGINE.md` note to be created by that card (new file); fixture only, no real/third-party art | — | none (fixture) |
| 2 | **TPL-ENGINE-2 — section registry v1 + theme tokens v1** | Registered, versioned section components: cover/gateway, hero, invitation letter, countdown, scratch-reveal, couple, family, story, ceremonies (scroll/card per function), gallery, venues/map, RSVP, blessings, shagun, contacts, finale; theme token schema (palette roles, fonts per script, geometry tokens, motion presets incl. reduced-motion); a11y per section; tests + snapshot | TPL-ENGINE-1 | none |
| 3 | **TPL-ENGINE-3 — format adapters: PDF/print card + static card image** | Same content JSON → A5/A4 print-ready PDF (browser print CSS first, embedded/subset fonts, 300 dpi art check) + 1080×1350/1920 card image; one template proves web + PDF from one customisation; no sale model assumed | TPL-ENGINE-1, TPL-ENGINE-2 | L-39a for contents/sale; architect ruling for `kind`/`formats` field (§3.3-1) |
| 4 | **TPL-ENGINE-4 — per-guest composition + language/transliteration hardening** | Per-guest payload → renderer: name in script, salutation, locale, ticked-only ceremonies; network-capture test that unticked ceremony data/assets never reach browser; 7 languages × script fonts × long/short names; reduced motion; bundle budget | TPL-ENGINE-1, TPL-ENGINE-2 | OD-10 languages; fonts/licences |
| 5 | **TPL-ENGINE-5 — template asset intake + licence gate + QA runner** | Asset pipeline (quarantine → sha256 → Defender → manifest row → `template_assets` + `licenses`), licence-clearance state, publish gate hooks; QA matrix runner writing `template_qa_runs`/`template_qa_findings` (devices, in-app browsers, 7 languages, long/short names, slow network, ceremony combos, budgets, licence check) | TPL-ENGINE-1; P6-28 (admin workflow) when it unblocks | L-6; FR-REN-12; ART-2 path; OD-35 rights convention |
| 6 | **TPL-COPY-1 — copy-path pilot: one owner-named reference template as our data package** | Follow §4: capture/measure → quarantine art (OD-35 rights rows) → rebuild as manifest/sections on our engine → local-only, never public, no code/copy/logo; demonstrates the copy path end-to-end; owner sees the running thing before any build (F-020) | TPL-ENGINE-1/2; owner's per-template choice (OQ-12) | OQ-12/L-39a; OD-35 gate; ART-2 before public |
| 7 | **TPL-MARKET-2 — marketplace preview + 3-screen purchase prototype** | Live preview/demo (phone/desktop, music, reduce motion), server-price display, 3-screen flow of §6 as a running prototype for the owner to see; input to P6-15 | TPL-ENGINE-1/2; P6-15 scope | F-020; owner sees it first; price values (N-8) |
| 8 | **TPL-VIDEO-1 — video render spike (behind flag, later)** | Offline render: template data + event data → 9:16 1080×1920 MP4 with licensed audio; job/worker, file sizes, WhatsApp copy; stays disabled until L-39a and FR-REN-08 say so | TPL-ENGINE-3/5; worker pipeline | **L-39a OPEN** (video contents/release/price); DATA_MODEL §13 tables |

**Decision requests ih-chief should put to the owner (OQ-12/L-39a, one at a time, with recommendation):**
1. Which formats ship in which release: 2D website first, PDF card next, 3D full templates and video later? (FR-REN-13 already says release open.)
2. Are formats sold together in one price (3-in-1 like Invitima/PixerInvite) or separately? (OD-01a says one purchase = one event; sale model is open.)
3. What a video template contains (length, 9:16, music, per-function scenes, per-guest or per-event) and what a PDF contains (single card vs multi-page with all functions/photos; print sizes).
4. 3D level: 3D layer on web-2D templates (progressive) vs full real-time 3D templates at launch?
5. Which third-party template(s) to copy first (per-template owner approval; local-only until ART-2/licence; templates keep their own religion/culture symbols, L-31 scope).

---

## 8. Evidence index (captures, URLs, statuses, files)

All captures in `C:\Users\sagar\Downloads\ih-worktrees\tpl-research-evidence\`; bytes + sha256 for all 86 capture files are in `CAPTURE-MANIFEST.md` there (the manifest itself is the 87th entry). Fetched **2026-12-15** (UTC).

| Site / URL | HTTP | Raw capture | Text extract | Screenshot | Notes |
|---|---:|---|---|---|---|
| `https://invitima.com/templates` | 200 | `invitima_templates.html`; DOM cards `invitima-templates-cards.json` (30 links) | `invitima_templates.txt` | (header shot seen in browser; not saved separately) | browser + curl; `web_extract` blocked |
| `https://invitima.com/templates/royal-gateway` | 200 | `invitima-royal-gateway.html` | `invitima-royal-gateway.txt` | `shot-invitima-royal-gateway.png` | headless main thread froze on the live demo; screenshot + HTML used |
| `https://invitima.com/pricing` | 200 | `invitima_pricing.html` | `invitima_pricing.txt` | — | |
| `https://invitima.com/` | 200 | `invitima_home.html` | `invitima_home.txt` | — | |
| `https://loveinvite.in/` | 200 | `loveinvite.html` | `loveinvite.txt` | — | plus `docs/orchestration/LOVEINVITE-SPEC-V2.md` (2026-12-13) |
| `https://invitostudio.com/pricing` and `/features/3d-wedding-invitations` | 200 | `invitostudio.html`, `invitostudio3d.html` | `.txt` | — | |
| `https://airainvites.com` | 200 | `airainvites.html` | `airainvites.txt` | — | |
| `https://everafterly.com.au/animated-wedding-invitations` | 200 | `everafterly.html` | `everafterly.txt` | `shot-everafterly.png` (browser wall) | browser showed "Checking your browser" |
| `https://taptopromise.com` | 200 | `taptopromise.html` | `taptopromise.txt` | `shot-taptopromise.png` | |
| `https://pixerinvite.com/wedding-invitation-video` | 200 | `pixerinvite.html` | `pixerinvite.txt` | `shot-pixerinvite.png` | |
| `https://mynimantran.in/wedding-invitation` | 200 | `mynimantran.html` | `mynimantran.txt` | `shot-mynimantran.png` | |
| `https://saath.studio/wedding-invitation-video` + `/pricing` | 200 | `saath.html`, `saath_pricing.html` | `.txt` | `shot-saath.png` | |
| `https://shubhlink.com/pricing` + `/` | 200 | `shubhlink.html`, `shubhlink_home.html` | `.txt` | — | page says updated 15 Dec 2026 |
| `https://shaadimode.com/templates` | 200 | `shaadimode.html` | `shaadimode.txt` | — | page says updated 4 Dec 2026 |
| `https://occavia.com/templates` + `/pricing` | 200 | `occavia.html`, `occavia_pricing.html` | `.txt` | — | |
| `https://veiloria.app/pricing` | 200 | `veiloria.html` | `veiloria.txt` | — | |
| `https://digitalinvite.in/templates` + `/cards` | 200 | `digitalinvite_templates.html`, `digitalinvite_cards.html` | `.txt` | — | |
| `https://inviteforyou.in` | 200 | `inviteforyou.html` | `inviteforyou.txt` | — | |
| `https://pikaaso.com/wedding-reception-invitations` + product | 200 | `pikaaso.html`, `pikaaso_product.html` | `.txt` | — | SeeMyMarriage listing; product page = 3D Shiva–Parvati wedding invitation video (MP4 by email, 2 business days; watermark removal 16 USD); no price in the captured text |
| `https://www.evatril.com/video-invitation` | 200 | `evatril.html` | `evatril.txt` | — | prices dated 15 Dec 2026 on page |
| `https://invifest.com/pricing/` | 200 | `invifest_pricing.html` | `invifest_pricing.txt` | — | ₹2,499–₹15,999, 43 designs |
| `https://gulabicard.in/` | 200 | `gulabicard.html` | `gulabicard.txt` | — | from ₹999–₹1,999 |
| `https://myinvitations.io/wedding/pdf/` | 200 | `myinvitations_pdf.html` | `myinvitations_pdf.txt` | — | 60+ PDF designs from ₹59 |
| `https://www.paperlesspost.com/pricing` | 200 | `paperlesspost.html` | `paperlesspost.txt` | — | Coins per recipient |
| `https://www.evite.com` | 200 | `evite.html` | `evite.txt` | — | free + Pro $249.99/yr |
| `https://www.canva.com/invitations/templates/` | 200 (2nd try) | `canva_invites.html` | `canva_invites.txt` | — | first try 403 |
| `https://www.greenvelope.com/pricing` etc. | **403** | `greenvelope*.html` (error page bytes) | `greenvelope_cost.txt` (blocked stub) | — | **snippet-only facts** from Greenvelope's own indexed pages (25 Oct 2026) |
| `https://joy.com/` | **000** | — | — | — | unreachable 2026-12-15 — unverified |
| `https://invitio.io/` | 200 | `invitio.html` (5 KB, JS shell) | `invitio.txt` (68 B) | — | text not extracted (client-rendered); not used in §1 |

**Commands run for this report (representative):**
- `curl -sL --max-time 30 -A "<browser UA>" -w "%{http_code}" <url> -o <file>` — all statuses in the table above (output pasted in the card comment).
- `python html2txt.py <files…>` — text extracts in the evidence folder.
- `sha256sum`, `wc -c` — rows in `CAPTURE-MANIFEST.md`.
- Browser: `new_tab("https://invitima.com/templates")`, DOM link extraction (30 template links → `invitima-templates-cards.json`), `capture_screenshot()`; screenshots for taptopromise / pixerinvite / saath / mynimantran / everafterly.

**What this report does not prove:** sales volumes or "best-selling" claims (marketing text only); conversion rates; which template a given site considers its top seller; prices in currencies not shown; the content of pages behind sign-in (e.g. ShaadiMode's "122 more designs"); any legal conclusion (counsel OQ-13 open). No third-party art, font, audio, model or code was copied into the repo by TPL-RESEARCH-1.

*Research only — card `t_65d5dbae`, ih-templates, 2026-12-15. The templates section remains **INCOMPLETE (L-39)**.*
