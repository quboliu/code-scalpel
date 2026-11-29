#!/usr/bin/env bash
# 一次性集成测试栈的起停脚本（隔离，绝不碰主栈）。
#
# 两种模式：
#   - 数据依赖栈（4 服务：PG/Neo4j/Redis/MinIO）——给只需依赖的集成测试（canary/migration/graphtest）。
#   - 全栈（数据依赖 + server + worker）——给需要 API 的 e2e（asset_auth/api_test）。
#
# 用法：
#   scripts/test-stack.sh up         # 起数据依赖栈，等就绪
#   scripts/test-stack.sh up-full    # 起全栈（含 server/worker，--build），等 server healthy（已 seed）
#   scripts/test-stack.sh down       # 焚毁栈与卷（down -v，含 server/worker）
#   scripts/test-stack.sh env        # 打印数据连接环境变量（含 CS_TEST_STACK=1）
#   scripts/test-stack.sh env-full   # 同 env，额外 TEST_API_BASE 指向隔离 server(18080)
#
# 典型全栈 e2e 流程：
#   scripts/test-stack.sh up-full
#   eval "$(scripts/test-stack.sh env-full)"
#   go test -tags=integration ./tests/integration/...
#   scripts/test-stack.sh down
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
COMPOSE_WRAPPER="$MONOREPO_ROOT/scripts/compose.sh"
DEPS_FILE="$REPO_ROOT/deployments/docker-compose.test-deps.yml"
STACK_FILE="$REPO_ROOT/deployments/docker-compose.test-stack.yml"
PROJECT="cs-test-deps"
COMPOSE_DEPS=("$COMPOSE_WRAPPER" -f "$DEPS_FILE" -p "$PROJECT")
COMPOSE_FULL=("$COMPOSE_WRAPPER" -f "$DEPS_FILE" -f "$STACK_FILE" -p "$PROJECT")

wait_minio() {
  echo "waiting for minio health..." >&2
  for _ in $(seq 1 60); do
    if curl -fsS "http://localhost:19000/minio/health/live" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "ERROR: minio did not become healthy in time" >&2
  return 1
}

cmd_up() {
  "${COMPOSE_DEPS[@]}" up -d --wait --wait-timeout 180
  wait_minio
  echo "test-deps stack ready." >&2
}

cmd_up_full() {
  # --build 确保测当前代码；--wait 等所有 healthcheck（server 的 healthcheck 在 bootstrap seed 完成后才过）。
  "${COMPOSE_FULL[@]}" up -d --build --wait --wait-timeout 360
  wait_minio
  echo "waiting for isolated server (18080)..." >&2
  for _ in $(seq 1 60); do
    if curl -fsS "http://localhost:18080/health" >/dev/null 2>&1; then
      echo "full test stack ready (server seeded @ 18080)." >&2
      return 0
    fi
    sleep 2
  done
  echo "ERROR: isolated server did not become healthy in time" >&2
  "${COMPOSE_FULL[@]}" ps >&2 || true
  return 1
}

cmd_down() {
  # 用全栈文件 down，确保 server/worker 也被清掉（数据依赖栈是其子集）。
  "${COMPOSE_FULL[@]}" down -v --remove-orphans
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

cmd_env_full() {
  cmd_env
  echo "export TEST_INTEGRATION=1"
  echo "export TEST_API_BASE=http://localhost:18080/api/v1"
}

case "${1:-}" in
  up)       cmd_up ;;
  up-full)  cmd_up_full ;;
  down)     cmd_down ;;
  env)      cmd_env ;;
  env-full) cmd_env_full ;;
  *)
    echo "usage: $0 {up|up-full|down|env|env-full}" >&2
    exit 2
    ;;
esac
