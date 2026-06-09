#!/usr/bin/env bash
# 一次性集成测试依赖栈的起停脚本（隔离，绝不碰主栈）。
#
# 用法：
#   scripts/test-stack.sh up      # 起隔离依赖栈（PG/Neo4j/Redis/MinIO），等就绪
#   scripts/test-stack.sh down    # 焚毁栈与卷（down -v）
#   scripts/test-stack.sh env     # 打印可 eval 的连接环境变量（含 CS_TEST_STACK=1）
#
# 典型本地流程：
#   scripts/test-stack.sh up
#   eval "$(scripts/test-stack.sh env)"
#   go test -tags=integration -run Canary ./tests/integration/...
#   scripts/test-stack.sh down
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$REPO_ROOT/deployments/docker-compose.test-deps.yml"
PROJECT="cs-test-deps"
COMPOSE=(docker compose -f "$COMPOSE_FILE" -p "$PROJECT")

cmd_up() {
  "${COMPOSE[@]}" up -d --wait --wait-timeout 180
  # MinIO 无容器内 healthcheck，宿主侧轮询其健康端点。
  echo "waiting for minio health..." >&2
  for _ in $(seq 1 60); do
    if curl -fsS "http://localhost:19000/minio/health/live" >/dev/null 2>&1; then
      echo "test-deps stack ready." >&2
      return 0
    fi
    sleep 2
  done
  echo "ERROR: minio did not become healthy in time" >&2
  "${COMPOSE[@]}" ps >&2 || true
  return 1
}

cmd_down() {
  "${COMPOSE[@]}" down -v --remove-orphans
}

cmd_env() {
  cat <<'EOF'
export CS_TEST_STACK=1
export TEST_DB_HOST=localhost
export TEST_DB_PORT=15432
export TEST_DB_USER=postgres
export TEST_DB_PASSWORD=postgres
export TEST_DB_NAME=codescalpel
export TEST_DB_SSLMODE=disable
export TEST_NEO4J_URI=bolt://localhost:17687
export TEST_NEO4J_USERNAME=neo4j
export TEST_NEO4J_PASSWORD=Admin123456!
export TEST_NEO4J_DATABASE=neo4j
export TEST_REDIS_ADDR=localhost:16379
export TEST_MINIO_ENDPOINT=http://localhost:19000
EOF
}

case "${1:-}" in
  up)   cmd_up ;;
  down) cmd_down ;;
  env)  cmd_env ;;
  *)
    echo "usage: $0 {up|down|env}" >&2
    exit 2
    ;;
esac
