#!/bin/bash
# =============================================================================
# CI Benchmark 回归检测
# 运行 benchmarks，与基线对比，>15% 回归则失败
# 用法: ./benchmarks/ci/bench_regression.sh [BASELINE_FILE]
# =============================================================================
set -euo pipefail

BASELINE=${1:-"benchmarks/reporting/baseline.txt"}
OUTFILE=".tmp/bench_current.txt"
mkdir -p .tmp

echo ">>> 运行 benchmarks (count=5)..."
go test -bench=. -benchmem -count=5 -timeout=30m \
    ./pkg/analyzer/golang/ \
    ./pkg/graph/neo4j/ \
    ./pkg/rag/ \
    ./pkg/agent/ \
    ./pkg/api/middleware/ \
    > "$OUTFILE" 2>&1 || true

if [ ! -f "$BASELINE" ]; then
    echo "无基线文件 (${BASELINE})，保存当前结果为基线。"
    mkdir -p "$(dirname "$BASELINE")"
    cp "$OUTFILE" "$BASELINE"
    echo "基线已保存。下次运行将进行对比。"
    exit 0
fi

# 检查 benchstat
if ! command -v benchstat &>/dev/null; then
    echo "安装 benchstat..."
    go install golang.org/x/perf/cmd/benchstat@latest
fi

echo ">>> 与基线对比..."
COMPARISON=".tmp/bench_comparison.txt"
benchstat "$BASELINE" "$OUTFILE" | tee "$COMPARISON"

# 检查 >15% 回归
# benchstat 输出格式: "name  old  new  delta" 其中 delta 可能是 "+20.5%"
if grep -P '\+(?:[1-9][5-9]|[2-9]\d|\d{3,})\.\d+%' "$COMPARISON" 2>/dev/null; then
    echo ""
    echo "::error::检测到性能回归 (>15%)!"
    echo "回归详情见上方 benchstat 输出。"
    exit 1
fi

echo ""
echo "✅ 未检测到显著性能回归。"
