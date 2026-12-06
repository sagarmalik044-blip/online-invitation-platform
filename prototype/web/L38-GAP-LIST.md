# Gap list: templates and the "after purchase" flow (L-38) against the owner's requirements

Written 2026-12-06 at the owner's request ("mujhe meri requirments ke hisab se chek kr ke btao isme kya kami hai tumne kya kya chije impliment nhi kri"). Scope: the Rajmahal pilot template (`/invite/`) and the host's studio (`/studio/`). Checked against the files, not memory: `docs/orchestration/OWNER_DECISIONS.md` (L-1 to L-11, L-24 to L-30, L-38, OD-04, OD-10), `docs/product/FUNCTIONAL_REQUIREMENTS.md` (REN, EVT, CUST, GST, INV, RSVP, GIFT, MED, SOC, DL, NTF, EXP), `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md` (NFR-PF), `docs/frontend/design/WIREFRAMES.md` §5, §7, §8, §23, ADR-006, BR-90, and the code as it is today. The marketing site's own gap list is `REQUIREMENTS-GAP-LIST.md` (older, 2026-11-17).

Status words: **Built** (made and checked), **Partial** (some of it), **Not built**, **Phase 5** (needs the server, hosting or payment; the prototype shows the flow only).

## A. Things the owner asked for in their own decisions that are not done

| # | Requirement | Source | Status | What is missing |
|---|---|---|---|---|
| A1 | Love story section in every template | L-38 (1) | **Not built** | The pilot has no love story section (no fields in the studio either). |
| A2 | Music: a copyright-free library, the host changes the music, a mute button in a bottom corner, music starts on the tap | L-5, L-38 (1), FR-REN-10, FR-CUST-10, FR-MED-10 | **Not built** | No licensed track, no player, no mute button; the studio says the library is empty. |
| A3 | Art 21 (gold divider), 22 (corner filigree), 23 (pattern tile) | L-38 (2) | **Not built** | Waiting for the owner's round-3 images; drawn stand-ins meanwhile. |
| A4 | The pilot's screens approved by the owner on the Claude Design canvas | L-38 (3) | **Partial** | The canvas shows the screens with numbered art slots from before the art came; not updated with the real art, not approved. The owner saw the built pilot and said corrections come later. |
| A5 | Sending: tap queue for WhatsApp, Instagram DM and Messenger, and email auto-send | L-7, FR-INV-07, FR-INV-08, FR-INV-14 | **Partial** | WhatsApp click-to-chat queue built. Instagram DM and Messenger only as "copy the message" (no handles per guest, no app opening). No email field, no email sending (Phase 5). Progress is kept on this device only (the requirement says across devices). |
| A6 | Guest name transliteration into the invitation's script, host corrects | L-3, FR-GST-13 | **Partial** | The host types the Hindi name by hand; no automatic transliteration. |
| A7 | Thank-you and memories, only to guests who interacted | L-4, FR-NTF-07 | **Not built** | — |
| A8 | Automatic template testing with a defect report that blocks publishing; licence check before publishing | L-6, FR-REN-11, FR-REN-12 | **Partial** | The checks exist as developer scripts (`invite-check`, `invite-contrast`, `invite-shots`, `studio-check`) and the manifest rows; nothing inside the product runs them or blocks a template. |
| A9 | Guest link lifetime (live until 24 h after the last function), then the post-event promotional page | L-1, FR-INV-13, FR-EXP-09 | **Not built** | Links never expire in the prototype; no promo page. |
| A10 | Report button on every invitation | L-10, FR-INV-15 | **Not built** | — |
| A11 | Guest photo gallery: guests upload photos, likes (no comments), report button, upload scan; the host sees guest photos locked with a price and buys the download; host notified (in-app, email, web push) | L-24 to L-30, FR-SOC-01 to 08, FR-DL-01 to 03, FR-NTF-05, 08 | **Not built** | The template's gallery shows only the host's own photos. |
| A12 | Seven launch languages (English, Hindi, Marathi, Gujarati, Bengali, Tamil, Telugu) | OD-10, FR-EXP-05 | **Partial** | English and Hindi only (invitation and studio); the languages are data, so more can be added as files. |
| A13 | Language switcher: sticky, one tap, a short glow at visit start | OD-10a, FR-EXP-07 | **Partial** | Sticky one-tap switch built; no glow at visit start. |
| A14 | Templates of the reference's type listed in the marketplace with a live demo | L-38 (agent reading), FR-MKT-04 | **Not built** | `/templates` still lists the 21 printed-card placeholder designs the owner rejected; Rajmahal is not in the list; no "live demo" link. |
| A15 | The customer buys, then customises | L-38 (4), FR-MKT-07, FR-MKT-08, FR-MKT-09 | **Phase 5** | No checkout, no "My templates", no watermark before purchase; the studio opens directly. |
| A16 | Other templates (Hindu, South Indian, Muslim, Punjabi, floral, festival wishes and more) | L-38 (5), FR-MKT-01 | **Not built** | Only the pilot exists, by the owner's order (pilot first). |

## B. Requirements in the specs (P1) that the pilot or the studio does not meet

| # | Requirement | Source | Status | What is missing |
|---|---|---|---|---|
| B1 | Guest page weight: ≤ 150 KB JavaScript, ≤ 600 KB in all before the first tap | NFR-PF-05 | **Not met** | Measured 2026-12-06 on a 390 px phone: about 1.9 MB before the tap (pictures 1.5 MB, scripts 260 KB unpacked or about 81 KB packed, fonts 143 KB). The hero and the sections below load before the tap. Fix: load only the gateway before the tap, phone-sized copies of the pictures, lighter cover pictures. |
| B2 | Add to calendar per function (ICS, Google) | FR-EVT-06, wireframe §8 | **Not built** | — |
| B3 | Shagun sheet: QR code, "Goes to: <verified name>", "I've sent shagun" with amount, message, anonymous; the host's shagun ledger (declared and confirmed apart) | FR-GIFT-02, 03, 05, 06, 11 | **Partial** | Built: the UPI app button and copying the UPI ID. Missing: QR, verified name, declaration, ledger. VPA verification needs the gateway (Phase 5). |
| B4 | Sticky bottom bar on the invitation: RSVP, Bless, Shagun | Wireframe §8 | **Not built** | The guest scrolls to each section. |
| B5 | Guest's name on the opening screen ("Priya ji, aapko sādar nimantran…") | Wireframe §8 | **Not built** | The name appears in the letter, not on the gateway. |
| B6 | Per-guest preview card when the link is shared (WhatsApp title and picture), with the brand line | FR-INV-05, FR-EXP-08 | **Phase 5** | Needs the server to write each guest's card; the page title is generic. |
| B7 | In-app browser layer (WhatsApp, Instagram, Facebook, Telegram): detect, fall back, "open in browser" hint; tested on real phones | FR-INV-12, G-AC6 | **Not built** | Not tested on a real phone inside WhatsApp yet. |
| B8 | Tiers: 3D, 2D, static, chosen by device and data saver; reduced motion | FR-REN-05, FR-EXP-03 | **Partial** | Reduced motion respected; no data-saver or static tier switch for the invitation. |
| B9 | RSVP: deadline, read-only after it with the host's contact; bot check (Turnstile); host notified of replies | FR-RSVP-02, FR-AUTH-11, FR-RSVP-04 (P2), FR-NTF-05 | **Not built** | Guests can change the reply at any time; no bot check (Phase 5); no notices to the host. |
| B10 | Reminders prepared on a schedule for non-responders | FR-RSVP-05 | **Partial** | A "reminder" mode in the send queue; no schedule, no frequency setting. |
| B11 | Event privacy: guest links only, public link, passcode; a public (non-personal) link with RSVP by name matching | FR-EVT-04, FR-INV-10, FR-RSVP-06 | **Not built** | Only personal links. |
| B12 | Event states draft, published, ended, archived; children's event consent tick | FR-EVT-02, FR-EVT-09 | **Partial** | Draft and published only; no consent tick (weddings do not need it; other event types will). |
| B13 | Studio: add and reorder sections; theme fonts; character counters; conflict warning for co-hosts; co-hosts with permissions | Wireframe §5, FR-CUST-09, FR-USER-03 | **Partial** | Sections can be switched off, not reordered or added; colour variations only (no font choice); limits without counters; no co-hosts. |
| B14 | Studio: fill the event from a document or photo (AI); AI assistant | FR-CUST-08 (P1), FR-CUST-07 (P2) | **Not built** | — |
| B15 | Photos: scanned at upload, re-encoded on the server, EXIF stripped, signed URLs | FR-CUST-06, FR-MED-02 to 05, 09, 11 | **Partial** | The studio shrinks photos on the device to JPEG (which drops location data); scan, server and signed delivery are Phase 5. |
| B16 | Links: a QR code per guest, a QR sheet (PDF), revoke without a new link | FR-INV-07, wireframe §7, FR-INV-03 | **Partial** | "New link" revokes and replaces in one step; no QR, no separate revoke. |
| B17 | Guest import from XLSX; from PDF or images by AI; undo an import; duplicates by name and group | FR-GST-03, FR-GST-04, FR-GST-12 (P2), FR-GST-07 | **Partial** | CSV import with a check is built; duplicates found by phone only. |
| B18 | 5,000 guests scroll smoothly (virtualised list) | FR-GST-08 | **Not measured** | A plain table; not tested with thousands of guests. |
| B19 | Event dashboard numbers: visits, shagun declared and confirmed, photos | FR-EVT-07, FR-EVT-08 | **Partial** | Sent, opened, replied, people, per-function answers and blessings are built (this device only); shagun and photos missing; CSV of guests and replies built, shagun ledger CSV missing. |
| B20 | The token never leaks in the referrer | FR-INV-06 | **Partial** | Outside links carry `noreferrer`; the page has no `Referrer-Policy` of its own yet. |
| B21 | External links in invitation text: allow-list plus a safety check of each link | FR-CUST-11 | **Partial** | Map links limited to Google Maps hosts; no reputation check (Phase 5). |
| B22 | Native Hindi check of every word; the other languages' templates | G-AC8 | **Not done** | Hindi written by the builder; a native speaker has not checked it. |

## C. Limits of the prototype, by design (Phase 5)

Accounts and login, saving on the server, real guest links on `invite.invitationhub.store`, payment and checkout, email sending, the platform's own WhatsApp or SMS, admin settings screens, audit logs. In the prototype the studio and the guest pages share this browser's storage, so a guest's reply reaches the studio only when it is sent from the same browser.

## D. Built and checked (for balance)

The pilot: gateway with 3D doors, hero, letter with the guest's name and functions, countdown, scratch card, couple, families, functions on velvet scrolls, photo ring, venues with directions, reply per function, blessings with approval, shagun by UPI app and copy, contacts with call and WhatsApp, finale; English and Hindi; three colour variations; wide-screen column. The studio: live preview, every field in English and Hindi, sections on and off, photos, autosave, undo, history, publish with checks; guests by hand, in bulk and from CSV with a check; the WhatsApp queue with personal links and reminders; new links; replies per function; blessing approval. Checks: `studio-check.mjs` 18 of 18, `invite-check.mjs` 12 of 12, `invite-contrast.mjs` all pass, `checks.mjs` 10 of 10.
