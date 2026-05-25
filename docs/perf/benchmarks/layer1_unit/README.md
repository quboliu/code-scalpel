# Layer 1: 单元 Benchmark

单元 benchmark 文件直接放在对应的 pkg 目录下（因需访问未导出函数）:

| 文件 | 模块 | 关键 Benchmark |
|------|------|----------------|
| `pkg/analyzer/golang/bench_test.go` | 分析器管线 | LoadPackages, BuildSSA, BuildCallGraph, ToIR, FullPipeline |
| `pkg/graph/neo4j/bench_test.go` | Neo4j 写入 | CoerceProperties, NodeGrouping, ComputeContentHash |
| `pkg/rag/bench_test.go` | RAG 融合 | RRFFuse3, GraphDistanceBoost |
| `pkg/agent/bench_test.go` | Agent 引擎 | SnipStrategy, TruncateStrategy, TokenTracker, ToolPartition |
| `pkg/api/middleware/bench_test.go` | API 中间件 | RateLimiter_Allow, RateLimiter_Parallel |

## 运行方式

```bash
# 运行所有 benchmark
make bench

# 指定包
make bench-pkg PKG=./pkg/analyzer/golang/

# 一键压测 + Markdown 报告
make bench-report

# 与基线对比
make bench-baseline       # 首次保存基线
make bench-report-compare # 后续对比
```
