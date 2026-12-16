# TPL-FUNC-1 — function check: owner vision vs the 3 copied templates (48, 49, 50)

**Owner ke liye 3-line summary (Hinglish):**
1. Teeno copied templates (48 The Leela Gates, 49 Ganesh Palace, 50 Starry Serenade) **skin + basic interactions**
   me chal rahe hain — gate/intro, scroll reveal, countdown, gallery, RSVP form, gift box, sound button, 390 + 1440,
   console **0 errors**, 0 third-party request — lekin teeno **static clone** hain, koi engine package nahi.
2. Owner vision ke **InvitationHub functions abhi missing hain**: guest ka apna naam, per-guest ceremony ticks, 7-language
   sticky switcher (50 me EN/HI button dikhta hai par dead hai), real RSVP (kuch save nahi hota, Turnstile nahi),
   shagun UPI/QR, guest social gallery, host locked view, music, post-event page, link lifetime, host edit→preview→publish —
   inka gap **our customisation layer + backend** me hai; templates me sirf 48 me single-event `.ics` + Google Calendar link hai (49/50 me calendar hi nahi).
3. Bugs/mismatch mile: proof pages 48/49 me broken gallery image (**TPLC2-06 abhi bhi open**), reduced-motion kahin implement nahi
   (3/3 CSS me 0 `prefers-reduced-motion` rules), axe violations (48: 2 critical + 1 moderate; 49/50: 1 moderate each),
   48 ka `.ics` host-edit ke baad bhi **purana naam/date** deta hai; aur audit ke beech me doosre worker ne 48/49 `ih-clone.js`
   edit kiye (TPL-COPY-2 r3) — proof/evidence stale, `check-copies2` **FAIL (10)**; isliye "fixed" tab hi maanna jab proof
   regenerate ho kar check green ho. **Rights:** sab assets third-party · owner-authorised (OD-35) · **not licence-clean** —
   ART-2/licence/owner acceptance tak publish nahi. Templates section **INCOMPLETE (L-39)**.

| | |
|---|---|
| Card | TPL-FUNC-1 `t_01d4d6cd` — ih-quality (gate) · read-only audit · no commit |
| Date (UTC) | 2026-12-16 11:30Z |
| Deliverable | this file · evidence `C:\Users\sagar\Downloads\ih-worktrees\tpl-func1-evidence\` (`PROBES.md`, `axe-390.json`, 12 screenshots `48/49/50-390|1440-01|02*.png`) |
| Inspected | `templates/loveinvite-leela-gates|ganesh-palace|starry-serenade/{site/index.html,site/clone.css,site/ih-clone.js,assets/MANIFEST.md}` · `ih-worktrees/tpl-copy-2-evidence/proof/<slug>/01..05*.html` · `docs/templates/COPIES-2-2026-12-16.md`, `COPIES-2026-12-15.md`, `ENGINE.md`, `OWNER_DECISIONS.md`, `TEMPLATES-RESEARCH-2026-12-15.md`, `PROPOSED_ADDITIONS.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_RULES.md`, `REQUIREMENTS-MATRIX-2026-12-14.md`, `templates/ASSET-MANIFEST.md` |
| Driven in browser | Chrome via `browser_exec`, static `python3 -m http.server` 5411 (clones) + 5412 (proof), at **390×844 @2x** and **1440×900**; real mouse click/hold/sweep; axe-core 4.14.1 (repo `node_modules`) injected from local server; `Emulation.setEmulatedMedia` reduced-motion; `node scripts/assets/check-copies2.mjs` |

## Tree state — bind every verdict (tree moved mid-audit)

| design | index.html | clone.css | ih-clone.js at audit start (= `proof/captured-from.json`) | ih-clone.js at 11:28Z |
|---|---|---|---|---|
| 48 | `a1d060a6…c1ee` | `bb8c926b…95e3` | `bd8dd713…a64` | **`9076d550…c5c79`** (mtime 16:48:50 +0530) |
| 49 | `4721797a…8718` | `48b20bc8…e7fc` | `03974714…1ae0` | **`cd59f1ac…3981e`** (mtime 16:55:56 +0530) |
| 50 | `8da1f980…bead` | `ea937d70…e26f` | `488d3390…d4ee` | `488d3390…d4ee` (unchanged) |

While this audit ran, another worker (TPL-COPY-2 round 3, in flight) edited **48 and 49 `site/ih-clone.js`** (reveal
threshold 0.12→0, `window.__IH_ASSET_BASE` indirection, carousel initial state + 5 s auto-advance) and the
`customise{48,49,50}.mjs` scripts; proof copies, side-by-sides, sound-probe and `captured-from` were **not** regenerated.
At 11:28:47Z `node scripts/assets/check-copies2.mjs` → **`FAIL (10)`** (48+49: `proof/ih-clone.js is not the current site
ih-clone.js`; side-by-side / sound-probe / proof-report / proof/captured-from **STALE**; 50 clean). Matrix rows below state
the behaviour **measured**; where the mid-audit edit changed it, both states are named and "fixed" is **not** claimed until
the proof pipeline is regenerated and the check is green. Raw measurements: `ih-worktrees\tpl-func1-evidence\PROBES.md`.

---

## A. Guest experience

Status values: **works** · **static only** (rendered / UI works but hard-coded or no real effect) · **missing**.

| ID | requirement (plain words) | 48 | 49 | 50 | evidence | gap lives in | owner decision needed? |
|---|---|---|---|---|---|---|---|
| A1 | Gate / cover open interaction (tap → intro → reveal) | **works** | **works** | **works** | 48 tap → `intro-gate-faststart.mp4` 6.267 s → `html.class=""`, scrollH 10,221 (`ih-clone.js:58-106`); 49 tap → `intro-faststart.mp4` 6.367 s → `html.class="" body intro-done`, scrollH 9,991 (`ih-clone.js:55-109`); 50 CTA disabled "Aligning Stars…" 1.8 s → "Tap to Open" → `is-opening/is-fading/is-gone`, main `is-revealed`, scrollH 7,423, wax-seal button also opens (`ih-clone.js:27-61`, `index.html:122`); 0 errors (`PROBES.md`) | template copy (done) | no |
| A2 | Hero couple names / date / venue | **works** | **works** | **works** | 48 "Riya & Naren · The Royal Gardens, The Leela • New Delhi · 12 September 2031"; 49 "Ishita & Arjun · The Royal Gardens, The Leela · New Delhi"; 50 hero "Aarav & Maya · A Celestial Love Serenade" + cover date 12 Sept 2031, venue in Venue section (not hero) — all hard-coded names (see B1) | template copy (renders) / our layer (data) | no |
| A3 | **Guest's own name on the page** (L-2; not in URL — OD-11a) | **missing** | **missing** | **missing** | no `{{…}}`, no `Dear <name>`, no guest field in any `site/index.html` (search 0 hits); visible text is the fixed couple / "Dearest Family and Friends" (50); proof 04/05 have no guest name either | our layer (per-guest payload from P6-06) | no — L-2, OD-11a decided |
| A4 | **Per-guest ceremony ticks** — guest sees only ticked ceremonies; zero ticks → neutral line, no assumption (L-2, BR-78) | **missing** | **missing** | **missing** | no runtime ticks / guest context in any clone. Proof 04 = 1 event card and 05 = 0 cards + "No events are listed for you yet." are **build-time static HTML edits** (`customise48.mjs:152-159`, `customise49.mjs:165-169`, `customise50.mjs:148`), not runtime composition; unticked event data is still in `site/index.html` for every guest (static file) | our layer + backend (per-guest composition on the clone; engine `composeGuestView` precedent) | no — L-2 / S-05 decided |
| A5 | Countdown to the host's date | **works** | **works** | **works** | 48 1731d 2h 15m 52→49 s; 49 1731d 2h 14m 16→14 s; 50 1731d 00h 12m 49→47 s (2 s apart). Target is a hard-coded JS default: 48 `ih-clone.js:109`, 49 `:112`, 50 `:64` (`window.__IH_TARGET` only an override hook) | template copy (works) / our layer (host date) | no |
| A6 | Google Calendar + `.ics` — valid VEVENT, our PRODID | **works** (single VEVENT only; host-edit bug BUG-4) | **missing** | **missing** | 48: Google Calendar anchor with correct `dates=20310912T133000Z/20310912T183000Z`, `.ics` download `riya-naren-wedding-2031.ics` — VCALENDAR/VERSION 2.0/PRODID `-//InvitationHub//Wedding Invitation//EN`/BEGIN:VEVENT with UID, DTSTAMP, DTSTART, DTEND, SUMMARY, DESCRIPTION, LOCATION/END:VEVENT; **one VEVENT only**, no per-function entries; 49/50 have **no** calendar link and **no** ICS button (links: 49 3× maps, 50 1× map only). In proof `02-edited` (48) Google Calendar follows edit (20 Nov / Ananya & Vihaan) but the ICS still emits Riya & Naren / 12 Sep (BUG-4) | our layer (per-ceremony ICS from host data, all 3) | no — FR-EVT-06 decided |
| A7 | Event cards: title, date, time, venue, address, map/directions link, dress code | **static only** | **static only** | **static only** | 48 cards: Event 01–04 with label, title, time, date, venue, address, "VIEW LOCATION MAP"; **no dress code**; hard-coded. 49 cards: label, title, time, date, venue, address, "NAVIGATE VENUE"; **no dress code**; hard-coded. 50 schedule: time, title, venue name, description per event; **no per-event date, address, map link or dress code** (single Date/Address/Map link in Venue section, Dress Code separate); hard-coded | template copy (fields missing) + our layer (data) | no |
| A8 | Story / couple / family | **static only** | **static only** | **static only** | 48 couple (bride/groom + parents + quote) + 4-step "How We Met" story; 49 couple (groom/bride + parents + quote) + 4-step story; 50 intro letter + schedule only — **no couple/family/story section**; all hard-coded | our layer (host content) | no |
| A9a | Gallery — view (photos only, OD-13) | **works** | **works** | **missing** | 48 5-slide photo carousel, prev/next/dots + 5.2 s auto-advance (Next `couple-3.webp`→`couple-4.png`, dot 5 → `couple-5.png`); 49 5-slide photo carousel, manual prev/next/dots; 50 has **no gallery section** (9 sections: hero, letter, countdown, schedule, venue, dress, details, rsvp, footer) | our layer (guest gallery is a host-data feature) | no — OD-13 decided |
| A9b | **Guest social gallery**: upload, like, per-photo report, no comments, photos only (L-28, L-29, OD-13) | **missing** | **missing** | **missing** | no upload input, like button, report control, photo grid or API call in any clone; gallery is a hard-coded 5-image carousel only; `ih-clone.js` makes no fetch/XHR (read whole) | our layer + backend (media module) | no — L-28/L-29/OD-13 decided |
| A10 | Blessings & wishes | **static only** | **static only** | **missing** | 48 2-item "Blessings & Wishes" carousel (Aarav & Meera, Priya & Vikram, "ATTENDING") — clickable Next/Prev, hard-coded; 49 3-item "Divine Wishes" carousel (Vinod & Family, Rohan Kapoor, Mehta Family) — clickable, hard-coded; 50 none (only RSVP message field). No submit, no approval/moderation, no persistence | our layer + backend (blessings module) | no — BR-90 decided |
| A11 | **Shagun** — direct to host UPI (intent button + QR + copy UPI ID, OD-04/OD-04a), no fee, ledger | **missing** | **missing** | **missing** | only a static "Wishing Well / Registry & Gifts" gift box: 48/49 open "Digital Wishes Box / Bank Account Transfer / Account No: •••• •••• •••• / IFSC: ••••••••••• / Close Box"; 50 "DIGITAL REGISTRY BOX / IBAN: ••••… / BIC/SWIFT: ••••••••••". No UPI ID, QR, intent button, copy button, verified payee, fee/no-fee logic or ledger; bank values are `••••` placeholders | our layer + backend (gifts module; OD-04/04a) | no — OD-04/OD-04a decided |
| A12 | RSVP (attend / not) (+ Turnstile L-16) | **static only** | **static only** | **static only** | 48 form (name, phone, select Accepts/Declines, guests number, message): submit only writes a local `<p>` "Thank you, Test Guest! Your RSVP has been recorded." — no request, no storage; WhatsApp button opens `wa.me/?text=…`; 49 form (name, phone, Accepts/Declines, guests ±, message) submit → `wa.me/?text=…`; 50 modal (name, Yes/No, guests 1–4, dietary, message) submit → `wa.me/?text=…` then closes, `#rsvp-thank-you` stays `display:none`. **No Turnstile** in any of the three, no backend, no per-ceremony RSVP | our layer + backend (RSVP module) + L-16 keys | no — L-16 decided (site key = accounts, OQ-11) |
| A13 | Music: copyright-free, host-changeable, mute button bottom corner (L-5) | **static only** | **static only** | **static only** | sound button 38×38 bottom-right after unlock in all 3 (48 `#ih-sound-btn`, 49 same, 50 `.lri-sound-btn` + aria-pressed) and toggles visual state; **no audio**: 48/49 no `<audio>`; 50 `<audio id="lri-bg-audio" preload="none" loop></audio>` empty, no `src` (paused). No library track, no host choice | our layer + backend (music library) | no — L-5 decided |
| A14 | Thank-you / post-event page (L-4) | **static only** | **static only** | **static only** | a closing in-page section only: 48/49 "With Gratitude / Thank You" + couple names; 50 "Written in the stars… AARAV & MAYA". No post-event page, no memories, no consent message, no interaction-based gating (L-4/BR-131/BR-134) | our layer + backend | no — L-4/L-1 decided |
| A15 | **Language switcher**: 7 languages (OD-10), sticky, one click, every screen (OD-10a), real translated content; transliteration (L-3) | **missing** | **missing** | **missing** | 48/49: no switcher, `html lang="en"` only. 50: fixed bottom-left 38×38 globe + menu with **EN/HI only**; clicking globe leaves `#lang-menu-popup is-hidden`; clicking HI leaves `html lang="en"`, content unchanged, `is-active` still en (BUG-8). Proof `03-hi` only: build-time string replacement (partial — ASCII words left 62/20/16 incl. 48 "Friday, 12 September 2031", "APPLE / ICS"; 49 "WITH PLEASURE"; 50 "ALIGNING STARS…"); 48/49 ship latin+latin-ext fonts only (no Devanagari face); no transliteration (L-3) | our layer (switcher + real bundles + script fonts) + backend | **yes — OQ-13 native-speaker translations** |
| A16 | Guest link lifetime L-1 (live till 24 h after event day; then promo page) | **missing** | **missing** | **missing** | no token, no expiry check, no server request, no promo page; static file works forever; `<meta name="robots" content="noindex">` only | our layer + backend (P6-06 / P6-02 link-lifetime) | no — L-1 decided |
| A17 | **Host locked gallery view**: blurred/locked photos + "pay for download" pop-up; guests see photos at once; no approval step (BR-93 answer, L-25, L-27) | **missing** | **missing** | **missing** | no host/guest distinction in any clone (no viewer hint, no locked state, no pay-for-download control, no host dashboard view); gallery is a static carousel | our layer + backend (media downloads) | no — BR-93 answered 2026-12-15 |
| A18 | **Host edits** (names, dates, events, photos, story, colour, section on/off) → preview → publish → unpublish (OD-35 per-host) | **static only** | **static only** | **static only** | only build-time scripts in the evidence folder (`customise48/49/50.mjs`) string-replace the HTML: `02-edited` = new names (48 Ananya & Vihaan, 49 Meera & Kabir, 50 Vivaan & Diya), 20 Nov 2031, rose `#b0455a`, one section removed (8 blocks); no studio, no live preview, no publish/unpublish, no persistence; 48 overlay leaves the `.ics` stale (BUG-4). P6-04 studio backend exists but has no binding to these clones | our layer (binding) + backend (reuse P6-04) | no — OD-35 decided |
| A19 | GH-1 guest hooks: preview-card brand line, CTA after RSVP/shagun, footer/gallery branding, guest offer + host reward | **static only** | **static only** | **static only** | only the footer line "Made with love by InvitationHub" hard-coded in all 3; **no** OG title/description/image meta in any `<head>` (only charset/viewport/color-scheme/theme-color/robots noindex), no post-RSVP/shagun CTA, no guest offer / host reward, no gallery branding | our layer (admin-managed hooks) | no — GH-1 decided (BR-109 credit ⚖ existing) |
| A20a | Mobile + desktop; console 0 errors | **works** | **works** | **works** | 390×844 and 1440×900 driven: 48 scrollH 10,221 / 10,429 and 9 sections both; 49 9,991 / 10,083; 50 7,423 / 7,343; 0 console errors, 0 page errors, 0 failed requests, 0 third-party requests on all three; screenshots `*-390-02` / `*-1440-02` | template copy (done) | no |
| A20b | Reduced motion | **missing** | **missing** | **missing** | `prefers-reduced-motion` rules in `clone.css`: **0** (48: 124 rules, 49: 168, 50: 332); under emulated `reduce` 48 still runs 5 animations, 50 64 (49 has video loop + transitions, 0 rules); no video pause/static fallback | template copy / our layer (FR-EXP-03, OD-10a "respects reduced-motion") | no |
| A20c | a11y — axe, labels | **missing** | **missing** | **missing** | axe-core 4.14.1 (wcag2a/2aa/21aa/22aa) at 390: **48 = 3 violations** — `label` **critical** (`input[min="1"]` guests), `select-name` **critical** (status select), `meta-viewport` moderate (`maximum-scale=1, user-scalable=no`); **49 = 1** — `meta-viewport` moderate; **50 = 1** — `meta-viewport` moderate; contrast incomplete 37/30/4 (text over art) — not claimed as pass; 48/49 inputs use placeholder only (no label element/aria-label), 50 modal inputs have labels; `axe-390.json` | template copy + our layer | no |
| A20d | a11y — 44 px targets, keyboard | **missing** | **missing** | **missing** | focusables < 44 px: **48 = 16** of 23 (slide dots 22×22, gallery arrows 40×40, blessing arrows 32×32, sound 38×38, Google Calendar h33, ICS h33, map links h37); **49 = 14** of 22 (dots 22, arrows 40, guests + 31, wish arrows 29, sound 38, map h41); **50 = 2** of 6 (lang globe 38, sound 38). Keyboard gate: 48/49 cover `role=button tabindex=0` focusable + Enter/Space handler (`ih-clone.js:102-106` / `:105-109`), 50 CTA/wax-seal are real buttons — **works** | template copy + our layer | no |
| A21 | Invite-domain privacy: no cookies on the guest page (ADR-002 A6) | **works** | **works** | **works** | after unlock at 390: `document.cookie=""`, `localStorage=[]`, `sessionStorage=[]` on all 3; all resource requests same-origin (46 / 36 / 13 entries, 0 remote); no tracking/analytics script; `<meta name="robots" content="noindex">` present. (No host viewer hint exists yet — that is A17's layer job; the hint is privilege-free per L-27) | template copy (done) | no |

---

## B. Platform fit

| ID | requirement (plain words) | 48 | 49 | 50 | evidence | gap lives in | owner decision needed? |
|---|---|---|---|---|---|---|---|
| B1 | **R-1 nothing hard-coded** — every text/price/toggle configurable | **missing** | **missing** | **missing** | every string/name/date/time/venue/address/phone/map URL/colour is literal in `site/index.html` (rendered DOM, 77–92 KB); countdown target hard-coded in `ih-clone.js` (48:109, 49:112, 50:64); 48 ICS block hard-coded (`ih-clone.js:290-293`); 50 language options hard-coded 2 (`index.html:566-571`); no config/binding file; proof overlay is build-time string replacement (`customise*.mjs`) | our layer (binding file + host data) | no — R-1 binding |
| B2 | OD-31 price display | **missing** | **missing** | **missing** | no price block or purchase UI in any clone (template copies only; price belongs to marketplace quote per OD-31 / BR-101 — not a template defect) | our layer / backend (marketplace) | no — OD-31 decided (prototype display); real price via pricing toolkit |
| B3 | OD-02b / OD-01a/b — one purchase = one event, unlimited guests | **missing** | **missing** | **missing** | no purchase, entitlement, event binding or guest-limit logic in the copies (static files); backend P6-04 entitlements/publish exist but no template binding | backend + our layer (P6-04/P6-06) | no |
| B4 | L-6 automatic template testing (defects reported, failures block publish) | **missing** | **missing** | **missing** | copies are not engine packages (no `template.package.json`), so no QA matrix / licence gate / publish block; only bespoke `scripts/assets/check-copies2.mjs` (static hashes/geometry/proof freshness/markers). At 11:28Z it returns **FAIL (10)** (mid-audit edit, proof stale); it does not run device/language/console/axe checks | our layer / engine (TPL-LAYER-1 decides package vs bindings) | no — L-6 decided |
| B5 | L-39 templates INCOMPLETE | **works** | **works** | **works** | section marked INCOMPLETE in `COPIES-2-2026-12-16.md` header/§7.8 and ENGINE.md; nothing published; local prototype only; this audit calls nothing finished | — | no — L-39 decided (L-39a formats still open, OQ-12) |

---

## C. Rights

| ID | requirement | 48 | 49 | 50 | evidence | gap lives in | owner decision needed? |
|---|---|---|---|---|---|---|---|
| C1 | every template's rows "third-party · owner-authorised (OD-35) · not licence-clean" — not publishable before ART-2 / licence / owner acceptance | **works** (rows present; not publishable) | **works** (rows present; not publishable) | **works** (rows present; not publishable) | `templates/ASSET-MANIFEST.md` TPL-COPY-2 section (line 58+): 48 **30** rows, 49 **31**, 50 **6** = 67 rows, all carry exactly `third-party · owner-authorised (OD-35) · not licence-clean`; Defender logs clean (`ref/li{48,49,50}/defender-scan.log`); note: `site/index.html` + `site/clone.css` are reference-derived but are **not** asset rows — treat as not licence-clean too; engine licence gate (`public_launch`) does not run because no package | rights/ART-2 (OQ-13) | **yes — ART-2 own art or a licence before public launch/paid use/third-party viewing; owner acceptance required** |

---

## Top gap list — what our customisation layer must build first (ordered)

1. **Binding + host-data layer (R-1)** — replace every baked string/name/date/time/venue/address/map URL/text/colour/
   countdown target/ICS payload/WhatsApp text from host content (P6-02/P6-04 model), one `bindings.json`-style slot map per
   clone; this unblocks every other row. (Includes 50's hard-coded coordinator phone and 48's hard-coded ICS.)
2. **Per-guest composition** (L-2, BR-78, OD-11a) — guest name from the P6-06 resolver, ticked-only ceremony cards, zero
   ticks → neutral line; unticked ceremony data never in HTML/assets/payload; the proof 04/05 approach is only a static mock.
3. **Language**: 7-language sticky switcher on every screen (OD-10/10a), real translation bundles (native review OQ-13),
   per-script fonts (add Devanagari etc. — 48/49 have latin/latin-ext only), one-click switch, reduced-motion respect;
   remove/replace 50's dead EN/HI control; transliteration upload (L-3).
4. **RSVP for real** — per-function attend/decline, server submit + persistence, edit until deadline, Turnstile (L-16) on
   the form, consent/notification hooks; retire the local-only "Thank you" text (48) / wa.me-only submit (49/50).
5. **Calendar** — valid per-ticked-ceremony `.ics` (our PRODID, host data, CRLF, folding) + Google Calendar link built
   from host data for **all three** (49/50 have none today; 48 emits one VEVENT and goes stale on host edits — BUG-4).
6. **Shagun sheet** (OD-04/04a, BR-40..49, BR-140/141) — UPI intent button + QR + copy UPI ID + verified payee name +
   guidance fallback + failure tracking + guest declaration & host-confirmed ledger; no fee; replace the bank-details box.
7. **Guest social gallery + host locked view** (L-28/L-29/OD-13, BR-93/L-25/L-27) — upload (photos only), like, per-photo
   report, no comments; upload scan + hide-on-report; host sees blurred/locked photos + "pay for download" pop-up below;
   guests see photos at once, no approval; soft host viewer hint only (A6 no cookies on guest page).
8. **Music** (L-5) — copyright-free library track per template, host-changeable, plays after tap, existing bottom-corner
   mute button wired to real audio + aria-pressed; 50 audio element gets a licensed source.
9. **Post-event + hooks** (L-1, L-4, GH-1) — link lifetime at request time → thank-you/memories for interacting guests →
   promo page; OG preview card with brand line; CTA after RSVP/shagun; footer/gallery branding; guest offer + host reward.
10. **Host studio flow** (OD-35) — studio edit → live preview → publish/unpublish via P6-04 drafts/revisions; replace the
    build-time `customise*.mjs` overlay; fix the ICS/date drift.
11. **A11y + reduced motion** — `prefers-reduced-motion` block for every animation/video/transition; labels for 48's
    guests/status controls; remove `maximum-scale=1 / user-scalable=no`; 44 px targets; sound `aria-pressed` on 48/49;
    remove dead controls (50 lang menu, 50 thank-you block); keep console 0.
12. **QA (L-6) + proof pipeline** — bring the copies into a checked pipeline (package or binding contract): browser QA
    matrix (devices, in-app browsers, 7 languages, long/short names, ceremony combos, reduced motion, console, axe);
    capture `requestfailed` in proof scripts; regenerate proof + side-by-sides after every `ih-clone.js` change; keep
    `check-copies2.mjs` green (now FAIL 10).
13. **Rights** — ART-2 own art or licence (OQ-13); add reference-derived HTML/CSS to the rights register; keep
    `public_launch` gate as a BLOCKER.

---

## What the templates do NOT have at all (absent in 48/49/50 unless noted)

- Guest's own name on the page (L-2) and any guest-context placeholder.
- Per-guest ceremony ticks at runtime / server composition (only static proof 04/05).
- Guest social gallery: upload, like, per-photo report, no comments (L-28, L-29).
- Host locked gallery view + blurred/locked photos + pay-for-download pop-up (BR-93, L-25, L-27).
- Shagun: UPI ID/QR/intent/copy, verified payee, no-fee logic, declaration/ledger (OD-04/04a).
- Real RSVP persistence, per-ceremony RSVP, Turnstile, deadline enforcement, reminders.
- 7-language switcher / translations / transliteration (50 has a dead 2-option control only).
- Music audio (copyright-free track, host-changeable); only the visual mute button exists.
- Post-event page, link lifetime/expiry, promo page, thank-you for interacting guests (L-1, L-4).
- Calendar on 49 and 50 (Google Calendar + `.ics`); per-function calendar entries anywhere.
- OG/preview-card metadata (no `og:*` in any `<head>`), post-RSVP/shagun CTA, guest offer/host reward (GH-1).
- Reduced-motion handling, form labels (48), zoom-enabled viewport, 44 px target compliance.
- Any host studio binding (edit → preview → publish → unpublish), any entitlement/purchase linkage, any config/data layer (R-1).
- Any engine package contract (`template.package.json`), QA matrix, licence gate (L-6) — copies are outside the engine lifecycle.
- A dress code on event cards (48/49) or per-event date/address/map (50).

---

## Bugs / console errors / mismatches found while exercising

Console: **0 errors, 0 page errors, 0 failed requests** on all three clones at 390 and 1440 (privacy: 0 remote requests).
Bugs below are real mismatches found while driving; existing register rows are named where they already exist.

| # | Sev | What | Repro / evidence | Status |
|---|---|---|---|---|
| BUG-1 | S2 | **Proof/evidence stale after mid-audit edit; `check-copies2` FAIL (10)** — 48/49 `site/ih-clone.js` changed (16:48:50 / 16:55:56 +0530) but `proof/*/ih-clone.js`, side-by-side, sound-probe, proof-report, captured-from were not regenerated | `node scripts/assets/check-copies2.mjs` 11:28:47Z → `FAIL (10)` (see tree-state table; proof JS hashes `bd8dd713…` / `03974714…` vs site `9076d550…` / `cd59f1ac…`) | **open (in-flight TPL-COPY-2 r3)** — do not call fixed until proof regenerated + check green |
| BUG-2 | S2 | **Reduced motion not honoured** — 3/3 `clone.css` have 0 `prefers-reduced-motion` rules; animations/videos keep running under `reduce` (48 5 running animations, 50 64) | `PROBES.md` §48/49/50 a11y; CSS rule scan (`reducedMediaRules: 0`) | new — requirements FR-EXP-03 / OD-10a / A20 |
| BUG-3 | S2 | **axe violations** — 48: `label` critical on `input[min="1"]`, `select-name` critical on status select, `meta-viewport` moderate; 49/50: `meta-viewport` moderate (`maximum-scale=1, user-scalable=no`); 48/49 inputs placeholder-only | `ih-worktrees/tpl-func1-evidence/axe-390.json` | new — a11y |
| BUG-4 | S2 | **48 `.ics` ignores host edits** — proof `02-edited` shows Ananya & Vihaan / 20 Nov everywhere and Google Calendar link is updated, but the downloaded `.ics` is still `riya-naren-wedding-2031.ics` with `DTSTART:20310912T133000Z`, `SUMMARY:Riya & Naren - Wedding Celebration`, Riya Kapoor/Naren Mehta | open `proof/loveinvite-leela-gates/02-edited.html`, click `APPLE / .ICS`, read blob → `PROBES.md` §48 | new — customisation overlay misses `ih-clone.js` |
| BUG-5 | S3 | **Proof pages 48/49 break the gallery image after unlock** (existing **TPLC2-06**, still open): `../assets/gallery/couple-3.webp` (48), `../assets/gallery/couple-4.png` (49) → 404, `naturalWidth 0`; `proof-report.json` said 0 errors | unlock `proof/loveinvite-{leela-gates,ganesh-palace}/01-default-en.html` at 390 → `failed: IMG ../assets/gallery/couple-…` | existing **TPLC2-06 open**; site JS now has `__IH_ASSET_BASE` but proof copies not rebuilt |
| BUG-6 | S3 | **Carousel initial state frozen + no auto-advance** (existing **TPLC2-07**): pre-edit 48 blessings init `translateX(-0.14566%)`, first Next → `0%` (no move), second → `-50%`, no auto; 49 wishes init `-66.6667%`, Next → `0%`, no auto after 6.5 s. Current head (post edit): 5 s auto-advance works — 48 `-50%` → `none` over 5.6 s; 49 `-33.3333%` → `-66.6667%`; initial `none` at load | `PROBES.md` §48/49; re-probe after 11:28Z | existing **TPLC2-07 open**; site JS fixed, proof stale |
| BUG-7 | S3 | **Reveal threshold** (existing **TPLC2-05**): pre-edit `threshold: 0.12` vs reference ~0 (visible composite diffs at sec03/sec04/sec07); current head `threshold: 0` | `git diff templates/…/ih-clone.js`; `PROBES.md` | existing **TPLC2-05 open**; site JS fixed, proof stale |
| BUG-8 | S3 | **50 language control is dead UI** — globe click leaves `#lang-menu-popup is-hidden`; clicking HI leaves `html lang="en"`, content unchanged, active still en; only 2 options (EN/HI), not 7 | 50 clone at 390: click `#lang-globe-btn`, click `.lang-option-btn[data-lang="hi"]` → `PROBES.md` §50 | documented honest limit (`COPIES-2 §4.7`) but visible dead control = mismatch; fixed by layer (or hide until wired) |
| BUG-9 | S3 | **50 RSVP success block never shown** — `#rsvp-thank-you` exists but stays `display:none`; submit closes the modal and opens `wa.me` | 50 clone: open RSVP modal, fill, submit → `backdropHidden true`, `thankYou.display none` | new (minor) |
| BUG-10 | S3 | **48/49 sound toggle lacks `aria-pressed`** — class flips only (50 sets `aria-pressed` true/false) | click `#ih-sound-btn` → class `is-visible is-playing is-muted` / back; attribute absent | new (minor a11y) |
| BUG-11 | S3 | **Hindi proof overlays are partial** — 48 leaves 62 ASCII words (dates "Friday, 12 September 2031", all event dates/venues/addresses, "APPLE / ICS"), 49 20 (e.g. "WITH PLEASURE", "Guest"), 50 16 ("OPEN", "ALIGNING STARS…", "A CELESTIAL LOVE SERENADE", "MIDNIGHT…"); 48/49 ship latin/latin-ext fonts only (no Devanagari face → fallback); only 1 of 7 languages | proof `03-hi.html` × 390 text dump → `PROBES.md` | new — OQ-13 native review pending; layer must supply real bundles |
| BUG-12 | S3 | **Proof 03-hi / edited pages are string-replaced copies, not data-driven** — new name replacement leaves geometry unchanged but any content change needs new regex pairs (e.g. 48 `02-edited` Google Calendar href updated, ICS not — BUG-4); proof 04/05 are static removals of DOM nodes | `customise48.mjs:56-83`, `customise49.mjs`, `customise50.mjs` | structural — the layer's binding replaces this |

**Not verified / limits of this audit:** pixel side-by-side comparison was not re-measured (bound to `COPIES-2` evidence);
axe ran at 390 only (not 1440); no real-device / WhatsApp-WebView run; video playback frames not visually inspected;
native translations not reviewed; the current head's post-edit proof/side-by-side are stale (BUG-1), so "fixed" for
TPLC2-05/06/07 is **not** claimed — only the site JS behaviour was re-probed. `DEFECT-REGISTER.md` was not edited by this
card (the file has another card's in-flight edits); new bugs above are for ih-chief to route (suggested rows TPLC2-08..).

*Read-only audit for card `t_01d4d6cd`, ih-quality, 2026-12-16. No clone file edited, no check/tolerance changed, no
commit. Templates section remains **INCOMPLETE (L-39)**; rights: third-party · owner-authorised (OD-35) · not licence-clean.*
