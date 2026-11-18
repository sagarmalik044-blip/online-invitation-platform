# Measurement harness (reference versus ours)

Black-box measurement of behaviour, the same way on the reference site and on the prototype
(MASTER_PROMPT_NEXT_SESSION.md section 4). It drives the installed Chrome through the DevTools
protocol (playwright-core, no browser download) with real input: wheel events, mouse moves and
clicks, keys, touch events. An in-page sampler (`lib/sampler.js`) records element boxes, computed
transforms, opacity, colours, scroll position and input events on every animation frame.

What is read from the reference: rendered pixels, visitor-visible DOM state and timings. What is never
read: its scripts, shaders, models, textures, images, fonts, copy or logo. Reference recordings and
captures are written only to the `--out` folder, which must be outside the repository; only derived
numbers go to `qa/metrics/`.

## Files

| File | Role |
|---|---|
| `lib/browser.mjs` | Finds Chrome or Edge, launches it with the real GPU, profiles `desk-2x` (1440 x 900, DPR 2), `desk-1x` (1280 x 800, DPR 1), `touch` (375 x 812, DPR 3, touch, coarse pointer, Android Chrome user agent) |
| `lib/sampler.js` | In-page recorder: probes (selector, fields), auto text anchors, input log, stop-when-gone |
| `lib/fit.mjs` | Step responses, exponential fits, motion segments (start, t50, t90, t99, overshoot, curve), easing labels |
| `sites.mjs` | Probe sets per site and behaviour; analogous elements share a probe id so metric keys match |
| `explore.mjs` | Page map: fixed layers, canvases, ids, visible text, pointer followers, section inspection |
| `measure.mjs` | Suites: `load`, `scroll`, `hero`, `pointer`, `menu`, `list`, `reveal`, `route`, `frames` (DevTools screencast strips), `end`, `touch` |
| `analyze.mjs` | Raw recordings to metrics (`--write qa/metrics`) |
| `compare.mjs` | Metrics against the tolerances of section 4.4; writes `qa/compare-<profile>.md` and `qa/results/compare-<profile>.json` |
| `dump.mjs` | Prints a raw time series, to check what the analysis reads |

Related scripts outside this folder: `scripts/qa/checks.mjs` (fonts, contrast, symbols, claims, build, sizes, console), `scripts/qa/sharpness.mjs` (blur filters, text on integer pixels, Laplacian sharpness, black point), `scripts/palette/research.mjs` (colour research captures), `scripts/palette/contact-sheet.mjs` (every theme, every hero and section), `scripts/assets/optimise.mjs` (texture resizing with Chrome), `scripts/scorecard.mjs` (SCORECARD.md).

## Run (from `prototype/web`, preview server on port 5174: `pnpm build && pnpm preview`)

```
node scripts/harness/measure.mjs --site ref  --profile desk-1x --out <outside-repo> --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
node scripts/harness/measure.mjs --site ours --profile desk-1x --out <outside-repo> --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
node scripts/harness/measure.mjs --site ref  --profile touch   --out <outside-repo> --fresh true --suite touch,load
node scripts/harness/measure.mjs --site ours --profile touch   --out <outside-repo> --fresh true --suite touch,load
node scripts/harness/analyze.mjs --site ref  --profile desk-1x --out <outside-repo> --write qa/metrics --print false
node scripts/harness/analyze.mjs --site ours --profile desk-1x --out <outside-repo> --write qa/metrics --print false
node scripts/harness/compare.mjs --profile desk-1x
node scripts/qa/checks.mjs
node scripts/scorecard.mjs --phase "..."
```

Run the sites one after another, never in parallel: two browsers on one GPU disturb the timings.

## Rules

- The harness and the tolerances are not edited to make a failing row pass. Any change to a tolerance
  or a requirement is listed in the gate report for the owner.
- Timings are from one machine (Intel Iris Xe, 60 Hz) in headless Chrome on the real GPU. The sampler
  adds work to every frame, so its frame-time numbers are an upper bound.
- Feel can only be confirmed live by the owner; the numbers show where the behaviour differs.

## How to audit this work (owner override, section 0b)

Open a fresh chat in this folder and ask it to read only `qa/register.json`, this README and
MASTER_PROMPT section 4, then run the commands above from scratch with its own out folder, run
`node scripts/scorecard.mjs`, and compare its SCORECARD.md with the builder's. It should also try to
break things (weak GPU via CPU throttling, touch, reduced motion, Hindi) and list defects.
