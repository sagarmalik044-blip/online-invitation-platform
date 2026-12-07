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

The runners for the full regression and the timing-sensitive measurements are in `../run/` (`regression.sh`,
`perf.sh`).
