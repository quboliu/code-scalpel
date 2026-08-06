#!/usr/bin/env bash
#
# logs.sh —— 查看服务日志（带过滤 / 跟随）
# =============================================================================
# 用法：
#   logs.sh <service> [grep-pattern]      # 看某服务日志，可选 grep 过滤
#   logs.sh <service> -f                  # 跟随（tail -f）
#   logs.sh --list                        # 列出所有 codescalpel 容器短名
#
# service 可写短名（如 worker-c / server / neo4j），自动补 codescalpel- 前缀。
# 例：
#   logs.sh server 'demo codeset'         # 看 server 的 seed 日志
#   logs.sh worker-c 'phase 2'            # 看 c worker 的 Neo4j 写阶段
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

if [ "${1:-}" = "--list" ] || [ -z "${1:-}" ]; then
  echo "可用容器："
  docker ps --format '{{.Names}}' | grep codescalpel | sed 's/^codescalpel-/  /' | sort
  exit 0
fi

svc="$1"; shift
# 补前缀
case "$svc" in codescalpel-*) name="$svc" ;; *) name="codescalpel-$svc" ;; esac
if ! docker ps -a --format '{{.Names}}' | grep -q "^$name$"; then
  echo "未找到容器 $name（用 logs.sh --list 看可用）" >&2; exit 1
fi

# -f 跟随
if [ "${1:-}" = "-f" ] || [ "${1:-}" = "--follow" ]; then
  exec docker logs -f --tail 100 "$name"
fi

# 带 grep 过滤
if [ -n "${1:-}" ]; then
  docker logs "$name" 2>&1 | grep -iE "$1" | tail -60
else
  docker logs "$name" 2>&1 | tail -80
fi
