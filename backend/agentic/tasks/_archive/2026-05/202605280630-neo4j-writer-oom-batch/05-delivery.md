# 05 交付总结 — Neo4j writer OOM 批量化

## 文档信息

- Task ID: 202605280630-neo4j-writer-oom-batch
- 日期: 2026-05-28
- 负责人: Claude（实现/验证）+ Codex（只读审查）

## 1. 变更说明

`pkg/graph/neo4j/writer.go` 三处「全项目单事务写」改为 LIMIT-loop 批量（每批
matched 集缩小保证收敛）：

- `recreateEdges` 删旧边 → 新增 `deleteEdgesBatch`，循环删（OOM 现场）
- `detectDeletions` 标记 stale 节点 → 新增 `detectDeletionsBatch`，循环累加
- `cleanupUpsertMarkers` 清 marker → 新增 `cleanupUpsertMarkersBatch`，循环清

新增常量 `bulkMutationBatchSize=10000` 供上述三个轻量 per-row 写（DELETE r /
SET :Deleted / REMOVE marker），单批远低于 3.4 GiB 事务内存、往返减 ~10x；节点
`DETACH DELETE`（`deleteProjectBatch`）保持 `clearBatchSize=1000`（连带删每节点全部
incident 边，高出度不宜放大）。

不改 proto、对外函数签名、调用方。

## 2. 提交

- `52a671f` fix: 三处批量化修 OOM
- `9fd55bb` perf: bulkMutationBatchSize 1000→10000

## 3. 验收结果

| 验收项 | 结果 |
| --- | --- |
| go build/vet/test | 通过 |
| redis（原 OOM 现场）re-queue | **success，无 OOM** |
| redis 生产 Neo4j 边类型 | 旧 12 类 → 17 类（READS/WRITES/DECLARES/INSTANTIATES 等落库） |
| 其它样例（fastapi/tokio/leveldb） | 不回归，均 success |
| codex 只读审查 | 确认语义正确 + 揪出额外隐患 |

详见 04-verification.md。

## 4. 后续 follow-up（codex 审查标记，本次不做）

- `ClearProject` 的 `deleteProjectBatch`：先批量删关系再删节点，避免 DETACH DELETE
  高出度节点单事务关系数超限。
- 补 Entity `(project_id, id)` 唯一约束 + 清历史重复，避免建边 MATCH fan-out。
- （独立）Joern 系 AST 级边粒度导致大项目边量大（redis 215万，91% 是 AST 管道线）
  + 增量 MERGE 写慢 —— 用户决定暂保持现状，见记忆 `joern-edge-granularity-tradeoff`。

## 5. 闭环结论

本任务已闭环。#2 扩边在大项目（redis）上引发的 Neo4j 写 OOM 已修复并真实验证，
redis 重分析成功落 17 类边。
