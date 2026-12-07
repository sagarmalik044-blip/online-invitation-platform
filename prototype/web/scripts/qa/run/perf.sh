#!/usr/bin/env bash
# The timing-sensitive runs, one after another with nothing else running (no other browser, no build): register c05
# (throttled CPU), the harness for our site on desk-1x and touch, analysis, the comparison with the reference, then
# sharpness (A05, A06). About 15 min. Used for the final measurements of 2026-12-07.
# The reference's recordings (raw-ref-desk-1x.json, raw-ref-touch.json) are kept outside the repository by design;
# <ref dir> is a folder holding them (NEXT_SESSION.md §3 names where they are; if they are lost, record them again
# with `--site ref`, scripts/harness/README.md).
#   bash scripts/qa/run/perf.sh <prototype/web dir> <out dir outside the repository> <ref dir>
WEB="$1"; OUT="$2"; REF="$3"
if [ -z "$WEB" ] || [ -z "$OUT" ] || [ -z "$REF" ]; then echo "usage: bash perf.sh <prototype/web dir> <out dir> <ref dir>"; exit 2; fi
H="$OUT/harness-ours"
mkdir -p "$H" "$OUT/reg"
cp "$REF/raw-ref-desk-1x.json" "$REF/raw-ref-touch.json" "$H/" || { echo "reference recordings not found in $REF"; exit 1; }
LOG="$OUT/perf.log"
: > "$LOG"
cd "$WEB" || exit 1
step() {
  local name="$1"; shift
  local start=$(date +%s)
  "$@" > "$OUT/perf-$name.log" 2>&1
  echo "== $name (exit $?, $(( $(date +%s) - start ))s)" >> "$LOG"
  tail -n 4 "$OUT/perf-$name.log" | cut -c1-300 >> "$LOG"
}
step c05 node scripts/qa/register.mjs "$OUT/reg" c05
step measure-desk node scripts/harness/measure.mjs --site ours --profile desk-1x --out "$H" --fresh true --suite load,scroll,hero,pointer,menu,list,reveal,route,frames,end
step measure-touch node scripts/harness/measure.mjs --site ours --profile touch --out "$H" --fresh true --suite touch,load
step analyze-desk node scripts/harness/analyze.mjs --site ours --profile desk-1x --out "$H" --write qa/metrics --print false
step analyze-touch node scripts/harness/analyze.mjs --site ours --profile touch --out "$H" --write qa/metrics --print false
step compare-desk node scripts/harness/compare.mjs --profile desk-1x
step compare-touch node scripts/harness/compare.mjs --profile touch
step sharpness node scripts/qa/sharpness.mjs
echo DONE >> "$LOG"
