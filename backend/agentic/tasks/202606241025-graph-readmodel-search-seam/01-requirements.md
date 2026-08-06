# 需求分析：Graph read-model SearchReader seam 收口

## 背景

`docs/architecture/refactor-scope-2026-06-24.md` 已把 Graph read-model seam 列为后端重构主线之一：当前 `pkg/graph/neo4j` 与 `pkg/graph/query/neo4jstore` 仍被多个上层 Module 直接知道，Neo4j Adapter 泄露到 API runtime、RAG pipeline、MCP、agent tools 等调用点。

本切片只处理 QA/RAG 的 SearchReader 生产装配，作为 Graph read-model seam 的第一层收口。

## 目标

- 新增一个 `pkg/graph/readmodel` Module，集中生产 read-model Adapter 装配。
- 让 `pkg/rag.Pipeline` 不再自己构造 `neo4jstore.NewSearchAdapter`，改为接收 `query.SearchReader`。
- 让 `pkg/api/agent_runtime_builder.go` 的 Unified QA runtime 不再直接 import `neo4jstore`，改为依赖 `query.SearchReader` Interface。
- 保持现有 Unified QA、`hybrid_retrieve` tool、legacy RAG pipeline 的行为不变。

## 非目标

- 不迁移 Graph HTTP handler 内所有 Neo4j 读路径。
- 不迁移 MCP、artifact、lexicon、worker 的 Neo4j 依赖。
- 不改 Cypher 查询语义、RRF 融合算法、embedding provider 行为。
- 不改数据库 schema、HTTP contract 或前端行为。

## 用户故事

- 作为维护者，我希望 QA/RAG 只依赖 graph query Interface，而不是到处知道 Neo4j Adapter，这样后续替换查询实现或加测试假件时只改一个装配点。
- 作为后续重构者，我希望生产 Adapter 的 wiring 有一个 canonical 入口，避免每个调用点自己 new `neo4jstore`。

## 输入输出

- 输入：现有 Neo4j client、现有 `query.SearchReader` Interface、现有 `neo4jstore.SearchAdapter`。
- 输出：新的 readmodel Module，以及改为从 readmodel 取得 `SearchReader` 的 RAG/QA wiring。

## 影响范围

- `pkg/graph/readmodel`
- `pkg/rag/pipeline.go`
- `pkg/api/router.go`
- `pkg/api/agent_runtime_builder.go`
- 少量测试与注释更新

## 约束

- 必须复用现有 `pkg/graph/query` Interface，不重新定义重复 Interface。
- `neo4jstore` 仍是生产 Adapter，不在本切片删除。
- 改动必须保持小步提交，不能和 Graph API 大迁移混合。

## 风险

- `rag.NewPipeline` 签名变化可能漏改调用点。
- 如果 `SearchReader` wiring 传 nil，`HybridRetriever.Retrieve` 会在实际执行时失败；本切片应确保生产路径继续传入非 nil reader。
- 新 readmodel Module 过薄，必须用后续切片继续承接 Traversal/Insight/Raw/CFG 的装配，才会形成更强 Locality。

## 验收标准

- `pkg/api/agent_runtime_builder.go` 不再 import `pkg/graph/query/neo4jstore`。
- `pkg/rag/pipeline.go` 不再 import `pkg/graph/query/neo4jstore`。
- QA/RAG 的生产 SearchReader 由 `pkg/graph/readmodel` 提供。
- 相关 Go 测试与 server build 通过。
