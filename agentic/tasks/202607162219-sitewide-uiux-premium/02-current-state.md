# 02 现状分析：全站 UI/UX 商业化精修（后端切片）

- **task-id**：202607162219-sitewide-uiux-premium

## 限流现状

`pkg/api/router.go` 为三个 observability 快照端点共用 `observability_overview` 桶，稳态为 `0.2 rps`、burst 为 `6`。一次仪表盘水合会合法并发请求 overview、agent 与 profile-cards 三个端点；连续切换两个页面便耗尽 burst，之后的真实请求收到 429。

## 图谱查询现状

`pkg/graph/neo4j/client.go` 的 `EnsureIndexes` 已有复合索引 `(project_id, id)`，但按 `project_id` 单字段过滤的 schema/统计查询无法依赖该复合索引。live 数据库约 339 万个 `Entity` 节点时，端到端实测约 5193ms。

## 影响范围

- 限流：只影响 observability 读端点的瞬时容量；稳态速率与键策略保持不变。
- 索引：只增加 `Entity.project_id` 在线索引，不修改节点、关系或查询结果。
