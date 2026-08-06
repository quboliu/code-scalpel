#!/usr/bin/env bash
#
# backup-all.sh —— 统一备份恢复地板：PG 元数据 + MinIO 源码归档
# =============================================================================
# Neo4j 图谱是派生产物，不在本脚本备份范围；manifest 仅记录图节点数快照供恢复评估。
#
# 用法：
#   backup-all.sh
#   BACKUP_KEEP=14 backup-all.sh
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

BACKUP_KEEP="${BACKUP_KEEP:-7}"
if ! [[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "错误：BACKUP_KEEP 必须是正整数，当前为：$BACKUP_KEEP" >&2
  exit 2
fi

BACKUP_DIR="$OPS_DIR/backups"
mkdir -p "$BACKUP_DIR"

TS="$(date +%Y%m%d-%H%M%S)"
PG_FILE="$BACKUP_DIR/pg-$TS.sql.gz"
MINIO_FILE="$BACKUP_DIR/minio-$TS.tar.gz"
MINIO_MANIFEST="${MINIO_FILE%.tar.gz}.manifest"
MANIFEST="$BACKUP_DIR/backup-$TS.manifest"

apply_all_retention() {
  local stale
  while IFS= read -r stale; do
    [ -n "$stale" ] || continue
    rm -f -- "$stale"
    echo "   已删除旧 PG 备份：$stale"
  done < <(ls -t "$BACKUP_DIR"/pg-*.sql.gz 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))")

  while IFS= read -r stale; do
    [ -n "$stale" ] || continue
    rm -f -- "$stale"
    echo "   已删除旧 MinIO 备份：$stale"
  done < <(ls -t "$BACKUP_DIR"/minio-*.tar.gz 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))")
}

neo4j_node_count_snapshot() {
  if ! docker ps --format '{{.Names}}' | grep -q "^$NEO4J_CONTAINER$"; then
    echo "unavailable"
    return
  fi

  local count
  count="$(
    docker exec "$NEO4J_CONTAINER" \
      cypher-shell -u "$NEO4J_USER" -p "$NEO4J_PASSWORD" --format plain \
      "MATCH (n) RETURN count(n) AS count;" 2>/dev/null \
      | awk 'NR == 2 { gsub(/"/, ""); print; found = 1 } END { if (!found) print "unavailable" }'
  )" || count="unavailable"
  echo "$count"
}

manifest_value() {
  local key="$1"
  local file="$2"
  awk -F= -v key="$key" '$1 == key { print $2; found = 1 } END { if (!found) exit 1 }' "$file"
}

echo "==> 开始统一备份：$TS"
"$OPS_DIR/backup.sh" "$PG_FILE"
"$OPS_DIR/backup-minio.sh" "$MINIO_FILE"

minio_object_count="$(manifest_value source_object_count "$MINIO_MANIFEST")"
pg_sha256="$(sha256sum "$PG_FILE" | awk '{print $1}')"
minio_sha256="$(sha256sum "$MINIO_FILE" | awk '{print $1}')"
neo4j_nodes="$(neo4j_node_count_snapshot)"

{
  echo "timestamp=$TS"
  echo "pg_file=$PG_FILE"
  echo "pg_sha256=$pg_sha256"
  echo "minio_file=$MINIO_FILE"
  echo "minio_object_count=$minio_object_count"
  echo "minio_sha256=$minio_sha256"
  echo "neo4j_node_count_snapshot=$neo4j_nodes"
  echo "backup_keep=$BACKUP_KEEP"
  echo "status=ok"
} > "$MANIFEST"

apply_all_retention

echo "✅ 统一备份完成"
echo "   PG：$PG_FILE"
echo "   MinIO：$MINIO_FILE"
echo "   Manifest：$MANIFEST"
