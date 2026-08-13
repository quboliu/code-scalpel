#!/usr/bin/env bash
#
# backup.sh —— 备份 Postgres 元数据（项目 / job / 用户 / Space 等）
# =============================================================================
# 备份不可替代的 Postgres 元数据（pg_dump 在线一致快照）。MinIO 源码归档由
# backup-minio.sh / backup-all.sh 处理；Neo4j 图谱是派生产物，恢复后靠 reanalyze 重建。
#
# 用法：
#   backup.sh                 # 备份到 BUILD/projs/code-scalpel/backups/
#   backup.sh <输出文件>      # 指定输出路径
#   BACKUP_KEEP=14 backup.sh  # 保留最近 14 份 pg-*.sql.gz（默认 7）
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

BACKUP_KEEP="${BACKUP_KEEP:-7}"
if ! [[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "错误：BACKUP_KEEP 必须是正整数，当前为：$BACKUP_KEEP" >&2
  exit 2
fi

OUT="${1:-$BACKUP_DIR/pg-$(date +%Y%m%d-%H%M%S).sql.gz}"
OUT="$(cs_require_build_path BACKUP_OUTPUT "$OUT")"
OUT_DIR="$(dirname "$OUT")"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
OUT="$OUT_DIR/$(basename "$OUT")"

apply_pg_retention() {
  local stale
  while IFS= read -r stale; do
    [ -n "$stale" ] || continue
    rm -f -- "$stale"
    echo "   已删除旧 PG 备份：$stale"
  done < <(ls -t "$OUT_DIR"/pg-*.sql.gz 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))")
}

echo "==> pg_dump $PG_DB -> $OUT"
docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
  pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --clean --if-exists \
  | gzip > "$OUT"

apply_pg_retention

echo "✅ PG 备份完成：$OUT （$(du -h "$OUT" | cut -f1)）"
echo "   保留策略：最近 $BACKUP_KEEP 份 pg-*.sql.gz"
echo "   恢复：ops/restore.sh $OUT"
echo "   注：请用 ops/backup-all.sh 同时备份 PG 元数据与 MinIO 源码归档。"
