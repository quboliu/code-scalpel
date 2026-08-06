#!/usr/bin/env bash
# 自托管 runner 的有界磁盘回收——每个产生 docker 产物的 CI job 末尾 if:always() 调用。
#
# 设计：保留一定量"热"build cache 供下次构建提速，清掉其余 + 悬空镜像 + 停止容器。
# 既满足「每次 CI 跑完压住磁盘」，又不把缓存清光导致每次冷构建。
#
# 安全：只动 build cache / dangling 镜像 / 已停止容器——绝不碰主栈在跑的容器/卷/在用镜像。
# 绝不用 `docker system prune --volumes`（会误删数据卷）。
#
# 可调：RUNNER_GC_KEEP_STORAGE（默认 20GB，build cache 保留上限）。
set -uo pipefail

KEEP="${RUNNER_GC_KEEP_STORAGE:-20GB}"

echo "[runner-gc] 回收前：" >&2
df -h / 2>/dev/null | tail -1 >&2 || true

# build cache：保留 KEEP 上限，清其余（BuildKit GC 的即时补充）
docker builder prune --keep-storage="$KEEP" --force 2>&1 | tail -1 >&2 || true
# 悬空镜像（无 tag 的中间层）
docker image prune --force 2>&1 | tail -1 >&2 || true
# 已停止的容器（test-stack down 漏网的 / 崩溃残留；运行中的主栈不受影响）
docker container prune --force 2>&1 | tail -1 >&2 || true

echo "[runner-gc] 回收后：" >&2
df -h / 2>/dev/null | tail -1 >&2 || true
