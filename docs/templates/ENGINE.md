# Template engine — what a template author writes, how a kind plugs in, what is fixture

Cards: TPL-ENGINE-1 `t_f2a4b731` (contract v0, renderer, customisation layer),
TPL-ENGINE-2 `t_7fd9e03e` (**section registry v1 + theme tokens v1**: versioned sections
with props/a11y/reduced-motion, per-script fonts, geometry/spacing, motion presets,
per-section tests and the all-sections story page), TPL-ENGINE-4 `t_e353518d`
(**per-guest composition + language/transliteration hardening**: pre-computed
per-language guest names with host override, regional locale matching, `dir`,
ticked-only ceremony assets in the guest payload + network-capture test, all 7 OD-10
languages × script fonts at 390×844 with overflow/clipping measurement, reduced motion
proven by computed style, bundle gate re-measured), TPL-ENGINE-5 `t_fcce5a23`
(**asset intake pipeline + licence gate + QA runner**: quarantine → bytes limit →
sha256 → scan hook → licence state on the manifest asset row, `template_assets` /
`licenses` DB-contract rows, OD-35/OD-29 publish gate for `local_prototype` vs
`public_launch`, and the deterministic in-memory QA matrix writing
`template_qa_runs` / `template_qa_findings` shaped results) and TPL-COPY-1 `t_dcfad594`
(**the first three copied premium templates** rebuilt as data packages under
`templates/<id>/` with a measured art layer — `manifest.assets[].role`, the
`assetUrls` resolver hook, gallery images, and the `copies.test.ts` gate suite; see
`docs/templates/COPIES-2026-12-15.md`). Code: `packages/template-runtime`
(`@inv/template-runtime`). Fixture package: `tests/fixtures/templates/fixture-web2d/` —
**test-only, never a product template** (7 launch languages, 10 synthetic guests, 6 synthetic
asset refs each carrying an `own` licence row, with its generated all-sections story page
`story.all-sections.html`).
Status: **contract v0 + section registry v1 + theme tokens v1 + customisation layer +
per-guest hardening + asset intake / licence gate / QA runner (engine pass, in memory); the
templates section stays INCOMPLETE (L-39) and the engine itself remains fixture-based; the
first real copied templates (TPL-COPY-1) live outside the engine under `templates/<id>/`
yet** (OQ-12 / L-39a are open; no DB migration was written for the licence-state gap — §5.5).

Templates are **data, not code** (ADR-003): a template package composes registered sections from
the engine's section library and themes them with tokens. A package never ships JavaScript, never
holds business logic, and never renders user-facing literals — every visible word comes from the
package's `strings` bundles and every colour/font/spacing/duration from the manifest theme tokens
(R-1).

## 1. The package (contract v0 + section registry v1 + theme tokens v1)

A package is one JSON document (`template.package.json`; type `TemplatePackage` in
`packages/template-runtime/src/contract.ts`) with three parts — validation is strict at every
level (`parseTemplatePackage(input)` returns `{ ok: true, value }` or
`{ ok: false, issues: [{ path, code, message }] }`).

### 1.1 `manifest`

| Field | Rule |
|---|---|
| `schemaVersion` | literal `"0"` |
| `id` | lower-case kebab, 3–64 chars (e.g. `fixture-web2d`) |
| `kind` | one of `web3d`, `web2d`, `video`, `pdf` (L-39 / OD-35) |
| `version` | semver `MAJOR.MINOR.PATCH` (a published version is immutable, ADR-003 §3) |
| `languages` | 1–7 BCP-47 codes, no duplicates, e.g. `["en","hi"]` |
| `defaultLocale` | must be one of `languages` |
| `sections` | 1–40 entries `{ id, optional, ceremonyKind?, look?, version? }`; `id` is from the registered section library v1; no duplicate instance key (`id` or `id:ceremonyKind`). `look` (optional, TPL-COPY-1 r2) names a **registered design look** of that section (`cover:gate`, `cover:keyhole`, `cover:deco`, `hero:royal`, `hero:keyhole`, `hero:deco`); an unregistered look is rejected at `manifest.sections.<i>.look` and the look's own slots/string keys/a11y/reduced-motion replace the base definition (§1.4). `version` (optional) pins a registered section version (v1 = 1; any other value is rejected at `manifest.sections.<i>.version`). `functionsEmpty` is **engine-injected only** and is rejected in `manifest.sections` (`manifest.sections.<i>.id`); a ceremony-bound section (`ceremonyCard`, `ceremonyScroll`) **must** carry `ceremonyKind` and a non-ceremony section must not (`manifest.sections.<i>.ceremonyKind`). Every slot a listed section reads (`allowedSlots`) must be declared in `dataSchema` (`manifest.sections.<i>.id`) |
| `theme` | Theme tokens v1 (`tokensVersion: "1"`): `palette` — 7 six-digit hex roles `ground`, `surface`, `ink`, `inkMuted`, `accent`, `accentInk`, `border`; `paletteExtra` (optional, TPL-COPY-1 r2) — up to 48 named hex colours (`camelCase` keys, emitted as `--ih-x-<key>`) for designed look tones beyond the 7 roles; `fonts` — `display` + `body` (plain CSS font-family lists, the Latin/base pair), optional `accent` (script/accent face, `--ih-font-accent`) and `ui` (small UI face, `--ih-font-ui`), plus `scripts` (per-script `{ display, body }` — both faces required — for `latin`, `devanagari`, `gujarati`, `bengali`, `tamil`, `telugu`; every non-Latin script among `manifest.languages` must declare its pair); `geometry` — `maxWidthRem` (20–80), `spaceRem { xs, sm, md, lg, xl }` non-decreasing, `radiusRem { sm, md, lg }` non-decreasing; `motion` — `durationsMs { fast, base, slow }` non-decreasing, `easing`, `presets { cover, reveal, scroll, scratch }` (`durationMs`, optional `delayMs`/`easing` — all three emitted as `--ih-motion-<preset>-ms` / `-delay` / `-easing`) and `reducedMotion { mode: static\|minimal, durationMs }` (`mode: "static"` requires `durationMs: 0`) |
| `variations` | 1–12 `{ id, palette }`; a variation overrides at least one palette token; ids unique |
| `defaultVariation` | one of `variations[].id` |
| `assets` | up to 200 `{ id, kind, contentHash (sha256 hex), mime, bytes, ceremonyKind?, role?, part?, licence? }` — content-addressed, never a URL; `kind` ∈ `image`, `font`, `audio`, `model`, `previewImage`, `previewVideo`; optional `ceremonyKind` (slug) binds the asset to one function kind — per-guest composition puts it in the guest payload only when that kind is ticked (TPL-ENGINE-4, FR-REN-09). `role` (TPL-COPY-1) is the **art role** — a section id naming the section whose art the image paints; `part` (TPL-COPY-1 r2, optional) names one art part inside that role (e.g. `cover` `backdrop`/`doorLeft`/`doorRight`/`doorMask`, `hero` `sky`/`palace`/`ganesh`/`backdrop`/`frame`/`photo`) so a designed look can paint several pieces; at most one asset per `role` + `part` (+ `ceremonyKind` for the two ceremony sections), ceremony roles require their `ceremonyKind`, non-ceremony roles must not carry one. `licence` (TPL-ENGINE-5) is the licence row + clearance state (`licence_clean \| third_party_authorised \| own`; §5.1) — optional only so a draft manifest parses; the asset intake refuses any asset without it and the licence gate blocks publish. The guest payload carries `GuestAssetRef` (no licence metadata) |
| `music` | `{ defaultTrackId: string \| null, startOffsetMs?, volumeBps?, fadeInMs? }` — `null` = template ships no music; host chooses a licensed track or none (L-5) |
| `perfBudget` | `{ guestJsGzipKb ≤ 150, lcpMs ≤ 2500 }` — the NFR-PF-05 / NFR-PF-01 ceilings (ADR-015 §5); a template may declare stricter, never looser |

A section with `ceremonyKind` is ceremony-bound: per-guest composition includes it only when the
guest is ticked to at least one function of that kind (`ceremonyKind` matches the function's
`kind`).

### 1.2 `dataSchema` — the slots the host fills

`{ schemaVersion: "0", slots: [{ key, required, maxLength? }] }`. Slot keys come from the
canonical slot library (`SLOT_LIBRARY` in `slots.ts`, re-exported by `contract.ts`):
`couple.bride.name`, `couple.groom.name`, `event.title`, `event.date` (local wall clock +
IANA timeZone), `venue.name`, `venue.address`, `venue.mapsUrl` (https only), `functions`,
`families` (list, max 20), `gallery` (list, max 30), `story`, `contacts`, `variation`,
`sections`, `music`. A template declares which slots it needs; `maxLength` is only allowed
on text slots and can only tighten the library ceiling (e.g. `couple.bride.name` ≤ 80
library ceiling; the fixture tightens it to 60). Every slot a listed section reads must be
declared here (TPL-ENGINE-2).

### 1.3 `strings`

`locale -> key -> text` for every declared language; all locale bundles must carry the same key
set; every key a used section reads from `SECTION_LIBRARY[sectionId].stringKeys` is required in
every language, and `functionsEmpty`'s key (`functions.none`) is always required because the
engine injects that neutral section when a guest has zero ticked functions
(FRONTEND_ARCHITECTURE §4.5). Keys look like `<section>.<key>` (e.g. `cover.kicker`). `{name}`-
style placeholders are filled by the renderer (`interpolate`); no literal copy lives in the
renderer.

### 1.4 Section registry v1 (`src/registry.ts`)

`SECTION_REGISTRY_VERSION = '1'`; each section carries `{ id, version: 1, summary,
allowedSlots, requiredSlots, stringKeys, a11y, reducedMotion, ceremonyBound, engineInjected }`.
`sectionPropsSchema(id)` turns `allowedSlots`/`requiredSlots` into a JSON Schema derived from
`SLOT_LIBRARY` (`x-ih-slot` per property) — the section's props are `data_schema` slots, never
ad-hoc fields. A manifest section may pin `version` (v1 = 1; any other value is refused). The
package contract also refuses a listed section whose `allowedSlots` its `dataSchema` does not
declare, and binds `ceremonyKind` only to the two ceremony sections.

**Registered looks (TPL-COPY-1 r2).** A section definition may carry `looks: { <look>: {
id, version: 1, summary, allowedSlots, requiredSlots, stringKeys, a11y, reducedMotion } }`;
a manifest section names one with `look`. `sectionDefinitionFor(section)` resolves the
effective definition (the look's when named, else the base one) and `render.ts` renders the
matching look component from `src/looks.ts` (`LOOK_COMPONENTS`, keyed `<section>:<look>`).
Registered look keys today: `cover:gate` (Invitima Royal Gateway — night peacock gate; captured pre-animation
frame: art opacity `.135` @390 / `.166` ≥768 px, vignette 55 % × 75 %, 27vh bottom fade),
`cover:keyhole` (LoveInvite design 41 — emerald double door + keyhole),
`cover:deco` (TapToPromise Midnight Royale — Art-Deco line-art gate, bride-first monogram),
`hero:royal` (sunset sky + Ganesh emblem + names + petals + palace + scroll cue),
`hero:keyhole` (watercolour couple artwork + script names + divider),
`hero:deco` (Art-Deco gold frame 350 px @390 / 380 px @1440 + photo through the pre-reveal B&W filter
`grayscale(1) contrast(1.08) brightness(0.78)` + tagline/names/date/city + guest line; the first screen is
`min-height:100svh` holding tagline + frame, names/date sit below the fold).
The two keyhole looks share a fixed page backdrop (`::before`, emitted once when either keyhole look is used)
with 22 measured ambient petals as token-coloured radial gradients (`--ih-x-khPetal`, `--ih-x-khPetalWarm`).
Look components follow the same rules as every section — words from `strings`, colours/fonts
from tokens (`--ih-color-*`, `--ih-x-*`, `--ih-font-*`), art only through `assetUrls` looked
up by `role` + `part`, decoration as our own CSS/SVG. Adding a look: add its definition to
the section's `looks`, add its component to `LOOK_COMPONENTS` and its CSS to
`LOOK_CSS_BY_KEY` in `src/looks.ts`, add its string keys to the template languages, and
extend the registry + copies tests.

| id | v | props — allowed slots (`*` required) | string keys | a11y — region / heading / label | reduced motion |
|---|---|---|---|---|---|
| `cover` | 1 | `event.title`*, `couple.bride.name`*, `couple.groom.name`* | `cover.kicker` | header / h1 / none | static-fallback (v1 static cover; no gateway animation yet) |
| `letter` | 1 | `couple.bride.name`*, `couple.groom.name`* | `letter.label`, `letter.line` | section / h2 / heading | none |
| `hero` | 1 | `event.date`* | `hero.invited` | section / h2 / heading | instant (v1 static; no reveal transition yet) |
| `countdown` | 1 | `event.date`* | `countdown.label` | section / h2 / heading | none |
| `scratchReveal` | 1 | `event.date`* | `scratch.label`, `scratch.hint` | section / h2 / heading | static-fallback (v1 shows the date directly; no scratch surface yet) |
| `couple` | 1 | `couple.bride.name`*, `couple.groom.name`* | `couple.label` | section / h2 / heading | none |
| `family` | 1 | `families` | `family.label`, `family.bride`, `family.groom` | section / h2 / heading | none |
| `story` | 1 | `story` | `story.label` | section / h2 / heading | instant (v1 static; no entry reveal yet) |
| `ceremonyCard` (ceremony-bound) | 1 | `functions`* | `ceremony.heading`, `ceremony.when`, `ceremony.venue`, `ceremony.dressCode`, `ceremony.maps` | section / h2 / aria-label | none |
| `ceremonyScroll` (ceremony-bound) | 1 | `functions`* | same five `ceremony.*` keys | section / h2 / aria-label | static-fallback (v1 static timeline; no scroll choreography yet) |
| `gallery` | 1 | `gallery` | `gallery.label` | section / h2 / heading | instant (v1 static tiles; no tile reveal yet) |
| `venue` | 1 | `venue.name`*, `venue.address`*, `venue.mapsUrl` | `venue.label`, `venue.maps` | section / h2 / heading | none |
| `rsvp` | 1 | — | `rsvp.label`, `rsvp.body` | section / h2 / heading | none |
| `blessings` | 1 | — | `blessings.label`, `blessings.body` | section / h2 / heading | none |
| `shagun` | 1 | — | `shagun.label`, `shagun.body` | section / h2 / heading | none |
| `contacts` | 1 | `contacts` | `contacts.label` | section / h2 / heading | none |
| `finale` | 1 | — | `finale.thanks` | footer / none / none | none |
| `functionsEmpty` (**engine-injected only**) | 1 | — | `functions.none` | section / none / none | none |

`a11y.focusable` is true only for the sections that can contain links (`venue`,
`ceremonyCard`, `ceremonyScroll`); every section renders `data-section-version` and
`data-reduced-motion="<mode>"` on its wrapper. Reduced-motion modes: `none` (no motion),
`instant` (transitions collapse), `static-fallback` (an animated affordance is replaced by its
static equivalent); the renderer also collapses every motion token (durations and delays) in
the `prefers-reduced-motion` media block and on the `static` tier, and those blocks set
`animation:none!important;transition:none!important` on `.ih-inv` and every descendant.
**Base sections are static today (TPL-ENGINE-2R F2):** the 17 base section components render
static markup — a look-less theme CSS has 0 `@keyframes` — so an `instant`/`static-fallback`
note records the contract for when an animation lands, not a live animation, and the motion
presets are tokens only. Two registered looks do animate with our own CSS keyframes —
`cover:gate` firefly drift (`ih-gate-dust`) and `hero:royal` falling petals (`ih-royal-fall`)
— while the other four looks (`cover:keyhole`, `cover:deco`, `hero:keyhole`, `hero:deco`) are
static; the reduced-motion block turns the two keyframe animations off because its
`!important` declaration beats the look's normal `animation:` (asserted in `theme.test.ts`).
The gallery's `alt` text is a
required content slot (`gallery[i].alt`), rendered as the tile's `aria-label` on a `role="img"`
span with `data-asset-id` (storage URL resolution is not built yet).

`functionsEmpty` is **engine-injected only** (the neutral line at zero ticked functions,
FRONTEND_ARCHITECTURE §4.5): a manifest that lists it fails `parseTemplatePackage` with
`manifest.sections.<i>.id` ("engine-injected … cannot be listed in manifest.sections"), and
`composeGuestView` skips it even in a hand-built package so the line can never appear for a
ticked guest or duplicate at zero ticks (TPL1-02).

**How a new section is added** (no template code changes, no template-specific component):

1. Add its id to `SECTION_IDS` and a `SectionDefinition` to `SECTION_LIBRARY` in
   `src/registry.ts`: version, summary, `allowedSlots`/`requiredSlots` (keys from `SLOT_LIBRARY`;
   add a new slot to `src/slots.ts`, `content.ts` and the slot-value switch if the section needs
   new host data), `stringKeys` (all `<section>.<key>`), its `a11y` contract, its
   `reducedMotion` behaviour and `ceremonyBound` (true only if it renders `payload.functions`
   for one `ceremonyKind`).
2. Implement one React component in `src/render.ts` that renders that declared contract and
   register it in `SECTION_COMPONENTS`. No literal user-facing string, colour, font, spacing or
   duration in the component — strings come from `t(...)`, tokens from `buildThemeCss`.
3. Add the section's string keys to every language bundle of every fixture/template (the
   package contract checks them), extend the content schema/selector if the section needs new
   slots, and add content to the fixture.
4. Extend the tests: registry contract test, per-section snapshot (`sections.test.ts`), the
   all-sections fixture page (`node packages/template-runtime/scripts/render-story.mjs` —
   formats the page through Prettier with the repo config), axe/focus-order spec and visual
   baseline, and the registry table above.

Any template that lists section ids only — never code — gets the new section; a template can
pin a section version in its manifest, so a later v2 does not change a published template
unless it opts in.

### 1.5 Theme tokens v1 (`themeSchema` in `src/contract.ts`)

`theme.tokensVersion` is the literal `"1"`. The four token groups, all data:

- **palette roles** — the 7 hex roles above; a variation overrides a subset for one host choice.
- **fonts per script** — `display` + `body` are the base (Latin) pair, with optional `accent`
  (script/accent face, e.g. Great Vibes / Alex Brush) and `ui` (small caps / button face,
  e.g. Inter / DM Sans); `scripts.<script>` holds `{ display, body }` (both faces required —
  TPL-ENGINE-2R F4) for `latin`,
  `devanagari`, `gujarati`, `bengali`, `tamil`, `telugu` (the seven launch languages of
  OD-10 map to these six scripts in `src/scripts.ts`: `scriptForLocale`). Every non-Latin
  script among `manifest.languages` must declare its complete pair (`display` and `body` are
  both required; `scriptFontsSchema` rejects a body-only or display-only entry —
  TPL-ENGINE-2R F4). `composeGuestView` resolves the
  guest locale's script and sets `theme.effectiveFonts` (`display`, `body`, `accent`, `ui` —
  non-Latin scripts use their own display/body faces for accent and UI so they never fall
  through to a Latin-only script face); the values are emitted as `--ih-font-display`,
  `--ih-font-body`, `--ih-font-accent`, `--ih-font-ui`; every declared script pair is also
  emitted as `--ih-font-<script>-display`/`-body`.
- **extra named colours** — `paletteExtra` (optional) holds measured tones beyond the seven
  roles (a night-gate indigo, marble warm black, gold hairline, blush ambient); each key is
  emitted as `--ih-x-<key>` so look CSS stays literal-free (R-1).
- **geometry/spacing** — `maxWidthRem`, `spaceRem { xs, sm, md, lg, xl }`, `radiusRem { sm, md,
  lg }`; emitted as `--ih-max-width`, `--ih-space-*`, `--ih-radius-*` and used by the
  structural CSS for spacing, max-width and radii. Heading/body type sizes, letter-spacing,
  the gallery grid minimum (`minmax(8rem,1fr)`), tile min-height/aspect-ratio, border widths
  and the focus outline remain renderer constants, identical for every template (not theme
  tokens — TPL-ENGINE-2R F5).
- **motion presets** — `durationsMs { fast, base, slow }`, `easing`, `presets { cover, reveal,
  scroll, scratch }` and `reducedMotion { mode: static|minimal, durationMs }` (`static`
  requires 0). Every preset emits three custom properties: `--ih-motion-<preset>-ms`
  (`durationMs`), `--ih-motion-<preset>-delay` (`delayMs`, `0ms` when omitted) and
  `--ih-motion-<preset>-easing` (the preset's `easing`, else the theme `easing`) — so a
  schema-accepted `delayMs`/`easing` is never silently ignored (TPL-ENGINE-2R F3).
  `@media (prefers-reduced-motion: reduce)` and `.ih-inv[data-tier="static"]` re-emit every
  duration and per-preset delay at the reduced value (delays `0ms`) with
  `animation:none!important;transition:none!important`. No base section consumes a motion
  preset yet (see §1.4) — they are tokens for later cards.

The palette/serif/sans faces are plain CSS font-family lists; real font files (OFL, subset per
script) are template assets and remain **not built** (see §5).

### 1.6 Per-guest composition, name resolution and the transliteration hook (`GuestContext`, `src/guest.ts`, `src/transliteration.ts`)

`{ firstName, nameInScript?, salutation?, locale, functionTicks[], nameTranslations?,
viewerIsHost? }`.
`nameTranslations` (TPL-ENGINE-4) is the runtime's **transliteration hook** (L-3;
FR-GST-13; BR-139; AI_ARCHITECTURE §18): an optional list of pre-computed per-language
name forms `{ language, text, source: 'engine' | 'host' }` (max 14, one per
language+source, text non-blank ≤ 80). The host-side `localization.transliterate` job
(P6-22) computes them (deterministic rules first) and the host correction is stored as
`source: 'host'`; **the runtime never transliterates, never calls a model and makes no
network request** — the bundle gate asserts the client entry has no network/LLM marker.
`parseGuestContext(input)` is the zod-free strict validator used by `composeGuestView`
(unknown keys, wrong types, blank names, out-of-range values, duplicate
language+source entries throw a `TypeError`); the same rules in zod
(`guestContextSchema`, `guestNameTranslationSchema`, `templateTierSchema`) live in
`src/guest-schema.ts` and are exported from the package index only, so the browser entry
stays zod-free (TPL1-01); `guest.test.ts` proves both agree on the fixture guests and on
invalid input.
`composeGuestView({ template, content, guest, tier? })` builds the only payload the guest
renderer sees (`GuestViewPayload`):

- **Ticked-only ceremonies**: `functions` contains only the guest's ticked functions;
  unticked functions (name, venue, date, dress code) and their ceremony sections never
  enter the payload or DOM; unknown tick ids are ignored; a ceremony-bound section
  (`ceremonyCard`, `ceremonyScroll`) is included only when the guest has a ticked
  function of that kind; with zero ticks the payload carries the common sections plus the
  engine-injected `functionsEmpty` section — never an empty gap.
- **Ticked-only assets**: `assets` carries the manifest assets this guest needs — common
  assets (no `ceremonyKind`) plus assets whose `ceremonyKind` matches a ticked function
  kind. `gallery` images whose asset is not in that set are dropped. An unticked
  ceremony's asset id and content hash never appear in the guest payload, the HTML or a
  browser request (network-capture test, §6).
- **Name** (`resolveGuestName`, `src/transliteration.ts`): deterministic priority —
  (1) `host` entry for the resolved invitation language, (2) `engine` entry for it,
  (3) legacy `nameInScript` **only when the resolved locale's script is a non-Latin
  launch script**, (4) the original `firstName`. It never renders blank and the payload
  records which input won in `guest.nameSource` (`host` | `engine` | `nameInScript` |
  `original`).
- **Locale / direction**: the guest's `locale` is matched exactly, then by BCP-47 base
  language (`hi-IN` → `hi`, `mr-IN` → `mr`), else the template's `defaultLocale`;
  `locale` picks the strings bundle, the effective script font pair and
  `direction` (`ltr` for all seven OD-10 languages; `rtl` for the RTL base languages in
  `RTL_LANGUAGE_BASES`, e.g. `ur`). `renderInvitationDocument` emits `lang`/`dir` on
  `<html>` and `InvitationView` on `<main>`.
- `salutation` renders in the `letter` section; `families` / `gallery` / `story` /
  `contacts` are included only when their section is present; `music.muteButton` is
  always `true` (L-5); `theme` is the manifest palette with the chosen `variation`
  overrides plus fonts/geometry/motion tokens.

### 1.7 Seven languages × script fonts (`src/scripts.ts`, `LAUNCH_LANGUAGES`)

OD-10's seven launch languages map to six scripts: `en` → `latin`, `hi`/`mr` →
`devanagari`, `gu` → `gujarati`, `bn` → `bengali`, `ta` → `tamil`, `te` → `telugu`
(`LAUNCH_LANGUAGE_SCRIPTS`, `scriptForLocale`). The fixture declares all seven languages
and a font pair for every script; `composeGuestView` resolves the guest's script into
`theme.effectiveFonts` (`--ih-font-display`/`--ih-font-body`) while `buildThemeCss` also
emits every declared script pair (`--ih-font-<script>-display`/`-body`). Section CSS sets
`overflow-wrap:anywhere` on `.ih-inv` so an 80-character unbroken name or a hyphenated
name wraps instead of overflowing at the 390 px phone viewport. `directionForLocale`
gives `ltr` for all seven launch languages and `rtl` for the RTL base languages (e.g.
`ur`) — the renderer emits `lang` and `dir` on `<html>` and `<main>`.

The `fixture-web2d` translations for `mr`, `gu`, `bn`, `ta`, `te` are **synthetic test
strings** (pending the native-speaker review of OQ-13); they exist to prove script
coverage, token wiring and layout at the template viewport — they are not product copy.

## 2. Host content and the customisation layer (ours)

`src/content.ts` defines `invitation_versions.content` / `invitation_drafts.content` v0:
`{ schemaVersion: "0", templateId, couple{bride{name}, groom{name}}, event{title, date{local,
timeZone}}, venue?, functions[], families?, gallery?, story?, contacts?, variation,
sections?{hidden[], order?}, music{source: templateDefault|track|none, trackId?} }`.
`families` is `{ side: bride|groom, role, names }[]`; `gallery` is `{ assetId, alt }[]` where
`assetId` must name an `image`/`previewImage` asset in `manifest.assets` and `alt` is a
required non-blank alt-text slot (added in TPL-ENGINE-2).
`validateHostContent(template, input)` checks the content shape, `templateId`, the manifest's
variations, the template's `dataSchema` slots (required + tightened `maxLength`), section
hide/order rules, the music choice (`track` needs a `trackId`; `templateDefault` needs a
template default track), gallery asset references (`UNKNOWN_ASSET`, `ASSET_KIND_INVALID`) and
that **every `functions[i].kind` has a ceremony section (`ceremonyCard` or `ceremonyScroll`)
with that `ceremonyKind`** in the manifest (`functions.<i>.kind`, code
`UNSUPPORTED_FUNCTION_KIND`; TPL1-03 / TPL-ENGINE-2 — only those sections render
`payload.functions`, so an unmatched kind would validate and then vanish for a ticked guest).

`src/customise.ts` is the pure engine half of the P6-04 studio endpoint:

- `createHostDraft(template, content)` → `{ templateId, templateVersion, revision: 0, content }`;
- `etagForRevision(n)` → the strong ETag `"rev-<n>"` (the `ETag` / `If-Match` value);
- `applyHostEdit({ template, draft, ifMatch, patch })` → `VERSION_MISMATCH` (with
  `currentVersion`) when `If-Match` is missing/stale/weak, `VALIDATION_FAILED` (with issues)
  when the patch or merged content fails validation, otherwise `{ ok: true, draft: revision + 1,
  etag }`. Patches are `hostContentPatchSchema` (unknown keys rejected; arrays replace;
  `null` clears optional subtrees). The input draft is never mutated.

P6-04 persists the draft in `invitation_drafts` with its own transaction and
`SELECT … FOR UPDATE`; the engine is the deterministic validation/merge part the studio and its
tests share. The template package contains no business logic.

## 3. The renderer

`src/render.ts` (browser-safe: **no `react-dom/server`, no zod and no `@inv/contracts` runtime
import** — the date helper is the zod-free `src/time.ts`, parity-tested against
`@inv/contracts` in `src/time.test.ts`; the zod schemas live in `src/guest-schema.ts`, server
entry only) exports the React tree `Invitation` (composes the payload, emits `<style>` +
`<main>`) and `InvitationView` (the composed page body); `src/server.ts` exports
`renderInvitationToHtml`, `renderInvitationDocument` (full HTML document; the fixture
a11y/visual specs use it) and `renderInvitationByKind(props, signals)` (the single entry
point: dispatches on the package's `kind` and picks the tier). One renderer serves studio
preview, guest runtime, marketplace preview and OG rendering (ADR-003 §2).

**The art layer (TPL-COPY-1 / r2).** `InvitationProps` carries an optional
`assetUrls: { contentHash → URL }` map — the caller resolves storage/signed URLs (P6-08's
job), the renderer never fetches. When a plain section's role asset resolves, the section
wrapper gains `class="ih-section ih-has-art"` and a decorative `<img class="ih-art" alt=""
aria-hidden="true">` renders as a **framed banner above the section's own content** (16:10
`object-fit: cover`, token border/radius) — text is never laid over a photo with a scrim
(owner review 2026-12-15: no text-over-photo unless the reference does it). Gallery tiles
render `<img class="ih-gallery-img">` when their asset resolves and keep the accessible
placeholder span otherwise. A section with a registered `look` paints its own art parts
inside the look component instead (the wrapper gets `ih-section-look` and
`data-section-look="<look>"`), and `buildThemeCss(theme, lookKeys)` appends the CSS of the
looks the payload actually uses (`buildLookCss`). When any section has a look, `<main>`
gains `ih-inv-looks` (full-bleed page: no max-width padding; plain sections keep
`--ih-max-width` + inline padding, look screens control their own width — `ih-look-full`
breaks out to `100vw`). Without `assetUrls` the markup is the text-only shape — the fixture
snapshots and visual baselines are unchanged.

`src/client.ts` (`@inv/template-runtime/client`) is the browser entry the guest bundle
imports: renderer + `composeGuestView` + name resolution (`resolveGuestName`,
`resolveLocale`) + `directionForLocale` + tier rule + section registry v1, with
`parseGuestContext` instead of the zod schema. Measured by the bundle gate (TPL-ENGINE-4)
at **28.23 KB gzip** (120,730 B raw, 1 JS file; TPL-ENGINE-1 measured 14.72 KB,
TPL-ENGINE-2 18.36 KB, TPL-COPY-1 r1 19.55 KB, r2 27.42 KB — the six registered look
screens and their CSS; r3 +0.61 KB for the measured petals/B&W/geometry corrections),
**zod-free: PASS** (0 × `ZodError` / `extendZodWithOpenApi`) and
**network-free: PASS** (0 × `fetch(` / `XMLHttpRequest` / `sendBeacon` / `WebSocket` /
`openai` / `anthropic` / `generativelanguage`) — the runtime makes no network or LLM call.
The ceiling is the NFR-PF-05 budget; room remains for P6-08 (language switcher, mute
button and player).

R-1 in the renderer: palette, fonts (effective pair + every declared script pair), geometry/
spacing and motion presets are emitted only as CSS custom properties
(`--ih-color-ground`, `--ih-color-ink`, `--ih-font-display`, `--ih-font-<script>-body`,
`--ih-space-*`, `--ih-radius-*`, `--ih-motion-*`, …) from `payload.theme`; every visible word
comes from `payload.strings`. Tokenised: colour, font families, the spacing scale, max-width,
radii and motion. Renderer constants (not tokens, identical for every template): heading/body
type sizes, letter-spacing, the gallery grid minimum (`minmax(8rem,1fr)`), tile
min-height/aspect-ratio, border widths and the focus outline (TPL-ENGINE-2R F5). React
escapes host/guest text (a `<script>` in a name or alt text
renders as text); external links are `https`-only in content validation and render with
`rel="noopener noreferrer nofollow ugc"`; dates render inside `<time dateTime>`; map links have
a visible focus style (`:focus-visible` with the accent token). `<html>` and `<main>` carry
`lang` and `dir` from the resolved locale; `.ih-inv` has `overflow-wrap:anywhere` so a long
name wraps inside the measure instead of overflowing the viewport. The
`prefers-reduced-motion: reduce` media block and `data-tier="static"` collapse every motion
token to the template's reduced value and set
`animation:none!important;transition:none!important` on `.ih-inv` and every descendant; each
section wrapper carries `data-section-version` and `data-reduced-motion` from the registry.
Gallery tiles are `role="img"` spans named by the host `alt` slot (storage URLs are not
resolved in the engine; see §5).

Tier rule (`selectRenderTier(kind, signals)` in `src/kinds.ts`, ADR-015 §1/§6): `web2d` never
climbs above `2d`; `web3d` reaches `3d-low`/`3d-high` only with `webglAvailable` and not
in-app browser / not reduced motion; reduced motion drops to `static`; in-app browsers and
no-WebGL fall back to `2d`.

## 4. How a new kind plugs in (extension points — not built)

`KIND_ADAPTERS` (`src/kinds.ts`) declares all four owner-named kinds with `support`
(`implemented` / `partial` / `not-implemented`), `renderer` family, what it consumes and what
it produces:

| kind | support now | renderer family | consumes | produces | note |
|---|---|---|---|---|---|
| `web2d` | implemented | `web-invitation` | `guest-view-payload` | `html` | `InvitationView` / `renderInvitationDocument` |
| `web3d` | partial | `web-invitation` | `guest-view-payload` | `html` | renders its 2D fallback today; a later card adds the WebGL scene layer behind the `tier` hook |
| `video` | not-implemented | `media-render` | `guest-view-payload` | `video/mp4` | offline worker adapter renders 9:16 media from the same composed payload (L-39a open) |
| `pdf` | not-implemented | `print-document` | `host-content` | `application/pdf` | static print adapter renders the same content JSON (L-39a open) |

`renderInvitationByKind` answers `KIND_NOT_IMPLEMENTED` with the adapter's `extensionPoint`
note for any kind whose renderer family is not `web-invitation` — never a fake render. To add a
kind: (1) implement its adapter under the matching family consuming the same contract/payload;
(2) flip its `KIND_ADAPTERS` entry (`support`, note); (3) dispatch on `adapter.renderer` in
`server.ts`. The package contract, `dataSchema`, strings, content JSON and per-guest composition
stay unchanged — one customisation feeds every format (FR-REN-13).

## 5. Asset intake, licence gate and QA matrix runner (TPL-ENGINE-5)

The engine/workflow half of the template lifecycle (the admin UI side is P6-28): an asset
package intake, the publish-time licence gate and the deterministic QA matrix runner. All
three are pure engine modules exported from `@inv/template-runtime` (package index, not the
client entry) with tests; the DB wiring is the P6-28 card and the schema gaps found are
listed in §5.5.

### 5.1 Licence state on the asset row

`manifest.assets[].licence` (`assetLicenceSchema` in `src/contract.ts`):

| field | rule |
|---|---|
| `state` | `licence_clean` · `third_party_authorised` · `own` |
| `source` | where the asset came from (1–240 chars) |
| `termsUrl?` | https URL; **required** for `licence_clean` (FR-REN-12: the licence must be readable) |
| `allowedUse` | the `licenses.allowed_use` text; for `third_party_authorised` it **must** carry the OD-35/OD-29 rights note containing "not licence-clean" (`NOT_LICENCE_CLEAN_NOTE`), otherwise the package contract rejects it at `manifest.assets.<i>.licence.allowedUse` |
| `attribution?` | attribution line when the licence requires one |
| `expiresAt?` | `YYYY-MM-DD`; an expired licence blocks publish (§5.3) |

The state is the machine-readable clearance field research §3.3-3 flagged as missing from the
`licenses` table (free-text `allowed_use`). It lives in the package contract from this card;
§5.5 lists the DB gap. `licence` is optional in the parse contract only so a draft manifest
can be read — `intakeTemplateAssets` refuses an asset without it (`ASSET_LICENCE_MISSING`) and
the gate fails it (`LICENCE_UNLABELLED`). The guest payload never carries licence metadata:
`composeGuestView` emits a `GuestAssetRef` (content-addressed fields only).

### 5.2 Asset intake pipeline (`src/asset-intake.ts`)

`intakeTemplateAssets({ package, files, limits?, scan?, quarantine? })` runs every asset of
the package through the fixed stage order, traceable per asset (`value.traces[i].stages`):

| stage | what it does | refusal code |
|---|---|---|
| `quarantine` | bytes copied into the quarantine staging area (`createMemoryQuarantine()` in-memory; P6-28 wires object storage); nothing leaves staging for a refused package | — |
| `bytes_limit` | per-kind byte ceiling from `DEFAULT_ASSET_INTAKE_LIMITS` (config data, R-1, overridable per call) + declared `bytes` must equal the file + package total | `ASSET_EMPTY`, `ASSET_TOO_LARGE`, `ASSET_BYTES_MISMATCH`, `PACKAGE_TOO_LARGE` |
| `sha256` | computed sha256 must equal `manifest.assets[i].contentHash` (`sha256Hex`) | `ASSET_HASH_MISMATCH` |
| `scan` | injected `AssetScanHook`; **`devScanStub` is a stub, NOT an antivirus scan** — production wires Defender `MpCmdRun -Scan -ScanType 3` (ART-1B procedure); the scanner name is recorded in the trace | `ASSET_SCAN_FAILED`, `ASSET_SCAN_ERROR` |
| `licence` | asset must carry a valid licence state (§5.1) | `ASSET_LICENCE_MISSING` |
| `manifest_row` | the accepted `manifest.assets[]` row (hash, bytes, mime, kind, ceremonyKind, licence) | — |
| `db_contract` | `template_assets`-shaped row (`kind` uppercase enum, `storage_key = assets/sha256/<hash>` content-addressed, `content_hash`, `bytes`, `mime`, `license_id`, `clearanceState`) + deduplicated `licenses`-shaped row (`licenseId = licenceKeyFor(licence)` = `lic_<sha256>`, `source`, `termsUrl` or null, `allowedUse`, `attribution` or null, `expiresAt` or null, `clearanceState`) | — |

File-set refusals: `ASSET_FILE_MISSING`, `ASSET_FILE_UNKNOWN`, `ASSET_FILE_DUPLICATE`.
On any refusal the whole package is refused and every staged item is released (nothing
committed). The limits default to the decided budgets where they exist: font 120 KB
(NFR-PF-08), audio 1.5 MB (NFR-PF-10), model 4 MB (NFR-PF-07 high tier); image/previewImage
4 MB, previewVideo 20 MB and package total 50 MB are intake defaults (all data).

### 5.3 Licence gate (`src/licence-gate.ts`)

`evaluateLicenceGate({ template, mode, asOf })` and the publish-gate hook
`createLicenceGateHook({ mode, asOf })`:

| mode | allowed states | rule |
|---|---|---|
| `local_prototype` | `own`, `licence_clean`, `third_party_authorised` | third-party rows allowed only with the "not licence-clean" note; the gate emits an INFO finding `LICENCE_THIRD_PARTY_LOCAL_ONLY` |
| `public_launch` | `own`, `licence_clean` | any `third_party_authorised` row is a BLOCKER (`LICENCE_STATE_NOT_ALLOWED`) naming the asset — OD-35/OD-29 art is not licence-clean; public launch needs ART-2 own art or a licence |

In every mode an unlabelled asset is `LICENCE_UNLABELLED`, a missing note is
`LICENCE_NOT_CLEAN_NOTE_MISSING`, a missing `termsUrl` on `licence_clean` is
`LICENCE_TERMS_MISSING`, and `expiresAt < asOf` is `LICENCE_EXPIRED` (FR-REN-12);
`result.ok` is false when any BLOCKER finding exists. `asOf` is a required `YYYY-MM-DD`
argument — the gate never reads a clock. Mode rules are exported data (`LICENCE_GATE_RULES`).

### 5.4 QA matrix runner (`src/qa-matrix.ts`)

`runTemplateQa({ template, content, mode, asOf, measurements, matrix?, startedAt?, finishedAt?, triggeredBy? })`
returns `{ run, findings }` shaped for `template_qa_runs` and `template_qa_findings`
(`run.status` is `PASSED` when no BLOCKER finding exists, else `FAILED`; the matrix is
config data, `QA_MATRIX_DEFAULTS`):

| dimension | default data | engine checks |
|---|---|---|
| devices | mobile 390×844, desktop 1440×900 (`QA_DEVICES`) | `render`: document shell, viewport meta, `data-tier` |
| in-app browsers | WhatsApp, Instagram, Facebook, Telegram (`QA_IN_APP_BROWSER_PROFILES`, representative UA strings) | `webview`: UA token detected (`detectInAppBrowser`) and `selectRenderTier` keeps the in-app browser on `2d` even with WebGL available (ADR-015 §1) |
| languages × names | 7 OD-10 languages × short/long synthetic names (`QA_NAME_SAMPLES`, ≤ 80 chars) | `language`: `lang`, `data-script`, resolved strings bundle equals the declared locale bundle, guest name rendered in full |
| ceremony combinations | none, each single function, pairwise, all (`ceremonyCombinations`) | `combination`: payload functions match the ticked set; unticked function name/dress code/ceremony section/asset hash never in payload or HTML; zero ticks renders `functionsEmpty` |
| reduced motion | false/true | `render`: reduced-motion cell resolves tier `static` and keeps the `prefers-reduced-motion` + static-tier CSS |
| slow network | `slow-3g` 400 ms RTT / 400 kbps, initial transfer budget 600 KB (NFR-PF-05) and 15 s load estimate (`QA_NETWORK_PROFILES`) | `perf_budget`: JS gzip bytes + ticked asset bytes vs the transfer budget and estimated load |
| budgets | measured guest JS gzip bytes (`measurements.guestJsGzipBytes`, from `scripts/bundle-size.mjs`), optional measured LCP, per-asset byte ceilings | `perf_budget`: declared ceilings (NFR-PF-05 / NFR-PF-01), measured JS budget, LCP when supplied, asset byte budgets |
| licence | gate for the run's `mode` + `asOf` | `licence`: the §5.3 findings as `template_qa_findings` rows |

The fixture package produces 32 unique cells and 0 findings in `local_prototype` mode.
Traceable command (deterministic JSON on stdout, exit 0 PASSED / 1 FAILED):

```
node packages/template-runtime/scripts/qa-run.mjs --mode local_prototype --as-of 2026-12-16
# qa:run PASSED — template fixture-web2d@1.0.0, ... 32 cells, 0 findings, measured guest JS gzip 28281 B (budget 150 KB)
```

**Scope, honestly:** this engine pass cannot measure real layout overflow, axe contrast,
LCP/frame timing or screenshots. `matrix.notMeasuredInEngine` names them; the browser pass
(`tests/e2e/template-*.spec.ts`; CI_CD §10 `template-qa.yml`) owns them. A PASSED engine run
means the engine checks passed, not that the template is visually verified.

### 5.5 DATA_MODEL gaps flagged for ih-chief (no migration written in this card)

1. **No structured licence clearance state.** `licenses.allowed_use` is free text; the intake
   contract emits `clearance_state` (`licence_clean | third_party_authorised | own`) on both
   `TemplateAssetContractRow` and `LicenceContractRow`, but `licenses` has no column to store
   it (needs an enum/column or reference-table ruling).
2. **`licenses.terms_url` is NOT NULL** in `packages/db/prisma/schema.prisma` (`termsUrl String`),
   while `own` artwork (ART-2) and owner-generated assets have no terms page; the contract
   returns `termsUrl: null` for them.
3. **No scan-evidence column** on `template_assets` (no scanner/verdict/timestamp) and no
   `asset_id` column: the manifest asset id and the scan trace live only in the package
   manifest / the in-memory intake trace today; persisting the intake evidence needs a DB
   card. (`template_assets.storage_key`, `content_hash`, `bytes`, `mime`, `license_id`, `kind`
   exist and are filled by the contract row.)

## 6. What is still fixture / not built

- Only `tests/fixtures/templates/fixture-web2d/` exists: a synthetic `web2d` package, all
  **7 OD-10 languages** (`en`, `hi`, `mr`, `gu`, `bn`, `ta`, `te`) with a font pair for
  every script, 4 synthetic functions, **10 synthetic guests** (`guestTickedSangeetWedding`,
  `guestHindiHaldi`, `guestZeroTicks`, `guestAllSections`, `guestMarathi`, `guestGujarati`,
  `guestBengali`, `guestTamil`, `guestTelugu`, `guestHostOverride` — the last exercises the
  host-override transliteration hook), the full section registry v1 manifest (19 section
  entries covering every registered section) and the generated all-sections story page
  `story.all-sections.html` (rendered through the one renderer; regenerate with
  `node packages/template-runtime/scripts/render-story.mjs`). The six fixture asset refs
  (2 common gallery + 4 ceremony-bound images) are sha256 placeholders of synthetic
  strings — no image file exists — and each carries an `own` licence row (TPL-ENGINE-5); the
  non-`en`/`hi` translation strings are synthetic test
  strings pending native-speaker review (OQ-13); the fixture stays test-only. The first
  real template packages exist since TPL-COPY-1 under `templates/<id>/` (three copied
  premium designs with quarantined third-party art, licence-gated local-only; see
  `docs/templates/COPIES-2026-12-15.md`) — the templates section stays INCOMPLETE (L-39).
- No `video` or `pdf` renderer, no 3D scene layer (extension points only, §4).
- **No base-section animation:** the 17 base sections render static markup and the motion
  presets are tokens only. Two registered looks animate with our own CSS keyframes
  (`cover:gate` firefly drift `ih-gate-dust`, `hero:royal` falling petals `ih-royal-fall`),
  disabled under `prefers-reduced-motion` and on the static tier; the other four looks are
  static (TPL-ENGINE-2R F2).
- No database/API wiring: P6-04 persists drafts/versions; P6-06/P6-08 supply the real
  `guest-view` endpoint; P6-28 adds the catalogue/QA/music workflow and persists the
  intake rows (`template_assets` / `licenses`), licence gate and QA run (`template_qa_runs` /
  `template_qa_findings`). The intake pipeline, licence gate and QA matrix runner are
  in-memory engine code today; the scan hook defaults to a dev stub (§5.2) and the DB gaps
  are listed in §5.5. No admin UI.
- Assets are content-hash references only; no object-storage resolution, no image rendering
  (gallery tiles are accessible placeholder spans named by their alt slot), no font loading
  (the theme names font-family lists only — real OFL font files are not shipped yet), no
  music player (mute state is only the `muteButton: true` marker). `payload.assets` is the
  filtered manifest asset list (common + ticked ceremony kinds) as `GuestAssetRef` — licence
  metadata is stripped from the guest payload; no signed-asset URLs exist yet (P6-08 issues
  them only for allowed sections).
- The transliteration hook accepts pre-computed names only; the transliteration job itself
  (`localization.transliterate`, P6-22) and the `name_transliterations` table wiring are not
  built in the engine. The runtime does no transliteration and no LLM call.
- The registry is v1: **18 section ids** (17 template sections + engine-injected
  `functionsEmpty`), **6 registered looks** (`cover:gate`, `cover:keyhole`, `cover:deco`,
  `hero:royal`, `hero:keyhole`, `hero:deco`), **15 slot keys**, 4 kinds; a new slot/section
  is added to `slots.ts` / `registry.ts` / `render.ts` with the engine card that needs it
  (§1.4 steps).

## 7. Verification (what proves the engine today)

| Gate | Command |
|---|---|
| Contract, registry, theme tokens, content, composition, name resolution/transliteration, 7 languages × fonts, renderer, per-section + per-language snapshots, story page, customisation, kinds, time parity, asset intake (incl. negatives), licence gate, QA matrix runner — 17 test files / 254 tests | `pnpm --dir packages/template-runtime test` |
| TPL-COPY-1 copies (20 tests): packages parse, 35 asset hashes match the quarantined files, OD-35 licence rows, gate local/blocked public, intake DB rows, QA matrix findings, host edits, hi bundle, per-guest composition, functionsEmpty, art layer, role rules; **r2**: measured section order + registered looks, look art parts painted and look CSS token-only (no hex literal), every variation ≥ 4.5:1 WCAG AA contrast; **r3**: midnight B&W photo filter + 380 px frame + photo box + 100svh first screen, one couple order (bride first), château ambient petal backdrop from tokens, royal gate pre-animation tone (opacity/vignette/fade), no reference demo names | `src/copies.test.ts` (runs inside the test command above) |
| Typecheck + lint + test workspace gates | `pnpm turbo typecheck lint test --force` |
| QA matrix runner on the fixture package — 32 cells, 0 findings, measured guest JS gzip from the bundle gate; deterministic JSON result (exit 0 PASSED / 1 FAILED) | `node packages/template-runtime/scripts/qa-run.mjs --mode local_prototype --as-of 2026-12-16` |
| Guest client bundle ≤ 150 KB gz (measured 28.23 KB gz, 28,904 B; zod-free and network-free asserted) | `pnpm --dir packages/template-runtime bundle:check` |
| Network capture — an unticked ceremony's data and assets never reach the browser payload or a browser request (real local HTTP server + real browser request log) | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-network.spec.ts` |
| 7 launch languages × script fonts at 390×844 — effective font tokens, `lang`/`dir`, no overflow/clipping for short/initials/hyphenated/long/long-script names, plus the overflow-detector sensitivity control | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-languages.spec.ts` |
| Reduced motion — `prefers-reduced-motion: reduce` and the static tier collapse motion tokens (0ms) and disable animation/transition on descendants (probe element, computed style) | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-reduced-motion.spec.ts` |
| axe 0 serious / 0 critical on every fixture guest render (10 guests, all 7 languages), plus all-sections rendering and keyboard focus order (WCAG 2.0/2.1/2.2 A+AA) | `pnpm test:a11y` |
| Copied-template axe pass: all 15 TPL-COPY-1 proof pages at 1440×900 + the 3 default pages at 390×844 — **0 violations** (1 `color-contrast` *incomplete* per page: text sits on a gradient/art ground, checked by the token contrast pairs in `copies.test.ts`); run output `axe-proof-r3.jsonl` in the evidence folder (not a repo test; the harness is @axe-core/playwright 4.14.1) | see `docs/templates/COPIES-2026-12-15.md` §5 |
| Visual snapshots (pixel-exact: fixture guest page + all-sections story page) | `pnpm test:visual` |
| All-sections story page (regenerate after a fixture/renderer change; the script formats the page through Prettier with the repo config, so the committed file stays `pnpm format:check`-clean and `story.test.ts` compares the formatted renderer output byte-for-byte — TPL-ENGINE-2R F1) | `pnpm --dir packages/template-runtime story:render` |
| Boundaries / cross-refs / config | `pnpm boundary` · `python -I tools/xref_check.py` · `pnpm config:check` |
