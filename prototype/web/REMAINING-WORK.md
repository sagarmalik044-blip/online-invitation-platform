# Remaining work: what is left and how each part will be done

Written 2026-12-06 at the owner's request ("mujhe ab aaghe ka sara kam btao kya kya baki hai or vo kese kese hoga"), after owner decision L-39 (the templates section is incomplete; templates in several formats). Sources, read for this file: `MASTER_BUILD_BIBLE.md` §3 (releases), §7 (deployables), §18 (infrastructure), §25 (phases and R1 work packages); `docs/orchestration/OWNER_DECISIONS.md` (OD-08, OD-13, L-24 to L-30, L-38, L-39); `docs/product/FUNCTIONAL_REQUIREMENTS.md` (FR-REN, FR-DL, FR-SOC); `prototype/web/NEXT_SESSION.md` §3; `prototype/web/L38-GAP-LIST.md`. Nothing here is decided by this file: each step that needs the owner says so.

## 0. Where the project stands

- **Phase 4 (Design), prototype.** The marketing website's Home is complete (English and Hindi, every tier). The templates marketplace and template pages exist. The Rajmahal pilot template, the host's studio and the marketplace's live demo are built and checked by scripts. Branch `claude/invitationhub-marketing-prototype-d523db` at `1a482e0`, with later work uncommitted; nothing merged into `main`.
- **The templates section is incomplete (L-39).** The owner has many corrections and will take it up later. "Built" in the gap list means made and checked by the scripts, not accepted by the owner.
- **The prototype is not the product.** It has no server: data lives in the browser, there is no login, no payment, no real guest links and no sending by the platform. The real product is built in Phases 5 to 10 (§3 below) as fresh code (Bible §25.1, Phase 5: "the new monorepo scaffold, fresh code, no migration"); the prototype is its design reference.

## 1. Waiting on the owner

| # | What | Why it waits |
|---|---|---|
| 1 | The corrections to the templates section (L-39) | The owner will list them when the section is taken up again |
| 2 | Template formats (L-39a): which release each format belongs to (3D, 2D, video, PDF); what a video template and a PDF template contain; sold separately or with the website invitation; the 3D level | Video invitations were deferred to R4 (OD-13) and PDF was not in the specs; R1's scope was fixed at the v1.0 freeze, so adding formats to R1 is the owner's call |
| 3 | Permission for four downloads, each named with its file, source, size and licence before it is fetched: a QR library, an XLSX library, a recorded copyright-free music track or library, fonts for Marathi, Gujarati, Bengali, Tamil and Telugu | Downloads of new files need the owner's word |
| 4 | Art 21, 22, 23 (round 3 of `art-briefs/rajmahal-prompt.md`) | Made by the owner in ChatGPT |
| 5 | The marketing site's open questions (`NEXT_SESSION.md` §3 step 4): P2-02 (DPR 2 on built-in GPUs), the header pills, the measuring methods A2-13, A2-17, A2-10, A2-22 (testimonials slot), A2-07 (a free-spinning wheel), the celebration section's surface, the asset items | Each is a visible change or a change to a measuring method |
| 6 | The owner's own checks: smoothness in their Chrome (B16), real phones (C07), a low-end Android inside WhatsApp (the Phase 4 exit) | Need the owner's devices |
| 7 | Lawyer and CA review (B-04, `docs/security/LEGAL_REVIEW_QUESTIONS.md`); the NPCI circular on UPI (ADR-007 A5) | Outside advice |
| 8 | Accounts for Phase 5, opened by the owner (never by the agent): Oracle Cloud (pay as you go), Cloudflare for both domains, Cashfree and Razorpay merchant onboarding (sandbox first) | Accounts, keys and money are the owner's |

## 2. Prototype work still to do (Phase 4, Design), and how

### 2.1 The host pays to download the guests' photos (what the owner asked to see)

- **Today:** guests add photos on the invitation (up to five each, likes with names, report, no download button). The host's studio shows them blurred and locked with the count and a disabled "Unlock and download all" ("Buying needs payment, which comes with the hosting phase").
- **Missing against L-25, FR-DL-01 to 03 and L-26/L-30:** the price tag beside the locked photos, the purchase itself, the unlocked view, the download, and the host's notice that guests added photos.
- **How, in the prototype:** (1) the price line from config, shown as "price from admin" with no invented number (OD-08a: one flat price per event, whatever the count); (2) "Unlock and download all" opens a checkout sheet: the event, the photo count, the price line, the GST line, a coupon field and a "Pay" step clearly marked as a test (no money moves; in the product the payment page of Cashfree or Razorpay opens here); (3) after the test payment the photos show unblurred, and "Download all" builds a zip of the stored photos with a link that expires (FR-DL-03), plus a download log; photos added later are included (FR-DL-01); (4) a badge and a notice in the studio when guests add photos (the in-app part of L-30). A check script for the whole flow. **In the product (Phase 5 to 6, WP-11 and WP-5):** a server quote, the gateway's payment page, a verified payment webhook, the ledger entry and GST invoice, a zip made by the worker from R2 storage, a signed expiring link, and the email and web-push notices.

### 2.2 The page after the event (the promotional page)

- **Today:** after the link's lifetime a guest who took part sees the hosts' thank-you, then a short page ("Make an invitation like this for your own celebration", three points, "See the templates"); a guest who did not take part sees that page alone.
- **How it can improve (after the owner's view):** the template's own art and a live look at the same design, a link to that template in the marketplace, the occasion's other templates, and in the product a tracked conversion (analytics, WP-8 and WP-13). Its words come from content files (R-1).

### 2.3 The templates section (incomplete, L-39), when the owner takes it up

1. **The owner's corrections to Rajmahal** (art, layout, motion, words), then art 21 to 23.
2. **Formats, after L-39a is answered.** Every format is made from the same template data and the host's event data, so one customisation in the studio feeds all of them (FR-REN-01, FR-REN-02):
   - **2D website** (the Rajmahal type): the engine exists (`src/invite/`).
   - **3D website:** three.js scenes inside the invitation (for example palace doors, a courtyard, petals in depth), loaded only after the tap so the page stays under 600 KB before it (NFR-PF-05), with the 3D, 2D and still tiers chosen by the device (FR-REN-05). The marketing site's stage (`src/stage/`) shows the method; models and textures follow the asset rules (licence check and manifest, L-32).
   - **Video:** the template's animated scenes with the host's names, dates and music, made into an MP4 (for example 9:16 for WhatsApp status). In the prototype it can be recorded in the browser (MediaRecorder or WebCodecs); in the product the worker renders it (headless Chrome and ffmpeg) and stores it in R2. One video per event is the practical unit; a video per guest is heavy and needs a decision.
   - **PDF:** a printable or shareable card made from the same data: print styles in the prototype, a server render (headless Chrome to PDF) in the product, with the fonts of all seven scripts embedded.
   - **Marketplace:** the format filter already has 2D, 3D and animated; video and PDF join it, and each template page shows the formats it offers.
3. **More templates**, one at a time: a prompt pack per template, the owner's art, processing (`scripts/assets/invite-art.mjs`), the pack file, a card picture (`scripts/assets/card-thumb.mjs`), a manifest row per file, the marketplace item with a live demo, and the checks.

### 2.4 After the four download permissions

- **QR library:** the shagun QR (FR-GIFT-02), a QR per guest link and a QR sheet as PDF (FR-INV-07).
- **XLSX library:** guest import from Excel files with the same row checks as CSV (FR-GST-03).
- **Music:** recorded copyright-free tracks with a licence row each (L-5, FR-MED-10); the host picks one in the studio.
- **Fonts and words for five more languages:** the invitation's and the studio's words in Marathi, Gujarati, Bengali, Tamil and Telugu (native review needed, G-AC8), fonts loaded per script (FR-REN-03).

### 2.5 The marketing website (Phase 3 pages, then Phase 4 performance)

- Pages: About, How it works, the Playground, Contact and Start (form screens only), Pricing and FAQ (prices from admin, never invented), category pages. Each in its own chunk with its words in its own content file, both languages, every tier, a QA script, shown to the owner before the next (`NEXT_SESSION.md` §3 step 5).
- Performance items: A2-01 (slow opening on a throttled CPU), A2-12 (first-pass stalls on phones), A2-14 (counter curve), QA-42 (loader stall), P2-03 (draw calls), A2-24 and P2-21 (first-load budget) (`NEXT_SESSION.md` §3 step 6).

### 2.6 Phase 4 exit

The design review approved by the owner, and the prototype tested on a low-end Android phone inside WhatsApp (Bible §25.1).

## 3. The real product: Phases 5 to 10, and how

| Phase | What happens | How |
|---|---|---|
| 5 Foundation | The base everything runs on | First a Prisma 7 + row-level-security spike and a guest-page edge-cache spike; then a fresh monorepo: Postgres with migrations, the API (Hono), the worker (BullMQ queues), login (Better Auth), the core kernel (IDs, errors, money, idempotency, outbox, policies, flags), CI/CD, the dev, test, staging and prod environments, monitoring, and a backup and restore drill. Hosting at the near-free start: one Oracle Cloud ARM VM with Docker Compose, Cloudflare in front, photos in Cloudflare R2, backups every 60 s, about ₹3,000 a month (Bible §18). Exit: a "hello" module through CI to staging and a passing restore drill |
| 6 Parallel modules | The R1 features, built side by side | The 15 work packages of Bible §25.2: catalogue and template runtime (WP-1); events, customisation, versions, publish (WP-2); guests, imports, links, previews, RSVP (WP-3); sending queue, email, reminders, thank-you (WP-4); orders, pricing, coupons, payment gateways Cashfree / Razorpay / PayU with a one-click switch, ledger, GST invoice (WP-5); the admin portal (WP-6); homepage and marketplace (WP-7); analytics and consent (WP-8); security (WP-9); tests and device lab (WP-10); photo gallery with upload scan, reports and **paid photo downloads** (WP-11); the influencer program (WP-12); growth: hooks, **the post-event promo page**, memories (WP-13); risk and abuse with Turnstile (WP-14); seven languages and transliteration (WP-15) |
| 7 Integration | The core loop end to end | Buy, customise, add guests, publish, send, open, reply, see replies |
| 8 Testing | Every suite and real devices | WhatsApp, Instagram and Facebook in-app browsers on a low-end Android and an iPhone |
| 9 Performance and security | Proof under load and attack | Load tests, a penetration test, a disaster-recovery drill |
| 10 Production | Going live safely | A controlled release with a canary, runbooks, the go-live checklist; the seven R1 exit tests of Bible §25.2 (a real host buys, customises, imports 50 guests, publishes, sends by WhatsApp with preview cards, guests reply inside WhatsApp and Instagram, 300 opens in 2 minutes, restore drill, security review) |
| 11 Evolution | R2 to R4 | R2: extended affiliate suite, platform WhatsApp API and SMS, the AI assistant, SEO/GEO centre, advanced analytics; R3: gift earning models (with counsel), subscriptions if decided, guest opt-out list; R4: premium 3D tier at scale, B2B and white label, video invitations (now wanted earlier by L-39; release open as L-39a) |

## 4. Suggested order (each step shown to the owner before the next)

1. The photo purchase flow in the prototype (§2.1), since the owner asked to see it.
2. The post-event page improved, if the owner wants (§2.2).
3. The marketing site's remaining pages (§2.5), while the templates section waits.
4. The four downloads, as each permission comes (§2.4).
5. The templates section with the owner's corrections and the formats (§2.3), when the owner takes it up.
6. The Phase 4 exit (§2.6), then Phase 5 after the owner opens the accounts (§1 row 8).
