# 05 修改说明

## 文档信息

- Task ID: `202603100322-graph-write-concurrency-limit`
- 需求标题: Neo4j 图写入限并发
- 日期: 2026-03-10

## 1. 改了什么

- 新增 PostgreSQL advisory lock 驱动的图写入限流器
- worker 在进入 `neo4j.WriteIRWithProgress` 前先获取全局写入许可
- 写图完成后释放许可
- 新增图写入等待时长和当前持有数 metrics
- 新增图写入限并发相关配置项

## 2. 为什么这么改

- 当前图写入阶段完全没有跨 worker 背压
- 多任务同时执行 `ClearProject -> WriteNodes -> WriteEdges` 时，会直接争抢 Neo4j 资源
- 先把全局写入并发上限做出来，可以立刻降低 Neo4j 峰值写入压力

## 3. 改动文件清单

- [graph_write_limiter.go](/home/quboliu/WorkSpace/code-scalpel/pkg/coordination/graph_write_limiter.go)
- [worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go)
- [main.go](/home/quboliu/WorkSpace/code-scalpel/cmd/worker/main.go)
- [config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go)
- [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-write-concurrency-limit/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-write-concurrency-limit/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-graph-write-concurrency-limit/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：
  - `GRAPH_WRITE_MAX_CONCURRENCY`
  - `GRAPH_WRITE_LOCK_NAMESPACE`
  - `GRAPH_WRITE_LOCK_POLL_INTERVAL`
- 接口变更：无业务 API 变更
- 数据库变更：无 schema 变更
- 部署变更：worker 服务新增图写入限并发环境变量

## 5. 风险与回滚

- 风险：
  - 当前等待是轮询获取，不是事件驱动唤醒
  - 默认值设为 `1` 后，写图阶段会被串行化，任务尾部时延可能略有增加
- 回滚方式：
  1. 去掉 worker 中的图写入许可获取与释放
  2. 删除新增配置项
  3. 删除限流器与相关 metrics
  4. 重建并重启 worker

## 6. 已知限制

- 当前限制的是“全局图写入并发数”，不是“单项目图写入串行化”
- 仍未实现图增量更新
- 仍未实现更细粒度的写入队列与优先级调度
