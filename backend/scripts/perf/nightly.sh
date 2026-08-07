#!/usr/bin/env bash
#
# scripts/perf/nightly.sh - v1.1 W7 nightly perf baseline 一键跑
#
# 用法（推荐用 cron 起或 systemd timer）:
#   bash scripts/perf/nightly.sh                # 跑全套 (worker + neo4j + k6)
#   bash scripts/perf/nightly.sh worker         # 仅 worker
#   bash scripts/perf/nightly.sh neo4j          # 仅 neo4j
#   bash scripts/perf/nightly.sh k6             # 仅 k6
#   bash scripts/perf/nightly.sh agent-ab       # agent A/B (gin)
#
# 前置：docker-compose stack 已起 (codescalpel-server + neo4j + postgres healthy)
# 输出：runs/nightly-{date}-*.json + 入 benchmark_runs 表
#
# 设计参考：
# - docs/engineering/perf/0002-api-loadtest.md §6 baseline 流程
# - docs/archive/snapshots-2026h1/v1.1-sprint-backlog.md §5.1 W7 nightly CI 接入（已归档）

set -euo pipefail

DATE="${DATE:-$(date +%Y-%m-%d)}"
RUNS_DIR="${RUNS_DIR:-runs}"
GIT_SHA="$(git rev-parse --short HEAD)"
GIN_PROJECT_ID="${GIN_PROJECT_ID:-d90cc154-53cc-4693-809b-94d201f26af0}"
WORKER_BENCH_FIXTURE="${WORKER_BENCH_FIXTURE:-}"
NEO4J_PASSWORD="${NEO4J_PASSWORD:-Admin123456!}"
API_BASE="${API_BASE:-http://localhost:8080}"
LOGIN_EMAIL="${LOGIN_EMAIL:-admin@codescalpel.local}"
LOGIN_PASSWORD="${LOGIN_PASSWORD:-Admin123456!}"

mkdir -p "$RUNS_DIR"

TARGET="${1:-all}"

# -- 工具：预检 binary 是否就绪 --
ensure_bench() {
  local name="$1"
  local src="cmd/$name"
  local bin="/tmp/$name"
  if [[ ! -x "$bin" ]] || [[ "$src/main.go" -nt "$bin" ]]; then
    echo "  building $name..."
    GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build -o "$bin" "./$src"
  fi
}

run_bench_worker() {
  if [[ -z "$WORKER_BENCH_FIXTURE" ]]; then
    echo "WORKER_BENCH_FIXTURE must point to a repository-external source ZIP" >&2
    return 1
  fi
  echo "[nightly] bench-worker (gin, 3 runs)..."
  ensure_bench bench-worker
  /tmp/bench-worker --fixture="$WORKER_BENCH_FIXTURE" --runs=3 \
    --output="$RUNS_DIR/nightly-$DATE-worker.json"
}

run_bench_neo4j() {
  echo "[nightly] bench-neo4j (gin, 20 runs/query)..."
  ensure_bench bench-neo4j
  /tmp/bench-neo4j --uri=bolt://localhost:7687 --password="$NEO4J_PASSWORD" \
    --project-id="$GIN_PROJECT_ID" --database=neo4j --runs=20 \
    --output="$RUNS_DIR/nightly-$DATE-neo4j.json"
}

run_k6() {
  echo "[nightly] k6 project-crud (smoke profile)..."
  k6 run --no-thresholds --quiet \
    -e BASE_URL="$API_BASE" -e EMAIL="$LOGIN_EMAIL" -e PASSWORD="$LOGIN_PASSWORD" \
    -e PROFILE=smoke \
    --out json="$RUNS_DIR/nightly-$DATE-api.json" \
    scripts/perf/api/project-crud.k6.js >/dev/null
}

run_agent_ab() {
  echo "[nightly] agent A/B (gin, 1 fixture × 1 question × 2 arm × 2 runs)..."
  # 用 per-request graph_first toggle (W7 commit 71c9608) 切 baseline / feature
  # 注意：fixtures.yaml 当前是给 run.sh 用，本节直接发 API 更直接

  TOKEN=$(curl -sf -X POST "$API_BASE/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$LOGIN_EMAIL\",\"password\":\"$LOGIN_PASSWORD\"}" \
    | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

  for arm in baseline feature; do
    opts='""'
    if [[ "$arm" == "baseline" ]]; then
      opts='"options": {"graph_first_disabled":"true"}'
    else
      opts='"options": {}'
    fi
    payload=$(printf '{"query":"%s",%s}' \
      "请说明这个项目的路由入口主链路。" "$opts")
    for i in 1 2; do
      echo "    arm=$arm run=$i ..."
      curl -sf -X POST "$API_BASE/api/v1/projects/$GIN_PROJECT_ID/agent/ask" \
        -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
        -d "$payload" \
        > "$RUNS_DIR/nightly-$DATE-agent-$arm-$i.json" 2>&1 || true
    done
  done
}

case "$TARGET" in
  worker)   run_bench_worker ;;
  neo4j)    run_bench_neo4j ;;
  k6)       run_k6 ;;
  agent-ab) run_agent_ab ;;
  all)
    run_bench_worker
    run_bench_neo4j
    run_k6
    ;;
  *)
    echo "Unknown target: $TARGET (use worker / neo4j / k6 / agent-ab / all)"
    exit 1
    ;;
esac

# 入 benchmark_runs 表
if [[ "$TARGET" == "all" ]] || [[ "$TARGET" == "worker" ]] || [[ "$TARGET" == "neo4j" ]] || [[ "$TARGET" == "k6" ]]; then
  echo "[nightly] ingest benchmark_runs..."
  RUN_FILES=("$RUNS_DIR/nightly-$DATE-worker.json" "$RUNS_DIR/nightly-$DATE-neo4j.json" "$RUNS_DIR/nightly-$DATE-api.json")
  EXISTING=()
  for f in "${RUN_FILES[@]}"; do
    [[ -f "$f" ]] && EXISTING+=("$f")
  done
  if (( ${#EXISTING[@]} > 0 )); then
    python3 scripts/perf/ingest_baseline.py --runs "${EXISTING[@]}" --git-sha "$GIT_SHA"
  fi
fi

echo "[nightly] done. runs in $RUNS_DIR/, git_sha=$GIT_SHA"
