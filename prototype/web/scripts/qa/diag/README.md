# Diagnostic scripts (2026-12-07)

Scripts written while finding the causes of findings in the Phase 4 work, kept so the evidence in
`DEFECT-REGISTER.md` can be reproduced. They are not checks: none writes `qa/results`, none takes part in the
scorecard. All run from `prototype/web` with the production preview on port 5174, one at a time, never while a
build or another browser run is going. In Git Bash, prefix `MSYS_NO_PATHCONV=1` when an argument starts with `/`.

| Script | What it shows | Evidence for |
|---|---|---|
| `gov-6x.mjs [profile] [rate]` | The throttle test's sequence on `?tier=3d-low&debug` with every governor and tier line timed and the governor's window (debug HUD) each second | P4-10, A2-01 |
| `gov-check.mjs` | An unthrottled desk-1x and touch load, two scrolls and 12 s at rest: the governor must stay quiet and the tier stay 3d-high | P4-10 (no false step-down) |
| `prof-6x.mjs [tier] [y0] [y1]` | A sampling CPU profile of one scroll through the DOM sections at 6x CPU, self time by function and script | A2-01 (the DOM sections cost the same on 2d and 3d-low) |
| `p202.mjs [runs]` | desk-2x resting on hero one for 30 s after the opening: governor lines and p90 in 3 s slices | P2-02 |
| `axe-detail.mjs <profile> <url>...` | axe's serious and critical nodes as `a11y-check.mjs` meets them, with colours, position and text (`ALL=1` for every node) | P4-11 |
| `axe-inview.mjs <profile> <url>...` | Each colour-contrast node read again on screen once its section's colour wipe has finished | P4-12 |
| `trace-cold.mjs [url] [out] [tag] [profile]` | Chrome trace of a cold load from before the navigation: the page records its own frame gaps (and whether the counter was visible) while the trace names every main-thread task over 50 ms with its script and line; writes the trace (`.json.gz`), a report and the task table | QA-42 (cold-load stall) |
| `analyze-trace.mjs <trace.gz> [minMs] [topN]` | Main-thread events of a trace by time and by total, with the URL and line the trace recorded | QA-42 |
| `analyze-profile.mjs <trace.gz> [fromMs] [toMs] [topN]` | The V8 CPU profile inside a trace aggregated by function and by script for a window of the load | QA-42 |
| `trace-shape.mjs <trace.gz>` | The shape of the profile events in a trace (a helper for the two above) | QA-42 |
| `at.mjs <dist file> <line> <col> [radius]` | The built code around a position the trace reported, to name a minified function | QA-42 |
| `glyph-cost.mjs [word] [high\|low]` | Builds the wordmark's letters the way the stage does and prints the time per step, the vertex count and the bytes a pre-baked copy would take | QA-42 |
| `glyph-flat.mjs [word] [high\|low]` | The same build from outlines pre-flattened at build time: time saved, vertex count, vertex-buffer hash and the bytes the outlines take | QA-42 |
| `glyph-cx.mjs [word] [high\|low]` | Checks the layout's glyph centre against the extruded geometry's box centre | QA-42 |
| `gl-info.mjs [url]` | Whether the browser offers `KHR_parallel_shader_compile` and which renderer is behind WebGL2 | QA-42 |
| `shots-wordmark.mjs <url> <out> [profile]` | The wordmark's moments (opening held at four points, hero one, a flight, the story, the occasions) with the ambient clock frozen, cropped above the counter | QA-42 |
| `compare-shots.mjs <dirA> <dirB> [threshold]` | Per capture: largest channel difference, mean, share of pixels over the threshold and where they lie | QA-42 |
| `frames-url.mjs <url> [profile] [query]` | `home-frames.mjs`'s measurement against any URL (that check is pinned to port 5174) | QA-42 |
| `wordmark-meta.mjs <url> [profile] [hold]` | What `scene-check.mjs` reads of the wordmark (A07) and the heroes' bounds (D01/D04), against any URL | QA-42 |

The runners for the full regression and the timing-sensitive measurements are in `../run/` (`regression.sh`,
`perf.sh`).
