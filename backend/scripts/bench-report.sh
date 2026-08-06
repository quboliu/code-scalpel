#!/bin/bash
# =============================================================================
# 一键性能压测 + Markdown 汇总报告
# 用法: ./scripts/bench-report.sh [--count N] [--timeout T] [--compare]
# =============================================================================
set -euo pipefail

# --- 参数解析 ---
COUNT=3
TIMEOUT="20m"
COMPARE=false
BASELINE="benchmarks/reporting/baseline.txt"

while [[ $# -gt 0 ]]; do
    case $1 in
        --count)   COUNT="$2"; shift 2 ;;
        --timeout) TIMEOUT="$2"; shift 2 ;;
        --compare) COMPARE=true; shift ;;
        --help)
            echo "用法: $0 [--count N] [--timeout T] [--compare]"
            echo "  --count N     每个 benchmark 执行次数 (默认: 3)"
            echo "  --timeout T   超时时间 (默认: 20m)"
            echo "  --compare     与基线对比 (需已运行 make bench-baseline)"
            exit 0 ;;
        *) echo "未知参数: $1"; exit 1 ;;
    esac
done

# --- 目录准备 ---
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUTDIR=".tmp/bench_${TIMESTAMP}"
mkdir -p "$OUTDIR"

REPORT="${OUTDIR}/report.md"
RAW="${OUTDIR}/raw.txt"

echo "========================================"
echo "  Code Scalpel 性能压测"
echo "  时间: $(date '+%Y-%m-%d %H:%M:%S')"
echo "  次数: ${COUNT}  超时: ${TIMEOUT}"
echo "========================================"

# --- 系统信息 ---
OS_INFO=$(uname -srm)
GO_VERSION=$(go version | awk '{print $3}')
CPU_INFO=""
if [ -f /proc/cpuinfo ]; then
    CPU_INFO=$(grep "model name" /proc/cpuinfo | head -1 | cut -d: -f2 | xargs)
elif command -v sysctl &>/dev/null; then
    CPU_INFO=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "N/A")
fi
MEM_INFO=""
if [ -f /proc/meminfo ]; then
    MEM_INFO=$(grep MemTotal /proc/meminfo | awk '{printf "%.1f GB", $2/1024/1024}')
elif command -v sysctl &>/dev/null; then
    MEM_BYTES=$(sysctl -n hw.memsize 2>/dev/null || echo "0")
    MEM_INFO=$(echo "$MEM_BYTES" | awk '{printf "%.1f GB", $1/1024/1024/1024}')
fi
GIT_COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")
GIT_BRANCH=$(git branch --show-current 2>/dev/null || echo "unknown")

# --- 定义测试包 ---
BENCH_PKGS=(
    "./pkg/analyzer/golang/"
    "./pkg/graph/neo4j/"
    "./pkg/rag/"
    "./pkg/agent/"
    "./pkg/api/middleware/"
)

# --- 执行 benchmark ---
echo ""
echo ">>> 执行 Go Benchmark (count=${COUNT})..."
echo ""

BENCH_EXIT=0
go test -bench=. -benchmem -count="$COUNT" -timeout="$TIMEOUT" \
    "${BENCH_PKGS[@]}" 2>&1 | tee "$RAW" || BENCH_EXIT=$?

# --- 解析结果 ---
echo ""
echo ">>> 生成报告..."

# 提取 benchmark 行
BENCH_LINES=$(grep "^Benchmark" "$RAW" || true)
PASS_COUNT=$(grep -c "^ok" "$RAW" || true)
FAIL_COUNT=$(grep -c "^FAIL" "$RAW" || true)

# 按包分组提取
extract_pkg_benchmarks() {
    local pkg_name="$1"
    local display_name="$2"
    local lines
    lines=$(echo "$BENCH_LINES" | grep "^Benchmark" | head -200)

    # Filter by benchmark names associated with each package
    case "$pkg_name" in
        "analyzer")
            echo "$lines" | grep -E "^Benchmark(LoadPackages|BuildSSA|BuildCallGraph|Collect|ExtractDataFlow|ExtractCFGs|ToIR|FullAnalysisPipeline)" || true
            ;;
        "neo4j")
            echo "$lines" | grep -E "^Benchmark(CoerceProperties|NodeGrouping|ComputeContentHash|BatchCount)" || true
            ;;
        "rag")
            echo "$lines" | grep -E "^Benchmark(RRFFuse|GraphDistanceBoost)" || true
            ;;
        "agent")
            echo "$lines" | grep -E "^Benchmark(SnipStrategy|TruncateStrategy|TokenTracker|EstimateTokens|EstimateMessagesTokens|MessageTokenEstimator|ToolPartition)" || true
            ;;
        "middleware")
            echo "$lines" | grep -E "^Benchmark(RateLimiter)" || true
            ;;
    esac
}

# --- 生成 Markdown 报告 ---
cat > "$REPORT" << HEADER
# Code Scalpel 性能压测报告

## 环境信息

| 项目 | 值 |
|------|-----|
| 日期 | $(date '+%Y-%m-%d %H:%M:%S') |
| OS | ${OS_INFO} |
| Go | ${GO_VERSION} |
| CPU | ${CPU_INFO:-N/A} |
| 内存 | ${MEM_INFO:-N/A} |
| Git | ${GIT_BRANCH}@${GIT_COMMIT} |
| 执行次数 | ${COUNT} |

## 总览

| 指标 | 值 |
|------|-----|
| 测试包数 | ${#BENCH_PKGS[@]} |
| 通过 | ${PASS_COUNT} |
| 失败 | ${FAIL_COUNT} |
| 退出码 | ${BENCH_EXIT} |

HEADER

# 各模块结果
for pkg_info in "analyzer:分析器管线:CPU密集型" "neo4j:Neo4j批写入:内存密集型" "rag:RAG融合:计算密集型" "agent:Agent引擎:并发/内存" "middleware:API中间件:并发竞争"; do
    IFS=: read -r pkg_key pkg_name pkg_type <<< "$pkg_info"
    pkg_results=$(extract_pkg_benchmarks "$pkg_key" "$pkg_name")

    cat >> "$REPORT" << SECTION
## ${pkg_name} (${pkg_type})

SECTION

    if [ -z "$pkg_results" ]; then
        echo "无 benchmark 结果。" >> "$REPORT"
        echo "" >> "$REPORT"
        continue
    fi

    # 输出表格
    echo "| Benchmark | ns/op | B/op | allocs/op |" >> "$REPORT"
    echo "|-----------|-------|------|-----------|" >> "$REPORT"

    # 使用最后一次运行的结果（如果 count > 1）
    echo "$pkg_results" | while IFS= read -r line; do
        if [ -z "$line" ]; then continue; fi
        bench_name=$(echo "$line" | awk '{print $1}' | sed 's/-[0-9]*$//')
        ns_op=$(echo "$line" | awk '{print $3}')
        b_op=$(echo "$line" | grep -oP '\d+ B/op' | awk '{print $1}' || echo "N/A")
        allocs=$(echo "$line" | grep -oP '\d+ allocs/op' | awk '{print $1}' || echo "N/A")
        echo "| \`${bench_name}\` | ${ns_op} | ${b_op} | ${allocs} |" >> "$REPORT"
    done

    echo "" >> "$REPORT"
done

# --- benchstat 对比（如果请求且基线存在）---
if [ "$COMPARE" = true ] && [ -f "$BASELINE" ]; then
    echo ">>> 与基线对比..."
    if command -v benchstat &>/dev/null; then
        COMPARISON=$(benchstat "$BASELINE" "$RAW" 2>&1 || true)
        cat >> "$REPORT" << COMPARE_SECTION
## 基线对比

\`\`\`
${COMPARISON}
\`\`\`

COMPARE_SECTION
        # 检查回归
        REGRESSIONS=$(echo "$COMPARISON" | grep -E '\+[1-9][5-9]\.[0-9]+%|\+[2-9][0-9]+\.[0-9]+%|\+[0-9]{3,}' || true)
        if [ -n "$REGRESSIONS" ]; then
            cat >> "$REPORT" << REGRESSION_WARN
### ⚠ 检测到性能回归 (>15%)

\`\`\`
${REGRESSIONS}
\`\`\`

REGRESSION_WARN
        else
            echo "### ✅ 未检测到显著性能回归" >> "$REPORT"
            echo "" >> "$REPORT"
        fi
    else
        echo "benchstat 未安装，跳过对比。安装: go install golang.org/x/perf/cmd/benchstat@latest" >> "$REPORT"
        echo "" >> "$REPORT"
    fi
fi

# --- 性能热点分析 ---
cat >> "$REPORT" << ANALYSIS
## 关键性能指标解读

### 分析管线 (Analyzer)
- **BenchmarkFullAnalysisPipeline**: 端到端分析时间，是用户感知延迟的核心指标
- **BenchmarkBuildCallGraph/vta**: VTA 算法精度最高但最慢，与 CHA 的差距反映精度/性能权衡
- **BenchmarkBuildSSA**: SSA 构建是单线程瓶颈，B/op 反映内存峰值

### Neo4j 写入 (Graph)
- **BenchmarkNodeGrouping**: map 分配压力，节点数增长时关注 B/op 线性度
- **BenchmarkCoerceProperties**: 每节点调用一次的热路径

### Agent 引擎
- **BenchmarkTokenTracker_Parallel**: 反映并发锁竞争，GOMAXPROCS 越高越关键
- **BenchmarkTruncateStrategy**: 上下文压缩在长会话中频繁触发

### 中间件
- **BenchmarkRateLimiter_Parallel**: 高并发下的锁竞争是 API 吞吐瓶颈

---

*报告生成时间: $(date '+%Y-%m-%d %H:%M:%S')*
*原始数据: ${RAW}*
ANALYSIS

echo ""
echo "========================================"
echo "  报告已生成: ${REPORT}"
echo "  原始数据:   ${RAW}"
echo "========================================"
echo ""

# 输出报告到终端
cat "$REPORT"
