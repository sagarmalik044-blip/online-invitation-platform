#!/usr/bin/env bash
# SPIKE ONLY. Runs the three proofs against the cluster named by SPIKE_HOST/SPIKE_PORT
# and writes one evidence file per proof. Exit code is non-zero if any assertion failed.
#   usage: ./run-all.sh pg18        (SPIKE_PORT=5433, WSL2 PostgreSQL 18.4)
#          SPIKE_PORT=5432 ./run-all.sh pg17   (Windows PostgreSQL 17.12)
set -u
label="${1:?usage: ./run-all.sh <label>}"
cd "$(dirname "$0")" || exit 2
fail=0
for f in 1-set-local 2-scoping 3-pool; do
  echo "===== $label prove-$f (SPIKE_PORT=${SPIKE_PORT:-5433}) ====="
  node "src/prove-$f.mjs" 2>&1 | tee "evidence/$label-prove-$f.txt"
  rc=${PIPESTATUS[0]}
  if [ "$rc" -ne 0 ]; then fail=1; fi
  echo "----- exit=$rc -----"
done
exit "$fail"
