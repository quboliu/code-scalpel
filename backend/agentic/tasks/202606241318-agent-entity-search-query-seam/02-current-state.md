# 02 现状分析

## 文档信息

- Task ID: 202606241318-agent-entity-search-query-seam
- 需求标题: 收口 Agent 实体搜索 Graph tool 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/agent/tools/search.go`
- `pkg/agent/tools/register.go`
- `pkg/api/agent_runtime_builder.go`
- `pkg/api/graph/unified_qa_panels.go`
- `pkg/graph/neo4j/analysis.go`
- `pkg/graph/query/search.go`
- `pkg/graph/readmodel/model.go`

## 2. 关键路径

1. `pkg/api/agent_runtime_builder.go` 调用 `RegisterGraphTools`。
2. `RegisterGraphTools` 接收 `*neo4j.Client` 并注册 `SearchEntitiesTool{Client: client}`。
3. `SearchEntitiesTool.Execute` 直接调用 `Client.SearchEntities`。
4. Neo4j client 在 `analysis.go` 内按 `name` / `qualified_name` 模糊查询实体并返回 `[]neo4jclient.EntitySummary`。
5. QA panels type switch 识别 `[]neo4jclient.EntitySummary` 并回填 retrieval sources 和 graph nodes。

## 3. 调用链与依赖关系

- Agent tool 层当前仍因为 `search_entities` 知道 Neo4j client。
- `query.SearchReader` 已存在，但语义是 RAG retrieval 的 vector/fulltext/neighbor seam，不包含按实体名查找 ID 的结构化实体搜索。
- `readmodel.Model` 已集中生产 wiring，可继续扩展实体搜索 reader。
- QA panels 使用具体 typed result 做面板重建，不能只改工具返回类型而不改 panels。

## 4. 已知问题

- `search.go` 是 `pkg/agent/tools` 中最后一个 Neo4j direct import。
- 注册器签名保留 Neo4j client，导致 Agent tools composition root 仍有存储 client 参数。
- QA panels 注释与 type switch 仍偏向 legacy Neo4j DTO，与 query DTO 迁移方向不一致。

## 5. 上下游影响

- 上游: API runtime builder、Agent registry、统一 Agent Harness。
- 下游: Neo4j 实体搜索查询、readmodel production wiring、memstore fake、QA panels。
- 外部接口: Agent tool 名称、参数、JSON 字段和 QA panel 行为必须保持兼容。

## 6. 约束与机会

- `query.EntitySummary` 已与 Neo4j `EntitySummary` 字段等价，可作为 `search_entities` 返回 DTO。
- `neo4jstore` 已有 `mapEntitySummaries` helper，可复用映射。
- `SearchReader` 不适合直接扩展，否则会把 RAG retrieval 与 Agent 精确实体搜索混在一个 Interface。

## 7. 现状结论

可以实施。最小安全方案是新增 `query.EntitySearchReader`，迁移 `SearchEntitiesTool`，清理注册器 Neo4j client 参数，并补 QA panels query DTO 兼容。
