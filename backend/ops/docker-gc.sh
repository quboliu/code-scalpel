#!/usr/bin/env bash
#
# docker-gc.sh —— Docker 磁盘巡检与安全回收
# =============================================================================
# 本机磁盘是稀缺资源（CLAUDE.md Docker 纪律）。BuildKit build cache 反复留旧层永不
# 自删，历史上曾占满 570GB。本脚本：先巡检，再做**安全**回收。
#
# 用法：
#   docker-gc.sh                  # 只巡检（docker system df + builder 占用），不删任何东西
#   docker-gc.sh --prune          # 安全回收：dangling 镜像 + 停止容器 + 悬空 build cache
#
# ⚠️ 安全边界（CLAUDE.md 明令）：
#   - 绝不 docker system prune --volumes（会误删用户数据卷）
#   - 绝不删带 tag 的 code-scalpel / 基础镜像
#   - 只回收 dangling（<none>）镜像、已停止容器、悬空 build cache
# =============================================================================
set -euo pipefail

echo "===== Docker 磁盘占用总览 ====="
docker system df

echo ""
echo "===== build cache 明细（Top 占用）====="
docker buildx du 2>/dev/null | tail -5 || docker system df -v 2>/dev/null | grep -A20 "Build Cache" | head -8

if [ "${1:-}" = "--prune" ]; then
  echo ""
  echo "===== 安全回收 ====="
  echo "-- 删除已停止容器 --"
  docker container prune -f
  echo "-- 删除 dangling (<none>) 镜像 --"
  docker image prune -f
  echo "-- 删除悬空 build cache（保留正在用的层）--"
  docker builder prune -f
  echo ""
  echo "回收后："
  docker system df
elif [ -n "${1:-}" ]; then
  echo "未知参数: $1（只支持 --prune）" >&2; exit 2
else
  echo ""
  echo "（只巡检；加 --prune 做安全回收。绝不会 prune --volumes，不删带 tag 镜像。）"
fi
