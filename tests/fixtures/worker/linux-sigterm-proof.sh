#!/usr/bin/env bash
# P5-07: real Linux SIGTERM proof under WSL.
#
# Windows cannot deliver a catchable SIGTERM (libuv terminates the child), so the Windows
# integration test triggers the same shutdown entry point over stdin. This script measures
# the real thing: a Linux Node 24.13.1 worker process receives `kill -TERM` in the middle of
# a 30 s burst, drains its in-flight jobs and exits; the queue is then counted from outside.
#
# Run:  wsl -e bash "/mnt/c/Users/sagar/Downloads/New folder/tests/fixtures/worker/linux-sigterm-proof.sh"
#
# No database is touched: the Windows PostgreSQL firewall blocks WSL (verified), so the
# handler's side effect is a line in a file and the queue state is the no-loss evidence.
set -u

NODE_BIN="${NODE_BIN:-$HOME/node24-v24.13.1/bin/node}"
REPO_DIR="${REPO_DIR:-/mnt/c/Users/sagar/Downloads/New folder}"
VALKEY="${VALKEY_URL:-redis://127.0.0.1:6379}"
RUN_ID="${RUN_ID:-p507w-linux-$(date +%s)}"
PREFIX="${RUN_ID}-shutdown"
PORT="${WORKER_METRICS_PORT:-19470}"
DONE_FILE="/tmp/${RUN_ID}-done.log"
LOG="/tmp/${RUN_ID}-worker.log"

cd "$REPO_DIR" || exit 2
: > "$DONE_FILE"

DATABASE_URL="${DATABASE_URL:-postgresql://nobody@127.0.0.1:1/unused}" \
VALKEY_URL="$VALKEY" \
WORKER_PREFIX="$PREFIX" \
WORKER_METRICS_PORT="$PORT" \
FIXTURE_MODE=sigterm-linux \
FIXTURE_RUN="$RUN_ID" \
FIXTURE_DONE_FILE="$DONE_FILE" \
"$NODE_BIN" tests/fixtures/worker/fixture-worker-main.ts > "$LOG" 2>&1 &
WPID=$!

ready=0
for _ in $(seq 1 600); do
  if curl -sf "http://127.0.0.1:${PORT}/healthz" > /dev/null; then ready=1; break; fi
  sleep 0.1
done
if [ "$ready" -ne 1 ]; then
  echo "worker did not become ready; log:"
  cat "$LOG"
  exit 3
fi

QUEUE_MODE=produce WORKER_PREFIX="$PREFIX" VALKEY_URL="$VALKEY" BURST_TOTAL=200 BURST_INTERVAL_MS=150 \
  "$NODE_BIN" tests/fixtures/worker/queue-tool.ts > "/tmp/${RUN_ID}-producer.log" 2>&1 &
PRODUCER_PID=$!

# Module loading from /mnt/c is slow under 9p; wait for the producer to actually start.
producing=0
for _ in $(seq 1 600); do
  if grep -q 'producer: start' "/tmp/${RUN_ID}-producer.log" 2>/dev/null; then producing=1; break; fi
  sleep 0.1
done
if [ "$producing" -ne 1 ]; then
  echo "producer did not start; log:"
  cat "/tmp/${RUN_ID}-producer.log"
  exit 4
fi

sleep 5
T0=$(date +%s%N)
kill -TERM "$WPID"
wait "$WPID"
CODE=$?
T1=$(date +%s%N)
wait "$PRODUCER_PID"
EXIT_MS=$(( (T1 - T0) / 1000000 ))

echo "linux SIGTERM proof: run=${RUN_ID} pid=${WPID} exit_code=${CODE} exit_ms=${EXIT_MS}"
QUEUE_MODE=count WORKER_PREFIX="$PREFIX" VALKEY_URL="$VALKEY" "$NODE_BIN" tests/fixtures/worker/queue-tool.ts
echo "handler completions (done-file lines): $(wc -l < "$DONE_FILE")"
echo "worker shutdown log:"
grep -E 'worker.shutdown|worker.exit|outbox|SIGTERM' "$LOG" | tail -5
