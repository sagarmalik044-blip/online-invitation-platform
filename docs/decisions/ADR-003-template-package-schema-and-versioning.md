# ADR-003: Template package, schema and versioning

- Status: **Accepted** (baseline v1.0, 2026-11-10). Read together with its amendments, which take precedence over the original text.
- Date: 2026-11-08
- Deciders: Agent 02, Agent 04 (renderer owner), Agent 03 (design), Agent 00

## Context

- Templates defined in application code need a code change, review and redeploy for every design, and are hard to version and QA at scale.
- The business wants hundreds of templates managed from the admin portal: multi-language, priced, with animated previews, design variations, and 2D/3D tiers.

## Decision

**Templates are data, not code.** A template version is an immutable package:

```
template.json   manifest: id, slug, version (semver), category[], languages[], styles[],
                tiers {3d?, 2d, static}, sections[], slots[], theme tokens, motion presets,
                variations[], performance budget, license refs, preview media refs
schema.json     JSON Schema for the event data the template accepts (generated from zod)
assets/         images, fonts, audio, optional GLB models (stored in object storage, referenced by content hash)
```

1. **Sections from a registry.** Sections come from a registered, versioned component library in `packages/template-runtime` (hero, couple, story, schedule, venue/map, dress code, RSVP, gifts, gallery, countdown, footer). A template composes and themes registered sections. It never ships arbitrary JavaScript, which avoids XSS and supply-chain risk and keeps QA tractable.
2. **One renderer.** A single renderer is used by the studio preview, the guest runtime, admin preview and OG image generation. The studio no longer has a separate mock.
3. **Immutable published versions.** A published template version never changes.
   - An event pins `template_version_id`.
   - Template fixes publish a new version; events opt in (or receive patch versions automatically, if the template is marked patch-compatible).
4. **Typed slots.** Personalization variables (`{{guest.first_name}}` and similar) are typed slots with fallback text, max length and escaping. QA tests very long and very short values, Devanagari and other Indic scripts, and emoji.
5. **Capability tiers.** Each template declares its 3D, 2D and static tiers. The runtime picks a tier from device capability (ADR-015). Guest pages default to the 2D tier inside in-app browsers.
6. **Publishing workflow.** Admin upload → validation (schema, assets, licences, budgets) → automated QA render matrix → human approval → canary publish → catalogue.

## Alternatives considered

| Option | Why not |
|---|---|
| Templates as React components in the repo | Every template is a deploy, review and QA burden; doesn't scale past tens. |
| Arbitrary HTML/JS uploaded per template | Maximum design freedom, but untestable, unsafe (XSS) and impossible to theme consistently. |
| Third-party design tool embed | Vendor lock-in; no control over guest runtime performance. |

## Consequences

- A design-system investment up front (section library + theme tokens) before the catalogue grows.
- Pilot with 10 templates and freeze schema v1 before bulk production.

## Amendment 1: owner decisions for templates (2026-11-09/10)

- **Per-guest section composition.** Each ceremony is a separate, tagged section with its own design, animation and optional 3D scene. At runtime the renderer composes only the sections listed in the guest's allowed ceremonies (from the per-guest JSON) and rebuilds the scroll timeline without gaps. Sections for excluded ceremonies, and their assets, are never fetched.
- **Music.** Templates declare a default track from the licensed, copyright-free music library. The host can change it per event. Guests get a mute button in a bottom corner, and audio starts only after a tap, as browser autoplay policies require.
- **Automatic template QA.** The system runs the QA matrix on every template: devices, in-app browsers, 7 languages, long and short names, slow network, ceremony combinations, size and speed budgets, and licence checks. It produces a defect report, and failed templates cannot be published.
