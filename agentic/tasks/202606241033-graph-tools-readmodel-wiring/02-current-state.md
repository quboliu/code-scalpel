# 现状分析：agent graph tools 仍有 Adapter 构造泄露

## 当前实现位置

- `pkg/graph/readmodel/model.go` 目前只提供 `SearchReader()`。
- `pkg/graph/query/insight.go`、`traversal.go`、`raw.go` 已有 typed Interface。
- `pkg/graph/query/neo4jstore` 下已有 `NewInsightAdapter`、`NewTraversalAdapter`、`NewRawAdapter`。
- `pkg/graph/query/memstore` 下已有对应 fake readers。
- `pkg/agent/tools/register.go` 注册 graph tools 时直接调用：
  - `neo4jstore.NewInsightAdapter(client)`
  - `neo4jstore.NewTraversalAdapter(client)`
  - `neo4jstore.NewRawAdapter(client)`

## 关键路径

1. `pkg/api/router.go` 创建 `graphReadModel := readmodel.NewNeo4j(r.neo4jClient)`。
2. `pkg/api/agent_runtime_builder.go` 创建 ToolRegistry。
3. `agenttools.RegisterGraphTools(...)` 注册所有 graph tools。
4. 部分 advanced tools 已依赖 `pkg/graph/query` Interface，但 reader 仍在 `RegisterGraphTools` 内部构造。

## 已知问题

- `pkg/agent/tools/register.go` 仍 import `neo4jstore`，说明 Adapter 构造知识继续留在 agent tools Module。
- `readmodel.Model` 只有 SearchReader，无法承接已存在的 Insight/Traversal/Raw typed seams。
- register tests 目前用 nil Neo4j client 只测 shape；迁移后应显式传 fake readmodel，让 Interface test surface 更清楚。

## 影响上下游

- 上游：router 已经创建 readmodel，可复用。
- 中游：agent runtime builder 需要把 readmodel 传入 graph tools registration。
- 下游：GraphStatistics/FindAllPaths/ExecuteCypher 工具仍拿同样的 typed readers，工具公开行为不应变化。

## 当前不处理的问题

- `ListPackagesTool`、`GetEntityDetailTool`、`SearchEntitiesTool` 等仍直接依赖 `*neo4j.Client`。
- Graph HTTP service 里的 `RawReader`/`CFGReader` 装配仍待后续迁移。
- MCP 的 raw Cypher Adapter 构造仍待后续迁移。
