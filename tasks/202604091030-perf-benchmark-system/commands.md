# 命令与工具记录

## 文档信息

- Task ID: 202604091030-perf-benchmark-system
- 日期: 2026-04-09

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `go vet ./pkg/analyzer/golang/` | 编译检查 analyzer benchmark | ✅ 通过 |
| 2 | `go vet ./pkg/graph/neo4j/` | 编译检查 neo4j benchmark | ✅ 通过 |
| 3 | `go vet ./pkg/rag/` | 编译检查 rag benchmark | ✅ 通过 |
| 4 | `go vet ./pkg/agent/` | 编译检查 agent benchmark | ✅ 通过 |
| 5 | `go vet ./pkg/api/middleware/` | 编译检查 middleware benchmark | ✅ 通过 |
| 6 | `go build ./...` | 全量编译检查 | ✅ 通过 |
| 7 | `go test -bench=BenchmarkRRFFuse ./pkg/rag/` | RAG benchmark 冒烟测试 | ✅ 通过 |
| 8 | `go test -bench=BenchmarkRateLimiter ./pkg/api/middleware/` | 限流器 benchmark 冒烟测试 | ✅ 通过 |
| 9 | `go test -bench=. ./pkg/graph/neo4j/` | Neo4j benchmark 全量测试 | ✅ 通过 |
| 10 | `go test -bench=. ./pkg/agent/` | Agent benchmark 全量测试 | ✅ 通过 |
| 11 | `go test -bench=BenchmarkBuildSSA ./pkg/analyzer/golang/` | 分析器 SSA benchmark | ✅ 通过 |
| 12 | `go test -bench="BenchmarkBuildCallGraph\|BenchmarkCollect\|BenchmarkToIR" ./pkg/analyzer/golang/` | 分析器多 benchmark | ✅ 通过 |
| 13 | `go test -count=1 ./pkg/rag/ ./pkg/agent/ ./pkg/api/middleware/` | 现有单元测试回归检查 | ✅ 全部通过 |
