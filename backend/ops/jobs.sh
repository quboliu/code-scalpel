#!/usr/bin/env bash
#
# jobs.sh —— 分析任务队列查看
# =============================================================================
# 用法：
#   jobs.sh              # 按语言+状态汇总
#   jobs.sh --failed     # 列出失败 job + 错误信息（截断）
#   jobs.sh --watch      # 每 10s 刷新汇总，直到无 pending/processing
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
require_stack

case "${1:-}" in
  --failed)
    echo "===== 失败的 job ====="
    pgx "select language, attempts, left(coalesce(error_message,''),80) as err, created_at
         from jobs where status='failed' order by created_at desc limit 30;"
    ;;
  --watch)
    echo "监视 job 队列（Ctrl-C 退出）..."
    while :; do
      clear 2>/dev/null || true
      date '+%F %T'
      pgx "select language, status, count(*) from jobs group by language, status order by language, status;"
      remaining=$(pg "select count(*) from jobs where status in ('pending','processing');")
      [ "$remaining" = "0" ] && { echo "全部完成。"; break; }
      sleep 10
    done
    ;;
  ""|--summary)
    echo "===== job 队列（按语言+状态）====="
    pgx "select language, status, count(*) from jobs group by language, status order by language, status;"
    ;;
  *)
    echo "未知参数: $1（支持 --failed / --watch）" >&2; exit 2 ;;
esac
