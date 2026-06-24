# 02-现状分析：benchmark 实施前现状

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline
> main HEAD：`dadcf8c`

---

## 1. 已落地（设计层）

| 项 | 文件 | 状态 |
|---|---|---|
| Perf overview | `docs/engineering/perf/0001-perf-benchmark-overview.md` | ✅（E2E + Storage 推 v1.2）|
| API loadtest | `docs/engineering/perf/0002-api-loadtest.md` | ✅（k6 demo payload + SLO baseline 流程）|
| Worker throughput | `docs/engineering/perf/0003-worker-throughput-benchmark.md` | ✅ |
| Neo4j query bench | `docs/engineering/perf/0004-neo4j-query-benchmark.md` | ✅ |
| Metrics catalog | `docs/engineering/perf/0005-metrics-catalog.md` | ✅（§4.0 任务归属表 18 项 v1.1 新增）|
| Agent eval harness | `scripts/agent-eval/*` | ✅（W1 合 main）|

## 2. 未落地（W2 P0.4 任务）

| 项 | 现状 | W2 任务 |
|---|---|---|
| 18 项 v1.1 metric in `pkg/metrics/` | ❌ 仅文档定义 | 实施 |
| k6 demo 真跑 | ❌ payload 修了但脚本未落 scripts/perf/api/ | 实施 |
| Worker bench binary | ❌ cmd/bench-worker/ 不存在 | 实施 |
| Neo4j read bench | ❌ cmd/bench-neo4j/ 不存在 | 实施 |
| `benchmark_runs` 表 schema | ❌ migration 不存在 | 实施 |
| `slo.yaml` PR-gate 阈值 | ❌ 0002 §6 step 6 引用 scripts/perf/api/slo.yaml 但文件不存在 | 实施 |

## 3. 现有 metrics 模块

```
pkg/metrics/
  ├── metrics.go       # 主入口 + 全局 registry
  ├── cache.go         # cache subsystem
  ├── space.go         # space subsystem
  ├── ...
```

按 catalog 应该追加：
- `worker.go` 增 fingerprint 3 项 + lock heartbeat 2 项（来自 ADR-0005 §4.6.3）
- `graph.go`（new）：3 项 graph nodes/edges/errors
- `agent.go` 增 2 项 graph_first ratio + tool calls per session
- `mcp.go`（new）：3 项 MCP invocations
- `http.go` 增 2 项 response/request size
- 其它（generation tokens / storage db_open_connections / catalog version 等）3 项

合计 18 项（与 catalog §4.0 一致）。

## 4. 依赖

- 18 项 metric 已在 catalog 文档中明确定义（label + type），可直接 Go 代码翻译
- k6 binary 在 docker-compose stack 可用（待确认）
- gin demo + Neo4j docker-compose 起后可跑 bench
- `benchmark_runs` 表设计参考 0002 §6（schema 待 W2 在 migration 文件落地）
