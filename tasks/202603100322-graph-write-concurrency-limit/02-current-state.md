# 02 现状分析

## 文档信息

- Task ID: `202603100322-graph-write-concurrency-limit`
- 需求标题: Neo4j 图写入限并发
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [worker.go](/home/quboliu/WorkSpace/code-scalpel/pkg/worker/worker.go) | worker 主执行链路 |
| [writer.go](/home/quboliu/WorkSpace/code-scalpel/pkg/graph/neo4j/writer.go) | Neo4j 清理与写入逻辑 |
| [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go) | 当前图相关 Prometheus 指标 |

## 2. 当前调用链

```text
worker.executeJob
  -> download source
  -> analyze
  -> progress = 70
  -> neo4j.WriteIRWithProgress
     -> ClearProject
     -> WriteNodes
     -> WriteEdges
```

## 3. 当前实现机制

当前图写入阶段没有任何跨 worker 的协调机制：

- 谁先分析完，谁先写图库
- `ClearProject` / `WriteNodes` / `WriteEdges` 会直接进入 Neo4j
- 多个 worker 可同时写图库

## 4. 已知问题

- 多任务写图库时会相互争用 Neo4j 资源
- 当前项目是“全量清空再重建”，写入成本较高
- 70% 左右的停顿虽然可见，但没有明确区分“在等写入许可”还是“正在写图库”

## 5. 上下游影响

### 5.1 上游

- worker 分析阶段完成后的写图入口

### 5.2 下游

- Neo4j CPU / 事务压力
- 任务完成时延
- observability 页面上的任务进度与图写入指标

## 6. 现状结论

当前图写入阶段完全没有背压。最小可行路径是在 worker 进入 Neo4j 写入前，先通过 PostgreSQL advisory lock 获取有限数量的全局写入许可。
