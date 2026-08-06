# 需求分析：Graph HTTP service readmodel wiring 收口

## 背景

前两个 Graph read-model 切片已经完成：

- `202606241025-graph-readmodel-search-seam`：QA/RAG 的 `SearchReader` 装配收口到 `pkg/graph/readmodel`。
- `202606241033-graph-tools-readmodel-wiring`：agent graph tools 的 `InsightReader`、`TraversalReader`、`RawReader` 装配收口到 `pkg/graph/readmodel`。

当前 `pkg/api/graph/service.go` 中仍有 3 个 `RawReader` 调用点和 1 个 `CFGReader` 调用点直接 new `neo4jstore` Adapter。Graph HTTP service 仍知道生产 Adapter 的构造细节。

## 目标

- 扩展 `pkg/graph/readmodel`，统一提供 `CFGReader`。
- 让 `pkg/api/graph.Service` 通过 read-model Interface 获取 `RawReader` 与 `CFGReader`。
- 移除 `pkg/api/graph/service.go` 对 `pkg/graph/query/neo4jstore` 的直接 import。
- 保持 `ExecuteQuery`、RAG Cypher 执行、legacy text-to-Cypher QA、`GetFunctionCFG` 行为不变。

## 非目标

- 不拆分 `pkg/api/graph/service.go` 大文件。
- 不重写 Graph HTTP service 的业务查询。
- 不迁移 MCP、worker、artifact、lexicon 的 Neo4j 依赖。
- 不改 HTTP route、DTO、数据库 schema 或前端行为。

## 用户故事

- 作为维护者，我希望 Graph HTTP service 不再知道 Neo4j Adapter 构造，这样 graph read-model Adapter 替换时只改 `pkg/graph/readmodel`。
- 作为测试维护者，我希望 Graph service 可以通过 fake readers 做 wiring 测试，而不是依赖真实 Neo4j 或直接构造生产 Adapter。

## 输入输出

- 输入：现有 `query.RawReader`、`query.CFGReader` Interface 与 `readmodel.Model`。
- 输出：Graph service 通过注入的 read-model readers 执行 raw Cypher 与 CFG 查询。

## 影响范围

- `pkg/graph/readmodel`
- `pkg/graph/query/memstore`
- `pkg/api/graph/service.go`
- `pkg/api/graph/*_test.go`
- `pkg/api/router.go`

## 约束

- `pkg/api/graph` 只依赖 `pkg/graph/query` Interface，不直接依赖 `neo4jstore`。
- router 作为 composition root 继续创建生产 `readmodel.Model`。
- 缺少 readmodel 时应返回清晰错误，不应 nil panic。

## 风险

- `NewService` 现有测试大量传 nil Neo4j client，新增 readmodel 字段不能破坏这些测试。
- 若 router 忘记注入 readmodel，raw Cypher/CFG 路径会返回配置错误；必须在 router wiring 中注入。
- 这仍只是 Graph read-model 主线的一部分，Graph service 其他 Neo4j client 读路径仍待后续迁移。

## 验收标准

- `pkg/api/graph/service.go` 不再 import `pkg/graph/query/neo4jstore`。
- `readmodel.NewNeo4j` 统一创建 `CFGReader`。
- `ExecuteQuery`、RAG Cypher、legacy QA Cypher、`GetFunctionCFG` 走注入 reader。
- 相关测试、server build 和 cmd build 通过。
