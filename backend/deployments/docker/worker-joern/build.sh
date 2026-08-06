#!/usr/bin/env bash
# 用 buildx 构建 worker-joern 镜像，优先使用本地缓存的 Joern zip。
#
# Joern v4.0.548 zip ≈ 1.97GB，从 GitHub 直接下载在国内/HK 网络极慢
# （实测 160 KB/s，3+ 小时）。W1 阶段已经把 zip 下到
# agentic/tasks/202605270615-w1-joern-benchmark/joern-install/downloads/
# 用 buildx --build-context joern_cache=<dir> 把缓存目录注入 build context。
#
# 用法：
#   bash deployments/docker/worker-joern/build.sh
#   # 或：
#   IMAGE_TAG=code-scalpel-worker-joern:dev bash deployments/docker/worker-joern/build.sh
#
# 如果本地缓存不存在，buildx 会 fallback 到 GitHub 下载（慢）。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "${REPO_ROOT}"

CACHE_DIR="${REPO_ROOT}/agentic/tasks/202605270615-w1-joern-benchmark/joern-install/downloads"
IMAGE_TAG="${IMAGE_TAG:-code-scalpel-worker-joern:latest}"

if [[ -f "${CACHE_DIR}/joern-cli-v4.0.548.zip" ]]; then
  echo "[build.sh] 用本地缓存：${CACHE_DIR}/joern-cli-v4.0.548.zip ($(du -h "${CACHE_DIR}/joern-cli-v4.0.548.zip" | cut -f1))"
else
  echo "[build.sh] 本地缓存不存在，会从 GitHub 下载（慢）"
  CACHE_DIR="/tmp"  # buildx 需要 dir 存在但里面没有 zip 也行
  mkdir -p "${CACHE_DIR}"
fi

exec docker buildx build \
  --build-context "joern_cache=${CACHE_DIR}" \
  -f deployments/docker/worker-joern/Dockerfile \
  -t "${IMAGE_TAG}" \
  --load \
  .
