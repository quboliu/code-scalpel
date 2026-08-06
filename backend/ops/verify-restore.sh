#!/usr/bin/env bash
#
# verify-restore.sh —— 只读验证 PG dump 与 MinIO tar 是否可恢复
# =============================================================================
# PG 验证只起一次性 pgvector/pgvector:pg16 容器（--rm + 随机高端口），绝不连接或覆盖主栈
# codescalpel-postgres；主栈只用于读取对账行数。MinIO 验证只读源桶对象数并对比 tar。
#
# 用法：
#   verify-restore.sh
#   verify-restore.sh <pg-*.sql.gz> <minio-*.tar.gz>
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

TABLES=(projects jobs users schema_migrations)
VERIFY_CONTAINER=""
VERIFY_PORT=""

usage() {
  echo "用法: verify-restore.sh [pg-*.sql.gz] [minio-*.tar.gz]" >&2
}

latest_pg_dump() {
  ls -t "$OPS_DIR"/backups/pg-*.sql.gz 2>/dev/null | head -n 1 || true
}

latest_minio_archive() {
  ls -t "$OPS_DIR"/backups/minio-*.tar.gz 2>/dev/null | head -n 1 || true
}

random_high_port() {
  if command -v shuf >/dev/null 2>&1; then
    shuf -i 20000-60999 -n 1
  else
    echo "$((20000 + RANDOM % 41000))"
  fi
}

cleanup() {
  if [ -n "$VERIFY_CONTAINER" ]; then
    docker rm -f "$VERIFY_CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

start_verify_postgres() {
  local attempt port container
  for attempt in $(seq 1 20); do
    port="$(random_high_port)"
    container="codescalpel-restore-verify-$(date +%Y%m%d%H%M%S)-$attempt-$RANDOM"
    if docker run --rm -d \
      --name "$container" \
      -e POSTGRES_USER="$PG_USER" \
      -e POSTGRES_PASSWORD="$PG_PASSWORD" \
      -e POSTGRES_DB="$PG_DB" \
      -e CS_TEST_STACK=1 \
      -p "127.0.0.1:$port:5432" \
      pgvector/pgvector:pg16 >/dev/null 2>&1; then
      VERIFY_CONTAINER="$container"
      VERIFY_PORT="$port"
      return
    fi
  done

  echo "错误：无法启动一次性 pgvector/pgvector:pg16 验证容器（随机高端口尝试失败）。" >&2
  exit 1
}

wait_verify_postgres() {
  local attempt
  for attempt in $(seq 1 60); do
    if docker exec -e PGPASSWORD="$PG_PASSWORD" "$VERIFY_CONTAINER" \
      pg_isready -U "$PG_USER" -d "$PG_DB" >/dev/null 2>&1; then
      return
    fi
    sleep 1
  done

  echo "错误：验证容器 $VERIFY_CONTAINER 未在预期时间内 ready。" >&2
  exit 1
}

source_table_count() {
  local table="$1"
  pg "select count(*) from \"$table\";" | tr -d '[:space:]'
}

verify_table_count() {
  local table="$1"
  docker exec -e PGPASSWORD="$PG_PASSWORD" "$VERIFY_CONTAINER" \
    psql -U "$PG_USER" -d "$PG_DB" -tAc "select count(*) from \"$table\";" \
    | tr -d '[:space:]'
}

minio_source_object_count() {
  docker exec "$MINIO_CONTAINER" \
    mc alias set "$MINIO_ALIAS" "$MINIO_ENDPOINT" "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null
  docker exec "$MINIO_CONTAINER" mc ls --recursive "$MINIO_ALIAS/$MINIO_BUCKET" \
    | wc -l \
    | tr -d '[:space:]'
}

minio_archive_object_count() {
  local archive="$1"
  tar -tzf "$archive" \
    | awk 'substr($0, length($0), 1) != "/" { count++ } END { print count + 0 }'
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  usage
  exit 0
fi

if [ "$#" -gt 2 ]; then
  usage
  exit 2
fi

PG_DUMP="${1:-$(latest_pg_dump)}"
MINIO_ARCHIVE="${2:-$(latest_minio_archive)}"

[ -n "$PG_DUMP" ] || { echo "错误：找不到 pg-*.sql.gz 备份，请显式传入。" >&2; exit 2; }
[ -n "$MINIO_ARCHIVE" ] || { echo "错误：找不到 minio-*.tar.gz 备份，请显式传入。" >&2; exit 2; }
[ -f "$PG_DUMP" ] || { echo "错误：找不到 PG 备份文件：$PG_DUMP" >&2; exit 1; }
[ -f "$MINIO_ARCHIVE" ] || { echo "错误：找不到 MinIO 备份文件：$MINIO_ARCHIVE" >&2; exit 1; }

if ! docker ps --format '{{.Names}}' | grep -q "^$MINIO_CONTAINER$"; then
  echo "错误：$MINIO_CONTAINER 未运行，无法只读对账 MinIO 源桶对象数。" >&2
  exit 1
fi

echo "==> 启动一次性 pgvector/pgvector:pg16 验证容器"
start_verify_postgres
echo "   容器：$VERIFY_CONTAINER"
echo "   随机高端口：127.0.0.1:$VERIFY_PORT（仅用于护栏，不连接主栈）"
wait_verify_postgres

echo "==> 恢复 PG dump 到一次性验证容器：$PG_DUMP"
gunzip -c "$PG_DUMP" | docker exec -i -e PGPASSWORD="$PG_PASSWORD" "$VERIFY_CONTAINER" \
  psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" >/dev/null

echo "==> 对账关键表行数"
mismatch=0
for table in "${TABLES[@]}"; do
  source_count="$(source_table_count "$table")"
  restored_count="$(verify_table_count "$table")"
  printf '   %-20s 主栈=%s 验证容器=%s\n' "$table" "$source_count" "$restored_count"
  if [ "$source_count" != "$restored_count" ]; then
    mismatch=1
  fi
done

echo "==> 对账 MinIO 对象数：$MINIO_ARCHIVE"
source_minio_count="$(minio_source_object_count)"
archive_minio_count="$(minio_archive_object_count "$MINIO_ARCHIVE")"
printf '   %-20s 源桶=%s 备份=%s\n' "$MINIO_BUCKET" "$source_minio_count" "$archive_minio_count"
if [ "$source_minio_count" != "$archive_minio_count" ]; then
  mismatch=1
fi

if [ "$mismatch" -ne 0 ]; then
  echo "❌ 恢复验证失败：存在行数或对象数不一致。" >&2
  exit 1
fi

echo "✅ 恢复验证通过：PG 关键表行数与 MinIO 对象数一致。"
