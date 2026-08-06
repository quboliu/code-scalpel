#!/usr/bin/env bash
#
# graph-stats.sh —— 查看知识图谱规模与边类型分布
# =============================================================================
# 用法：
#   graph-stats.sh                 # 所有样例：节点/边/边类型数 概览
#   graph-stats.sh <language>      # 单语言样例：完整边类型分布
#   graph-stats.sh <project-id>    # 指定 project_id：完整边类型分布
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

arg="${1:-}"

# 单项目详细分布
detail() {
  local pid="$1"
  echo "project_id=$pid"
  echo "节点总数： $(cypher "MATCH (n {project_id:'$pid'}) RETURN count(n) AS c;" 2>/dev/null | tail -1)"
  echo "边类型分布："
  cypher "MATCH (n {project_id:'$pid'})-[r]->() WITH type(r) AS t, count(*) AS c
          RETURN t, c ORDER BY c DESC;" 2>/dev/null
}

if [ -z "$arg" ]; then
  echo "===== 各样例图谱概览（节点 / 边 / 边类型数）====="
  pg "select id||'|'||language from projects order by language;" | while IFS='|' read -r pid lang; do
    [ -z "$pid" ] && continue
    s=$(cypher "MATCH (n {project_id:'$pid'}) WITH count(n) AS nodes
                MATCH (m {project_id:'$pid'})-[r]->()
                RETURN nodes, count(r) AS edges, count(DISTINCT type(r)) AS edge_types;" 2>/dev/null | tail -1)
    printf "  %-12s %s\n" "$lang" "$s"
  done
elif printf '%s' "$arg" | grep -qE '^[0-9a-f-]{36}$'; then
  detail "$arg"                              # 看起来是 uuid
else
  pid=$(project_id_by_language "$arg")        # 当成语言
  [ -z "$pid" ] && { echo "未找到语言为 '$arg' 的样例项目" >&2; exit 1; }
  detail "$pid"
fi
