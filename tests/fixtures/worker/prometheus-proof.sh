#!/usr/bin/env bash
# P5-07: prove the AL-05 DLQ alert rule fires, with a real Prometheus 3.16.0 scrape of the
# worker's /metrics endpoint and one real poison job retried to the DLQ.
#
# Run:  bash tests/fixtures/worker/prometheus-proof.sh
set -u

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
PROM_HOME="${PROM_HOME:-C:/Users/sagar/ih-tools/prometheus/prometheus-3.16.0.windows-amd64}"
PROM_BIN="${PROM_BIN:-$PROM_HOME/prometheus.exe}"
PROMTOOL_BIN="${PROMTOOL_BIN:-$PROM_HOME/promtool.exe}"
EVIDENCE="${EVIDENCE_DIR:-C:/Users/sagar/Downloads/ih-worktrees/p5-07-evidence}"
RUN="p507-prom-$(date +%s)"
PREFIX="$RUN"
MPORT=19466
PPORT=19490
OUT="$EVIDENCE/$RUN"
mkdir -p "$OUT"

cd "$ROOT" || exit 2

echo "== promtool check rules =="
"$PROMTOOL_BIN" check rules infra/observability/prometheus/rules/worker.rules.yml || exit 3

DATABASE_URL="${DATABASE_URL:-postgresql://app_dev@127.0.0.1:5432/ih_p507}" \
VALKEY_URL="${VALKEY_URL:-redis://localhost:6379}" \
WORKER_PREFIX="$PREFIX" \
WORKER_METRICS_PORT="$MPORT" \
FIXTURE_MODE=poison \
FIXTURE_RUN="$RUN" \
node tests/fixtures/worker/fixture-worker-main.ts > "$OUT/worker.log" 2>&1 &
WPID=$!

ready=0
for _ in $(seq 1 600); do
  if curl -sf "http://127.0.0.1:${MPORT}/healthz" > /dev/null; then ready=1; break; fi
  sleep 0.1
done
if [ "$ready" -ne 1 ]; then
  echo "worker did not become ready"; cat "$OUT/worker.log"; kill "$WPID" 2>/dev/null; exit 4
fi
echo "worker ready on 127.0.0.1:$MPORT (pid $WPID)"

"$PROM_BIN" \
  --config.file=infra/observability/prometheus/prometheus.local.yml \
  --storage.tsdb.path="$OUT/prom-data" \
  --web.listen-address="127.0.0.1:$PPORT" \
  --log.level=warn > "$OUT/prometheus.log" 2>&1 &
PROM_PID=$!

pready=0
for _ in $(seq 1 300); do
  if curl -sf "http://127.0.0.1:${PPORT}/-/ready" > /dev/null; then pready=1; break; fi
  sleep 0.1
done
if [ "$pready" -ne 1 ]; then
  echo "prometheus did not become ready"; cat "$OUT/prometheus.log"; kill "$WPID" "$PROM_PID" 2>/dev/null; exit 5
fi
echo "prometheus ready on 127.0.0.1:$PPORT"

WORKER_PREFIX="$PREFIX" \
VALKEY_URL="${VALKEY_URL:-redis://localhost:6379}" \
POISON_JOB_ID="$RUN-poison" \
node tests/fixtures/worker/enqueue-poison.ts

firing=0
for _ in $(seq 1 900); do
  ALERTS=$(curl -sf "http://127.0.0.1:${PPORT}/api/v1/alerts" || true)
  if printf '%s' "$ALERTS" | grep -q 'WorkerDlqMoneyQueue' && printf '%s' "$ALERTS" | grep -q '"state":"firing"'; then
    firing=1
    break
  fi
  sleep 0.1
done

echo
echo "== rule definition =="
cat infra/observability/prometheus/rules/worker.rules.yml
echo
echo "== prometheus /api/v1/alerts =="
curl -s "http://127.0.0.1:${PPORT}/api/v1/alerts"
echo
echo "== worker /metrics (DLQ lines for payouts) =="
curl -s "http://127.0.0.1:${MPORT}/metrics" | grep -E '^worker_dlq_(depth\{queue="payouts"\}|messages_total\{.*worker_job="payouts.verify".*)' || true
echo
echo "== worker /metrics (jobs) =="
curl -s "http://127.0.0.1:${MPORT}/metrics" | grep '^worker_jobs' || true
echo
echo "== dlq record (from the worker log) =="
grep 'job.dead_lettered' "$OUT/worker.log" | tail -1 || true

kill "$WPID" "$PROM_PID" 2>/dev/null
wait "$WPID" 2>/dev/null
wait "$PROM_PID" 2>/dev/null

if [ "$firing" -ne 1 ]; then
  echo "ALERT DID NOT FIRE"; exit 6
fi
echo
echo "RESULT: AL-05 (WorkerDlqMoneyQueue) fired on queue=payouts; evidence in $OUT"
