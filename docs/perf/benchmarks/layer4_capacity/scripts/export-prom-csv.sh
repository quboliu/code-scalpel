#!/usr/bin/env bash
# export-prom-csv.sh — Export a Prometheus range query to CSV (timestamp_s, value).
#
# Usage:
#   bash export-prom-csv.sh 'PROMQL' START_TS END_TS STEP_SEC OUT_CSV [COL_NAME]
#
# Example (export Go pending_jobs for the last 30 minutes):
#   END=$(date +%s); START=$((END - 1800))
#   bash export-prom-csv.sh \
#     'codescalpel_worker_job_queue_depth{language="go"}' \
#     "$START" "$END" 15 runs/b-go-pending.csv pending_jobs
#
# Output CSV columns: timestamp_s,<col_name>
# Default COL_NAME: value

set -euo pipefail

QUERY="${1:?usage: bash export-prom-csv.sh QUERY START END STEP OUT [COL_NAME]}"
START="${2:?START unix ts required}"
END="${3:?END unix ts required}"
STEP="${4:?STEP seconds required}"
OUT="${5:?OUT csv path required}"
COL="${6:-value}"

PROM="${PROM_URL:-http://localhost:9090}"

mkdir -p "$(dirname "$OUT")"

JSON=$(curl -fsS "$PROM/api/v1/query_range" \
  --data-urlencode "query=$QUERY" \
  --data-urlencode "start=$START" \
  --data-urlencode "end=$END" \
  --data-urlencode "step=$STEP")

# Defensive: empty result → write header-only CSV and exit 0 (with note on stderr)
if [[ "$(echo "$JSON" | jq -r '.data.result | length')" == "0" ]]; then
  echo "[warn] no data for query: $QUERY" >&2
  echo "timestamp_s,$COL" > "$OUT"
  exit 0
fi

# If multiple series, sum them; for single-series queries this is a no-op.
echo "timestamp_s,$COL" > "$OUT"
echo "$JSON" | jq -r '
  if (.data.result | length) == 1 then
    .data.result[0].values[]
  else
    [.data.result[].values[]] | group_by(.[0])[] | [.[0][0], ([.[].[]| tonumber] | add)]
  end
  | "\(.[0]),\(.[1])"
' >> "$OUT"

echo "[ok] wrote $(wc -l <"$OUT") lines to $OUT" >&2
