# 05 交付总结

## 文档信息

- Task ID: 202606241458-knowledge-query-dto-ownership
- 需求标题: 收口 Knowledge readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

把 Cards UA KnowledgeGraph facts seam 从 `neo4jclient.GraphData` 迁移到 `pkg/graph/query` 自有 DTO，继续减少 API graph 和 memstore fake 对 Neo4j storage DTO 的直接依赖。

## 2. 实施内容

- 在 `pkg/graph/query/knowledge.go` 新增 `GraphData`、`GraphNode`、`GraphEdge`。
- 将 `KnowledgeReader.ReadKnowledgeFacts` 返回类型改为 `*query.GraphData`。
- 在 `neo4jstore.KnowledgeAdapter` 中新增 DTO mapping，保留 node/edge properties。
- 将 `memstore.KnowledgeFake` 和相关测试 fixture 迁移到 query DTO。
- 将 `graphResponseFromKnowledgeFacts` 改为接收 query DTO，并局部转换为现有 `GraphResponse`。
- 新增 `knowledge_adapter_test.go` 覆盖 mapping 字段保真。

## 3. 验证结果

已通过：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
go test -count=1 ./pkg/api/... ./pkg/agent/...
go build ./cmd/server
git diff --check
```

静态搜索确认：

- `pkg/graph/query/knowledge.go` 不再导入 Neo4j DTO。
- `memstore.KnowledgeFake` 不再导入 Neo4j DTO。
- `neo4jclient.GraphData` 只作为 Neo4j Knowledge adapter 的输入 DTO 存在。

## 4. 未处理范围

- `GraphBrowseReader` 仍返回 Neo4j `GraphData` / package graph / layout DTO，这是后续较大切片。
- `GraphResponse.Edges []neo4j.Edge` 仍保留，避免本轮牵动 DomainGraph / CodeGraph / GraphBrowse。
- Dependabot 安全告警按前序决策暂不处理。
- 未启动服务做人工 HTTP 冒烟。

## 5. 闭环结论

本任务已闭环。Knowledge readmodel seam 现在由 `pkg/graph/query` 拥有 DTO；Neo4j DTO 知识集中在 `neo4jstore.KnowledgeAdapter`。Cards UA KnowledgeGraph 的 stable ID、layout version 和 edge properties 行为通过测试验证保持不变。
