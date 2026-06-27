#!/usr/bin/env bash
#
# reset-redeploy.sh —— Code Scalpel 一键「完全重置 + 从零重新部署」脚本
# =============================================================================
#
# 作用：把本机的 Code Scalpel 部署**彻底清零再重建**。执行后等价于一台全新机器
# 首次部署：所有图谱 / 项目 / 上传源码全部从零生成，7 个默认样例由 server bootstrap
# 自动从仓库根 `example/` 目录读取 zip 上传并触发分析（**不依赖 github、不走 go:embed**）。
#
# 它会做的事（破坏性，按顺序）：
#   1. `docker compose down` —— 停止并删除所有 code-scalpel 容器 + 自建网络
#   2. 删除所有 code-scalpel 自建镜像（code-scalpel-* / deployments-*），**保留基础镜像**
#      （postgres / neo4j / minio / golang / node / eclipse-temurin / minlag-mermaid 等，
#      省去重新拉取的时间和流量）
#   3. 清空数据目录 `data/code-scalpel/{postgres,neo4j,minio}` —— 即项目元数据 / 知识图谱 / 上传源码，
#      用一个临时 root 容器删除（这些目录是容器以 root 写的，宿主直接 rm 需要 sudo）
#      **保留** `data/code-scalpel/{grafana,prometheus,redis,server-memories}`（监控 / 缓存 / 记忆，
#      与样例图谱无关；如需连这些一起清，见文件末尾 WIPE_EXTRA 开关）
#   4. 用 buildx 重建 worker-joern 镜像（**特殊**：它的 Dockerfile 用
#      `--mount=from=joern_cache`，必须用 buildx `--build-context` 喂本地 Joern 缓存，
#      普通 `docker compose build` 会失败）
#   5. `docker compose up -d` —— 构建其余缺失镜像（server / frontend / worker / ts /
#      java / hocuspocus / decompiler / 渲染器）并启动全栈；worker-joern 镜像已在第 4 步
#      建好、会被直接复用而不重建
#   6. 启动后 server bootstrap 自动从 `example/` seed 7 样例并入队分析（约 40-70 分钟
#      建完所有图谱，全局图写锁串行，redis 最大约 15-20 分钟）
#
# 用法：
#   bash scripts/reset-redeploy.sh          # 交互确认后执行
#   bash scripts/reset-redeploy.sh --yes    # 跳过确认（CI / 无人值守）
#
# =============================================================================

set -euo pipefail

# ---- 解析参数 ----------------------------------------------------------------
ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    -y|--yes) ASSUME_YES=1 ;;
    *) echo "未知参数: $arg" >&2; exit 2 ;;
  esac
done

# ---- 定位仓库根（脚本在 ops/ 下，仓库根是上一级）-----------------------------
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"
COMPOSE_DIR="$REPO_ROOT/deployments"
WORKSPACE_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
DATA_DIR="${CS_DATA_DIR:-$WORKSPACE_ROOT/data/code-scalpel}"
EXAMPLE_DIR="$REPO_ROOT/example"

# Joern 本地缓存目录（worker-joern 构建用）。存在则用本地缓存加速，
# 不存在则用一个空目录占位，触发 Dockerfile 内部 curl 在线下载 Joern。
JOERN_CACHE_DIR="$REPO_ROOT/agentic/tasks/202605270615-w1-joern-benchmark/joern-install/downloads"

# ---- 前置检查 ----------------------------------------------------------------
if ! command -v docker >/dev/null 2>&1; then
  echo "错误：未找到 docker。" >&2; exit 1
fi
if ! docker buildx version >/dev/null 2>&1; then
  echo "错误：未找到 docker buildx（worker-joern 构建需要）。" >&2; exit 1
fi
# example/ 必须有 7 个样例 zip，否则 seed 会失败
MISSING=0
for f in prometheus-3.11.3.zip spring-core-6.2.0.zip tokio-1.41.0.zip \
         redis-7.4.9.zip leveldb-1.23.zip fastapi-0.115.14.zip zod-3.25.76.zip; do
  if [ ! -f "$EXAMPLE_DIR/$f" ]; then
    echo "缺少样例：example/$f" >&2; MISSING=1
  fi
done
if [ "$MISSING" -eq 1 ]; then
  echo "错误：example/ 缺少样例 zip，无法 seed。请先补齐后再运行。" >&2; exit 1
fi

# ---- 危险操作确认 ------------------------------------------------------------
if [ "$ASSUME_YES" -ne 1 ]; then
  echo "⚠️  即将【完全重置】Code Scalpel 部署："
  echo "    - 删除所有 code-scalpel 容器 / 网络 / 自建镜像"
  echo "    - 清空 $DATA_DIR/{postgres,neo4j,minio}（项目 / 图谱 / 上传源码全部丢失）"
  echo "    - 从 example/ 样例从零重建并重新分析（约 40-70 分钟）"
  read -r -p "确认继续？输入 yes 执行： " CONFIRM
  if [ "$CONFIRM" != "yes" ]; then
    echo "已取消。"; exit 0
  fi
fi

echo "==> [1/5] 停止并删除所有容器 + 网络"
( cd "$COMPOSE_DIR" && docker compose down --remove-orphans )

echo "==> [2/5] 删除 code-scalpel 自建镜像（保留基础镜像）"
# 只删 code-scalpel-* 与 deployments-*（compose 自建命名），基础镜像不动
docker images --format '{{.Repository}}:{{.Tag}}' \
  | grep -E '^(code-scalpel-|deployments-)' \
  | xargs -r docker rmi -f || true

echo "==> [3/5] 清空数据目录 $DATA_DIR/{postgres,neo4j,minio}（root 容器删 root-owned 文件）"
docker run --rm -v "$DATA_DIR:/data" alpine \
  sh -c 'rm -rf /data/postgres /data/neo4j /data/minio'

echo "==> [4/5] 重建 worker-joern 镜像（buildx + joern_cache build-context）"
JOERN_CACHE_CTX="$JOERN_CACHE_DIR"
CLEANUP_TMP=""
if [ ! -d "$JOERN_CACHE_DIR" ]; then
  # 本地无 Joern 缓存：用空目录占位，Dockerfile 内会自行 curl 下载 Joern
  JOERN_CACHE_CTX="$(mktemp -d)"
  CLEANUP_TMP="$JOERN_CACHE_CTX"
  echo "    （未找到本地 Joern 缓存，将在构建时在线下载）"
fi
docker buildx build \
  --build-context "joern_cache=$JOERN_CACHE_CTX" \
  -f deployments/docker/worker-joern/Dockerfile \
  -t code-scalpel-worker-joern:latest \
  --load .
[ -n "$CLEANUP_TMP" ] && rm -rf "$CLEANUP_TMP"

echo "==> [5/5] 构建其余镜像并启动全栈"
# worker-joern 镜像已存在 → compose 不会重建它（避免 joern_cache 失败）；
# 其余服务镜像缺失 → compose up 自动构建后启动。
( cd "$COMPOSE_DIR" && docker compose up -d )

echo ""
echo "✅ 重置部署完成。全栈已启动。"
echo "   server bootstrap 正在从 example/ seed 7 个默认样例并触发分析，"
echo "   约 40-70 分钟建完所有图谱（全局图写锁串行，redis 最大约 15-20 分钟）。"
echo ""
echo "   查看 seed 与分析进度："
echo "     docker logs -f codescalpel-server     # bootstrap seed 日志"
echo "     docker exec -e PGPASSWORD=postgres codescalpel-postgres \\"
echo "       psql -U postgres -d codescalpel -c \"select language,status from jobs order by language;\""
