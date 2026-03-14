# 03 方案设计

## 文档信息

- Task ID: `202603100658-graph-insights-group-aggregation-optimization`
- 需求标题: 图谱洞察分组聚合查询二阶段优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 设计目标

- 把 package / library / file 三类洞察从“分组后回查”改成“边聚合派生”

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 微调现有 Cypher | 改动小 | 提升有限 | 否 |
| B | 统一改成 group entity count + grouped edge stats + Go 侧拼装 | 查询结构更轻，易复用 | 服务侧代码变多 | 是 |
| C | 完全下沉到分析阶段写死结果 | 性能最好 | 影响链路更大 | 否 |

## 3. 最终方案

- 对 library/package/file 三类洞察统一走两类基础统计：
  - group entity count
  - grouped edge stats
- grouped edge stats 一次性返回:
  - source_group
  - target_group
  - relation_type
  - count
- 在 Go 侧合并出:
  - incoming_calls
  - outgoing_calls
  - references
  - entity_count
  - score

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 新增 grouped aggregation reader | 读取 group counts 和 edge stats |
| 代码 | 删除三类重查询依赖 | library/package/file 不再走 collect/unwind 重逻辑 |
| 代码 | Go 侧组装热点结果 | 统一排序和截断 |

## 5. 兼容性影响

- 对外接口兼容
- 前端无需改动
- snapshot 机制继续复用

## 6. 回滚方案

1. 回退 `pkg/graph/neo4j/client.go` 的 group aggregation 逻辑
2. 重建 `server`

## 7. 验证方案

- 重建 `server`
- 对真实项目测首次构建时长
- 核对 library/package/file 三类榜单仍返回有效数据

## 8. 设计结论

- 是否可实施: 是
- 实施重点:
  - 保持 group 推导规则一致
  - 把复杂度从 Neo4j 子查询转移到 Go 侧聚合
