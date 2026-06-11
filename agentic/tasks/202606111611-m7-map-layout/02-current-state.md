# 现状分析：M7 地图级确定性布局 P1

## 当前实现位置

- 前端运行时布局仍在 V2 React Flow 与 legacy G6 内，后端没有持久化坐标、社区或布局版本。
- Neo4j 写图入口在 `pkg/graph/neo4j/writer.go`，已有 `writeBatches` 批量 UNWIND 惯例、`EnsureIndexes` 索引入口、增量写入 `WriteIRIncremental`。
- Worker 成功链路在 `pkg/worker/worker.go`，分析成功后 `MarkSuccess`，再异步触发 `InsightsPrebuilder`，失败只记录 warning，不影响 job 成功。
- PG advisory lock 已有 `pkg/coordination/graph_write_limiter.go` 模式，可作为布局 per-project 串行化参考。

## 关键路径

1. Worker 下载源码并分析。
2. IR 写入 Neo4j。
3. Job 标记成功，通知缓存失效。
4. Insights 异步预构建。

P1 需要在第 4 步旁新增 layout 异步预计算，不阻断分析成功。

## 已知问题

- 现有 graph API 默认只取样，不适合全局地图布局；P1 不改 API，仅固化后端坐标。
- Neo4j 中没有 `layout_x/layout_y/community_id/layout_version` 属性，也没有 `(project_id, community_id)` 索引。
- 社区对聚合数据不存在，P2 前端无法直接消费 L1 干线数据。
- Worker 当前成功回调没有直接拿到 `completed_at` 版本，需要成功后重新读取 job 或由 precomputer 自行解析最新版本。

## 影响上下游

- 上游：分析 job 与 Neo4j 写图必须先成功。
- 下游：P2 graph API 可读取节点坐标与社区聚合；当前 P1 不改变 API 行为。
- 风险：百万级图不能整图做力导向或全量边寻路；布局读取、写回、聚合必须分页和批量。
