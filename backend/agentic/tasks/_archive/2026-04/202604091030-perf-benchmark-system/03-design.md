# 方案设计：全方位性能压测体系

## 文档信息

- Task ID: 202604091030-perf-benchmark-system
- 日期: 2026-04-09

## 最终方案

采用 6 层性能压测体系，详见计划文件。本文档记录关键设计决策。

## 设计决策

### 1. Benchmark 文件放置位置

**决策**：放在对应 pkg 目录而非集中 benchmarks/ 目录

**理由**：`extractDataFlow`、`extractAllCFGs`、`coerceProperties` 等关键函数未导出，放在同包下可直接访问，避免为测试导出内部 API。

### 2. pprof 隔离方式

**决策**：使用 build tag `pprof` + 独立端口 :6060

**理由**：API server 有 auth/CORS/rate-limit 中间件，pprof 需要无认证直接访问。独立端口避免中间件干扰，build tag 确保生产构建不包含。

### 3. k6 而非 wrk/vegeta

**决策**：选用 k6

**理由**：k6 原生支持 ES6 模块、SSE 流式、Prometheus 输出，与项目已有 Prometheus+Grafana 基础设施天然集成。

### 4. CI 回归阈值

**决策**：15% 作为回归阈值

**理由**：Go benchmark 天然有 5-10% 的噪声波动，15% 可区分真实回归和噪声。配合 count=5 多次采样提高统计显著性。

### 5. b.Loop() vs b.N 循环

**决策**：使用 Go 1.25 的 `b.Loop()` API

**理由**：go.mod 指定 `go 1.25.0`，`b.Loop()` 提供更好的计时控制，避免编译器优化导致的常见陷阱。

## 变更点清单

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `pkg/analyzer/golang/bench_test.go` | 新增 | 分析管线 benchmark |
| `pkg/graph/neo4j/bench_test.go` | 新增 | 图写入 benchmark |
| `pkg/rag/bench_test.go` | 新增 | RAG benchmark |
| `pkg/agent/bench_test.go` | 新增 | Agent benchmark |
| `pkg/api/middleware/bench_test.go` | 新增 | 限流器 benchmark |
| `pkg/metrics/metrics.go` | 修改 | 新增分析阶段指标 |
| `pkg/analyzer/golang/analyzer.go` | 修改 | 插入阶段计时 |
| `Makefile` | 修改 | 新增 bench-* targets |
| `benchmarks/` 目录 | 新增 | k6/profiling/CI/集成测试 |
| `deployments/grafana/dashboards/performance.json` | 新增 | 性能 dashboard |

## 回滚方案

所有变更为纯新增（benchmark 文件、脚本、dashboard），对 `metrics.go` 和 `analyzer.go` 的修改仅添加指标采集代码，不影响业务逻辑。回滚只需 `git revert` 即可。

## 验证方案

1. `go build ./...` 编译通过
2. `go test ./pkg/...` 现有测试不受影响
3. `make bench` benchmark 运行通过
4. `make bench-analyzer-profile` profiling 正常工作
