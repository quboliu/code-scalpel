#!/usr/bin/env bash
#
# rebuild.sh —— 重建并热替换单个服务镜像（改完代码快速生效）
# =============================================================================
# 重建指定服务镜像 + --no-deps --force-recreate 只重启该服务，**不碰 DB / 其它服务**。
# 改了某层代码（如 server / worker / frontend）后用它快速上线，免整栈重启。
#
# 用法：
#   rebuild.sh server                      # 重建+热替换 server
#   rebuild.sh worker-joern                # 特殊：worker-joern 走 buildx + joern_cache，
#                                          #       并 recreate 复用它的 4 个 joern worker
#   rebuild.sh <compose-service>           # 其它任意 compose 服务名
#
# ⚠️ worker-joern 的 Dockerfile 用 --mount=from=joern_cache，必须 buildx --build-context，
#    普通 docker compose build 会失败——本脚本已对它特殊处理。
# =============================================================================
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"

svc="${1:-}"
[ -z "$svc" ] && { echo "用法: rebuild.sh <service>（如 server / worker-joern / frontend）" >&2; exit 2; }

JOERN_CACHE_DIR="$(cs_require_workspace_path CS_JOERN_CACHE_DIR "${CS_JOERN_CACHE_DIR:-$REPO_ROOT/deployments/joern-cache}")"

if [ "$svc" = "worker-joern" ]; then
  echo "==> buildx 重建 worker-joern（joern_cache build-context）"
  ctx="$JOERN_CACHE_DIR"; tmp=""
  if [ ! -d "$ctx" ]; then
    mkdir -p "$MONOREPO_ROOT/.scratchpad"
    ctx="$(mktemp -d -p "$MONOREPO_ROOT/.scratchpad" joern-cache.XXXXXX)"
    tmp="$ctx"
    echo "   （无本地 Joern 缓存，构建时在线下载）"
  fi
  ( cd "$REPO_ROOT" && docker buildx build \
      --build-context "joern_cache=$ctx" \
      -f deployments/docker/worker-joern/Dockerfile \
      -t code-scalpel-worker-joern:latest --load . )
  [ -n "$tmp" ] && rm -rf "$tmp"
  echo "==> recreate 复用该镜像的 4 个 joern worker"
  compose up -d --no-deps --force-recreate \
    worker-rust-runtime worker-c-runtime worker-cpp-runtime worker-python-runtime
else
  echo "==> docker compose build $svc"
  compose build "$svc"
  echo "==> recreate $svc（--no-deps，不碰 DB）"
  compose up -d --no-deps --force-recreate "$svc"
fi

echo "✅ $svc 已重建并热替换。"
