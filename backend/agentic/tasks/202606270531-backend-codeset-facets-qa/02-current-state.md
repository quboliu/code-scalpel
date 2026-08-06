# 现状分析

## 项目列表

- `pkg/api/project/handler.go` 的 `List` 只解析 `page`、`page_size`、`include_public` 和 `q`。
- `pkg/api/project/service.go` 的 `ListWithQuery` 基于 `projects` 表 owner-scope 查询，`q` 只匹配 `LOWER(name) LIKE`，排序固定 `created_at DESC`。
- `pkg/api/project/dto.go` 的 `ProjectResponse` 只有 10 个基础字段，无法承载分析状态和 facet 聚合。
- `jobs` 表已有 `job_type`、`status`、`completed_at`，可以按项目取最新 `code_analysis` job 推导 `analysis_status/analyzed_at`。
- `project_file_fingerprints` 模型已存在并被 worker 使用，可聚合 file_count、languages、has_tests；但 server AutoMigrate 当前没有列入该模型。
- `graph_insight_snapshots` 存储 `/graph/insights` payload，可读 `summary`、`hot_libraries`、`entry_functions`、`cross_package_calls`、`cyclic_packages` 作为列表富字段来源。没有快照时可返回空统计。

## 图谱 id 桥

- `GET /projects/:id/graph/file` 通过 `pkg/graph/neo4j/client.go:GetFileGraph` 查询 `elementId(n) AS eid`，DTO 的 `id` 是 Neo4j element id。
- analysis API 的 callers/entity detail 走 `pkg/graph/neo4j/analysis.go`，用 `n.id` stable id 查询。
- `query.FileGraphNode` 和对应 Neo4j adapter 目前没有 stable id 字段，导致前端只有 element id。
- `GetFileDeclarations` 当前通过 `File -[:DECLARES]-> Entity` 且 `f.file ENDS WITH $filePath` 匹配；如果 `File.file` 和前端传入路径不完全对应，可能返回空。

## QA 英文吞空格

- JSON QA 的 unified 路径在 `askQuestionUnifiedJSON` 中折叠 SSE `delta`。
- `eventDataString` 会对字符串执行 `strings.TrimSpace`，当 runner 按 token 流式发出 `" is"`、`" a"` 这类 delta 时，前导空格被删除，英文词边界丢失。
- SSE 路径本身直接发送 delta，没有经过该 trim，因此主要影响 JSON 响应的答案聚合。

## 测试入口

- 项目列表已有 `pkg/api/project/service_test.go` 和 `dto_test.go`，可以扩展 sqlite 单测覆盖过滤/排序和 DTO shape。
- 图谱 readmodel 已有 `pkg/api/graph/file_graph_readmodel_test.go`、`analysis_readmodel_test.go`、`unified_qa_test.go` 等 seam，适合补 QA 和 id 桥单测。
- Neo4j 查询字符串行为可用 adapter 映射单测覆盖 DTO 字段传播；真实 Neo4j 验证不作为本切片必需前置。
