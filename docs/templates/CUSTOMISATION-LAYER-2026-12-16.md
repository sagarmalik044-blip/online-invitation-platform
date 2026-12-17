# TPL-LAYER-1 — customisation layer for copied templates: skin = the copied page, brain = our layer

**Owner ke liye 3-line summary (Hinglish):**

1. Har copied template (48, 49, 50 aur aage jo bhi copy hoga) me **skin** waisi hi rehti hai — copied DOM,
   `clone.css`, quarantined art, `fonts/`, aur `site/ih-clone.js` ka design behaviour (sab hash-bound, koi edit
   nahi). Uske upar **brain** humari layer hai: ek per-template **`bindings.json`** (selector → humara data key)
   + ek shared renderer `@inv/template-runtime/clone` + engine ka wahi content model aur wahi `composeGuestView`
   payload — dobara nahi banaya.
2. Guest ko milta hai: cacheable **shell** (sirf design, koi host ya ceremony data nahi) + server ka per-guest
   payload (`GET /v1/guest-view/{token}`, sirf ticked ceremonies) + browser me layer payload ko DOM me bharta
   hai. Studio **P6-04** waisa hi rehta hai (draft If-Match → preview → publish → link), bas clone template
   uske binding se validate hota hai. Naya template copy karna = **copy + bindings.json + strings + gate** —
   koi naya code nahi.
3. Jo abhi nahi ho sakta ya owner ka decision chahiye — humare sheets ka look (RSVP/shagun/gallery/switcher),
   50 ka naya gallery section, palette variations, 6 bhashaon ke native speakers (OQ-13), ART-2/licence — sab
   §7 me cost + recommendation ke saath likha hai. **Templates section INCOMPLETE (L-39)**; cloned art
   third-party · owner-authorised (OD-35) · **not licence-clean** — public launch ART-2/licence tak nahi.

| | |
|---|---|
| Card | TPL-LAYER-1 `t_ebba3e99` — ih-architect · **design + contract only** (no code, no migration, no build, no card created) |
| Date | 2026-12-16 (IST; written after TPL-FUNC-1 `t_01d4d6cd` was APPROVED) · verified 2026-12-17 (IST) after the first run was interrupted |
| Status | **PROPOSED design + binding contract v1.** Nothing here is a decision: a decision exists only in `docs/orchestration/OWNER_DECISIONS.md` or `docs/decisions/ADR-*`. Every PROPOSED row says so. Owner gates are §7; slice cards are §8 and are created by ih-chief after the owner's nod. |
| Read whole first | `docs/templates/FUNCTION-CHECK-2026-12-16.md` (182 lines) · `docs/templates/COPIES-2-2026-12-16.md` (436 at the 2026-12-17 verification; 379 when the design was written) · `docs/templates/ENGINE.md` (591) · `docs/templates/COPIES-2026-12-15.md` (300) · `docs/orchestration/OWNER_DECISIONS.md` (128) · `docs/orchestration/PHASE6-PLAN-2026-12-15.md` (578) · `docs/api/ENDPOINT_CATALOGUE_R1.md` (476) · `apps/api/README.md` (680) · `packages/template-runtime/src/contract.ts`, `content.ts`, `guest.ts`, `customise.ts`, `slots.ts` |
| Tree at measurement | HEAD `f42378a` (committed while this card ran: TPL-FUNC-1, WIP TPL-COPY-2 round 3, P6-06); the working tree also carries TPL-COPY-2 round 3's in-flight edits (` M docs/templates/COPIES-2-2026-12-16.md`, ` M scripts/assets/check-copies2.mjs`, ` M templates/loveinvite-leela-gates/site/ih-clone.js`) — untouched by this card, and they moved while it ran; re-checked 2026-12-17 11:37 UTC: same HEAD, same three modified files |
| Deliverable | this file + the slice list in the card comment (§8) |
| Rights | cloned art third-party · owner-authorised (OD-35) · not licence-clean; templates section **INCOMPLETE (L-39)** |

## 0. What was measured for this design

All commands ran on 2026-12-16 in `C:\Users\sagar\Downloads\New folder`. Files beat memory; where an earlier doc
and the tree differ, the tree is recorded here.

| Item | Command / file read | Result |
|---|---|---|
| Tree | `git rev-parse --short HEAD`; `git status --short` | `f42378a`; other cards' edits present (left untouched) |
| Cross-reference baseline | `python -I tools/xref_check.py` | **PASS, 0 errors** (32 WARN, 1 CHECK, 13 INFO, 23 allowlisted) before writing |
| Clone files at measurement | `wc -c templates/<slug>/site/*` | 48: `index.html` 77,524 B · `clone.css` 59,790 B · `ih-clone.js` 17,936 B at measurement (19,694 B later — TPL-COPY-2 round 3 in flight) · 19 fonts; 49: 91,885 · 78,102 · 16,087 · 23 fonts; 50: 55,933 · 70,077 · 9,275 · 23 fonts |
| Clones are static DOM | `grep -c data-ih templates/*/site/index.html` | **0 / 0 / 0** — no binding attributes in any copy today |
| Reference CSS reacts to a `data-ih-*` attribute | `grep -n "data-ih-fade" templates/*/site/clone.css` | `[data-ih-fade]{transition:opacity 1s ease}` — 48:271, 49:588, 50:2835 |
| 50 carries reference i18n keys | `grep -c data-i18n templates/loveinvite-starry-serenade/site/index.html` | **64** (`data-i18n="theWeddingInvitation"` …) — the reference's own keys, no dictionary in the clone |
| 50 has an empty audio element | `grep -n lri-bg-audio templates/loveinvite-starry-serenade/site/index.html` | `<audio id="lri-bg-audio" preload="none" loop></audio>` — no `src` (FUNCTION-CHECK A13) |
| Host data is literal in cloned JS | `grep -n 2031\|wa.me\|BEGIN:VCALENDAR templates/loveinvite-leela-gates/site/ih-clone.js` | FUNCTION-CHECK B1 evidence (audit 11:30Z): 48 countdown target `:111`, wa.me text `:299-301`, ICS block `:305-311`, alt `:209`; 49 `:112`; 50 `:64`, `:173`. Line numbers shift while TPL-COPY-2 round 3 edits 48's `ih-clone.js` (ICS block at `:332` in the 15:xx tree) — the finding is the literals, not the lines |
| Engine contract is strict | `packages/template-runtime/src/contract.ts:525-699` | `templateManifestSchema` strict: `sections[].id` must be a registered section, `look` registered, theme tokens v1, `fonts.scripts.<script>` required for every non-Latin language among `languages[]`, variations, assets with art-role rules, music, perf budget |
| Slot vocabulary | `packages/template-runtime/src/slots.ts:15-31` | **15 slot keys**: `couple.bride.name`, `couple.groom.name`, `event.title`, `event.date`, `venue.name`, `venue.address`, `venue.mapsUrl`, `functions`, `families`, `gallery`, `story`, `contacts`, `variation`, `sections`, `music` |
| Content shape | `packages/template-runtime/src/content.ts:112-140` | `hostContentSchema` strict, `schemaVersion: "0"`; `functions[]` = `{id, name, kind, startsAt, venue?, dressCode?}`; `story[]` = `{title?, text}`; `gallery[]` = `{assetId, alt}`; `families[]`, `contacts[]`, `sections{hidden,order?}`, `music{source,trackId?}` |
| Content validator | `packages/template-runtime/src/content.ts:340-385` | every `functions[i].kind` needs a ceremony section (`ceremonyCard`/`ceremonyScroll`) with that `ceremonyKind`; every `gallery[i].assetId` must be a manifest image asset — **no host-uploaded gallery reference exists today** |
| Composition | `packages/template-runtime/src/guest.ts:400-522` | `composeGuestView` returns `GuestViewPayload` (`guest`, `couple`, `event`, `venue?`, `functions` ticked-only, `sections`, `assets` filtered, `families?`, `gallery?`, `story?`, `contacts?`, `music{muteButton:true}`, `theme`, `strings`, `viewerIsHost`, `locale`, `direction`); zero ticks → engine-injected `functionsEmpty` (`functions.none` string) |
| Studio backend exists | `apps/api/README.md:430-517` | P6-04 built: `GET`/`PUT …/invitation/draft` (If-Match `"rev-<n>"`), `GET …/revisions`, `POST …/revisions/{revisionId}/restore`, `POST …/invitation/publish` (Idempotency-Key, entitlement), `POST …/invitation/unpublish`; validation = `validateHostContent` on `template_versions.manifest` + `data_schema` (`apps/api/src/modules/customization/repository.ts:300-315`, `strings: {}`) |
| Links/resolver exist | `apps/api/README.md:597-680` | P6-06 built: 22-char base62 token, SHA-256 lookup, `resolve_guest_link(token_hash)` live lifetime (L-1), `GET /v1/internal/links/{token}/resolve` → `{state, eventId, invitationVersionId, og, locale, promoPageKey}` |
| Guest view not built | `ls apps/api/src/routes`; `grep -rn "guest-view" apps/api/src` | **no guest-view route/handler exists** (P6-08 owns it); no shell warmer yet (`NOOP_SHELL_WARM_HOOK`, `apps/worker/src/jobs/invitations/publish-fanout.ts:61-71`) |
| Ceremony list gap | `docs/api/ENDPOINT_CATALOGUE_R1.md` lines 102–104; `apps/api/README.md:224-271` | ceremony CRUD = POST/PATCH/DELETE only; **no host-facing GET list** of an event's ceremonies (the ICS path reads them internally, `apps/api/src/modules/events/repository.ts:1199-1226`) |
| Blessings guest read gap | `docs/api/ENDPOINT_CATALOGUE_R1.md` line 175; §12 lines 209–210 | guest can `POST /v1/guest/{token}/blessings`; **no guest read** of approved blessings in the catalogue (host read/moderation only, §12) |

---

## 1. Skin vs brain — where the seam is

### 1.1 Two template surfaces, one brain

| Surface | What it is today | Rendered by | Status |
|---|---|---|---|
| **Engine packages** | `templates/invitima-royal-gateway`, `loveinvite-chateau-keyhole`, `taptopromise-midnight-royale` — `template.package.json` (contract v0), section registry v1, six registered looks | `@inv/template-runtime` React renderer (`InvitationView`, looks) | TPL-COPY-1; honest limits in `COPIES-2026-12-15.md` §7 |
| **Static clones** | `templates/loveinvite-leela-gates` (48), `loveinvite-ganesh-palace` (49), `loveinvite-starry-serenade` (50) — the reference page's rendered DOM + its compiled CSS + our `ih-clone.js` + quarantined art; geometry **Δ0 px**, MAD ≤ 5 vs the reference (COPIES-2) | `site/index.html` + `site/clone.css` + `site/ih-clone.js` (today: static, build-time string-replace overlay only) | TPL-COPY-2; **this design is for this surface** |

The brain stays the same for both: the engine's **content model** (`HostContent`), **slot vocabulary**
(`SLOT_LIBRARY`), **validator** (`validateHostContent`), **host-edit engine** (`applyHostEdit` / `etagForRevision`),
**per-guest composition** (`composeGuestView` → `GuestViewPayload`), **licence gate** and **QA matrix**. The
only new things are a per-template **binding file** and one **clone renderer**.

### 1.2 What stays exactly the copied page (the skin — never edited by the layer)

| Piece | Role | Rule | Bound by |
|---|---|---|---|
| `site/index.html` | the 1:1 design master (rendered reference DOM, our demo content) | **never edited**; it is the source for the shell and the pixel proof | `fingerprint.indexHtml` (sha256) |
| `site/clone.css` | the reference's compiled CSS (fonts renamed `#ih-sound-btn` once, TPLC2-01) | **never edited**; a colour variation renders a *derived* stylesheet (§2.7) | `fingerprint.cloneCss` |
| `assets/` | quarantined art (images, videos, scratch bitmap) + `MANIFEST.md` | hash-bound rows; rights row `third-party · owner-authorised (OD-35) · not licence-clean` | `fingerprint.assetsManifest` + `manifest.assets[].contentHash` |
| `site/fonts/` | self-hosted OFL font files (+ script faces added by the layer slice) | licence rows; a non-Latin language needs its script pair | `fingerprint.fonts` |
| `site/ih-clone.js` | **our** design-behaviour script (gate, reveal, countdown, carousel, scratch/moon hold) | cleaned once by the clone behaviour contract (§1.5): no host literals, no submit, no ICS; then hash-pinned | `fingerprint.ihCloneJs` |

The skin supplies **art, look, layout, geometry and the design's own interactions**. Nothing in the skin decides
what a host or a guest reads, which ceremonies exist, which language is shown, or what any control does.

### 1.3 What our layer injects (the brain)

| Injected by our layer | Source | How it reaches the page |
|---|---|---|
| Host content — names, date, venue, ceremonies, story, family, contacts, gallery, variation | `invitation_versions.content` (P6-04 snapshot) | through `GuestViewPayload` → binding slots |
| Template copy (headings, labels, buttons) in 7 languages | template `strings/<locale>.json` | shell build fills the shell for its locale; the switcher re-fills from the bundle |
| Our function copy (RSVP form, shagun sheet, gallery, switcher, calendar, music, hooks) in 7 languages | platform translations namespace (`GET /v1/translations/{locale}/{namespace}`, P6-22) | layer modules |
| Per-guest facts — name (+ script forms), salutation, ticks, locale, `viewerIsHost` | `GET /v1/guest-view/{token}` (P6-08, from P6-06 resolver + P6-05 ticks) | `applyCloneView(document, binding, payload)` |
| Section presence — optional sections hidden by the host; ceremony sections only for ticked kinds; zero ticks → neutral line | `payload.sections` (composed by `composeGuestView`) | layer removes/adds DOM roots per binding `sections[]` |
| Colour variation | `content.variation` → `manifest.variations` | derived stylesheet from the binding's palette role map |
| Our functions — RSVP + Turnstile, shagun sheet, guest social gallery, host locked view, 7-language switcher, calendar, music, GH-1 hooks, notifications hooks | §5 | layer modules mounted at the binding's feature anchors; styled with the template's own palette/font tokens |
| A11y + reduced-motion fixes | §5.11 | always-on layer CSS + clone behaviour contract; never opt-in |

### 1.4 The seam decision — **`bindings.json` (selector → data key) + derived shell + one shared clone renderer**

**Chosen:** each copied template gets one data file, `templates/<slug>/bindings.json`. It maps **CSS selectors
in the fingerprinted clone DOM → semantic keys** (content slots, guest fields, string keys, derived values) and
declares the feature anchors and the template's manifest-equivalent data. At publish the shell builder produces
the guest-agnostic shell from `site/index.html` + `bindings.json` + `strings/`. At guest time the shared renderer
applies the payload to the shell through the same binding. No per-template code; the copied design master and
its stylesheet are never edited.

Why this seam and not the alternatives:

| Option | Why not |
|---|---|
| Write `data-ih-*` slot attributes into the copied DOM | (a) the copied CSS already reacts to an attribute of that family — `[data-ih-fade]{transition:opacity 1s ease}` in all three `clone.css` (48:271, 49:588, 50:2835); (b) `scripts/assets/check-copies2.mjs` pins every proof, capture and side-by-side to the sha256 of `site/index.html`, `clone.css`, `ih-clone.js`, so editing the DOM invalidates the captured-from chain and forces a re-proof for a data-only change; (c) every new copy would need an instrumentation script (code), not a data file |
| A per-template adapter module (code) | breaks the data-only rule (ADR-003 "templates are data, not code"; OD-35 "customisation layer apna"); every new copy becomes a deploy and a code review; template packages must not ship code |
| Rewrite the clone as an engine section package (TPL-COPY-1 path) | TPL-COPY-1 round 1 was rejected as an approximation; the six registered looks cover cover/hero only; the engine cannot reproduce 48/49's Tailwind-rendered reference DOM and 50's static page — Δ0 geometry / MAD ≤ 5 exist only with the copied DOM + CSS |
| Client-only overlay on `site/index.html` (no derived shell) | the raw clone HTML contains every ceremony and the demo names; serving it would put unticked ceremony data in the HTML before filtering — breaks L-2 / FR-REN-09 and FRONTEND_ARCHITECTURE §3 ("Never contains guest data or ceremony details") |
| Server-render per guest, no cached shell | contradicts the decided guest shell + client fetch architecture (FRONTEND_ARCHITECTURE §3, §4.5; ADR-002 Amendment 5), loses the edge cache, and would need an HTML parser inside the API |

### 1.5 The clone behaviour contract for `site/ih-clone.js` (our design-behaviour script)

`ih-clone.js` is **our** reviewed code that reproduces the reference's own interactions (measured, not copied).
It is part of the skin, one file per design, hash-pinned — and it is constrained so it can never compete with the
layer. This is a deliberate, recorded exception to "no JavaScript inside a template" that the clone path already
made (TPL-COPY-2); the template package (bindings, strings, assets) itself stays data-only. The ADR-003 wording
for it is owed by TPL-LAYER-2 (§8).

| Rule | Check (gate) |
|---|---|
| **CB-1** no host data literal: no couple/venue/event text, no date, no phone, no alt text with names | static scan of the file for the template's demo-token list and `2031`-style literals → 0 (today 48 `:111`/`:209`/`:299-311` at the FUNCTION-CHECK audit, 50 `:64`/`:173`) |
| **CB-2** never submits a form, never opens `wa.me`, never builds an `.ics` — the layer owns every network call and form | scan for `wa.me`, `BEGIN:VCALENDAR`, `submit` handler registration → 0 |
| **CB-3** no network/storage: no `fetch`/XHR/`WebSocket`/`sendBeacon`, no `document.cookie`, `localStorage`, `sessionStorage` | scan → 0 (A21 privacy stays true: FUNCTION-CHECK A21 measured 0 cookies, 0 storage, 0 third-party requests) |
| **CB-4** host data comes only from `window.__IH_VIEW` (set by the layer before the design script boots) — the countdown target reads `event.date` / the first ticked function's `startsAt`; the layer may still set `window.__IH_TARGET` from host data | scan for literal target dates; behaviour probe |
| **CB-5** obeys `window.IHLayer.prefersReducedMotion()` — no video autoplay, no carousel auto-advance, no parallax under `prefers-reduced-motion: reduce` | computed-style + animation-count probe under emulated reduce |
| **CB-6** never removes or rewrites nodes the binding owns (slots, section roots, feature anchors) | smoke test: after boot the bound nodes still resolve to the same elements |

### 1.6 Reuse map — what the layer takes from the engine unchanged

| Engine piece (today) | Used by the clone layer for | Change needed |
|---|---|---|
| `HostContent` v0 (`content.ts`) | host data shape for draft, version snapshot, composition | **additive v1** (§3.2) — optional fields only, v0 still valid |
| `SLOT_LIBRARY` (15 keys, `slots.ts`) | which content values a binding may reference | **additive** slot keys for v1 (`dressCode`, item paths) |
| `templateManifestSchema` / `parseTemplatePackage` | the derived manifest inside `bindings.json` is validated by the same strict schema | none — the binding carries a manifest-shaped block |
| `templateDataSchemaSchema` | the binding's `dataSchema` (required slots, tightened `maxLength`) | none |
| `validateHostContent` | P6-04 already calls it for draft save and publish | one extension for host-uploaded gallery refs (§3.4) |
| `applyHostEdit` / `etagForRevision` | P6-04 draft If-Match `"rev-<n>"` | none |
| `composeGuestView` → `GuestViewPayload` | per-guest filter (ticked-only functions/sections/assets, zero-ticks `functionsEmpty`, name resolution, locale/strings, theme) | additive payload fields (§4.2) |
| `licence-gate.ts` (`local_prototype` / `public_launch`) | the derived manifest's assets carry the same licence rows → `public_launch` blocked for third-party art | none |
| `qa-matrix.ts` | clone QA matrix (devices, in-app browsers, 7 languages × names, ceremony combos, reduced motion, budgets, licence) | clone surface entries (§8, TPL-LAYER-14) |
| P6-04 studio (draft/revisions/publish/unpublish), P6-06 links/resolver, P6-02 events, P6-05 guests | host workflow, link lifetime, functions/ticks | gaps named in §7 (no GET list of ceremonies; no guest-view route yet) |

---

## 2. Template binding contract v1 — what a freshly copied template needs

**Goal:** copying the next template from another website = **copy + write its bindings, no new code.**

```
templates/<slug>/
  bindings.json              # THIS contract (v1) — data only
  strings/<locale>.json      # template copy, 7 locales (en authored from the DOM, hi, mr, gu, bn, ta, te)
  site/                      # the 1:1 copy (unchanged, hash-bound): index.html · clone.css · ih-clone.js · fonts/
  assets/                    # quarantined art + MANIFEST.md (rights rows)
  shell/<locale>.html        # DERIVED build artifact (regenerated by the shell builder, never hand-edited)
```

### 2.1 `bindings.json` — top-level fields

| Field | Required | Rule |
|---|---|---|
| `bindingsVersion` | yes | literal `"1"` |
| `surface` | yes | literal `"clone"` |
| `id` | yes | equals the folder slug (kebab, 3–64) |
| `label` | yes | human name, e.g. `LoveInvite 48 — The Leela Gates` |
| `source` | yes | `{url, copyCard, copyDate}` — the reference URL captured, `TPL-COPY-2`, `2026-12-16` |
| `rights` | yes | `{state, allowedUse, assetManifest}` — `state` = `third_party_authorised`; `allowedUse` must carry the OD-35 note (`third-party · owner-authorised (OD-35) · not licence-clean`); `assetManifest` = `templates/ASSET-MANIFEST.md` section ref (ENGINE §5.1 rule reused) |
| `fingerprint` | yes | sha256 hex of `site/index.html`, `site/clone.css`, `site/ih-clone.js`, `assets/MANIFEST.md`, the font set, and the derived `shell/<locale>.html` (the gate recomputes every one; a mismatch = FAIL, never a silent drift) |
| `manifest` | yes | the derived template manifest in the engine's `templateManifestSchema` shape: `schemaVersion "0"`, `id`, `kind "web2d"`, `version` (semver), `languages` (the 7 OD-10 codes), `defaultLocale`, `sections[]` (registry ids, `optional`, `ceremonyKind` for ceremony sections), `theme` (7 palette roles + `paletteExtra` + `fonts` incl. `scripts.{latin,devanagari,gujarati,bengali,tamil,telugu}` pairs + `geometry` + `motion` presets incl. `reducedMotion`), `variations[]`, `defaultVariation`, `assets[]` (`contentHash`, `kind`, `mime`, `bytes`, `licence` — same shape as a package), `music{defaultTrackId: null}`, `perfBudget` |
| `dataSchema` | yes | the engine's `templateDataSchemaSchema`: `{schemaVersion: "0", slots: [{key, required, maxLength?}]}` — required slots + tightened text limits the design can hold (measured, e.g. name ≤ 60) |
| `sections` | yes | clone DOM map (§2.4) |
| `slots` | yes | the slot map (§2.3) — the heart of the contract |
| `palette` | no | `{roles: {<role>: [<literal hex…>]}, variations: {<id>: {<role>: "<hex>"}}}` — how a colour variation recolours the copied CSS (§2.7) |
| `features` | yes | the feature map (§2.5) — anchors for our functions |
| `strings` | yes | `{<locale>: {file, sha256}}` for the 7 locales; every bundle has the same key set |
| `staticGlyphs` | no | text nodes that contain no letter/digit (ornament glyphs such as `&`, `·`, `✦`) — the gate treats them as decoration; anything with a letter/digit must be bound |
| `a11yTargets` | no | selectors of interactive nodes that get the layout-neutral 44 px hit-area expansion (§5.11) |

### 2.2 The slot map (`slots[]`) — one entry per bound node

Shape (selectors below are illustrative; the real selectors are written per clone and proven by the gate):

```json
{ "key": "couple.bride.name", "selector": "#root > section:nth-of-type(1) h1 span", "part": "text", "format": "none" }
{ "key": "event.date", "selector": "#root > section:nth-of-type(1) .hero-date", "part": "text", "format": "dateLong" }
{ "key": "derived.calendar.googleUrl", "selector": "a[href*=\"calendar.google.com\"]", "part": "attr", "attr": "href" }
{ "key": "strings.hero.kicker", "selector": "#root > section:nth-of-type(1) .hero-kicker", "part": "text" }
```

| Field | Rule |
|---|---|
| `key` | from the key namespaces below; the gate rejects an unknown key |
| `selector` | CSS selector; must match **exactly one** node in the fingerprinted DOM (0 or >1 = FAIL) |
| `part` | `text` (replace textContent) · `segments` (array of `{copy: "<stringKey>"}` / `{slot: "<key>"}` for mixed copy+data nodes, e.g. "The Wedding Of · {names}") · `attr` (plus `attr: href \| src \| alt \| title \| datetime \| aria-label`) · `list` (clone a prototype per item; see below) |
| `format` | optional: `dateLong`, `dateShort`, `time`, `dateTime`, `initials` (monogram), `upper`, `none` |
| `hideWhenEmpty` | optional `true`: hide the bound node (or `hide: "<selector>"`) when the value is empty — e.g. families row |
| `when` | optional condition: `viewerIsHost`, `shagunEnabled`, `galleryEnabled`, `musicEnabled`, `blessingsEnabled`, `functionTicked:<kind>` |
| `list` | `{item: "<selector inside the prototype>", slots: [ …entries with item-scope selectors and the same key namespaces… ]}` — e.g. the 4 event cards, 5 gallery slides, 4 story cards, 3 blessings |

**Key namespaces (what a key may name):**

| Namespace | Source | Examples |
|---|---|---|
| bare slot key (no prefix) | the host content (`HostContent`) — the `SLOT_LIBRARY` keys plus item paths, written bare as in the engine | `couple.bride.name`, `couple.groom.name`, `event.title`, `event.date`, `venue.*`, `functions[].name`, `functions[].startsAt`, `functions[].venue.address`, `functions[].venue.mapsUrl`, `functions[].dressCode`, `functions[].description`, `families[].role`, `families[].names`, `story[].when`, `story[].title`, `story[].text`, `gallery[].alt`, `contacts[].name`, `contacts[].phone` |
| `guest.*` | `GuestViewPayload.guest` (resolved by `resolveGuestName`: host override → engine form → legacy `nameInScript` → original) | `guest.name`, `guest.salutation`, `guest.nameInScript` |
| `strings.<key>` | the template's own copy for the resolved locale (`strings/<locale>.json`) | `strings.hero.kicker`, `strings.rsvp.heading`, `strings.calendar.google` |
| `layer.<key>` | our function UI copy from the platform translations namespace (P6-22) | `layer.rsvp.submit`, `layer.shagun.copyUpi`, `layer.gallery.upload` |
| `derived.<key>` | computed by the layer from content/payload | `derived.couple.initials`, `derived.countdownTarget`, `derived.calendar.googleUrl`, `derived.calendar.icsUrl` |

**Coverage rule (R-1):** every text node that contains a letter or digit, every `alt`/`title`/`href`/`src`
that carries content or a link, and every repeated-item prototype must be claimed by **exactly one** binding
entry. The gate walks the fingerprinted DOM, subtracts the bound nodes and the `staticGlyphs`, and fails with
the list of unclaimed nodes ("unbound visible text at …"). No visible host or template text can stay hard-coded.

**Mixed copy + data:** a text node like `Dearest Family and Friends` stays a string; a node like
`The Wedding Of — {couple}` is `part: "segments"` with one `copy` and one `slot` segment. Splitting a node into
two wrappers happens only in the **derived shell**, never in `site/index.html`.

### 2.3 Template copy (`strings/<locale>.json`)

- Key set: `strings.hero.kicker`, `strings.couple.quote`, `strings.rsvp.heading`, `strings.functions.none` (the
  neutral line, the engine's `functions.none` key), … — flat keys, same set in all 7 locales (the gate fails on
  any missing/extra key).
- `en` is authored from the clone DOM's own template copy (the bindings extract it). `hi` is written by the
  team. `mr`, `gu`, `bn`, `ta`, `te` start as **draft** strings until the native-speaker review (OQ-13) — the
  bundle records `"status": "draft"` per locale; nothing claims native review before it happens.
- The 50 clone's existing `data-i18n` attributes (64 nodes) are reference keys, not a dictionary — they are
  usable as selectors but our keys are our own (`strings.*`).

### 2.4 `sections[]` — clone DOM map

| Instance key (engine) | Registry id | Clone root (selector) | Optional | Notes |
|---|---|---|---|---|
| `cover` | `cover` | first `<section>` (gate/opener overlay) | no | gate is the design's own interaction (CB) |
| `hero` | `hero` | hero section root | no | guest greeting anchor here (§5.1) |
| `couple` | `couple` | `#couple-section` (48) / equivalent | yes | binds couple + parents (`families`) |
| `story` | `story` | story section | yes | 48/49 only |
| `countdown` | `countdown` | countdown section | yes | 48/49/50 |
| `scratchReveal` | `scratchReveal` | 48 scratch card / 49 lotus / 50 moon hold block | yes | design interaction stays in `ih-clone.js` |
| `ceremonyCard:<kind>` | `ceremonyCard` | the events / schedule section root (shared) | no | one manifest entry per function kind the design can show (48: 4, 49: 3, 50: 4); ticked-only list |
| `gallery` | `gallery` | gallery section | yes | 48/49 have one; 50 has **none** — §7 #2 |
| `venue` | `venue` | venue section | yes | 50 |
| `dressCode` | `dressCode` (**new registry id**) | dress section | yes | 50 only; registry v1 has no dress section — the registry id + slot key arrive with V1-4 (§3.2) in TPL-LAYER-2 |
| `rsvp` | `rsvp` | `#rsvp` / rsvp section | no | form replaced by the layer form inside the section frame |
| `blessings` | `blessings` | blessings carousel | yes | 48/49 |
| `shagun` | `shagun` | registry / gift section | yes | sheet replaces the bank-details box |
| `contacts` | `contacts` | details / coordinator block | yes | 50 |
| `finale` | `finale` | footer / thank-you block | no | footer brand hook |

`functionsEmpty` is **engine-injected only** (never listed): at zero ticked functions `composeGuestView` omits
every `ceremonyCard:*` section and adds `functionsEmpty`; the layer removes the card list and renders the
neutral line (`strings.functions.none`) inside the section at `features.functionsEmpty.anchor` — never an empty
gap, never an assumption (L-2, BR-78).

### 2.5 Feature map (`features`) — where our functions mount

Each entry names a template-specific anchor; **generic** fixes (reduced motion, 44 px hit areas, viewport
rewrite, privacy) are always-on and are not opt-in per template (R-1 consistency).

| Key | Anchor shape | Function |
|---|---|---|
| `guestGreeting` | `{anchor, insert: "after"}` | the guest's own name on the page (L-2; OD-11a — not in the URL) |
| `functionsEmpty` | `{anchor, mode: "replace-body"}` | neutral line at zero ticks |
| `languageSwitcher` | `{anchor, position, replace?}` | sticky 7-language switcher (OD-10/OD-10a); 50: replaces the dead `#floating-lang-root` control |
| `rsvp` | `{section, replace: "<form selector>", ceremonyControls: true}` | RSVP form + Turnstile + per-ceremony attendance |
| `shagun` | `{section, replace: "<bank box selector>"}` | shagun sheet (OD-04/OD-04a) |
| `gallery` | `{section?, anchor, insert: "after"}` | guest social gallery + host locked view |
| `calendar` | `{anchor, google: true, ics: true}` | `.ics` + Google Calendar from host data (48 keeps its two buttons; 49/50 get injected buttons at the countdown anchor) |
| `music` | `{button: "<sound button selector>", media?: "<audio selector>"}` | real audio behind the existing mute button (48/49: `#ih-sound-btn`; 50: `.lri-sound-btn` + `#lri-bg-audio`) |
| `hooks` | `{footerBrand, postRsvpCta, postGiftCta, galleryBrand, guestOffer, previewCardBrand: "server"}` | GH-1 placements (admin-managed, translated, A/B per link) |
| `notifications` | `{onRsvp: true, onUpload: true, onShagun: true, onBlessing: true}` | backend events the layer's writes trigger (P6-19); no page UI |

### 2.6 Assets, hash and rights (inside the binding)

- `manifest.assets[]` lists every art file with `contentHash`, `bytes`, `mime`, `kind` and `licence`
  (`third_party_authorised`, source URL, `allowedUse` with the "not licence-clean" note) — the same rows
  `templates/ASSET-MANIFEST.md` carries (48: 30 rows, 49: 31, 50: 6 = 67) and the same shape ENGINE §5.1 uses.
  The licence gate then answers `local_prototype` = allowed (INFO), `public_launch` = **blocked per asset**.
- `fingerprint` ties the binding to one exact copy: any change to a clone file fails the gate until the
  binding (and its proofs) are regenerated — a selector can never silently drift with the DOM.
- `rights.state` stays `third_party_authorised` until ART-2 own art or a licence lands (OD-35, OQ-13).

### 2.7 Colour variations on a copied stylesheet

The reference CSS uses literal hex values, so a variation cannot be a `var()` swap. The binding declares the
template's palette roles as **literal → role** lists (`palette.roles`), and a variation maps role → new hex.
The renderer emits a **derived stylesheet** (`<style id="ih-theme">` loaded after `clone.css`) generated by
substituting only the declared literals; the stored `clone.css` is never edited. Default variation = identity.
The QA matrix checks WCAG AA (≥ 4.5:1) on the token pairs of every declared variation (as `copies.test.ts`
does for packages). Images and videos are not recoloured — only the declared literal colours change.

### 2.8 The binding gate — `scripts/assets/check-clone-bindings.mjs` (new, slice TPL-LAYER-2)

| Assertion | Fail means |
|---|---|
| `bindingsVersion`/`surface`/`id` valid; `manifest` parses under `templateManifestSchema`; `dataSchema` parses under `templateDataSchemaSchema`; derived `TemplatePackage` parses | the binding is not a valid template contract |
| every `fingerprint` hash recomputed == recorded; `shell/<locale>.html` == regenerated shell | the copy or the shell moved under the binding |
| every `slots[].selector` and `sections[].root` and `features.*.anchor` matches **exactly one** node (0 or >1 = FAIL) | a selector drifted or is ambiguous |
| every slot key is in the allowed namespaces / slot library | an invented key |
| text coverage: every letter/digit text node is claimed once; every `alt`/`title`/link attr claimed; unclaimed list printed | R-1 hole (hard-coded text) |
| every `strings` locale has the identical key set; `functions.none` present in every locale | an untranslatable neutral line |
| every manifest asset hash matches the file on disk; every asset carries the OD-35 licence row; licence gate: `local_prototype` ok, `public_launch` blocked | rights regression |
| `ih-clone.js` passes the CB scan (no host literals, no `wa.me`, no ICS, no network/storage) | clone behaviour contract broken |
| shell leak scan: the shell contains none of the design master's demo content tokens (names, dates, venues, phone, event titles) and no ceremony card text | L-2 leak into the cacheable shell |
| negative controls: broken selector → FAIL; wrong fingerprint → FAIL; unbound text node → FAIL; missing locale key → FAIL; public_launch licence → BLOCKED | the gate must fail, not skip |

### 2.9 Copy recipe — the next template, no new code

1. Capture the reference per TPL-COPY-2 (DOM, CSS, assets one at a time, Defender scan, manifest rows, our demo
   content only where it must be ours) → `templates/<slug>/site`, `assets/`.
2. Write `bindings.json`: `manifest` (sections, theme tokens measured, variations, assets), `dataSchema`,
   `sections[]`, `slots[]`, `palette`, `features`.
3. Write `strings/<locale>.json` (en from the DOM's template copy; hi; 5 drafts; `functions.none` in every one).
4. Clean `site/ih-clone.js` to the clone behaviour contract (CB-1..6).
5. Run the shell builder → `shell/<locale>.html`; fill `fingerprint`.
6. Run `node scripts/assets/check-clone-bindings.mjs` → PASS (every assertion above).
7. Render proof pages 01–05 through the layer and the side-by-side at 390×844 @2x and 1440×900 — geometry Δ0,
   MAD ≤ 5, bigPct ≤ 5 (the COPIES-2 tolerances, unchanged); axe 0 serious/critical; console 0.
8. ih-quality review. Templates section stays **INCOMPLETE (L-39)**; rights rows stay not licence-clean.

---

## 3. Data model of an invitation — host data → template slots

### 3.1 The content model (v0, exists today) mapped to what the card asks

A host's invitation content is one JSON document, `invitation_drafts.content` → snapshot
`invitation_versions.content` (P6-04). Its shape is `HostContent` v0 (`packages/template-runtime/src/content.ts`).

| What the owner listed | Content slot today (v0) | What a clone binds it to | Source table / module | Missing? |
|---|---|---|---|---|
| Couple names | `couple.bride.name`, `couple.groom.name` | hero names, cover names, footer, `<title>` | content | no |
| Family names | `families[] = {side, role, names}` (max 20) | parents rows in the couple section | content | no |
| Event title | `event.title` | `<title>`, hero kicker if host-named | content / `events.title` | no |
| Wedding date/time | `event.date = {local, timeZone}` | countdown target, hero date, calendar | content / `events.starts_at` + `timezone` | no |
| Ceremonies — title, date, time, venue, address, map, dress code | `functions[] = {id, name, kind, startsAt, venue{name,address,mapsUrl}, dressCode}` (max 30) | event cards (title/time/date/venue/address/map/dress code), ceremony list, `.ics` | `ceremonies` + `venues` (P6-02 / P5-17) | per-event **description** (50) and `endsAt` missing → v1 |
| Ceremony — ticks (per guest) | not content: `guest_ceremony_access` (P6-05) → `functionTicks` in `GuestContext` | which ceremony cards appear; zero ticks → neutral line | `guest_ceremony_access` | no |
| Story | `story[] = {title?, text}` (max 20) | story cards | content | **`when`** (48/49 year line) missing → v1 |
| Gallery | `gallery[] = {assetId, alt}` (max 30) — **template asset ids only** today | host gallery slides | `media_items` (P6-20/P6-24) | **host-uploaded photo refs** missing → §3.4 |
| Blessings | not content — `blessings` table (guest POST, host moderation) | blessings carousel | `blessings` (P6-11) | guest **read** missing in catalogue → §7 #5 |
| Shagun UPI | not content — `host_upi_payees` + `shagun_ledger` | shagun sheet | P6-16 | no (sheet per §5.3) |
| RSVP | not content — `rsvps` + invitation RSVP settings | RSVP form state | P6-11 | no |
| Contacts | `contacts[] = {name, role?, phone?}` (max 20) | coordinator / assistance block | content | no |
| Music | `music = {source: templateDefault\|track\|none, trackId?}` | mute button + player | `music_tracks`, `event_music` (P6-28) | library empty today (§7 #8) |
| Language | not content — guest locale (`GuestContext.locale`), template `languages[7]` | switcher + strings + script fonts | `languages`, `translation_entries` (P6-22) | no |
| Dress code (50 section) | — | 50 dress section | content | **`dressCode`** block missing → v1 |
| Guest's own name | not content — `GuestContext.firstName` / `nameTranslations` / `nameInScript`, `guests.salutation` | guest greeting; letter greeting | `guests`, `name_transliterations` (P6-22) | payload must carry name forms → §4.2 |
| Colour | `variation` (must be a manifest variation id) | derived stylesheet (§2.7) | content | no |
| Section on/off | `sections.hidden[]` (only `optional` sections; `sections.order?`) | layer removes the section root | content | reorder: not offered on clones in v1 (§7 #9) |

### 3.2 Content v1 — the additive proposal (PROPOSED; contract version bump)

`schemaVersion` becomes `"1"` for new content; **v0 content stays valid** (the validator accepts both; a v1
field on v0 is an error). Every addition is optional and justified by a gap row of FUNCTION-CHECK.

| # | Addition | Why (gap row) | Shape |
|---|---|---|---|
| V1-1 | `story[].when?` | 48/49 story cards show a year line (`2021`, `2023`, `2025`, `2026`) that has no slot (A8) | text, ≤ 40 |
| V1-2 | `functions[].endsAt?` | `.ics` DTEND per ceremony (FR-EVT-06, A6) | `localDateTime` |
| V1-3 | `functions[].description?` | 50 schedule card description per event (A7) | text, ≤ 240 |
| V1-4 | `dressCode?` | 50's dress section: description, ladies, gentlemen, palette chips (A7) | `{description?≤240, ladies?≤240, gentlemen?≤240, palette?: [{name≤24, hex}]≤8}`; new slot key `dressCode` + the new registry section id `dressCode` (registry addition, TPL-LAYER-2) |
| V1-5 | `gallery[]` may reference a host-uploaded photo | host photos replace the reference demo photos (A9a, A17; L-24) | `assetId` may be a `media_items.id` owned by the event; validator accepts a host-asset id set (§3.4) |
| V1-6 | new slot keys in `SLOT_LIBRARY` | the three new values above | `story[].when` is inside an existing list slot (`story`); add `dressCode` |

Not added (and why): `blessings`, `shagun`, `rsvp`, `language`, `hooks`, `guest name`, `viewerIsHost` are
**not host content** — they are live state, per-guest data or admin-managed placements with their own tables and
endpoints (§3.5). `event.title` already exists; 50's "A Celestial Love Serenade" is template copy (string).

### 3.3 Ceremonies ↔ `content.functions[]` — one source of truth

Today `ceremonies` (events module, P5-17/P6-02) and `content.functions[]` (P6-04) are two copies with **no link**:
the studio has no GET list of ceremonies (only POST/PATCH/DELETE exist), and nothing compares the draft's
functions with the event's ceremonies. That is a BUG-4-class drift waiting to happen (the ICS/date drift already
found in the 48 proof).

**Rule (PROPOSED contract, TPL-LAYER-6):**

1. `content.functions[].id` **is** `ceremonies.id` (a UUID; the schema accepts it — `invitationFunctionSchema`
   allows a slug or UUID). Guest ticks (`guest_ceremony_access.ceremony_id`) and `functionTicks` therefore
   match the same ids — the engine's `ticked.has(fn.id)` filter works unchanged.
2. The **ceremonies module owns** name, kind, startsAt, endsAt, venue, dressCode. The studio's functions tab
   edits ceremonies through the existing ceremony routes; `content.functions[]` is a **projection** of them
   (names, kind, startsAt, venue, dressCode, endsAt, description).
3. `PUT …/invitation/draft` accepts `functions[]` only as a projection: a function id that is not a live
   ceremony of the event is `400 VALIDATION_FAILED` (`functions.<i>.id`). On **publish**, the stored draft's
   functions must equal the event's live ceremonies (same ids, same fields) or `422 PUBLISH_VALIDATION_FAILED`
   with code `FUNCTIONS_OUT_OF_SYNC` — the immutable snapshot can never disagree with the ceremonies of its
   event.
4. Gap to close first: **a host-facing list of the event's ceremonies is missing** from the catalogue (it has
   POST/PATCH/DELETE at `/v1/events/{eventId}/ceremonies`; the ICS path reads them internally). Additive
   `GET /v1/events/{eventId}/ceremonies` (list) is PROPOSED for the events module card.

### 3.4 Host-uploaded gallery references (`gallery[]`)

`validateHostContent` today rejects any `gallery[i].assetId` that is not a manifest image asset
(`content.ts:370-385`). Host photos arrive through the upload pipeline (`POST /v1/events/{eventId}/assets`
presign → scan → `media_items`, P6-24/P6-20; L-19, L-24). PROPOSED extension: `validateHostContent(template,
content, {hostAssetIds})` — `assetId` is valid when it names a manifest image asset **or** an image media item
of this event (the studio service supplies the owned set; the manifest check stays for template assets). The
guest payload keeps only the guest's allowed assets; gallery items whose asset is not in the payload set are
dropped (existing rule). This is a contract change owned by TPL-LAYER-6 + the P6-24 card.

### 3.5 Tables the design maps to (no new table is proposed)

| Table | Role | Card |
|---|---|---|
| `invitations` | event ↔ template binding, `published_version_id`, `lock_version` | P6-04 (migration 007) |
| `invitation_drafts` | `content` jsonb + `lock_version` → `ETag "rev-<n>"` | P6-04 |
| `invitation_versions` | immutable snapshot: `content`, `content_hash`, `version_no` | P6-04 |
| `events`, `venues`, `ceremonies`, `event_slug_history` | event, venue, functions, slug history | P6-02 / P5-17 |
| `templates`, `template_versions` | the clone descriptor: `template_versions.manifest` = the binding's manifest block (+ `surface: "clone"`, binding file ref + fingerprint), `data_schema` = the binding's `dataSchema` | schema exists; admin wiring P6-28 |
| `template_assets`, `licenses`, `template_qa_runs`, `template_qa_findings` | asset rows, licence rows, clone QA runs | schema exists; P6-28 wiring |
| `guests`, `guest_groups`, `guest_ceremony_access` | guest, ticks (`functionTicks`) | P6-05 |
| `guest_links`, `link_events`, `guest_link_stats` | personal links, token hash, lifetime | P6-06 |
| `rsvps`, `blessings` | RSVP per function, blessings moderation | P6-11 |
| `host_upi_payees`, `shagun_ledger` | shagun sheet, ledger | P6-16 |
| `media_items`, `media_likes`, `media_moderation_actions`, `media_download_purchases` | host/guest photos, likes, reports, paid download | P6-20 / P6-21 / P6-27 |
| `music_tracks`, `template_music_defaults`, `event_music` | music library, template default, host choice | P6-28 |
| `growth_hooks`, `growth_hook_variants`, `promo_pages`, `notifications` | GH-1 hooks, promo page, host notices | P6-31 / P6-19 |
| `languages`, `translation_entries`, `name_transliterations` | 7 languages, bundles, name forms | P6-22 |

**No migration, no new table** is proposed by this design. Every table exists in migration 001; grants arrive
with the module cards (PHASE6-PLAN §1 rule).

---

## 4. Per-guest composition (L-2, OD-11a)

### 4.1 Where it happens — server filter, client paint

| Step | Where | What happens |
|---|---|---|
| 1. Request | edge + guest BFF | `https://invite.invitationhub.store/{event-slug}/{token}` (OD-11a; `/i/{token}` alias). The BFF calls the service-only resolver `GET /v1/internal/links/{token}/resolve` (P6-06, built). |
| 2. Shell | edge cache | ACTIVE → the Worker serves the guest-agnostic **shell** for `(invitationVersionId, locale)` (one shell per version × locale, `Cache-Tag: invver:{id}, event:{id}` — FRONTEND_ARCHITECTURE §3; ADR-002 Amendment 5). The shell carries **no guest data and no host/ceremony data** — only the design, the template copy in that locale, the binding bundle, and our layer bundle. Any non-ACTIVE state → friendly variant / promo page (P6-08/P6-31). |
| 3. Guest JSON | server, only | The layer calls `GET /v1/guest-view/{token}` (`private, no-store`; P6-08, not built yet). The server resolves the token (P6-06), loads the guest, the ticks, the pinned `invitation_versions.content`, builds `GuestContext` and calls **`composeGuestView`** (engine, unchanged) → `GuestViewPayload`. |
| 4. Filter | server | `composeGuestView` keeps only the guest's **ticked** functions; ceremony sections only for ticked kinds; assets only common + ticked kinds; zero ticks → `functionsEmpty`; resolves the guest's name (host override → engine transliteration → legacy `nameInScript` → original) and locale/strings/theme. Unticked ceremony data **never leaves the server**. |
| 5. Paint | browser | `applyCloneView(document, binding, payload)` fills the bound slots, clones the list prototypes, removes hidden/unticked section roots, injects the derived variation stylesheet, then boots `site/ih-clone.js` with `window.__IH_VIEW = payload` and the enabled feature modules. |

**Why not server-render the per-guest HTML:** the decided guest architecture is a cacheable guest-agnostic shell
plus a client fetch of the guest JSON (FRONTEND_ARCHITECTURE §3, §4.5; ADR-002 Amendment 5). The shell rule
"never contains guest data or ceremony details" is exactly what makes L-2 hold at the edge; a per-guest HTML
render would need a server HTML parser and would give up the cache. The shell's static template copy (headings,
labels) is already filled in the guest's locale, so the page reads in the right language before the payload
arrives; the bound host/guest slots fill after it.

### 4.2 The payload — `GuestViewPayload` reused, plus the additive fields

`GET /v1/guest-view/{token}` returns the engine's `GuestViewPayload` (`guest.ts:249-298`), which the catalogue's
summary (`ENDPOINT_CATALOGUE_R1.md:172`) does not fully list. What the clone layer needs beyond today's payload:

| Field | Why | Status |
|---|---|---|
| `guest.nameTranslations?` | the switcher must re-show the guest's name in the newly chosen language without a refetch (L-3; max 14 pre-computed forms already in `GuestContext`) | **additive** to the payload (own guest's name only) |
| the catalogue's `rsvp{state, deadline}`, `blessingsEnabled`, `shagunEnabled`, `galleryEnabled`, `musicEnabled` | the layer mounts only the functions the event enables; the catalogue lists them for this endpoint, the engine payload does not carry them yet | **additive** to the payload (P6-08 implements both) |
| `viewerIsHost` | already in the payload (privilege-free hint, L-27) | exists |

The layer never calls a host endpoint; all guest calls are the token-scoped `/v1/guest/{token}/*` routes of
ENDPOINT_CATALOGUE_R1 §10. The payload carries no other guest's name, tick, RSVP or photo, no token hash, no
licence metadata (existing `GuestAssetRef` rule).

### 4.3 Guest's name (L-2, OD-11a) and zero ticks (L-2, BR-78)

- **Name on the page:** the layer renders the resolved name at `features.guestGreeting.anchor` (48/49: under
  the hero names; 50: the letter's greeting line). OD-11a: the name is **not** in the URL; the preview card's
  OG tags are server-rendered by the guest app (P6-08), not by the shell.
- **Only ticked ceremonies:** the server already filtered `payload.functions` and `payload.sections`; the layer
  renders one event card per entry of `payload.functions` (the binding's list template) and removes every
  `ceremonyCard:*` root when no ticked function of a kind exists.
- **Zero ticks:** `payload.sections` carries the engine-injected `functionsEmpty`; the layer replaces the card
  body with `strings.functions.none` (translated in all 7 locales) — a neutral line, no assumption (never "you
  are invited to the wedding" for an unticked guest).

### 4.4 Leak gates (measured, not claimed)

| Gate | What it proves |
|---|---|
| Shell leak scan (binding gate) | the shell HTML contains none of the design master's demo tokens (names, dates, venues, phone, event titles) and no ceremony card text |
| Network-capture spec (Playwright, like `tests/e2e/template-guest-network.spec.ts`) | a guest ticked to one ceremony never requests or receives another ceremony's text, asset hash or section |
| Payload test | `payload.functions` ids == ticked ids; unticked ceremony name/venue/dressCode/start absent from the JSON; zero ticks → `functionsEmpty` present, `sections` has no `ceremonyCard:*` |
| Privacy assertion (A21) | after unlock: `document.cookie=""`, `localStorage=[]`, `sessionStorage=[]`, 0 third-party requests; no cookie or storage written by the layer (CB-3) |

### 4.5 Host viewer hint → locked view

`viewerIsHost` is true only when the logged-in host's privilege-free hint cookie belongs to the event's owner
(ADR-002 Amendment 6, L-27). It grants nothing and changes only the gallery presentation to the locked host
view (count, price tag, pay-for-download pop-up — L-25, BR-93). Downloads are sold and served only on
`invitationhub.store` against the real session (ENDPOINT_CATALOGUE_R1 §27); the guest hostname has no download
route. The admin toggle `gallery.lock_for_host_on_guest_link` (default on) stays honoured.

---

## 5. Our functions on every template — the gap list, closed by the layer

### 5.1 Master table

| Function (gap rows) | Endpoint(s) | Binding key / mount | Replaces | Layer module chunk |
|---|---|---|---|---|
| Guest greeting (A3) | payload only | `features.guestGreeting` | — (new, L-2 requires it) | core |
| Per-guest ticks + zero ticks (A4) | payload (`composeGuestView`) | `sections[]` + `features.functionsEmpty` | static `04`/`05` proof edits | core |
| RSVP + Turnstile + per-ceremony (A12, L-16) | `GET`/`PUT /v1/guest/{token}/rsvp` | `features.rsvp` | baked form submit (48 local text, 49/50 wa.me) | `rsvp` |
| Shagun sheet (A11; OD-04/OD-04a) | `GET`/`POST /v1/guest/{token}/shagun` | `features.shagun` | "Digital Wishes Box" bank-details placeholders | `shagun` |
| Guest social gallery (A9b; L-28/L-29/OD-13) | `GET /v1/guest/{token}/gallery`, `POST …/gallery/uploads`, `POST …/uploads/{mediaItemId}/complete`, `GET …/uploads/{mediaItemId}`, `PUT`/`DELETE …/gallery/{mediaItemId}/like`, `POST …/gallery/{mediaItemId}/report`, `DELETE …/gallery/{mediaItemId}` | `features.gallery` | none (new) | `gallery` |
| Host locked view (A17; L-25/L-27/BR-93) | same gallery list + `viewerIsHost` | `features.gallery` (locked) | none | `gallery` |
| 7-language switcher + transliteration (A15; OD-10/OD-10a, L-3) | `GET /v1/languages`, `GET /v1/translations/{locale}/{namespace}` (P6-22) + template bundles | `features.languageSwitcher` | 50 dead EN/HI control | `lang` |
| Calendar — `.ics` + Google (A6; FR-EVT-06) | `GET /v1/guest/{token}/calendar.ics` | `features.calendar` | 48 hard-coded ICS (BUG-4) | `calendar` |
| Music (A13; L-5) | `GET /v1/guest/{token}/music` | `features.music` | visual-only sound button | `music` |
| Host-notification hooks (L-26/L-30) | backend outbox on the guest writes (`rsvp.submitted`, `media.ready`, shagun, blessing) | `features.notifications` | — | core (events only) |
| GH-1 hooks (A19; GH-1) | `GET /v1/guest/{token}/hooks` | `features.hooks` | hard-coded footer credit line | `hooks` |
| Post-event / lifetime (A14, A16; L-1, L-4) | resolver `ENDED` → promo (`GET /v1/promo-pages/{key}`), thank-you for interacting guests | server — not a binding slot | — | P6-31/P6-08 |
| Blessings (A10; BR-90) | `POST /v1/guest/{token}/blessings` + host moderation | `sections[blessings]` list | hard-coded demo wish carousel | `blessings` |
| A11y + reduced motion (A20b/c/d) | — | always-on layer CSS/JS + binding targets | — | core |

### 5.2 RSVP + Turnstile (A12, L-16; closes BUG-3's form labels)

- The shell build removes the baked `<form>` body at `features.rsvp.replace` (48's unlabeled inputs, 49/50's
  wa.me submit) **in the derived shell only**; the section's frame, heading and background design stay.
- The layer renders the RSVP fieldset in the template's palette/typography tokens: per ticked ceremony
  attendance (attend/decline — `ceremonyResponses[]`), guests count, message, optional thank-you consent per
  message type (consent recorded via the privacy service, P6-09), all inputs labelled (fixes axe `label` and
  `select-name` criticals at 48).
- Turnstile widget (`X-Captcha-Response`) rendered only on the form; site key from `GET /v1/auth/methods`
  (guest realm) — never hard-coded (L-16).
- `GET /v1/guest/{token}/rsvp` prefills; `PUT` submits; server enforces the deadline (`RSVP_DEADLINE_PASSED` →
  clear message + form closed); latest current wins (BR-82). Success → confirmation + `post_rsvp_cta` hook.
- No WhatsApp submit: the baked wa.me behaviour is retired by CB-2 (the 48 proof's WhatsApp popup is gone).

### 5.3 Shagun sheet (A11; OD-04, OD-04a, BR-40..49, BR-140/141)

- Mounted at `features.shagun`: the gift box's open/close design stays (48 `<template id="ih-gift-open">`, 49/50
  registry card); the bank-details body is replaced by our sheet.
- Sheet content from `GET /v1/guest/{token}/shagun`: verified payee name ("goes to `<name>`, verified"), UPI ID,
  QR (`qrPayload`), presets/min/max, and the OD-04a block — **"Pay with UPI app" intent button** + **QR +
  Copy UPI ID fallback** + "payment did not work" tap (failure tracking), all admin-toggleable (R-1; the toggle
  flag is an additive field of the shagun payload).
- Declare → `POST /v1/guest/{token}/shagun` (`{amount?, message?, displayName|anonymous}`) → ledger entry
  `DECLARED`; no money moves through the platform, no fee (OD-04). Hidden entirely when `shagunEnabled` is
  false (unverified payee, cooling, cool-down — never a dead box).

### 5.4 Guest social gallery + host locked view (A9b, A17; L-25/27/28/29, OD-13, BR-93)

- **Host gallery carousel** (48/49; none in 50): the existing 5 slides are bound to `content.gallery[]` host
  photos (`gallery[].assetId` → signed URL, alt text required). The reference demo photos never serve a guest.
- **Guest social gallery** mounted at `features.gallery`: upload (photos only, presigned PUT → complete →
  status), list (signed 5-min URLs), like/unlike, per-photo report, uploader self-delete, no comments (L-29);
  a photo that passed the scan appears at once (no host approval, L-28); reported photos hide pending review
  (admin toggle, BR-123); rejected upload shows the fixed message (L-19).
- **Host locked view**: when `viewerIsHost` (and the admin toggle on), the same gallery renders locked/blurred
  tiles with the photo count, price tag and the **pay-for-download pop-up below** (BR-93 answer 2026-12-15);
  the pop-up links to `invitationhub.store` (P6-21 checkout), never downloads on the guest host.
- 50 has no gallery section → §7 #2 (owner nod on the injected section).

### 5.5 Language switcher (A15; OD-10, OD-10a, L-3)

- One shared layer component, sticky, bottom corner (50: replaces the dead globe control; 48/49: new, bottom-left,
  clear of the bottom-right sound button). Config from `GET /v1/languages` (`{code, nativeName, script, dir,
  order}` + switcher `{position, glowMs, enabled}`) — admin-managed, R-1.
- One click: `document.documentElement.lang` + the bound `strings.*` nodes re-filled from the locale bundle;
  `guest.name` re-resolved from `guest.nameTranslations` for that language; dates re-formatted with the locale;
  our `layer.*` copy from the translations bundle; no reload, no refetch.
- Glow once at the start of a visit (OD-10a), disabled under `prefers-reduced-motion`.
- **Script fonts:** 48/49 ship latin + latin-ext only (19 / 23 woff2; FUNCTION-CHECK BUG-11); every clone must
  declare `theme.fonts.scripts.{devanagari,gujarati,bengali,tamil,telugu}` pairs and ship the OFL faces (licence
  read, version pinned, Defender, manifest row) — a slice (§8 TPL-LAYER-7). Until then non-Latin locales fall
  back to system fonts — stated honestly, never called translated-and-reviewed.
- Transliteration (L-3): `guest.name` uses `resolveGuestName` (host override → engine form → legacy → original);
  the host correction is stored by P6-22 and travels as `nameTranslations`.
- Native-speaker review of the 6 languages stays **OQ-13**; bundles carry `"status": "draft"` until reviewed.

### 5.6 Calendar — `.ics` + Google (A6; FR-EVT-06)

- `.ics`: `GET /v1/guest/{token}/calendar.ics` — valid RFC 5545 (CRLF, folding, our PRODID), **one VEVENT per
  ticked ceremony** (P6-11 reuses the pure builder `apps/api/src/modules/events/ics.ts`). 48's hard-coded ICS
  block in `ih-clone.js` (FUNCTION-CHECK BUG-4; `:305-311` at the audit) is removed (CB-2) — BUG-4 is fixed structurally: the file is generated from
  host data per guest, never a literal.
- Google Calendar: `derived.calendar.googleUrl` built from host data for the **first ticked ceremony** (fallback
  `event.date`); 48's existing anchor is bound via `part: "attr", attr: "href"`; 49/50 get layer buttons at the
  countdown anchor styled with the template's tokens.
- Both links present on all three templates (49/50 had none — gap A6).

### 5.7 Music (A13; L-5)

- `GET /v1/guest/{token}/music` → signed URL. The layer creates one `<audio>` (or binds 50's existing
  `#lri-bg-audio`), connects the template's existing mute button (`#ih-sound-btn` / `.lri-sound-btn`), sets
  `aria-pressed` (fixes BUG-10), starts only after the gate tap (autoplay policy; ADR-003 Amendment 1), and
  hides the button when `music.source === "none"` or no track resolves (no dead control).
- Mute state is **in memory only** — no cookie, no `localStorage` (A21 privacy assertion stands).
- Host change: `GET`/`PUT /v1/events/{eventId}/music` (P6-28) + template default from `manifest.music`; the
  library has no licensed track yet (`defaultTrackId: null`) → §7 #8.

### 5.8 Host-notification hooks (L-26, L-30)

The layer only calls the guest endpoints; the backend emits the outbox events. Routes already configured in
`apps/worker/config/worker.json:437-438`: `rsvp.submitted` → `notifications.host-digest`, and photo
`complete` → `media.ready` → `notifications.host-photo-notice` (coalesced, in-app + email + web push, L-30).
Shagun declaration → host notice and blessing → host moderation notice are **PROPOSED** routes to add with the
P6-19 / P6-11 handlers (`docs/backend/MODULE_SPECS.md` lines 183, 253 lists the events `gift.declared` and
`blessing.submitted`; no worker route exists for them yet). No UI in the layer; `features.notifications`
records which actions the template exposes so the QA matrix can check the hooks.

### 5.9 GH-1 hooks (A19; GH-1, FR-EXP-08)

- `GET /v1/guest/{token}/hooks?placement=…` → active variants in the guest's locale (deterministic A/B per
  link, opaque `referralContext`; social proof only from real rollups). Placements: `preview_card_brand`
  (server OG, P6-08), `post_rsvp_cta`, `post_gift_cta`, `footer_brand` (replaces the hard-coded
  "Made with love by InvitationHub" credit line — admin-managed, translated, R-1), `gallery_brand`,
  `guest_offer`.
- Layers mount hook containers at the binding's `features.hooks` anchors; no active variant → container hidden.

### 5.10 Post-event and link lifetime (A14, A16; L-1, L-4)

Server-side, not a binding slot: the resolver evaluates the lifetime live (P6-06, built); `ENDED` → the promo
page on the same URL (`GET /v1/promo-pages/{key}`, P6-31); thank-you / memories only for guests who interacted
(L-4). The layer contributes only the interaction markers (RSVP, shagun, gallery like/upload) that the backend
already records.

### 5.11 A11y and reduced motion (A20b/c/d; FR-EXP-03)

Always-on layer CSS/JS (not per-template opt-in), because the clones ship **0** `prefers-reduced-motion` rules
(FUNCTION-CHECK BUG-2):

| Fix | How (without touching the design) |
|---|---|
| viewport zoom | the shell rewrites the meta to `width=device-width, initial-scale=1` (removes `maximum-scale=1, user-scalable=no` — BUG-3) |
| reduced motion | layer CSS block: `@media (prefers-reduced-motion: reduce)` → `animation:none!important; transition:none!important` on all descendants (engine's rule, `ENGINE.md` §1.5), videos paused, carousel auto-advance off (CB-5), `[data-ih-fade]` transitions collapsed |
| 44 px targets | layout-neutral hit-area expansion (`::before/::after` invisible surface) on the binding's `a11yTargets` (48: 16 of 23 focusables < 44 px, 49: 14 of 22) — pixels stay equal; measured by hit-test at the target corners |
| labels | the layer's RSVP form replaces the unlabeled baked inputs (BUG-3 `label`, `select-name`) |
| dead controls | 50's dead language menu and never-shown thank-you block removed/wired (BUG-8, BUG-9) |
| sound button | `aria-pressed` set by the layer player (BUG-10); keyboard reachable |
| console | 0 errors, 0 failed requests on every proof page and every composition (the existing proof gate) |

---

## 6. Host workflow — studio → preview → publish → link (with a copied template)

### 6.1 Flow — P6-04 reused, nothing new server-side except the binding validation

| Step | Call (existing, P6-04) | What happens with a clone template |
|---|---|---|
| Bind | `POST /v1/events` with `templateId?` | the event's invitation pins the clone template version; draft `content {}` (`rev-0`) |
| Read draft | `GET /v1/events/{eventId}/invitation/draft` | returns `{invitationId, draftVersion, templateVersionId, variation, content, assets[], etag:"rev-<n>"}`; the studio form is generated from `dataSchema` + the binding's slot labels |
| Edit | `PUT /v1/events/{eventId}/invitation/draft` with `If-Match: "rev-<n>"` | patch validated by `applyHostEdit` → `validateHostContent` against the clone's derived manifest + dataSchema (required slots, tightened `maxLength`, variations, sections, functions kinds, gallery assets); external links checked against the allow-list (`LINK_NOT_ALLOWED`); a stale `If-Match` → `412 VERSION_MISMATCH` |
| Autosave | same `PUT` | every accepted save bumps the revision (`rev-<n+1>`) — the ETag is the autosave cursor |
| Revisions / restore | `GET …/invitation/revisions`, `POST …/revisions/{revisionId}/restore` | revision history = the current draft + immutable published versions (P6-04's honest reading); restore copies a version back into the draft |
| Preview | studio preview route (P6-07) | the **same** composer: shell + `applyCloneView` with the draft's content and any chosen guest combination / locale; `viewerIsHost` false; never calls the guest endpoints |
| Publish | `POST /v1/events/{eventId}/invitation/publish` (Idempotency-Key) | entitlement check (`ENTITLEMENT_REQUIRED`), validation, `FUNCTIONS_OUT_OF_SYNC` guard (§3.3), immutable `invitation_versions` row, outbox `invitation.version_published`; the **shell-warm hook** (`invitations.publish-fanout`, today `NOOP_SHELL_WARM_HOOK` — `apps/worker/src/jobs/invitations/publish-fanout.ts:61-71`; P6-08 wires the real warmer) builds the 7 locale shells + binding bundle for the version |
| Links | `POST /v1/events/{eventId}/links:generate` | each link pins the published version; `GET …/guests/{guestId}/link` returns the OD-11a URL; guest opens → resolver → shell + payload → layer |
| Unpublish / republish | `POST …/invitation/unpublish` | links show "temporarily unavailable"; republish = new immutable version, links re-pin |

### 6.2 What the studio edits — and what is template text

| Studio field (host-editable) | Content path | Type / limit | Notes |
|---|---|---|---|
| Bride / groom names | `couple.bride.name`, `couple.groom.name` | text, ≤ 80 (binding may tighten, e.g. 60) | monogram `derived.couple.initials` follows |
| Event title, date, time zone | `event.title`, `event.date{local,timeZone}` | text ≤ 120; local date-time + IANA zone | countdown + calendar follow |
| Venue | `venue{name,address,mapsUrl}` | maps URL https only | main venue (50 venue section) |
| Ceremonies | `functions[]` (projection of `ceremonies`) | id, name, kind, startsAt, endsAt, venue, dressCode, description | edited on the functions tab via the ceremony routes; publish requires sync (§3.3) |
| Families | `families[{side, role, names}]` | ≤ 20 | parents rows |
| Story | `story[{when?, title?, text}]` | ≤ 20 entries, text ≤ 600 | 48/49 |
| Gallery | `gallery[{assetId, alt}]` | ≤ 30; alt required | host photo upload (P6-24/P6-20), alt is an a11y slot |
| Contacts | `contacts[{name, role?, phone?}]` | ≤ 20 | 50 details block |
| Dress code block | `dressCode{description?, ladies?, gentlemen?, palette?}` | v1 | 50 only |
| Colour variation | `variation` | one of the manifest variations | derived stylesheet |
| Sections on/off | `sections.hidden[]` | optional sections only (never `cover`, `hero`, `rsvp`, `finale`, ceremony sections) | reorder not offered on clones in v1 (§7 #9) |
| Music | `music{source, trackId?}` | templateDefault \| track \| none | template default null until library has a track |
| **Not in the studio** | — | — | template copy (`strings.*`) — admin translation workflow (P6-22), never host-edited; blessings / RSVP settings / shagun / gallery settings — their own host tabs and endpoints (P6-11/P6-16/P6-20); hooks — admin (P6-31); guest names / ticks — guests tab (P6-05); guest name forms — transliteration review (P6-22) |

**Template text vs host data:** every string the design owns (headings, labels, button words, the neutral line,
the footer credit hook default) lives in `strings/<locale>.json` or `layer.*`; every string the host owns lives
in `content.*`; every string the guest owns lives in `guest.*`. The binding gate fails any visible text that is
neither.

---

## 7. What is honestly NOT possible / needs a decision

| # | Item | Why (measured) | Options + cost | Recommendation | Who |
|---|---|---|---|---|---|
| 1 | Our function sheets (RSVP, shagun, gallery, switcher, calendar buttons, guest greeting) are **our UI** on the copied design | the reference has no such controls (FUNCTION-CHECK A3/A11/A12/A9b missing); 48/49 have no switcher, 50's is dead; they cannot be "exactly as the reference" because there is nothing to copy | (a) style them with the template's own palette/font tokens inside the section frames; (b) leave the reference visuals untouched and hide the functions — loses L-2/OD-04/OD-10a | **(a)**, shown to the owner as a mock before build (F-020) | **owner** via ih-chief |
| 2 | 50 has **no gallery section** | the 50 design's 9 blocks have none (COPIES-2 §4.2); the layer cannot conjure a design | (a) inject our gallery section in 50's look (tokens + its `.reveal-on-scroll`), after the venue/dress blocks; (b) 50 ships without gallery (breaks "functions on every template", A9a/A9b/A17) | **(a)** with a mock for the owner | **owner** via ih-chief |
| 3 | Guest greeting placement | L-2 requires the guest's own name on the page; no clone has a guest-name node (A3) | (a) under the hero names (48/49), the letter greeting line (50); (b) a separate line above the RSVP | **(a)** | **owner** (visible) |
| 4 | Palette variations to offer hosts | reference CSS has literal colours; only declared literals can be recoloured; photos/gradients stay | (a) 3 variations per template (default + 2), AA-checked; (b) 1 (default only) | **(a)** with a swatch sheet for the owner | **owner** (visible feature) |
| 5 | Blessings: a guest has no **read** of approved blessings | catalogue §10 has only `POST /v1/guest/{token}/blessings`; a guest cannot see approved blessings today (A10) | (a) add `blessings[]` (approved, `displayPublic`) to the guest-view payload; (b) an additive guest GET route | **(a)** — fewer calls, same payload | **ruling** (contract; not owner) |
| 6 | Host-uploaded gallery references | `validateHostContent` accepts manifest assets only (`content.ts:370-385`); host photos are `media_items` (P6-20/P6-24) | (a) v1 validator extension with the event's owned host assets (V1-5); (b) keep template assets only (no host photos — fails A18 "photos") | **(a)** | **ruling** (contract) |
| 7 | Content v1 additions (`story[].when`, `functions[].endsAt|description`, `dressCode`) | the design needs the fields; v0 cannot carry them (A7/A8/A6) | (a) additive v1, v0 valid; (b) squeeze into existing text fields (breaks design semantics) | **(a)** | **ruling** (contract; studio changes visible to hosts → show in the owner demo) |
| 8 | Music: no licensed library track exists | `music_tracks` empty; the reference MP3s were deliberately not copied (L-5/ADR-003; COPIES-2 §7.2) | (a) template default null; host picks from the library when seeded (P6-28); mute button hidden when no track; (b) ship an unlicensed track — rejected | **(a)** | **owner/vendor** (music licence is L-5 scope; P6-28) |
| 9 | Section reorder on clones | the DOM order is the design; reordering blocks can break the reference's backgrounds/rhythm | (a) v1 offers hide only (`sections.hidden`), order fixed by the template; (b) build reorder and re-prove each template | **(a)** | **ruling** (contract) |
| 10 | Translations (6 languages) are drafts; 48/49/50 lack script fonts | native speakers are OQ-13 (open); 48/49 ship latin/latin-ext only (BUG-11); 50's 23 files are Latin faces | (a) ship draft strings + add OFL script fonts (licence rows) now, mark drafts until OQ-13; (b) wait for native speakers before any switcher | **(a)** — the switcher works; nothing claims native review | **owner** (OQ-13) |
| 11 | Third-party art and copied reference CSS/HTML | OD-35 authorises local/prototype; ART-2 own art or a licence needed before public launch (C1, OQ-13) | (a) keep `third_party_authorised` + `public_launch` gate blocks; (b) ART-2 replacement per asset | **(a) until ART-2** | **owner** (OQ-13) |
| 12 | The design's own interactions are measured approximations | the reference JS was not copied (ADR-003; COPIES-2); e.g. 49 gallery auto-advance not observed in 12 s → manual only; 50 "Aligning Stars…" 1.8 s vs 2.1–3.4 s observed; 48 scratch is a captured bitmap; 49 lotus/reveal timings measured | (a) accept as measured approximations (documented per design); (b) re-measure timings (work, no code copy) | **(a)** | **ruling** (accepted in COPIES-2 honest limits) |
| 13 | Text baked into art pixels | if any downloaded art carries demo names/words in pixels, no binding can change them (research §4.2 note) | (a) flag per asset in the binding intake and replace (ART-2) before public launch; (b) cover with our content — not acceptable | **(a)** — intake check in TPL-LAYER-2 | **ruling/prep** |
| 14 | `site/ih-clone.js` is per-design JavaScript inside the template folder | ADR-003 says a template never ships arbitrary JavaScript; the clone path (TPL-COPY-2) already ships our reviewed behaviour script | (a) keep it as our hash-pinned design-behaviour skin under the CB-1..6 contract (this design); (b) reimplement every design's gate in the shared runtime (same code, moved) | **(a)** + an ADR-003 amendment note by TPL-LAYER-2 | **ruling** |
| 15 | No-JS guests | composition is client-side by the decided architecture; without JS the shell shows template copy with empty bound slots | (a) a translated `<noscript>` line; the page stays private (no host data in HTML) | **(a)** | **ruling** (technical) |
| 16 | The copied CSS reacts to a `data-ih-fade` attribute | all three `clone.css` contain `[data-ih-fade]{transition:opacity 1s ease}` | the binding seam writes no attributes into the copied DOM; layer classes are added at runtime only after composition | recorded, no decision | — |
| 17 | `GET /v1/events/{eventId}/ceremonies` (list) does not exist | only POST/PATCH/DELETE are in the catalogue; the studio functions tab and the §3.3 projection need the list | additive list route for the events module | **additive route** (PROPOSED) | **ruling** (contract) |

**Not decided here, and not assumed:** nothing in this table is settled by this document. Items marked
**owner** go to the owner through ih-chief with the recommendation; **ruling** items are technical contract
changes under OD-27 and are recorded as ADR amendments by the slice cards (TPL-LAYER-2/6/7 draft the ADR-003
amendment; §8).

---

## 8. Build plan — the slice cards this design implies

### 8.1 The slices

| ID | Slice (one card each) | Size | Lead | Depends on | Deliverable + measured acceptance |
|---|---|---|---|---|---|
| **TPL-LAYER-2** | Clone binding contract v1 + validator + shell builder + clone renderer (`@inv/template-runtime/clone`) + binding gate | L | ih-templates | — | contract schema; `parseCloneBinding`, `cloneTemplatePackage`, `deriveShell`, `applyCloneView`; `scripts/assets/check-clone-bindings.mjs` with all §2.8 assertions + negative controls (broken selector, wrong fingerprint, unbound text, missing locale, public_launch licence); derived package parses under `parseTemplatePackage`; unit tests; ADR-003 amendment draft for the clone surface + the behaviour-script exception; xref PASS |
| **TPL-LAYER-3** | 48 / 49 / 50 bindings + strings + derived shells (data only) | L | ih-templates | 2 | three `bindings.json` + 7-locale `strings/` + `shell/`; gate PASS all three; text coverage 100% (0 unclaimed letter/digit nodes); shell leak scan 0; proof `01-default-en` composed == `site/index.html` DOM (normalised) with geometry **Δ0** and MAD ≤ 5 / bigPct ≤ 5 at 390×844@2x and 1440×900 for all 9 blocks each; console 0 |
| **TPL-LAYER-4** | Clone behaviour contract on `site/ih-clone.js` (CB-1..6) | M | ih-templates | 2 | no host literals, no `wa.me`/ICS/submit, no network/storage; countdown reads `window.__IH_VIEW`; reduced-motion branch; existing smoke tests green (0 errors / 0 failed requests); `check-copies2.mjs` stays PASS; proof regenerated after the change |
| **TPL-LAYER-5** | Per-guest composition on clones (L-2, OD-11a) | M | ih-templates + ih-api | 2, 3, 4 | `applyCloneView` section/slot composition; guest greeting; ticked-only cards; zero ticks → neutral line (`strings.functions.none`, all 7 locales); proof `04-guest-ceremony-only` + `05-guest-zero` for all three; network-capture spec (unticked ceremony never requested/received); payload test; privacy assertion (0 cookies/storage/3rd-party); works with the P6-08 `GET /v1/guest-view/{token}` when it lands (fixture payload before) |
| **TPL-LAYER-6** | Host edits through P6-04 on a clone template: content v1, variations, sections on/off, ceremonies projection | L | ih-api + ih-templates | 2, 3 | content v1 additive fields + `validateHostContent` extension (host gallery set); ceremonies↔functions projection + `FUNCTIONS_OUT_OF_SYNC` publish guard; `GET /v1/events/{eventId}/ceremonies` list (additive); binding palette variations (≥ 2 non-default per template, AA ≥ 4.5:1 token pairs); studio round-trip integration test (draft If-Match, 412 race, revisions/restore, publish, unpublish) with a clone template; proof `02-edited` through the layer (names, date, variation, section off); ICS follows edits (BUG-4 fixed structurally) |
| **TPL-LAYER-7** | 7-language sticky switcher + script fonts + transliteration (OD-10/OD-10a, L-3) | L | ih-a11y + ih-templates | 2, 5 | switcher component; admin config from `GET /v1/languages`; one-click switch (strings, guest name forms, dates, `lang`/`dir`); glow once + reduced-motion; script font assets (OFL, licence rows, manifest) for devanagari/gujarati/bengali/tamil/telugu pairs per template; `guest.nameTranslations` additive payload field; 7 languages × short/long/hyphenated names at 390 — no overflow/clipping (same harness as `template-guest-languages.spec.ts`); proof `03-hi` + 7-language capture sheet; drafts marked until OQ-13 |
| **TPL-LAYER-8** | RSVP + Turnstile + per-ceremony RSVP (A12, L-16) | M | ih-templates + ih-api | 2, 5 | layer RSVP form (per-ceremony attend/decline, guests, message, consent), labelled inputs; Turnstile (`X-Captcha-Response`, site key from `/v1/auth/methods`); prefill `GET /v1/guest/{token}/rsvp`; `PUT` incl. `RSVP_DEADLINE_PASSED` state; `post_rsvp_cta` hook on success; baked form removed in the shell; proof submit on the local stack (real request, stored row); axe 0 serious/critical incl. the form; no wa.me |
| **TPL-LAYER-9** | Shagun sheet (OD-04, OD-04a) | M | ih-payments + ih-templates | 2, 5 | sheet replaces the bank box; verified payee, UPI ID, copy, QR, intent button + fallback + "did not work" tracking (admin toggle), presets/min/max; `POST …/shagun` declaration; hidden when `shagunEnabled` false; unit tests of the sheet state machine; proof shots (enabled / hidden); axe; admin toggle read from the payload |
| **TPL-LAYER-10** | Guest social gallery + host locked view (L-25/27/28/29, OD-13, BR-93) | L | ih-media + ih-templates | 2, 5, 6 | host gallery bound to `content.gallery` host photos (signed URLs, alt); guest gallery upload → scan → list → like → report → self-delete (no comments); locked host view via `viewerIsHost` (blurred tiles, count, price, pay-for-download pop-up → invitationhub.store); 50's injected gallery section (owner nod); proof shots (guest gallery, locked view); axe 0 |
| **TPL-LAYER-11** | Calendar (`.ics` + Google) + music player (A6, A13) | M | ih-templates + ih-api | 2, 3, 4 | `.ics` link + Google link on all three from host data (per ticked ceremony); 48 ICS literal gone; music from `GET /v1/guest/{token}/music` bound to the existing sound button, `aria-pressed`, starts after gate, in-memory mute, hidden when no track; proof: 48/49/50 calendar link bytes follow an edited date; BUG-4 closed with a repro; no storage written |
| **TPL-LAYER-12** | A11y + reduced motion + viewport + dead controls (A20b/c/d; BUG-2/3/8/9/10) | M | ih-a11y + ih-templates | 2, 3, 4 | layer CSS/JS (viewport rewrite, reduced-motion block incl. video pause + carousel auto-advance off + `[data-ih-fade]` collapse, layout-neutral 44 px hit areas, aria-pressed, dead controls removed); axe 0 serious/critical on 390 and 1440 for all proof pages; reduced-motion probe: 0 running animations/transitions and 0 playing videos; hit-test proof for the expanded targets; console 0; side-by-side unchanged (layout-neutral) |
| **TPL-LAYER-13** | GH-1 hooks + footer brand + post-event wiring (GH-1, L-1, L-4) | M | ih-templates + ih-api | 2, 5, 8, 9 | hook containers at binding anchors; footer credit becomes `footer_brand` hook; `post_rsvp_cta`, `post_gift_cta`, `gallery_brand`, `guest_offer`; `GET /v1/guest/{token}/hooks` per guest locale (deterministic A/B); preview-card brand server-side (P6-08/P6-31); proof shots with an active hook + with none (hidden) |
| **TPL-LAYER-14** | Clone QA matrix + licence gate + binding gate in the publish pipeline (L-6, B4, C1) | L | ih-qa + ih-templates | 2–13 | extend `qa-matrix.ts` + browser QA for the clone surface (devices 390/1440, in-app browsers, 7 languages × names, ceremony combos, reduced motion, budgets 150 KB gz / LCP 2.5 s, licence); licence gate on the derived manifest (`local_prototype` ok, `public_launch` blocked); binding gate + proof regeneration wired into the template pipeline; `check-copies2.mjs` stays green; add reference-derived HTML/CSS to the rights register; publish-block hook for P6-28 |

Sizes: **S** ≤ half a day, **M** ≈ one day, **L** = two days or more (the team sizes cards by this scale).

### 8.2 Common definition of done for every UI slice

1. Proof pages **01–05** regenerated through the layer (01 default en, 02 host-edited en, 03 hi, 04 one ticked
   ceremony, 05 zero ticks) for all three designs — 0 console errors, 0 page errors, 0 failed requests.
2. Side-by-side stays **pixel-equal to the COPIES-2 tolerance**: geometry Δ0 px (scrollHeight + every block
   y/h), MAD ≤ 5, bigPct ≤ 5 at 390×844 @2x and 1440×900 — the existing tolerance, never a new one.
3. axe (wcag2a/2aa/21aa/22aa) **0 serious / 0 critical** at 390 and 1440 on every proof page; contrast
   *incomplete* on art stays recorded as incomplete, not claimed as pass.
4. Reduced-motion probe: under emulated `reduce`, 0 running animations/transitions, 0 playing videos, 0
   auto-advance; the static state is usable.
5. 7 languages × short/long/hyphenated names at 390 — no overflow/clipping (the engine's harness).
6. Privacy (A21): `document.cookie=""`, `localStorage=[]`, `sessionStorage=[]`, 0 third-party requests.
7. Gates: `node scripts/assets/check-clone-bindings.mjs` PASS · `node scripts/assets/check-copies2.mjs` PASS ·
   `python -I tools/xref_check.py` 0 errors · `npx --no-install prettier --check` clean · guest JS ≤ 150 KB gz
   (NFR-PF-05) · unit/route/integration tests of the slice.
8. No check, tolerance or measuring method is weakened (master prompt §10.3); no commit in the card; the
   templates section stays INCOMPLETE (L-39); rights rows unchanged.

### 8.3 Order and what is shippable when

- **First shippable (slices 2 → 3 → 4):** one copied template (or all three) driven by data through the layer
  with default content and the 1:1 side-by-side still pixel-equal — the seam proven without any function yet.
- **Then (5):** per-guest composition and the neutral line — the L-2 / OD-11a behaviour.
- **Then (6):** host edits through the studio (content v1 + variations + ceremonies sync) — the host workflow.
- **Then the functions (8, 9, 10, 11, 12, 7, 13)** — each independent once 2/3/4/5 exist (7 after 2+5+fonts; 8/9 after 5; 10 after 5+6; 11 after 3+4; 12 after 3+4; 13 after 5+8+9).
- **Last (14):** QA matrix, licence gate and binding gate wired into the pipeline — the L-6 publish block.

### 8.4 What this design does not build

- No PDF/video/3D format adapters (L-39a open); no marketplace UI, no admin template workflow, no purchase flow
  (P6-15/P6-28); no new table, no migration; no change to `site/index.html`, `clone.css`, `assets/`, `fonts/`;
  no change to any check or tolerance; no owner decision recorded.

---

## 9. Proof that this document is honest (this card)

| Check | Command | Result |
|---|---|---|
| Tree (2026-12-16 writing; re-checked 2026-12-17 11:37 UTC) | `git rev-parse --short HEAD`; `git status --short` | `f42378a` both times; TPL-COPY-2's three in-flight modified files present, untouched by this card; the only file this card adds is this untracked doc |
| Cross-reference (2026-12-17) | `python -I tools/xref_check.py` | **PASS, 0 errors** — total 0 errors · 32 WARN · 1 CHECK · 13 INFO · 23 allowlisted (same baseline as 2026-12-16) |
| Formatting (2026-12-17) | `npx --no-install prettier --check docs/templates/CUSTOMISATION-LAYER-2026-12-16.md` | clean (`All matched files use Prettier code style!`) |
| §0 measurements re-checked (2026-12-17) | `grep -c data-ih …`; `grep -n data-ih-fade …`; `grep -c data-i18n …`; `wc -c …` | 0/0/0; 48:271, 49:588, 50:2835; 64; sizes 77,524 / 59,790 / 19,694 (48), 91,885 / 78,102 / 16,087 (49), 55,933 / 70,077 / 9,275 (50); fonts 19 / 23 / 23 — all match §0 |
| Other card's in-flight check (2026-12-17) | `node scripts/assets/check-copies2.mjs` | **FAIL (3)** — 48 carousel-probe STALE, 48 `ours/ics-probe.json` missing, 48 proof-report stale — from TPL-COPY-2's uncommitted edits (`check-copies2.mjs` + 48 `ih-clone.js`), not this card; not touched, not claimed fixed |
| No code, no commit | `git status --short` | only this new untracked doc added by this card |

**Nothing in this card is built or verified product behaviour:** it is a design and a binding contract. Every
"exists" claim quotes a file and line read in this session; every "will" claim is a PROPOSED slice or an owner /
ruling item in §7. Templates section **INCOMPLETE (L-39)**; cloned art **third-party · owner-authorised (OD-35)
· not licence-clean**.

*Design for card `t_ebba3e99`, ih-architect, 2026-12-16; verified 2026-12-17. Design + contract only — no code,
no build, no card created, no commit. Review gate: ih-quality.*
