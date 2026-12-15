# Template engine — what a template author writes, how a kind plugs in, what is fixture

Cards: TPL-ENGINE-1 `t_f2a4b731` (contract v0, renderer, customisation layer),
TPL-ENGINE-2 `t_7fd9e03e` (**section registry v1 + theme tokens v1**: versioned sections
with props/a11y/reduced-motion, per-script fonts, geometry/spacing, motion presets,
per-section tests and the all-sections story page) and TPL-ENGINE-4 `t_e353518d`
(**per-guest composition + language/transliteration hardening**: pre-computed
per-language guest names with host override, regional locale matching, `dir`,
ticked-only ceremony assets in the guest payload + network-capture test, all 7 OD-10
languages × script fonts at 390×844 with overflow/clipping measurement, reduced motion
proven by computed style, bundle gate re-measured). Code: `packages/template-runtime`
(`@inv/template-runtime`). Fixture package: `tests/fixtures/templates/fixture-web2d/` —
**test-only, never a product template** (7 launch languages, 10 synthetic guests, with its
generated all-sections story page `story.all-sections.html`).
Status: **contract v0 + section registry v1 + theme tokens v1 + customisation layer +
per-guest hardening; the templates section stays INCOMPLETE (L-39) and no real template
content or real art exists yet** (OQ-12 / L-39a are open).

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
| `sections` | 1–40 entries `{ id, optional, ceremonyKind?, version? }`; `id` is from the registered section library v1; no duplicate instance key (`id` or `id:ceremonyKind`). `version` (optional) pins a registered section version (v1 = 1; any other value is rejected at `manifest.sections.<i>.version`). `functionsEmpty` is **engine-injected only** and is rejected in `manifest.sections` (`manifest.sections.<i>.id`); a ceremony-bound section (`ceremonyCard`, `ceremonyScroll`) **must** carry `ceremonyKind` and a non-ceremony section must not (`manifest.sections.<i>.ceremonyKind`). Every slot a listed section reads (`allowedSlots`) must be declared in `dataSchema` (`manifest.sections.<i>.id`) |
| `theme` | Theme tokens v1 (`tokensVersion: "1"`): `palette` — 7 six-digit hex roles `ground`, `surface`, `ink`, `inkMuted`, `accent`, `accentInk`, `border`; `fonts` — `display` + `body` (plain CSS font-family lists, the Latin/base pair) plus `scripts` (per-script `{ display?, body? }` for `latin`, `devanagari`, `gujarati`, `bengali`, `tamil`, `telugu`; every non-Latin script among `manifest.languages` must have its pair); `geometry` — `maxWidthRem` (20–80), `spaceRem { xs, sm, md, lg, xl }` non-decreasing, `radiusRem { sm, md, lg }` non-decreasing; `motion` — `durationsMs { fast, base, slow }` non-decreasing, `easing`, `presets { cover, reveal, scroll, scratch }` (`durationMs`, optional `delayMs`/`easing`) and `reducedMotion { mode: static\|minimal, durationMs }` (`mode: "static"` requires `durationMs: 0`) |
| `variations` | 1–12 `{ id, palette }`; a variation overrides at least one palette token; ids unique |
| `defaultVariation` | one of `variations[].id` |
| `assets` | up to 200 `{ id, kind, contentHash (sha256 hex), mime, bytes, ceremonyKind? }` — content-addressed, never a URL; `kind` ∈ `image`, `font`, `audio`, `model`, `previewImage`, `previewVideo`; optional `ceremonyKind` (slug) binds the asset to one function kind — per-guest composition puts it in the guest payload only when that kind is ticked (TPL-ENGINE-4, FR-REN-09) |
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

| id | v | props — allowed slots (`*` required) | string keys | a11y — region / heading / label | reduced motion |
|---|---|---|---|---|---|
| `cover` | 1 | `event.title`*, `couple.bride.name`*, `couple.groom.name`* | `cover.kicker` | header / h1 / none | static-fallback (gateway opens to the static cover) |
| `letter` | 1 | `couple.bride.name`*, `couple.groom.name`* | `letter.label`, `letter.line` | section / h2 / heading | none |
| `hero` | 1 | `event.date`* | `hero.invited` | section / h2 / heading | instant |
| `countdown` | 1 | `event.date`* | `countdown.label` | section / h2 / heading | none |
| `scratchReveal` | 1 | `event.date`* | `scratch.label`, `scratch.hint` | section / h2 / heading | static-fallback (date shown without scratch) |
| `couple` | 1 | `couple.bride.name`*, `couple.groom.name`* | `couple.label` | section / h2 / heading | none |
| `family` | 1 | `families` | `family.label`, `family.bride`, `family.groom` | section / h2 / heading | none |
| `story` | 1 | `story` | `story.label` | section / h2 / heading | instant |
| `ceremonyCard` (ceremony-bound) | 1 | `functions`* | `ceremony.heading`, `ceremony.when`, `ceremony.venue`, `ceremony.dressCode`, `ceremony.maps` | section / h2 / aria-label | none |
| `ceremonyScroll` (ceremony-bound) | 1 | `functions`* | same five `ceremony.*` keys | section / h2 / aria-label | static-fallback (timeline shown in full) |
| `gallery` | 1 | `gallery` | `gallery.label` | section / h2 / heading | instant |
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
static equivalent); the renderer also collapses every motion token in the
`prefers-reduced-motion` media block and on the `static` tier. The gallery's `alt` text is a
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
   all-sections fixture page (`node packages/template-runtime/scripts/render-story.mjs`),
   axe/focus-order spec and visual baseline, and the registry table above.

Any template that lists section ids only — never code — gets the new section; a template can
pin a section version in its manifest, so a later v2 does not change a published template
unless it opts in.

### 1.5 Theme tokens v1 (`themeSchema` in `src/contract.ts`)

`theme.tokensVersion` is the literal `"1"`. The four token groups, all data:

- **palette roles** — the 7 hex roles above; a variation overrides a subset for one host choice.
- **fonts per script** — `display` + `body` are the base (Latin) pair; `scripts.<script>` holds
  `{ display?, body? }` for `latin`, `devanagari`, `gujarati`, `bengali`, `tamil`, `telugu`
  (the seven launch languages of OD-10 map to these six scripts in `src/scripts.ts`:
  `scriptForLocale`). Every non-Latin script among `manifest.languages` must declare its pair.
  `composeGuestView` resolves the guest locale's script and sets `theme.effectiveFonts` (the
  pair emitted as `--ih-font-display`/`--ih-font-body`); every declared script pair is also
  emitted as `--ih-font-<script>-display`/`-body`.
- **geometry/spacing** — `maxWidthRem`, `spaceRem { xs, sm, md, lg, xl }`, `radiusRem { sm, md,
  lg }`; emitted as `--ih-max-width`, `--ih-space-*`, `--ih-radius-*` and used by the
  structural CSS instead of literals.
- **motion presets** — `durationsMs { fast, base, slow }`, `easing`, `presets { cover, reveal,
  scroll, scratch }` and `reducedMotion { mode: static|minimal, durationMs }` (`static`
  requires 0). Emitted as `--ih-motion-*`; `@media (prefers-reduced-motion: reduce)` and
  `.ih-inv[data-tier="static"]` re-emit the motion tokens at the reduced value with
  `animation:none!important;transition:none!important`.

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

`src/client.ts` (`@inv/template-runtime/client`) is the browser entry the guest bundle
imports: renderer + `composeGuestView` + name resolution (`resolveGuestName`,
`resolveLocale`) + `directionForLocale` + tier rule + section registry v1, with
`parseGuestContext` instead of the zod schema. Measured by the bundle gate (TPL-ENGINE-4)
at **19.06 KB gzip** (74,926 B raw, 1 JS file; TPL-ENGINE-1 measured 14.72 KB,
TPL-ENGINE-2 18.36 KB), **zod-free: PASS** (0 × `ZodError` / `extendZodWithOpenApi`) and
**network-free: PASS** (0 × `fetch(` / `XMLHttpRequest` / `sendBeacon` / `WebSocket` /
`openai` / `anthropic` / `generativelanguage`) — the runtime makes no network or LLM call.
The ceiling is the NFR-PF-05 budget; room remains for P6-08 (language switcher, mute
button and player).

R-1 in the renderer: palette, fonts (effective pair + every declared script pair), geometry/
spacing and motion presets are emitted only as CSS custom properties
(`--ih-color-ground`, `--ih-color-ink`, `--ih-font-display`, `--ih-font-<script>-body`,
`--ih-space-*`, `--ih-radius-*`, `--ih-motion-*`, …) from `payload.theme`; every visible word
comes from `payload.strings`. React escapes host/guest text (a `<script>` in a name or alt text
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

## 5. What is still fixture / not built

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
  strings — no image file exists; the non-`en`/`hi` translation strings are synthetic test
  strings pending native-speaker review (OQ-13); **no real template, no third-party art, no
  copied design** (that waits on OQ-12; the templates section stays INCOMPLETE, L-39).
- No `video` or `pdf` renderer, no 3D scene layer (extension points only, §4).
- No database/API wiring: P6-04 persists drafts/versions; P6-06/P6-08 supply the real
  `guest-view` endpoint; P6-28 adds the catalogue/QA/music workflow. The engine is pure and
  storage-free.
- Assets are content-hash references only; no object-storage resolution, no image rendering
  (gallery tiles are accessible placeholder spans named by their alt slot), no font loading
  (the theme names font-family lists only — real OFL font files are not shipped yet), no
  music player (mute state is only the `muteButton: true` marker). `payload.assets` is the
  filtered manifest asset list (common + ticked ceremony kinds); no signed-asset URLs exist
  yet (P6-08 issues them only for allowed sections).
- The transliteration hook accepts pre-computed names only; the transliteration job itself
  (`localization.transliterate`, P6-22) and the `name_transliterations` table wiring are not
  built in the engine. The runtime does no transliteration and no LLM call.
- The registry is v1: **18 section ids** (17 template sections + engine-injected
  `functionsEmpty`), **15 slot keys**, 4 kinds; a new slot/section is added to `slots.ts` /
  `registry.ts` / `render.ts` with the engine card that needs it (§1.4 steps).

## 6. Verification (what proves the engine today)

| Gate | Command |
|---|---|
| Contract, registry, theme tokens, content, composition, name resolution/transliteration, 7 languages × fonts, renderer, per-section + per-language snapshots, story page, customisation, kinds, time parity — 13 test files / 187 tests | `pnpm --dir packages/template-runtime test` |
| Typecheck + lint + test workspace gates | `pnpm turbo typecheck lint test --force` |
| Guest client bundle ≤ 150 KB gz (measured 19.06 KB gz; zod-free and network-free asserted) | `pnpm --dir packages/template-runtime bundle:check` |
| Network capture — an unticked ceremony's data and assets never reach the browser payload or a browser request (real local HTTP server + real browser request log) | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-network.spec.ts` |
| 7 launch languages × script fonts at 390×844 — effective font tokens, `lang`/`dir`, no overflow/clipping for short/initials/hyphenated/long/long-script names, plus the overflow-detector sensitivity control | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-languages.spec.ts` |
| Reduced motion — `prefers-reduced-motion: reduce` and the static tier collapse motion tokens (0ms) and disable animation/transition on descendants (probe element, computed style) | `pnpm exec playwright test --config tests/playwright.config.ts --project=e2e e2e/template-guest-reduced-motion.spec.ts` |
| axe 0 serious / 0 critical on every fixture guest render (10 guests, all 7 languages), plus all-sections rendering and keyboard focus order (WCAG 2.0/2.1/2.2 A+AA) | `pnpm test:a11y` |
| Visual snapshots (pixel-exact: fixture guest page + all-sections story page) | `pnpm test:visual` |
| All-sections story page (regenerate after a fixture/renderer change) | `pnpm --dir packages/template-runtime story:render` |
| Boundaries / cross-refs / config | `pnpm boundary` · `python -I tools/xref_check.py` · `pnpm config:check` |
