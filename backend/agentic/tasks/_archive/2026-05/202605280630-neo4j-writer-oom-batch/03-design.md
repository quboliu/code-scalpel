# 03 方案设计 — Neo4j writer OOM 批量化

## 1. 现状（02 浓缩）

`pkg/graph/neo4j/writer.go` 的写路径里，**建边**（`recreateEdges` create 段）和
**全量清项目**（`ClearProject` → `deleteProjectBatch`）已用 batch/LIMIT 循环；但
三处仍是「全项目单事务」反模式：

1. `recreateEdges` delete old edges（单事务 `DELETE r` 全项目边）— redis 实测 OOM 现场
2. `detectDeletions`（单事务 `SET n:Deleted` 标记全项目 stale 节点）
3. `cleanupUpsertMarkers`（单事务 `REMOVE n._created/_modified` 全项目 touched 节点）

codex 审查另指出 P2 隐患（`deleteProjectBatch` DETACH DELETE 高出度节点单事务关系
数可能超 limit；缺 `(project_id,id)` 唯一约束致建边 fan-out）—— 见第 4 节，本次
不修。

## 2. 方案

统一用现有 `deleteProjectBatch` 的 LIMIT-loop 模式（与 driver managed transaction
架构契合；codex 确认 `CALL{}IN TRANSACTIONS` 因需 implicit transaction 不适配）：

每个操作拆成 `xxxBatch(ctx, projectID, limit)`，内部
`MATCH ... WITH n/r LIMIT $limit <写操作> RETURN count(*)`，调用方 `for` 循环到
返回 0。每批写操作后匹配集缩小（`:Deleted` / 删掉的边 / 清掉 marker 的节点不再
命中 WHERE），保证收敛。

复用常量 `clearBatchSize=1000`。redis 215 万边 ≈ 2150 批，每批往返 ~1-13ms，
总计约 10-20s，可接受（codex 建议后续可按实测调到 5k/10k 提速，本次保守用 1000
与现有模式一致）。

## 3. 变更点

- 新增 `deleteEdgesBatch`，`recreateEdges` 的删边改为循环调用。
- 新增 `detectDeletionsBatch`，`detectDeletions` 改为循环累加。
- 新增 `cleanupUpsertMarkersBatch`，`cleanupUpsertMarkers` 改为循环。
- 不改 proto、接口、调用方签名（三个对外函数签名不变）。

## 4. 兼容性 / 回滚 / 后续

- 兼容：对外行为不变（仍是「删完旧边/标记删除/清 marker」），只是分批。
- 回滚：还原三处为单事务版本即可。
- 后续 follow-up（本次不做，codex 标 P1/P2）：
  - `ClearProject` 先批量删关系再删节点，避免 DETACH DELETE 高出度节点单事务超限。
  - 补 `(project_id,id)` 唯一约束 + 清历史重复，避免建边 MATCH fan-out。

## 5. 验证方案

重建 worker-joern 镜像 + recreate joern worker（主仓库执行，--no-deps 不碰 DB）
→ force re-queue redis → 确认 job success + Neo4j redis 边类型达 17 类 → 其余样例
抽查不回归。
