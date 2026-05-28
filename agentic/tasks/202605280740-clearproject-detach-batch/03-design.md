# 03 方案设计 — ClearProject 删边批量化

## 1. 方案

ClearProject 改为**两阶段批量**（沿用 #108 的 LIMIT-loop 模式）：

1. 先循环 `deleteProjectEdgesBatch`（新增）：`MATCH (n:Entity {project_id})-[r]-()
   WITH DISTINCT r LIMIT $limit DELETE r`，每批 `bulkMutationBatchSize=10000` 条
   关系，删到 0（不限 :Deleted / Snapshot，ClearProject 是全清）。
2. 再走原有 `deleteProjectBatch`（节点 `DETACH DELETE`，`clearBatchSize=1000`）：
   此时节点已无边，DETACH DELETE 退化为纯节点删除，单事务有界。

每批匹配集缩小（删掉的边/节点不再命中）→ 收敛。

## 2. 排除：不加 (project_id, id) 唯一约束

codex 另建议加唯一约束防建边 fan-out。**实测排除**：

- 查 live Neo4j：8 组 / 16 个"重复"节点，本质是 **bitemporal 时序版本**——同 id
  一个 `valid_to=NULL 未 Deleted`（当前），一个 `valid_to 已设 + :Deleted`（旧版本，
  redis 重分析时标删）。(project_id, id) 设计上**就不唯一**（是 id+版本）。加唯一
  约束会破坏时序模型，且当前有重复会导致约束创建直接失败。
- fan-out 已被防住：建边 MATCH（recreateEdges create 段）带
  `WHERE NOT source:Deleted AND NOT target:Deleted`，只匹配当前版本，无 fan-out。

故唯一约束不做。

## 3. 变更点

- 新增 `deleteProjectEdgesBatch(ctx, projectID, limit)`。
- `ClearProject` 在节点删除循环前插入边删除循环。
- 不改对外签名、proto。

## 4. 兼容性 / 回滚

- 行为不变（仍是清空项目），只是先删边再删节点、分批。
- 回滚：移除边删除循环 + helper 即可。

## 5. 验证

集成测试 `TestClearProjectHighDegreeE2E`（integration tag，打 live Neo4j）：造 hub
出度 2 万的真实图谱 → ClearProject → 断言 nodes=0/edges=0、无 OOM。
