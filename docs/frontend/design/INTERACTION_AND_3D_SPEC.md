# Interaction and 3D Specification

Owners: Agent 03 (choreography) and Agent 04 (implementation), with Agent 12 for the measurement protocol.

- Status: **Proposed**, revised in T-029 (2026-11-10)
- Date: 2026-11-08
- Baseline: ADR-015; ADR-003 Amendment 1 (per-guest composition, music, automatic QA); owner decisions L-2, L-5, L-6, OD-10a; NFR-FT-01..07; NFR-PF-05..07; FR-EXP-01..03, FR-EXP-07.

## 1. Principles

1. Motion explains, guides or delights at moments of meaning (open, reveal, confirm). It never stands between the user and content or actions.
2. Native scroll stays native. Scroll position drives animation progress; it is never replaced by a scroll-jacking library by default. Lenis-style smoothing is opt-in for the homepage on the `3d-high` tier only, and off under reduced motion. Touch (L-33, marketing website only): phones on the `3d-high` or `3d-low` tier scroll like the measured reference (1:1 follow, then an exponential glide of about 2.15 per second, `prototype/web/motion-audit.md` rows 48 to 51); phones on the `2d` tier and in-app browsers keep native scrolling; a configuration switch turns it off, with native scrolling as the fallback.
3. One focal animation per viewport.
4. Every 3D or animated moment has `2d` and `static` equivalents that carry the same content.
5. Budgets are measured on devices, not assumed (§7).
6. Gather, never scatter (L-31). On the marketing site, objects gather, orbit, bloom, unfold and open; nothing is pushed away, scattered, thrown or left in a heap, and the cursor attracts, tilts or lights objects but never knocks them away. The global brand (the marketing website itself) uses no single-religion symbol; templates are exempt and carry their own tradition's motifs.

## 2. Homepage scroll choreography

Progress `p ∈ [0,1]` per section comes from IntersectionObserver plus a scroll-position read inside a single shared rAF loop. On supporting browsers, CSS scroll-driven animations (`animation-timeline: view()`) are used for 2D transforms, so the main thread does no work.

| # | Section | `3d-high` / `3d-low` | `2d` | `static` / reduced motion |
|---|---|---|---|---|
| 1 | Hero | 3D folded card opens over p 0 → 0.6. Camera dolly is clamped. Florals use GPU instancing (high: 300 instances, low: 80). Gold-leaf shader highlight on the card edge (high only). | 3 layered PNG/WebP planes with transform parallax (±24 px) and a card-open via `rotateX` on two halves | Poster image; no motion |
| 2 | Showcase | Phone frame tilts with pointer (±6°, critically damped spring); typing a guest name personalises the live render | Same without tilt | Same without tilt |
| 3 | Categories | Tiles rise in staggered order (60 ms stagger), with a loop preview on hover or visible | Same (2D) | Posters only |
| 4 | Collections | Horizontal carousel with momentum (native `scroll-snap`) | Same | Same |
| 5 | How it works | Pinned 5-step sequence. The step highlight is tied to p; the illustration morphs between steps (cross-fade plus transform). | Same, no pin on viewports under 768 px (steps stack) | Steps stacked, no animation |
| 6 | Customization preview | Swatch click → theme variables tween over 240 ms | Same | Instant swap |
| 7 | AI intro | Chat bubbles appear in sequence once (not looping) | Same | All visible |
| 8 | Personalization | Three phones fan out (rotateY ±12°) at p 0.3-0.7 | Fan via 2D transforms | Side by side |
| 9 | Gifts & blessings | Blessing cards float in and gather; a soft golden light bloom (shader on 3D-high, sprite on 2D); no single-religion symbol (L-31) | Sprite glow | Static image |
| 10 | Gallery | Masonry fades in per row | Same | Visible |
| 11-13 | Testimonials, FAQ, CTA | Simple reveals (opacity + 12 px translate) | Same | Visible |

**Guest invitation (template runtime).** The "open invitation" gate plays a template-defined opening of 800-1600 ms (`cinematic`), which can be skipped by tap. The same tap starts the music (§9.2). Template sections then use reveal presets from the template manifest (ADR-003), on a timeline composed for each guest (§8). Inside in-app browsers the `2d` tier is forced (FRONTEND_ARCHITECTURE §4.3).

## 3. 3D scenes and budgets

| Scene | Content | Triangles (high / low) | Textures (high / low) | Draw calls | Assets (gz, transfer) |
|---|---|---|---|---|---|
| Hero card | Card mesh (2 halves + hinge), 1 floral instanced mesh, backdrop plane | ≤ 60k / ≤ 15k | 2048² KTX2 ×3 / 1024² ×2 | ≤ 40 / ≤ 15 | ≤ 2.5 MB / ≤ 1.2 MB |
| Showcase phone (optional 3D) | Phone body + screen plane (screen = DOM overlay, not texture) | ≤ 20k / n/a | 1024² ×2 | ≤ 10 | ≤ 0.6 MB |
| Premium template 3D tier | Per manifest | ≤ 80k / ≤ 20k | per manifest ≤ 4 / ≤ 2 textures | ≤ 50 / ≤ 20 | high ≤ 4 MB, mid ≤ 1.5 MB (NFR-PF-07) |

Rules:

- Geometry uses Draco or Meshopt. Textures use KTX2 (Basis UASTC for normals, ETC1S for colour).
- No real-time shadows on `3d-low`. Baked lighting is used where possible.
- `3d-high` allows one post-processing pass (subtle bloom), and only if the frame-time headroom stays above 30% of budget over 2 s.
- GPU memory target is ≤ 150 MB on high and ≤ 64 MB on low. Dispose of geometries, materials and textures when a scene unmounts.

## 4. Tier detection

Detection runs once per session after first paint. The result is cached in `sessionStorage` (with a try/catch) and re-checked when a scene fails.

```ts
type Tier = '3d-high' | '3d-low' | '2d' | 'static';

async function detectTier(): Promise<Tier> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'static'; // or '2d' w/ minimal motion per page policy
  if (navigator.connection?.saveData) return '2d';
  if (isInAppBrowser(navigator.userAgent)) return '2d';            // WhatsApp/Instagram/FB/Telegram
  if (featureFlag('kill.3d')) return '2d';                          // ADR-012 kill switch

  const gl = tryCreateWebGL2();                                     // new canvas, failIfMajorPerformanceCaveat: true
  if (!gl) return '2d';
  const mem = navigator.deviceMemory ?? 4;                          // GB, Chromium only
  const cores = navigator.hardwareConcurrency ?? 4;
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  releaseContext(gl);                                               // WEBGL_lose_context

  let tier: Tier = (mem >= 6 && cores >= 6 && maxTex >= 4096) ? '3d-high'
                 : (mem >= 3 && cores >= 4) ? '3d-low' : '2d';
  if (tier === '2d') return tier;

  // Frame-time probe: render a cheap warm-up scene for ~1.5 s offscreen-equivalent (small canvas, visible area)
  const p = await probeFrameTimes({ durationMs: 1500 });            // collects rAF deltas
  const budget = 1000 / p.refreshHz;                                 // refreshHz estimated from median rAF delta
  if (p.p90 > budget * 1.25) tier = tier === '3d-high' ? '3d-low' : '2d';
  return tier;
}
```

Runtime adaptation:

- While a scene runs, a governor watches a rolling 2 s window of frame times.
- If p90 exceeds the budget for the detected refresh rate, it steps down in this order: drop post-processing → DPR −0.25 (minimum 1.0) → halve instances → switch to `3d-low` → switch to `2d`.
- It steps back up only after 10 s of headroom, so quality never oscillates.
- DPR starts at `min(devicePixelRatio, 2)` on high and `min(dpr, 1.5)` on low.

## 5. Frame-rate-independent animation rules

1. **Time-based motion.** All motion is a function of elapsed time or progress: `x = f(t)` or `x += v * dt`, with `dt` in seconds from the rAF timestamp and clamped to ≤ 1/20 s, so a background tab doesn't cause jumps. Never use `x += 1` per frame.
2. **Damping.** Smoothing uses exponential decay that is independent of frame rate: `value = lerp(value, target, 1 - Math.exp(-lambda * dt))`. Never use `lerp(value, target, 0.1)` per frame.
3. **One rAF loop** per page (a shared ticker). R3F runs with `frameloop="demand"`, and `invalidate()` is called on scroll, pointer and tween ticks. Scroll handlers never call `setState`; scroll progress goes into refs that the loop reads.
4. **No allocations in the loop.** Preallocate vectors and matrices, and avoid closures created per frame.
5. **No layout thrash.** Measure layout once on resize (ResizeObserver), never on each frame. DOM animations touch only `transform` and `opacity`, with `will-change` applied only while an animation runs.
6. **Off the main thread.** GLB/KTX2/Draco decoding runs in Web Workers (three.js loaders' worker pools). Heavy JSON (template manifests) is parsed in the server component, not on the client.
7. **Pausing.** Rendering pauses on `visibilitychange` (hidden) and when the canvas is outside the viewport (IntersectionObserver).
8. **High refresh.** On 120-165 Hz displays, the same time-based motion simply gets more samples. Frame-count logic is a lint error (custom ESLint rule: no numeric literal increments inside `useFrame`).

## 6. WebGL failure and context loss

- Context creation fails: fall to the `2d` tier silently, and report `render_tier_fallback{reason:'create_failed'}`.
- `webglcontextlost` event: `preventDefault()`, show the 2D layer immediately (it is always rendered underneath and hidden), and attempt one restore on `webglcontextrestored`. A second loss in the session keeps `2d`.
- Shader compile error or asset 404: catch at the scene boundary (error boundary around `<Canvas>`), fall back to `2d`, and log with the template version.
- **The canvas never hides content.** Text and CTAs are DOM elements over the canvas and are accessible without it. LCP is measured on DOM content, not on the canvas.

## 7. Device lab and measurement protocol

**Reference devices** (purchase or cloud device-lab; NFR-CP-02):

| Tier | Device class | Refresh |
|---|---|---|
| Low | Android Go / 2-3 GB RAM (e.g. a sub-₹10k phone), Android 11+ | 60 Hz |
| Mid | 4-6 GB Android mid-range | 90 Hz |
| High mobile | Flagship Android 120 Hz; iPhone (ProMotion 120 Hz) and a 60 Hz iPhone | 120 / 60 Hz |
| Desktop | Integrated-GPU laptop 60 Hz | 60 Hz |
| High-refresh desktop | Discrete or modern iGPU with a 144 Hz and a 165 Hz monitor | 144 / 165 Hz |

**Protocol (per release, per changed scene):**

1. Use production builds only, on a cold cache, over throttled 4G (Chrome DevTools "Fast 4G" or a real SIM) for load metrics.
2. Script the scroll: a Playwright or manual scroll at a fixed speed (e.g. 1,500 px/s) through the homepage, three runs per device.
3. **Frame timing in field and lab.** Use the shared `FrameSampler`, which records rAF deltas and Long Animation Frames (`PerformanceObserver({type:'long-animation-frame'})` where supported). It reports p50/p90/p99 frame time, the percentage of frames over budget for the measured refresh rate, and dropped-frame runs longer than 3.
4. **Refresh rate** is estimated as the median rAF delta during idle animation. Passing means p90 ≤ budget (16.7 / 11.1 / 8.3 / 6.9 / 6.1 ms) and ≥ 95% of frames on time (NFR-FT).
5. **Android GPU checks:** `adb shell dumpsys gfxinfo <package> framestats` for WebView/Chrome jank cross-checks. **iOS:** Safari Web Inspector timelines and Xcode Instruments (Core Animation FPS) on a tethered device.
6. **WebView runs:** open the shared link from WhatsApp, Instagram, Facebook and Messenger on low and mid devices. Record the tier chosen, LCP, interaction-to-RSVP-sheet latency, music start after the gate tap, and shagun QR/copy behaviour.
7. **Results:** record per device in `docs/testing/` (owned by Agent 11). Any budget miss blocks release of the affected scene. The scene can still ship at a lower tier by flag.

**RUM in production:** `web-vitals` (LCP, INP, CLS) plus a 1% sampled `FrameSampler`, tagged with tier, refresh-rate estimate, device memory class and in-app browser flag. This is gated by analytics consent, except aggregated, non-identifying performance beacons (classification is for Agent 10 to confirm).

## 8. Per-guest section composition on one scroll timeline (L-2, ADR-003 Amendment 1)

Each guest sees only the template sections for the functions the host ticked for them. The runtime composes those sections, including the animated and 3D ones, into **one continuous scroll timeline without gaps**. Excluded sections and their assets are never fetched (FRONTEND_ARCHITECTURE §4.5).

### 8.1 Template contract (checked at upload)

Every section in the manifest declares:

| Field | Meaning |
|---|---|
| `id`, `tag` | `common` or `ceremony:{key}` |
| `order` | Position in the full template |
| `scrollLength` | Scroll distance in viewport heights, per tier (`3d-high`, `3d-low`, `2d`); `static` is natural content height |
| `entryPose`, `exitPose` | The **neutral pose** the section starts from and returns to: camera, card and layer transforms. Any section can follow any other because they meet at neutral poses. |
| `bridge` | The transition preset into the next included section. A template may define pair-specific bridges; otherwise the template's generic bridge is used. |
| `assets` | The section's own manifest: code chunk, images, 3D scene, audio cues. No section may load another section's assets. |
| `dependsOn` | Must be empty for ceremony sections. A ceremony section never relies on state set by another ceremony section. |

Ordinal copy ("Day 2 of 3", "Next: Wedding") is computed from the included set, never written into the section.

### 8.2 Composition algorithm

1. **Input:** the ordered list of allowed section IDs from the guest JSON. Common sections are always included.
2. **Included list** = template sections in `order`, filtered to the allowed IDs. Excluded sections leave no placeholder, spacer or pinned region.
3. **Offsets.** For the detected tier, compute each included section's start as the cumulative sum of the preceding `scrollLength`s. Total scroll length is the sum of the included sections only.
4. **Progress ranges.** Each section's local progress `p ∈ [0,1]` maps to its own offset range. Scroll triggers and CSS `view()` timelines are created only for included sections.
5. **Bridges.** Between adjacent included sections, use the pair-specific bridge if one is declared, otherwise the generic bridge. Every bridge runs from the previous section's `exitPose` to the next section's `entryPose`, so there is no jump when a middle ceremony is removed.
6. **Loading.** Fetch the code chunk and manifest of the first included section with the shell, then preload one included section ahead of the viewport. Nothing is fetched for excluded sections.
7. **3D.** All 3D ceremony sections share **one WebGL canvas and renderer**. Scenes mount when their section is within one section of the viewport and are disposed (geometry, materials, textures) when they are more than one section away. The governor in §4 applies to the combined scene.
8. **Re-layout** happens only on resize or tier change, never per frame. A change to the guest's ticks applies on their next load.
9. **Fallbacks.** If a section's chunk or scene fails, that section drops to its `2d` layer (always rendered underneath) without changing other offsets. Reduced motion and the `static` tier stack the included sections at natural height, with no pins and no gaps.

### 8.3 Combination testing (part of the automatic template QA, L-6)

For a template with N ceremony sections there are 2^N − 1 non-empty combinations, plus the empty set (common sections only).

| N | Combinations tested |
|---|---|
| ≤ 5 | All of them (at most 31, plus empty) |
| > 5 | Every single ceremony, the full set, the empty set, every adjacent pair in the full order, every pair that becomes adjacent when the sections between them are removed, and a pairwise-covering sample. Templates may not declare more than 8 ceremony sections without an admin waiver. |

Each combination runs on every tier (`3d-high`, `3d-low`, `2d`, `static`), and a sampled subset also runs across the 7 languages, long and short names, in-app browsers and a slow network. The checks:

1. **No gap.** A scripted scroll at fixed steps captures the viewport; no step may show an empty viewport (no section content or bridge visible) or a blank region taller than 15% of the viewport.
2. **No overlap or jump.** Section bounding boxes don't overlap, and pose values are continuous across each bridge (no discontinuity above the template's tolerance).
3. **Scroll length** equals the sum of the included sections' `scrollLength` (± 1%).
4. **No excluded fetch.** The network log contains no request for an excluded section's chunk, image, scene or audio cue.
5. **Budgets.** Frame time and payload stay within §3 and NFR-FT for every combination; the worst combination counts.
6. **Content.** RSVP options, calendar entries and ordinal copy list only the included ceremonies.
7. **Accessibility.** Reduced motion and `static` produce the same content in the same order.

Any failure produces a defect with the combination, tier, device and screenshot, and blocks publishing.

## 9. Small persistent UI motion on guest pages

### 9.1 Language switcher glow (FR-EXP-07, WCAG 2.2.2)

- Uses the `attention-glow` token: two soft pulses within ≤ 3 s, starting after first paint, once per visit; then the switcher is still.
- It never loops, so it stays under the 5 s auto-start limit of WCAG 2.2.2 and needs no pause control.
- Animates only `opacity` and `transform` of a ring layer, never layout.
- Reduced motion: no pulse; a static ring for the same time, or nothing (admin setting).
- Duration, pulse count and on/off are admin settings, clamped so the total never exceeds 5 s.

### 9.2 Music and the mute button

- Audio starts only from the "Open invitation" tap (autoplay rules) and fades in over the `gentle` duration.
- Mute and unmute fade over the `quick` duration; the button changes state at once.
- The button's equaliser bars animate only while playing, and not at all under reduced motion.
- Audio pauses when the page is hidden and resumes only if it was playing and not muted.
