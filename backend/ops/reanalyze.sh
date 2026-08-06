#!/usr/bin/env bash
#
# reanalyze.sh —— 触发项目重新分析（force re-queue）
# =============================================================================
# 通过真实 API（POST /projects/:id/analyze，force=true）重新入队分析，走完整 worker
# 流程重建图谱。用于：改了分析器后给已有项目补图谱、或某项目分析失败后重试。
#
# 用法：
#   reanalyze.sh <language>        # 重分析该语言的默认样例（go/java/rust/c/cpp/python/typescript）
#   reanalyze.sh all              # 重分析全部 7 个默认样例
#   reanalyze.sh <project-id> <language>   # 重分析指定 project（需给 language）
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

if [ $# -lt 1 ]; then
  echo "用法: reanalyze.sh <language|all|project-id> [language]" >&2; exit 2
fi

TOKEN="$(api_token)"
[ -z "$TOKEN" ] && { echo "登录失败，拿不到 token（server 是否在跑？）" >&2; exit 1; }

# 单个触发：requeue <project-id> <language>
requeue() {
  local pid="$1" lang="$2"
  local jid
  jid=$(curl -s -X POST "$API_BASE/projects/$pid/analyze" \
          -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
          -d "{\"language\":\"$lang\",\"force\":true}" \
        | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("id") or d.get("error","ERR"))')
  printf "  %-12s %s -> job %s\n" "$lang" "$pid" "$jid"
}

case "$1" in
  all)
    echo "重分析全部 7 个默认样例："
    for lang in "${SAMPLE_LANGUAGES[@]}"; do
      pid=$(project_id_by_language "$lang")
      [ -z "$pid" ] && { echo "  跳过 $lang（无样例）"; continue; }
      requeue "$pid" "$lang"
    done
    ;;
  *)
    if printf '%s' "$1" | grep -qE '^[0-9a-f-]{36}$'; then
      [ $# -lt 2 ] && { echo "指定 project-id 时必须给 language" >&2; exit 2; }
      requeue "$1" "$2"
    else
      lang="$1"; pid=$(project_id_by_language "$lang")
      [ -z "$pid" ] && { echo "未找到语言为 '$lang' 的样例" >&2; exit 1; }
      requeue "$pid" "$lang"
    fi
    ;;
esac

echo "已入队。用 'ops/jobs.sh --watch' 看进度。"
