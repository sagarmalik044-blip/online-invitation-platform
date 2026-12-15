# OWNER QUEUE — every decision waiting on the owner, in one place

**The rule (owner's instruction 2026-12-08, recorded as `OD-27` in `docs/orchestration/OWNER_DECISIONS.md`).** Bots
bring their decisions to **ih-chief**; ih-chief settles **permissions, tooling and the best technical approach**
himself, judged against the project's requirements and the owner's requirements, and reports afterwards. The owner is
asked **only about features and product logic** — what a host or guest sees, what the product does, money, legal,
accounts, a threshold — always with ih-chief's recommendation attached.

So this file holds only those. Technical/permission questions that used to sit here are now decided by ih-chief and
listed under **"Decided under OD-27"**, with the reason — nothing hidden, nothing re-asked.

**How to answer:** reply in chat with one line, for example `OQ-01: a` or `OQ-05: haan — GoDaddy par hain, nameservers Cloudflare par shift karna hai`. Short is fine.
A partial answer is fine — unanswered items stay here.

Last updated: 2026-12-14 (ih-docs, AUD1-05 refresh; board state read 2026-12-14 12:30 UTC).

---

## A. Feature / product-logic decisions — blocking list (0 open now; both answered and kept for the record)

| ID | Question (Hinglish) | ih-chief's recommendation | Blocks |
|---|---|---|---|
| **OQ-01** | **A2-12 / hero two — ANSWERED 2026-12-08: rebuild, not a patch.** The owner: the whole hero section "bhot bhadda lag raha hai", so it is to be rebuilt in place, same idea, done properly — the a/b/c options are withdrawn. He also set the process: **no work until ih-chief has told him what will be done and he has given permission.** Plan now with him (before-captures, a numbered "what looks bad" list, one-page brief, frame budget), then his approval, then the build. | rebuild with the same six beats; frame budget (A2-12's 283 ms and A2-14's numbers) must not regress | **S5 `t_37e59b1d` — do not start**; the rebuild gets its own card after his approval |
| **OQ-05** | **Domains — ANSWERED 2026-12-14 by the owner: both are purchased.** His words: *"domain mene purchase kiye hue hai 2 domains purchase kiye hue hai unka jikar bhi tumhe files me mil jayega"* — i.e. **`invitationhub.store`** and **`invitationhub.site`**, the two names the docs already use (`docs/api/API_CONVENTIONS.md`, `ENDPOINT_CATALOGUE_R1.md`, `SEO_GEO.md`: `invitationhub.store`, `invite.invitationhub.store`, `api.` / `media.`, `admin.invitationhub.site`, `partners.invitationhub.site`). The record is now in `OWNER_DECISIONS.md` **OD-30**. **Still unknown and asked as a one-liner, not blocking:** which registrar, and are the nameservers on Cloudflare yet (needed only at the DNS/deployment step: P5-02's real edge numbers, P5-14's cloud half). | answered — domains confirmed; registrar/NS detail pending (one line) | DNS/deployment cards only (P5-14 cloud half, P5-02 real edge numbers) |

## B. Pending — genuinely open, not blocking today (features, money, legal, accounts): OQ-08, OQ-11, OQ-12, OQ-13

*(2026-12-15: OQ-06, OQ-09, OQ-10 closed by ih-chief under the owner's word of the same day — "agar itni technical knowledge
mujhe hoti to me khud website develop karta… ye to tum dekhoge" — see Decided under OD-27 below.)*

| ID | Question | Status |
|---|---|---|
| **OQ-06** | **QA-34:** section fade-out ke waqt purani heading 3.5–4.4:1 par aati hai (apni hi ground par, fade ho rahi). Kya fade ke **har instant** 4.5:1 chahiye, ya fading text acceptable hai? | **ANSWERED 2026-12-15 — owner ne ih-chief ko decide karne diya; ruling: acceptable.** Fade ke dauraan 4.5:1 strict requirement nahi (poora dikhte waqt text 4.5:1 par hi rehta hai); QA-34 register me "known fade exception" note. No code change. |
| **OQ-07** | **11 naye bots** (`ih-studio` … `ih-docs`, 15:45–15:52 UTC bane) | **decided under OD-27:** koi bot bina card shuru nahi hota — ye ab sawaal nahi |
| **OQ-08** | **Model-API spending cap** aur key kiska (ADR-011 §1)? | **ANSWERED 2026-12-15 — owner's direction (verbatim: "AI ki zarurat hi na pade … apne aap perfect tarike se") and again: "(PDF / photo / WhatsApp screenshot se guests nikalna) mujhe ye kam bhi bina AI ke chahiye vo bhi bilkul perfect zero cost pr."** Direction: the product must run with **no AI / no paid API — zero cost**; the PDF/photo/WhatsApp-screenshot extraction also must be done by a **local engine (OCR/software), not an LLM**. `ai.enabled` default → false (card AI-OFF-1). This answer was taken BEFORE the owner's recommendation on the extraction approach — the no-AI extraction foundation is **pending the owner's permission** on ih-chief's plan (spike vs build). |
| **OQ-09** | **P2-02 governor speed** (A2-01 ka bacha hua hissa) — touch 3d-low par 6x CPU me governor ko 4 step chahiye, 20 s scroll me 2 milte hain. | **CLOSED 2026-12-15 (ih-chief, owner's delegation): moot** — ye sawaal `prototype/web` (purana prototype) ka hai, jo `prototype/love` se superseded ho chuka hai (OD-33). Accepted prototype ke gates (`checks.mjs` 11/11, AUDIT-2b/2c) clean hain; koi product impact nahi. |
| **OQ-10** | **Measuring methods:** A2-13, A2-17, A2-10, P4-09 (+ notes P4-07/08/12) | **CLOSED 2026-12-15 (ih-chief, owner's delegation): moot for the build** — ye measurement questions bhi `prototype/web` ke audit scripts ke hain (superseded, OD-33). Accepted prototype ka apna gate: `checks.mjs` 11/11 + AUDIT-2/2b/2c. Koi threshold ya check nahi badla. |
| **OQ-11** | **Phase 5 accounts:** Oracle Cloud, Cloudflare, Cashfree/Razorpay sandbox, private GitHub repo — kab banayenge? **Update 2026-12-15: the owner gave the GitHub repository** — `https://github.com/sagarmalik044-blip/online-invitation-platform` (remote `origin` added to the main checkout; nothing pushed yet — push waits on his word). Oracle / Cloudflare / Cashfree-Razorpay sandbox: still to open — guide `docs/orchestration/OQ-11-ACCOUNTS-GUIDE.md`. | partly answered (GitHub repo given); rest open |
| **OQ-12** | **L-39 templates** (aapne "baad me" kaha tha): corrections + L-39a formats (3D/2D/video/PDF) + art 21–23. | **ANSWERED 2026-12-15 — reopened by the owner: templates start now** (*"ek agent templates pr bhi laga do … template engine bhi sath ke sath build hota rahe … mujhe templates pr research kr ke do … dusro ki templates copy kr ke apne platform pr run krwani hai"* → **OD-35**; cards **TPL-RESEARCH-1** `t_65d5dbae` and **TPL-ENGINE-1** `t_f2a4b731`) |
| **OQ-13** | **Product/legal bundle:** native speakers (6 languages), asset rows, BR-93 (children's events), S-12 (family link), gift income model, real phones (C07/B16/D06), lawyer + CA. | open |

## Decided under OD-27 (ih-chief, 2026-12-08) — no longer asked

| Was | Decision | Why |
|---|---|---|
| **GOV-1 / OQ-03 — ratify or revert ih-studio's change to `ih_news_lib.py`** | **Ratified.** 144-line version stays. Nobody edits that file again without a card. | Tooling permission is the chief's under OD-27; it fixes both defects (crash **and** lost updates), 36/36 cron runs clean since, and `newstest\ih_news_lib.py.bak` is byte-identical to the original if it must go back. |
| **OQ-04 — may B02 be measured repeatably?** | **Yes.** N runs on the same unchanged build, publish the spread (min/median/max). **No threshold, no tolerance change** — 0.06 stays. S3 unblocked. | Repeating a measurement is not a method change that makes a row pass; today the rows flip on an unchanged build, so they decide nothing. |
| **OQ-07 — which of the 11 new bots start?** | **None without a card.** They stay idle. | Pace is the chief's call; the handover says specialists start when the phase needs them, and an idle bot inventing work is exactly what went wrong with `ih_news_lib.py`. |
| **OQ-10 — measuring methods** | **Split:** a broken measurement script is fixed by ih-chief as tooling; **what** is measured, or any threshold, stays the owner's. | Plumbing is ours, the yardstick is his. |
| **Harness `--url` (S3)** | **Allowed.** Thresholds, sampling, tolerance, analysis unchanged; every report states the URL/build; never re-register baselines; port 5174 stays the owner's preview. | Plumbing only. |

## B2. Reference prototype — identity split (owner, 2026-12-08)

| Kaunsa hissa | Kiska |
|---|---|
| **Fonts** (Bricolage Grotesque + Instrument Serif italic) | **hamara** |
| **Animation / motion** — **reference ki hi mirror hogi** (same timings/easing); mera pehla "motion hamara" wala reading **galat tha, withdraw** | **reference ka** |
| **Naam + logo** aur jo bhi identity-based hai (product wording, plan names, koi bhi claim/testimonial) | **hamara** |
| Layout, section order, components, colours + combinations, animations, spacing/radii/borders, image shapes | **reference (loveinvite) ka — bilkul mirror** |
| Unki artwork, logo, icons, copy, template images, code | **kabhi nahi** — same look apne assets se (OD-28) |

Card `LOVE-1` `t_7a4b7986` — port 5300, `prototype/love`, `prototype/web` untouched.

## C. Closed — what happened to the earlier asks (so nothing looks dropped)

| Was asked | What happened |
|---|---|
| **Merge `hermes/site/qa-42` → `main`** (not a decision — a git action that stays yours under OD-27) | Branch holds your own commits `68d0de5` (S1 perf fix) + `8083049` (diag scripts); S4's register rows are uncommitted there. Verified: stall **1204 → 636 ms**, captures pixel-identical, `checks.mjs` 10/10, JS 198.1 KB. Ready the moment you say "merge karo". |
| **Merge `hermes/site/a2-03` → `main`** | S2's A2-03 fix (**1.10 → 7.95:1**, settled captures byte-identical, checks 10/10), uncommitted on that branch — needs your commit first. |
| **"Phase 5 foundation commit kar dun?"** (asked 15:10 UTC) | **Aapne khud commit kar diya** — `dda6e18` (+63 files) aur `8d99f01` main par; `68d0de5`+`8083049` `hermes/site/qa-42` par. Sawaal retire. Ab sirf merge ka kaam bacha hai (upar section C). |
| **"Harness ko `--url` lene den?"** (S1/S2 ne poocha) | **Maine decide kar diya** (chief ruling): `--url` allowed — thresholds, sampling, tolerance, method same rehte hain; port 5174 aapka hi rehta hai. Koi check nahi badla. |
| **"Cron ka one-line fix ya full proposal?"** (F-016a) | **Closed** — ih-studio ne khud file badal di, aur maine use **ratify** kar diya (Decided under OD-27). |
| **Cron ke 3 failures (22:14 ih-site, 22:14 ih-qa, 22:35 ih-studio)** | Wajah mil gayi: shared `.tmp` path ka race. Ih-studio ke fix ke baad **36/36 runs clean**. |
| **11 bots kahan se aaye?** | Kahin record nahi hai ki kisne banaye (kisi doosre session ne, 15:45–15:52 UTC) — wahi OQ-07 me poocha hai. |

---

## Kya hua aaj ke cards par (short) — 2026-12-14

- **Done aaj (12 card, board 12:30 UTC):** P5-14a environments + IaC local half · P5-08c migration 003 + auth E2E · P5-09 policy engine + matrix · P5-10 flags + config registry · DB-4 TRUNCATE detector rule · LOVE-3, LOVE-3b, LOVE-4, LOVE-5, LOVE-6 (`prototype/love`) · AUDIT-1 (Phase 5 backend: 3 S2 + 4 S3) · AUDIT-2 (`prototype/love`: 3 S2 + 5 S3).
- **Running:** FIX-AUD1-04 (ih-db — ADR-021 Amd 2 Decision 2: migration 004 guards + detector exemption) · FIX-AUD1-DOCS (ih-docs — AUD1-05/06/07 docs cleanup).
- **Ready:** AUDIT-2b (ih-quality — re-audit the LAUD rows after LOVE-6). **Todo:** FIX-AUD1-01 (ih-devops — contract gate baseline) · P5-07b (ih-devops — worker scheduler tick).
- **Blocked on the board (5):** S5 `t_37e59b1d` · LOVE-1 `t_7a4b7986` · LOVE-2 `t_ba71df0b` · GOV-2 `t_0120ae07` · ART-1 `t_e3e857ef`.
- **Open owner questions:** section B — OQ-06, OQ-08, OQ-09, OQ-10, OQ-11, OQ-12, OQ-13. OQ-01 (2026-12-08) and OQ-05 (2026-12-14, OD-30) are answered (section A).
