# 需求分析：迁移 FileGraphReader DTO ownership

## 背景

`FileGraphReader` 是文件级 graph 查询的 readmodel seam，但 Interface 仍直接返回 `pkg/graph/neo4j.FileGraphResult`。同时 Graph HTTP 的 `FileGraphResponse` 也直接暴露 `neo4j.FileGraphNode` / `neo4j.FileGraphEdge`。前序切片已收口 Snapshot 和 Catalog DTO ownership，本轮继续把 FileGraph seam 的 DTO 迁到 `pkg/graph/query`。

## 目标

- 在 `pkg/graph/query` 中定义 FileGraph DTO。
- `query.FileGraphReader` 改为返回 query DTO。
- `neo4jstore.FileGraphAdapter` 负责从 Neo4j DTO 映射到 query DTO。
- `memstore.FileGraphFake`、fake 测试和 Graph API file graph readmodel 测试不再 import Neo4j FileGraph DTO。
- `FileGraphResponse` 的 node/edge 类型改为 query DTO，保持 JSON response 字段不变。

## 非目标

- 不修改 Neo4j `GetFileGraph` 查询实现。
- 不修改 file graph HTTP route、query 参数、状态码或 maxExternal 策略。
- 不处理 GraphBrowse、MapGeo、Insight、Raw 等其他 seam。
- 不处理 Dependabot 安全告警。

## 用户故事

- 作为 Graph readmodel 维护者，我希望 FileGraph seam 的 Interface 只暴露 query 层概念，而不是 storage implementation DTO，以便后续替换 storage adapter 时调用方不受影响。
- 作为 Graph API 维护者，我希望 file graph response 的节点/边类型不再来自 storage 包，同时外部 JSON contract 保持不变。

## 输入输出

- 输入：当前 `query.FileGraphReader`、`neo4jstore.FileGraphAdapter`、`memstore.FileGraphFake`、Graph API file graph DTO 和 readmodel tests。
- 输出：query-owned FileGraph DTO、adapter 映射函数、更新后的 fake、API DTO 和测试。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`
- 本任务目录文档

## 约束

- 遵守 AGENTS.md 的分析、设计、实施、验证流程。
- 不改变外部 JSON response。
- 不扩大到其他 readmodel seam。
- 手工编辑使用 `apply_patch`。
- commit message 的 `task:` 字段必须与本任务目录一致。

## 风险

- FileGraph node/edge 字段映射遗漏会导致前端文件级 graph 丢字段。
- `FileGraphResponse` 改用 query DTO 后若 import 处理不当，可能影响同文件其他 DTO。
- API 测试若仍 import Neo4j DTO，会掩盖 seam ownership 没迁干净。

## 验收标准

- `pkg/graph/query/file_graph.go` 不再 import `pkg/graph/neo4j`。
- `pkg/graph/query/memstore/file_graph_fake*.go` 不再 import `pkg/graph/neo4j`。
- `pkg/api/graph/file_graph_readmodel_test.go` 不再 import `pkg/graph/neo4j`。
- `pkg/api/graph/dto.go` 的 `FileGraphResponse` 不再使用 Neo4j FileGraph DTO。
- Neo4j FileGraph DTO 只保留在 `neo4jstore` adapter 和 adapter 映射测试中。
- 相关测试、构建和 diff 检查通过。
