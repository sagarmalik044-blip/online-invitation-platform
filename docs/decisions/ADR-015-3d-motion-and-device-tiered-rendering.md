# ADR-015: 3D, motion and device-tiered rendering

- Status: **Proposed**
- Date: 2026-11-08
- Deciders: Agent 03, Agent 04, Agent 12 (performance), Agent 00

## Context

- The customer website should feel like a premium 3D interactive experience on displays from 60 to 165 Hz.
- Guest invitations are mostly opened inside WhatsApp and Instagram in-app browsers on mid- and low-end Android.
- The current app is CSS-only and flat.
- The legacy R3F prototype re-rendered the canvas on every scroll, leaked a rAF loop, and had no WebGL fallback.

## Decision

1. **Where 3D is used.** Only where it adds value: the homepage hero, the interactive invitation showcase, the 3D tier of premium templates, and template previews.
   - Dashboards, admin, forms and checkout stay 2D.
   - The guest invitation defaults to its 2D tier inside in-app browsers. It offers 3D only when the capability check passes.
2. **Stack.** three.js via React Three Fiber + drei, loaded with dynamic `import()` after first paint and only when the canvas enters the viewport.
   - GSAP (ScrollTrigger) or CSS scroll-driven animations for scroll choreography.
   - Native scrolling. No scroll-jacking by default; smooth-scroll libraries are opt-in per page and disabled with reduced motion.
3. **Tier selection** at runtime, from these signals:
   - WebGL2 availability and context creation success;
   - `navigator.deviceMemory` and `hardwareConcurrency`;
   - `prefers-reduced-motion`;
   - `Save-Data` / `navigator.connection`;
   - in-app browser detection;
   - a 1-2 second measured frame-time probe.

| Tier | Gets |
|---|---|
| `3d-high` | Full scene, post-processing allowed, DPR up to 2 |
| `3d-low` | Reduced geometry and textures, DPR 1-1.5, no post-processing |
| `2d` | CSS/Motion transforms and opacity, SVG/Lottie-free |
| `static` | Images and text, no animation |

4. **Rendering rules.**
   - `frameloop="demand"` and invalidate on scroll or interaction.
   - All motion uses delta-time (frame-rate independent), never per-frame constants.
   - No allocations inside frame loops.
   - Animate only `transform` and `opacity` in the DOM.
   - Pause rendering when the tab is hidden or the canvas is offscreen.
   - Handle `webglcontextlost` by dropping to the `2d` tier.
   - Heavy parsing (GLB/Draco/KTX2 decoding) runs in Web Workers.
   - Textures use KTX2/Basis, models use Draco/Meshopt.
5. **Budgets.** The authoritative numbers live in `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md`: NFR-FT-01..07 for frame time, NFR-PF-01..07 for Core Web Vitals and payload. This ADR adopts them as-is, and they are measured on reference devices in Phase 9.

| Device tier | Frame-time target | 3D policy |
|---|---|---|
| Low-end mobile (2-3 GB RAM) | 16.7 ms, ≥ 95% of 2D frames on time | 3D off; `2d` / `static` only |
| Mid-range mobile (60-90 Hz) | 11.1-16.7 ms | `3d-low` |
| High-end mobile (90-120 Hz) | 8.3-11.1 ms | `3d-high`, DPR ≤ 2 |
| Standard desktop (60 Hz) | 16.7 ms | `3d-high` |
| High-refresh desktop (120-165+ Hz) | 6.1-8.3 ms | `3d-high` with adaptive resolution. Drop effects before dropping frames. |

Payload limits:

- Guest invitation (2D tier): JS ≤ 150 KB gz.
- Homepage without 3D: JS ≤ 200 KB gz.
- 3D assets: mid tier ≤ 1.5 MB, high tier ≤ 4 MB.

Experience targets at p75: LCP ≤ 2.5 s on 4G mid-range Android, INP ≤ 200 ms, CLS ≤ 0.1. A 3D failure must never block content or the RSVP and checkout actions.

6. **Accessibility.** Every 3D or animated element has a static equivalent with the same content, and all controls are reachable by keyboard. `prefers-reduced-motion` drops to `2d` with minimal motion or `static`.

## Consequences

- A device lab is needed (real low-end Android in WhatsApp WebView, iPhone, a 120 Hz Android, a 144-165 Hz desktop monitor). Frame rates are measured with the Performance API and RUM, not assumed.
- 3D asset production follows the template asset pipeline (ADR-003) with size budgets enforced at upload.
