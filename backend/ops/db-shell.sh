#!/usr/bin/env bash
#
# db-shell.sh —— 快速进 DB 交互式 shell（免记凭证）
# =============================================================================
# 用法：
#   db-shell.sh pg                 # 进 postgres 的 psql
#   db-shell.sh neo4j              # 进 neo4j 的 cypher-shell
#   db-shell.sh pg "<sql>"        # 跑一条 SQL 即退出
#   db-shell.sh neo4j "<cypher>"  # 跑一条 Cypher 即退出
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

target="${1:-}"; query="${2:-}"
case "$target" in
  pg|postgres)
    if [ -n "$query" ]; then pgx "$query"
    else docker exec -it -e PGPASSWORD="$PG_PASSWORD" "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB"; fi
    ;;
  neo4j|cypher)
    if [ -n "$query" ]; then cypher "$query"
    else docker exec -it "$NEO4J_CONTAINER" cypher-shell -u "$NEO4J_USER" -p "$NEO4J_PASSWORD"; fi
    ;;
  *)
    echo "用法: db-shell.sh pg|neo4j [query]" >&2; exit 2 ;;
esac
