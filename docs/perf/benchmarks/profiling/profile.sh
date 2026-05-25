#!/bin/bash
# =============================================================================
# pprof 一键采集脚本
# 采集 CPU(30s)、heap、goroutine、block、mutex 五种 profile
# 用法: ./benchmarks/profiling/profile.sh [SERVER_URL] [OUTPUT_DIR]
# =============================================================================
set -euo pipefail

SERVER=${1:-"http://localhost:6060"}
OUTDIR=${2:-".tmp/profiles/$(date +%Y%m%d_%H%M%S)"}
mkdir -p "$OUTDIR"

echo "========================================"
echo "  pprof 采集"
echo "  Server: ${SERVER}"
echo "  输出:   ${OUTDIR}"
echo "========================================"

# 检查 pprof 端点可达
if ! curl -sf "${SERVER}/debug/pprof/" > /dev/null 2>&1; then
    echo "错误: 无法连接 ${SERVER}/debug/pprof/"
    echo "请确认:"
    echo "  1. Server 使用 -tags pprof 构建: go build -tags pprof ./cmd/server"
    echo "  2. Server 正在运行"
    exit 1
fi

echo ""
echo ">>> 采集 heap profile..."
curl -sf -o "${OUTDIR}/heap.pb.gz" "${SERVER}/debug/pprof/heap"
echo "    ✓ heap.pb.gz"

echo ">>> 采集 goroutine profile..."
curl -sf -o "${OUTDIR}/goroutine.pb.gz" "${SERVER}/debug/pprof/goroutine"
echo "    ✓ goroutine.pb.gz"

echo ">>> 采集 block profile..."
curl -sf -o "${OUTDIR}/block.pb.gz" "${SERVER}/debug/pprof/block"
echo "    ✓ block.pb.gz"

echo ">>> 采集 mutex profile..."
curl -sf -o "${OUTDIR}/mutex.pb.gz" "${SERVER}/debug/pprof/mutex"
echo "    ✓ mutex.pb.gz"

echo ">>> 采集 CPU profile (30s)..."
curl -sf -o "${OUTDIR}/cpu.pb.gz" "${SERVER}/debug/pprof/profile?seconds=30"
echo "    ✓ cpu.pb.gz"

echo ""
echo "========================================"
echo "  采集完成! 文件保存在: ${OUTDIR}"
echo ""
echo "  查看命令:"
echo "    go tool pprof -http=:8081 ${OUTDIR}/cpu.pb.gz"
echo "    go tool pprof -http=:8082 ${OUTDIR}/heap.pb.gz"
echo "    go tool pprof -http=:8083 ${OUTDIR}/goroutine.pb.gz"
echo "    go tool pprof -http=:8084 ${OUTDIR}/block.pb.gz"
echo "    go tool pprof -http=:8085 ${OUTDIR}/mutex.pb.gz"
echo ""
echo "  Top CPU 热点 (终端):"
echo "    go tool pprof -top ${OUTDIR}/cpu.pb.gz"
echo "========================================"
