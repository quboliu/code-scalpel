#!/usr/bin/env bash
#
# common.sh —— Code Scalpel 运维脚本共享配置与工具函数
# =============================================================================
# 被 ops/ 下其它脚本 `source` 引用，集中管理：仓库路径、容器名、DB 凭证、API 地址，
# 以及 pg() / cypher() / api_token() 等高频封装。改一处全局生效。
# 后续做成专门 CLI 工具时，这里就是 CLI 的「配置 + 底层 client」层。
# =============================================================================

# 严格模式由各调用脚本自行设置（set -euo pipefail）；此文件只定义变量与函数。

# ---- 路径 --------------------------------------------------------------------
# 保留历史变量 REPO_ROOT=后端根；MONOREPO_ROOT 是合并后的仓库根。
OPS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$OPS_DIR/.." && pwd)"
MONOREPO_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
# shellcheck source=../../scripts/deployment-paths.sh
source "$MONOREPO_ROOT/scripts/deployment-paths.sh"
COMPOSE_DIR="$REPO_ROOT/deployments"
WORKSPACE_ROOT="$CS_WORKSPACE_ROOT"
BUILD_ROOT="$CS_BUILD_ROOT"
PROJECT_BUILD_ROOT="$CS_PROJECT_BUILD_ROOT"
DATA_DIR="$(cs_require_build_path CS_DATA_DIR "${CS_DATA_DIR:-$PROJECT_BUILD_ROOT/runtime/main}")"
SEED_ASSETS_ROOT="$(cs_require_build_path CS_SEED_ASSETS_HOST_DIR "${CS_SEED_ASSETS_HOST_DIR:-$PROJECT_BUILD_ROOT/fixtures/seed-assets}")"
BACKUP_DIR="$(cs_require_build_path CS_BACKUP_DIR "${CS_BACKUP_DIR:-$PROJECT_BUILD_ROOT/backups}")"
COMPOSE_WRAPPER="$MONOREPO_ROOT/scripts/compose.sh"

compose() {
  "$COMPOSE_WRAPPER" -f "$COMPOSE_DIR/docker-compose.yml" "$@"
}

# ---- 容器名（docker-compose 里写死的 container_name）-------------------------
PG_CONTAINER="codescalpel-postgres"
NEO4J_CONTAINER="codescalpel-neo4j"
MINIO_CONTAINER="codescalpel-minio"
SERVER_CONTAINER="codescalpel-server"

# ---- DB 凭证（与 docker-compose.yml 一致）------------------------------------
PG_USER="postgres"
PG_PASSWORD="postgres"
PG_DB="codescalpel"
NEO4J_USER="neo4j"
NEO4J_PASSWORD="Admin123456!"

# ---- MinIO（与 docker-compose.yml / 应用默认配置一致）------------------------
# 这些变量供备份/恢复脚本统一引用；脚本不得重复硬编码凭证或输出凭证。
MINIO_ALIAS="${MINIO_ALIAS:-loc}"
MINIO_ENDPOINT="${MINIO_ENDPOINT:-http://127.0.0.1:9000}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-admin}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-Admin123456!}"
MINIO_BUCKET="${MINIO_BUCKET:-codescalpel}"

# ---- API / 前端 / demo 账号 --------------------------------------------------
API_BASE="${CS_API_BASE:-http://localhost:8080/api/v1}"
FRONTEND_BASE="${CS_FRONTEND_BASE:-http://localhost:3000}"
DEMO_EMAIL="${CS_DEMO_EMAIL:-admin@codescalpel.local}"
DEMO_PASSWORD="${CS_DEMO_PASSWORD:-Admin123456!}"

# ---- 常用样例 language 列表 ---------------------------------------------------
SAMPLE_LANGUAGES=(go java rust c cpp python typescript)

# ---- 工具函数 ----------------------------------------------------------------

# pg <sql>：在 postgres 容器里跑一条 SQL，-tA 无表头无对齐（适合脚本取值）。
pg() {
  docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
    psql -U "$PG_USER" -d "$PG_DB" -tAc "$1"
}

# pgx <sql>：同上但带表头表格输出（适合给人看）。
pgx() {
  docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
    psql -U "$PG_USER" -d "$PG_DB" -c "$1"
}

# cypher <query>：在 neo4j 容器里跑一条 Cypher。
cypher() {
  docker exec "$NEO4J_CONTAINER" cypher-shell -u "$NEO4J_USER" -p "$NEO4J_PASSWORD" "$1"
}

# api_token：用 demo 账号登录拿 Bearer token（凭证只走变量替换，不落盘）。
api_token() {
  curl -s -X POST "$API_BASE/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$DEMO_EMAIL\",\"password\":\"$DEMO_PASSWORD\"}" \
    | python3 -c 'import sys,json;print(json.load(sys.stdin).get("token",""))'
}

# project_id_by_language <lang>：按语言取默认样例项目 id。
project_id_by_language() {
  pg "select id from projects where language='$1' order by created_at limit 1;" | tr -d ' '
}

# require_stack：确保核心容器在跑，否则报错退出。
require_stack() {
  if ! docker ps --format '{{.Names}}' | grep -q "^$PG_CONTAINER$"; then
    echo "错误：$PG_CONTAINER 未运行。请先在 monorepo 根执行 make backend-stack-up" >&2
    exit 1
  fi
}
