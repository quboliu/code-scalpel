#!/usr/bin/env bash
# perf-stack.sh — 起停隔离 perf 栈（compose project cs-perf），照 scripts/test-stack.sh 范式。
#
# 隔离纪律（最硬）：独立 project + 端口偏移 + tmpfs + 无 container_name，绝不碰：
#   - 主栈（project deployments，server 8080 / prometheus 9090）
#   - CI test-stack（project cs-test-deps，server 18080）
# 用完 down-perf（down -v）焚毁，物理上不可能污染主栈数据卷。
#
# 用法：
#   docs/perf/suite/perf-stack.sh up-perf      # build + 起 7 容器，等 server healthy + minio live
#   docs/perf/suite/perf-stack.sh down-perf    # 焚毁栈与卷（down -v --remove-orphans）
#   docs/perf/suite/perf-stack.sh env-perf     # 打印 perf 栈连接环境变量（含 CS_PERF_STACK=1 护栏）
#   docs/perf/suite/perf-stack.sh ps           # docker compose ps
#   docs/perf/suite/perf-stack.sh targets      # 打印 perf-prometheus scrape target up 状态
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
PERF_FILE="$REPO_ROOT/deployments/docker-compose.perf.yml"
PROJECT="cs-perf"
COMPOSE=("$MONOREPO_ROOT/scripts/compose.sh" -f "$PERF_FILE" -p "$PROJECT")

# host 端口偏移（见 docker-compose.perf.yml）
PERF_SERVER_PORT=28080
PERF_WORKER_PORT=29091
PERF_MINIO_PORT=29000
PERF_PROM_PORT=29090

wait_minio() {
  echo "[perf-stack] waiting for minio health (:$PERF_MINIO_PORT)..." >&2
  for _ in $(seq 1 60); do
    if curl -fsS "http://localhost:$PERF_MINIO_PORT/minio/health/live" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "[perf-stack] ERROR: minio did not become healthy in time" >&2
  return 1
}

wait_server() {
  echo "[perf-stack] waiting for perf server (:$PERF_SERVER_PORT)..." >&2
  for _ in $(seq 1 90); do
    if curl -fsS "http://localhost:$PERF_SERVER_PORT/health" >/dev/null 2>&1; then
      echo "[perf-stack] perf server healthy & seeded @ :$PERF_SERVER_PORT" >&2
      return 0
    fi
    sleep 2
  done
  echo "[perf-stack] ERROR: perf server did not become healthy in time" >&2
  "${COMPOSE[@]}" ps >&2 || true
  return 1
}

cmd_up() {
  # 默认 --build 确保测当前代码；--wait 等 healthcheck（server 在 bootstrap seed 完成后才过）。
  # worker 无容器内 healthcheck（distroless），靠 prometheus target / 宿主 poll 验证。
  # PERF_BUILD=0 时复用已存在的 code-scalpel-server:latest / code-scalpel-worker:latest
  # （供 CI 预构建镜像后直接起栈，或本机镜像已是当前代码时省去重建）。
  local build_flag="--build"
  [[ "${PERF_BUILD:-1}" == "0" ]] && build_flag=""
  "${COMPOSE[@]}" up -d $build_flag --wait --wait-timeout 600
  wait_minio
  wait_server
  echo "[perf-stack] cs-perf stack ready." >&2
}

cmd_down() {
  "${COMPOSE[@]}" down -v --remove-orphans
}

cmd_env() {
  cat <<EOF
export CS_PERF_STACK=1
export PERF_API_URL=http://localhost:$PERF_SERVER_PORT
export PERF_API_BASE=http://localhost:$PERF_SERVER_PORT/api/v1
export PERF_PROM_URL=http://localhost:$PERF_PROM_PORT
export PERF_MINIO_ENDPOINT=http://localhost:$PERF_MINIO_PORT
export PERF_WORKER_METRICS=http://localhost:$PERF_WORKER_PORT/metrics
export PERF_DB_PORT=25432
export PERF_NEO4J_PORT=27687
export PERF_REDIS_PORT=26379
EOF
}

cmd_ps() {
  "${COMPOSE[@]}" ps
}

cmd_targets() {
  # 打印 perf-prometheus 各 scrape target 的 up 状态（health=up/down）。
  curl -fsS "http://localhost:$PERF_PROM_PORT/api/v1/targets" \
    | jq -r '.data.activeTargets[] | "\(.labels.job)\t\(.scrapeUrl)\t\(.health)"'
}

case "${1:-}" in
  up-perf|up)     cmd_up ;;
  down-perf|down) cmd_down ;;
  env-perf|env)   cmd_env ;;
  ps)             cmd_ps ;;
  targets)        cmd_targets ;;
  *)
    echo "usage: $0 {up-perf|down-perf|env-perf|ps|targets}" >&2
    exit 2
    ;;
esac
