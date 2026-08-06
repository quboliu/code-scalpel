# 需求分析：agent graph tools readmodel wiring 收口

## 背景

上一切片 `202606241025-graph-readmodel-search-seam` 已新增 `pkg/graph/readmodel` Module，并把 QA/RAG 的 `SearchReader` 生产装配从 API runtime 与 RAG pipeline 收口出来。

当前 `pkg/agent/tools/register.go` 里仍有 3 个已经 typed seam 化的 graph tools 直接构造 `neo4jstore` Adapter：

- `GraphStatisticsTool` → `query.InsightReader`
- `FindAllPathsTool` → `query.TraversalReader`
- `ExecuteCypherTool` → `query.RawReader`

这让 agent tools 仍知道 Neo4j Adapter 构造细节，削弱 Graph read-model Module 的 Locality。

## 目标

- 扩展 `pkg/graph/readmodel`，让它集中提供 `InsightReader`、`TraversalReader`、`RawReader`。
- 让 `pkg/agent/tools.RegisterGraphTools` 通过 read-model Interface 获取 typed readers，不再自行构造 `neo4jstore` Adapter。
- 保持旧 Neo4j-client 工具的注册与行为不变。
- 保持工具数量、工具名称、ToolDefinition shape 不变。

## 非目标

- 不重写仍直接依赖 `*neo4j.Client` 的旧 graph tools。
- 不迁移 MCP、Graph HTTP service、worker 里的 raw/cfg 装配。
- 不改变任何 agent tool 的公开名称、参数或返回结构。
- 不改数据库 schema、HTTP contract 或前端行为。

## 用户故事

- 作为维护者，我希望已有 typed query seam 的 agent tools 不再各自知道 Neo4j Adapter，这样后续替换 graph read-model Adapter 时只改 readmodel Module。
- 作为测试维护者，我希望 graph tools registry 可以使用 fake readers 完成注册和 shape 测试，不需要真实 Neo4j。

## 输入输出

- 输入：现有 `query.InsightReader`、`query.TraversalReader`、`query.RawReader` Interface 与 Neo4j Adapter。
- 输出：扩展后的 readmodel facade，以及改为依赖 readmodel Interface 的 graph tools registration。

## 影响范围

- `pkg/graph/readmodel`
- `pkg/agent/tools/register.go`
- `pkg/agent/tools/register_test.go`
- `pkg/api/agent_runtime_builder.go`
- `pkg/api/router.go`

## 约束

- `pkg/agent/tools` 不应 import `pkg/graph/readmodel` 具体包，只依赖自身定义的小 Interface 和 `pkg/graph/query` 的 typed readers。
- 本切片只迁移已有 typed readers；未有 typed seam 的旧工具继续保留 Neo4j client。
- 任务必须单独提交、单独验证。

## 风险

- 改 `RegisterGraphTools` 签名会影响注册测试和 API runtime wiring。
- 若 readmodel 缺少某个 reader，工具执行可能从 nil panic 变成显式错误；需要保持注册 shape 测试通过。
- 这仍只是 Graph read-model 主线的一部分，Graph HTTP service 和 MCP 的 Adapter 泄露仍存在。

## 验收标准

- `pkg/agent/tools/register.go` 不再 import `pkg/graph/query/neo4jstore`。
- `GraphStatisticsTool`、`FindAllPathsTool`、`ExecuteCypherTool` 从 readmodel Interface 获取 readers。
- `pkg/graph/readmodel.NewNeo4j` 统一创建 Search/Insight/Traversal/Raw readers。
- `go test` 与 server build 通过。
