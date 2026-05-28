#!/usr/bin/env bash
#
# backup.sh —— 备份 Postgres 元数据（项目 / job / 用户 / Space 等）
# =============================================================================
# 备份**不可再生**的元数据（pg_dump 在线一致快照）。Neo4j 图谱与 MinIO 源码是
# 可再生的（默认样例可从 example/ 重 seed、用户项目可 reanalyze 重建），故本脚本
# 只备 postgres；省空间、且 pg_dump 在线一致无需停服。
#
# 用法：
#   backup.sh                 # 备份到 ops/backups/pg-<时间戳>.sql.gz
#   backup.sh <输出文件>      # 指定输出路径
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

OUT="${1:-$OPS_DIR/backups/pg-$(date +%Y%m%d-%H%M%S).sql.gz}"
mkdir -p "$(dirname "$OUT")"

echo "==> pg_dump $PG_DB -> $OUT"
docker exec -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
  pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --clean --if-exists \
  | gzip > "$OUT"

echo "✅ 备份完成：$OUT （$(du -h "$OUT" | cut -f1)）"
echo "   恢复：ops/restore.sh $OUT"
echo "   注：Neo4j 图谱 / MinIO 源码未备份，恢复后用 ops/reanalyze.sh all 重建图谱。"
