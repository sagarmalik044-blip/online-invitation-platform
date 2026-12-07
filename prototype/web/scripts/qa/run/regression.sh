#!/usr/bin/env bash
# The functional regression (C7), one script after another (never two browsers at once), with the production preview
# on port 5174 and nothing else running (no build during it: a build empties dist/ under the run). Each script's
# output goes to its own log; summary.txt keeps its exit code, time, the count of FAIL lines and its last lines.
# About 2 h on this machine (a11y-check alone about 40 min). Used for the final regression of 2026-12-07.
#   bash scripts/qa/run/regression.sh <prototype/web dir> <out dir outside the repository>
WEB="$1"; OUT="$2"
if [ -z "$WEB" ] || [ -z "$OUT" ]; then echo "usage: bash regression.sh <prototype/web dir> <out dir>"; exit 2; fi
mkdir -p "$OUT/logs"
SUM="$OUT/summary.txt"
: > "$SUM"
cd "$WEB" || exit 1
run() {
  local name="$1"; shift
  local start=$(date +%s)
  node "$@" > "$OUT/logs/$name.log" 2>&1
  local code=$?
  local secs=$(( $(date +%s) - start ))
  local fails=$(grep -c -E "^(FAIL|  FAIL)" "$OUT/logs/$name.log")
  echo "== $name (exit $code, ${secs}s, FAIL lines $fails)" >> "$SUM"
  tail -n 3 "$OUT/logs/$name.log" | cut -c1-300 >> "$SUM"
}
run b13 scripts/qa/b13.mjs
run e01 scripts/qa/e01.mjs
run keyboard scripts/qa/keyboard.mjs
run market scripts/qa/market.mjs "$OUT/market"
run market-layout scripts/qa/market-layout.mjs 5174 "$OUT/market-layout"
run market-keyboard scripts/qa/market-keyboard.mjs
run market-contrast scripts/qa/market-contrast.mjs
run site scripts/qa/site.mjs "$OUT/site"
run portal scripts/qa/portal-check.mjs "$OUT/portal"
run admin scripts/qa/admin-check.mjs "$OUT/admin"
run studio scripts/qa/studio-check.mjs "$OUT/studio"
run features scripts/qa/features-check.mjs
run invite scripts/qa/invite-check.mjs
run invite-contrast-en scripts/qa/invite-contrast.mjs "?g=k7x2qa"
run invite-contrast-hi scripts/qa/invite-contrast.mjs "?g=p3fd8w"
run photos scripts/qa/photos-check.mjs "$OUT/photos"
run qr scripts/qa/qr-check.mjs "$OUT/qr"
run xlsx scripts/qa/xlsx-check.mjs "$OUT/xlsx"
run buy scripts/qa/buy-check.mjs "$OUT/buy"
run data scripts/qa/data-check.mjs "$OUT/data"
run lang scripts/qa/lang-check.mjs "$OUT/lang"
run languages scripts/qa/languages-check.mjs
run formats scripts/qa/formats-check.mjs "$OUT/formats"
run music scripts/qa/music-check.mjs "$OUT/music"
run inapp scripts/qa/inapp-check.mjs "$OUT/inapp"
run scene scripts/qa/scene-check.mjs "$OUT/scene"
run a11y scripts/qa/a11y-check.mjs "$OUT/a11y"
run hero-titles scripts/qa/hero-titles.mjs "$OUT/hero-titles"
run header-wipe scripts/qa/header-wipe.mjs "$OUT/header-wipe"
run looks scripts/qa/looks.mjs
run touch-targets scripts/qa/touch-targets.mjs
run sweep-desk-en scripts/qa/home-sweep.mjs desk-1x en "" "$OUT/sweep-desk-en"
run sweep-desk-hi scripts/qa/home-sweep.mjs desk-1x hi "" "$OUT/sweep-desk-hi"
run sweep-desk-3dlow scripts/qa/home-sweep.mjs desk-1x en "?tier=3d-low" "$OUT/sweep-3dlow"
run sweep-desk-2d scripts/qa/home-sweep.mjs desk-1x en "?tier=2d" "$OUT/sweep-2d"
run sweep-desk-static scripts/qa/home-sweep.mjs desk-1x en "?tier=static" "$OUT/sweep-static"
run sweep-touch-en scripts/qa/home-sweep.mjs touch en "" "$OUT/sweep-touch-en"
run sweep-touch-hi scripts/qa/home-sweep.mjs touch hi "" "$OUT/sweep-touch-hi"
run frames-desk scripts/qa/home-frames.mjs desk-1x
run frames-touch scripts/qa/home-frames.mjs touch
run frames-3dlow scripts/qa/home-frames.mjs desk-1x "?tier=3d-low"
run frames-2d scripts/qa/home-frames.mjs desk-1x "?tier=2d"
echo "DONE" >> "$SUM"
