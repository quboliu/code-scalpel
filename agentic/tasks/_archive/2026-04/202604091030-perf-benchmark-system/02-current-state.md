# 现状分析：性能测试现状

## 文档信息

- Task ID: 202604091030-perf-benchmark-system
- 日期: 2026-04-09

## 当前性能测试现状

### 已有能力

1. **Prometheus 指标** (`pkg/metrics/metrics.go`, 469 行)：已覆盖 HTTP、Worker、Graph、Agent、Storage 五大类指标
2. **Grafana Dashboard** (`deployments/grafana/dashboards/code-scalpel.json`)：已有运行时监控面板
3. **Prometheus 配置** (`deployments/prometheus/prometheus.yml`)：采集 server + 3 个 worker + generation-worker
4. **测试框架**：32 个 `_test.go` 文件在 pkg/ 下，tests/ 下有 integration/e2e/agent_evals 目录
5. **Makefile**：已有 test/test-unit/test-integration/test-e2e/test-coverage targets

### 缺失能力

1. **零 benchmark 测试**：`grep "func Benchmark" pkg/` 无结果
2. **无负载压测**：无 k6/wrk/vegeta 等压测脚本
3. **无 pprof 集成**：虽依赖 `github.com/google/pprof`，但 server 未注册 pprof 端点
4. **无性能基线**：无 baseline.txt，无 benchstat 对比流程
5. **无 CI 回归检测**：CI 不检查性能退化
6. **无分析管线阶段指标**：`analyzeWithOpts()` 未对每个阶段计时

## 关键热路径分析

### CPU 密集型

| 模块 | 文件 | 热点 |
|---|---|---|
| SSA 构建 | `pkg/analyzer/golang/ssa_builder.go` | 单线程处理整个程序 |
| 调用图 | `pkg/analyzer/golang/callgraph.go` | VTA 算法 O(n²) |
| 数据流 | `pkg/analyzer/golang/dataflow.go` | 4 层嵌套迭代 SSA 指令 |
| IR 转换 | `pkg/ir/go_converter.go` → `analyzer.go:ToIR()` | 字符串拼接 + map 去重 |

### I/O 密集型

| 模块 | 文件 | 热点 |
|---|---|---|
| Neo4j 写入 | `pkg/graph/neo4j/writer.go` | 批量 UNWIND (500 节点/批) |
| RAG 检索 | `pkg/rag/retriever.go` | 3 路并发 I/O |
| S3 操作 | `pkg/storage/s3/client.go` | 上传 IR 结果 |

### 并发/竞争

| 模块 | 文件 | 热点 |
|---|---|---|
| Graph 缓存 | `pkg/api/graph/service.go:40` | 单 mutex 保护 5 个缓存 |
| 限流器 | `pkg/api/middleware/rate_limit.go:91-98` | map 清理期间锁 |
| Agent 流式 | `pkg/agent/streaming.go:68` | toolResultCh buffer=10 |
| Worker 池 | `pkg/worker/worker.go` | 原子计数 + mutex 扩缩容 |
