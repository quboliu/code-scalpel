#!/usr/bin/env bash
# collect-metrics.sh — 从 perf-prometheus 拉 5 个关键指标的时间序列 + 一次 docker stats 快照 → metrics.json。
#
# 5 个关键指标（全名已对 pkg/metrics/metrics.go 核实，namespace=codescalpel）：
#   - codescalpel_worker_job_queue_depth            (gauge,  label language)   队列深度
#   - codescalpel_worker_pool_busy                  (gauge,  label language)   忙碌 worker 数
#   - codescalpel_graph_write_wait_duration_seconds (histo)  → p95            图写槽等待
#   - codescalpel_graph_write_slots_held            (gauge)                   持有写槽数
#   - codescalpel_storage_s3_operation_duration_seconds (histo) → p95         S3 操作延迟
#
# 连通性 fail-closed：若 perf-prometheus 不可达或 /api/v1/query 不返回 success → exit 1（不写假绿）。
#
# 用法：
#   docs/perf/suite/collect-metrics.sh --start <unix> --end <unix> [--step 15] [--out FILE] [--prom URL]
#   不传 --start/--end 时默认拉最近 10 分钟（便于 slice-4 连通性自检）。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
COMPOSE_WRAPPER="$MONOREPO_ROOT/scripts/compose.sh"
PROM_URL="${PERF_PROM_URL:-http://localhost:29090}"
STEP=15
OUT="$REPO_ROOT/docs/perf/reports/.work/metrics.json"
END=""; START=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --start) START="$2"; shift 2;;
    --end)   END="$2"; shift 2;;
    --step)  STEP="$2"; shift 2;;
    --out)   OUT="$2"; shift 2;;
    --prom)  PROM_URL="$2"; shift 2;;
    -h|--help) grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0;;
    *) echo "[collect-metrics] unknown arg: $1" >&2; exit 2;;
  esac
done

command -v jq >/dev/null || { echo "[collect-metrics] missing jq" >&2; exit 1; }
END="${END:-$(date +%s)}"
START="${START:-$((END - 600))}"
mkdir -p "$(dirname "$OUT")"

# ---------- 连通性 fail-closed ----------
UP_JSON="$(curl -fsS "$PROM_URL/api/v1/query" --data-urlencode 'query=up' 2>/dev/null || true)"
if [[ -z "$UP_JSON" ]] || [[ "$(echo "$UP_JSON" | jq -r '.status' 2>/dev/null)" != "success" ]]; then
  echo "[collect-metrics] FATAL: perf-prometheus unreachable at $PROM_URL (fail-closed, no fake-green)" >&2
  exit 1
fi
UP_TARGETS="$(echo "$UP_JSON" | jq -c '[.data.result[] | {job: .metric.job, instance: .metric.instance, up: (.value[1]|tonumber)}]')"
echo "[collect-metrics] prometheus reachable; up targets: $(echo "$UP_TARGETS" | jq 'length')" >&2

# ---------- 单指标 range 查询 → JSON 片段 ----------
range_query() {
  local promql="$1"
  local json
  json="$(curl -fsS "$PROM_URL/api/v1/query_range" \
    --data-urlencode "query=$promql" \
    --data-urlencode "start=$START" \
    --data-urlencode "end=$END" \
    --data-urlencode "step=$STEP" 2>/dev/null || echo '{}')"
  # 返回 {query, status, series:[{labels, values:[[ts,val],...]}], samples_n}
  echo "$json" | jq -c --arg q "$promql" '{
    query: $q,
    status: (.status // "error"),
    series: ((.data.result // []) | map({labels: .metric, values: .values})),
    samples_n: ((.data.result // []) | map(.values | length) | add // 0)
  }'
}

P95_WAIT='histogram_quantile(0.95, sum(rate(codescalpel_graph_write_wait_duration_seconds_bucket[1m])) by (le))'
P95_S3='histogram_quantile(0.95, sum(rate(codescalpel_storage_s3_operation_duration_seconds_bucket[1m])) by (le))'

M_QUEUE="$(range_query 'codescalpel_worker_job_queue_depth')"
M_BUSY="$(range_query 'codescalpel_worker_pool_busy')"
M_WAIT_P95="$(range_query "$P95_WAIT")"
M_SLOTS="$(range_query 'codescalpel_graph_write_slots_held')"
M_S3_P95="$(range_query "$P95_S3")"

# ---------- docker stats 快照（无 node_exporter 时的主机/容器资源采样）----------
STATS_JSON="$(docker stats --no-stream --format '{{json .}}' \
  $("$COMPOSE_WRAPPER" -f "$REPO_ROOT/deployments/docker-compose.perf.yml" -p cs-perf ps -q 2>/dev/null) 2>/dev/null \
  | jq -sc 'map({name: .Name, cpu_pct: .CPUPerc, mem: .MemUsage, mem_pct: .MemPerc})' 2>/dev/null)"
[[ -z "$STATS_JSON" || "$STATS_JSON" == "null" ]] && STATS_JSON="[]"

# ---------- 组装 metrics.json ----------
jq -n \
  --arg prom "$PROM_URL" \
  --argjson start "$START" --argjson end "$END" --argjson step "$STEP" \
  --argjson up_targets "$UP_TARGETS" \
  --argjson queue "$M_QUEUE" \
  --argjson busy "$M_BUSY" \
  --argjson wait_p95 "$M_WAIT_P95" \
  --argjson slots "$M_SLOTS" \
  --argjson s3_p95 "$M_S3_P95" \
  --argjson docker_stats "$STATS_JSON" \
  '{
    prom_url: $prom,
    window: { start: $start, end: $end, step: $step },
    connectivity: { up_targets: $up_targets },
    metrics: {
      worker_job_queue_depth: $queue,
      worker_pool_busy: $busy,
      graph_write_wait_p95_seconds: $wait_p95,
      graph_write_slots_held: $slots,
      storage_s3_operation_p95_seconds: $s3_p95
    },
    docker_stats_snapshot: $docker_stats
  }' > "$OUT"

echo "[collect-metrics] wrote $OUT" >&2
