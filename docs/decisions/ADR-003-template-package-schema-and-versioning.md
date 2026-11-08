# ADR-003: Template package, schema and versioning

- Status: **Proposed**
- Date: 2026-11-08
- Deciders: Agent 02, Agent 04 (renderer owner), Agent 03 (design), Agent 00

## Context

- Katha templates are TypeScript objects plus hand-written SVG React components, all sharing one 889-line layout.
- Adding a template needs a code change and a redeploy, and nothing is versioned.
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
