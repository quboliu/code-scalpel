#!/usr/bin/env bash
#
# restore.sh —— 从 backup.sh 的 pg_dump 快照恢复 Postgres 元数据
# =============================================================================
# 用法：
#   restore.sh <pg-xxx.sql.gz>          # 交互确认后恢复
#   restore.sh <pg-xxx.sql.gz> --yes    # 跳过确认
#
# ⚠️ pg_dump 用了 --clean --if-exists，恢复会 DROP 并重建表，覆盖现有 postgres 数据。
#    恢复后 Neo4j 图谱可能与元数据不一致，建议随后 ops/reanalyze.sh all 重建图谱。
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

SRC="${1:-}"
[ -z "$SRC" ] && { echo "用法: restore.sh <pg-xxx.sql.gz> [--yes]" >&2; exit 2; }
[ -f "$SRC" ] || { echo "找不到备份文件: $SRC" >&2; exit 1; }

if [ "${2:-}" != "--yes" ]; then
  echo "⚠️ 即将用 $SRC 覆盖 postgres（DROP + 重建表）。"
  read -r -p "确认？输入 yes： " c; [ "$c" = "yes" ] || { echo "已取消。"; exit 0; }
fi

echo "==> 恢复 $SRC -> $PG_DB"
gunzip -c "$SRC" | docker exec -i -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" \
  psql -U "$PG_USER" -d "$PG_DB"

echo "✅ 恢复完成。建议随后跑 ops/reanalyze.sh all 重建图谱与元数据对齐。"
