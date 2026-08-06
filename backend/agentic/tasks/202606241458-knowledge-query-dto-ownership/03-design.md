# 03 方案设计

## 文档信息

- Task ID: 202606241458-knowledge-query-dto-ownership
- 需求标题: 收口 Knowledge readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 提升 `KnowledgeReader` 模块深度：调用方只知道 Knowledge facts interface，不知道 Neo4j DTO。
- 保持 KnowledgeGraph response、cache key、semantic assets merge 行为不变。
- 让 adapter mapping 成为唯一知道 storage DTO 的地方，提高 locality。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 `query` 包定义基础 `GraphData` / `GraphNode` / `GraphEdge`，KnowledgeReader 返回 query DTO | ownership 清晰；未来 GraphBrowse 可复用；迁移范围可控 | 需要新增 mapping 与转换 helper | 是 |
| B | 定义 `KnowledgeFacts` 专用 DTO | 命名更窄，短期语义清楚 | 后续 GraphBrowse 还要再定义同形 DTO，重复度高 | 否 |
| C | 直接修改 API `GraphResponse` 改用 query Edge | 可进一步去 Neo4j DTO | 牵动 DomainGraph、GraphBrowse、CodeGraph，超出本轮边界 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/graph/query/knowledge.go` 定义 query-owned `GraphData`、`GraphNode`、`GraphEdge`。
- `KnowledgeReader.ReadKnowledgeFacts` 返回 `*query.GraphData`。
- `neo4jstore.KnowledgeAdapter` 从 `neo4j.GraphData` 映射为 `query.GraphData`。
- `memstore.KnowledgeFake` 改用 `map[string]*query.GraphData`。
- `graphResponseFromKnowledgeFacts` 接收 query DTO，并在 API 层转换为现有 `GraphResponse`。

### 3.2 选择理由

- Knowledge facts 的 interface 是一个真实 seam：production adapter 与 fake adapter 都会实现它。
- Neo4j storage DTO 知识集中在 adapter，API graph 和测试 fake 获得更好的 locality。
- 不改全局 `GraphResponse`，避免把 GraphBrowse 等较大切片卷入本轮。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | query graph facts DTO 与 KnowledgeReader 签名 | AFK | — | US-1 | `go test ./pkg/graph/query/...` |
| S-2 | Neo4j adapter mapping 与 fake adapter 迁移 | AFK | S-1 | US-1, US-3 | adapter/fake 单测 |
| S-3 | API KnowledgeGraph 转换迁移 | AFK | S-1 | US-2 | `go test ./pkg/api/graph` |
| S-4 | 回归验证与闭环 | AFK | S-1~S-3 | 全部 | API/agent 回归、server build、diff check |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `KnowledgeReader` 返回 query DTO | 移除 query seam 对 Neo4j DTO 的依赖 |
| 代码（adapter） | Neo4j Knowledge adapter 增加 mapping | storage DTO 不再穿透 seam |
| 代码（fake/test） | KnowledgeFake 和测试 fixture 使用 query DTO | 测试 surface 与 production seam 对齐 |
| 接口 | HTTP response 不变 | Go 内部 interface 变化 |
| 配置 | 无 | 无配置变化 |
| 部署 | 无 | 无部署脚本变化 |
| 文档 | 任务闭环文档 | 记录分析、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变化。
- 请求: 无变化。
- 响应: 无 JSON 变化。
- 兼容性: Go 内部 `query.KnowledgeReader` 返回类型由 Neo4j DTO 改为 query DTO。

### 6.2 数据结构变更

- 新增 query-owned graph facts DTO：
  - `GraphData{Nodes []GraphNode, Edges []GraphEdge}`
  - `GraphNode{ID, Type, Name, Properties}`
  - `GraphEdge{Source, Target, Type, Properties}`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP JSON 不变。
- 前端兼容: Cards UA KnowledgeGraph 输出不变。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Mapping 漏掉 `Properties` | layout_version 或 edge metadata 丢失 | mapping 单测覆盖 node/edge properties | `pkg/graph/query/neo4jstore` 测试 |
| GraphResponse 转换错误 | KnowledgeGraph 节点或边 ID 变化 | 保留 stable ID 测试并迁移 fixture | `pkg/api/graph` 测试 |
| 类型名 GraphData 影响 GraphBrowse 决策 | 后续通用迁移需要复用或调整 | 本轮文档记录边界，后续 GraphBrowse 单独切片 | 后续 readmodel static search |

## 9. 回滚方案

### 9.1 回滚条件

- KnowledgeGraph API 测试出现无法接受的行为变化。
- `KnowledgeReader` adapter mapping 导致字段丢失。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重新运行 API graph 和 query adapter 测试。
3. 若已部署，回退到上一镜像或上一 commit。

### 9.3 回滚影响

- 只影响内部 Go DTO ownership，不涉及数据或配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`

### 10.3 冒烟验证

- 本轮不启动服务；通过 API graph 测试覆盖 KnowledgeGraph contract。

### 10.4 监控观察点

- 无新增运行时监控。后续人工冒烟可观察 KnowledgeGraph response 的 nodes/edges/layout version。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Knowledge facts seam 和直接转换路径。
- 需补充事项: 后续继续处理 GraphBrowse 的更大 DTO ownership 切片。
