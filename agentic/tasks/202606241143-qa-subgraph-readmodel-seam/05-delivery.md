# 交付总结：QA subgraph readmodel seam 收口

## 任务目标

将 QA side-panel edge enrichment 与 legacy RAG graph enrichment 的 subgraph 读取从 Graph API service 的 Neo4j 直连迁移到 readmodel seam，继续降低 Graph service 对 `*neo4j.Client` 的直接依赖。

## 实施内容

- 扩展 `query.GraphBrowseReader`，新增 `SubgraphByEntityIDs` 与 `SubgraphByNames`。
- 扩展 `neo4jstore.GraphBrowseAdapter`，委托既有 Neo4j client 方法。
- 扩展 `memstore.GraphBrowseFake`，支持 subgraph fixtures、错误注入、入参记录与顺序无关 key。
- 将 `relayUnifiedQAEvents` 的 edge enrichment 改为调用 `browseReader.SubgraphByEntityIDs`。
- 将 `enrichResponseWithGraph` 的 legacy RAG graph enrichment 改为调用 `browseReader.SubgraphByNames`。
- 更新 QA panel 注释，不再把 subgraph fetcher 绑定到 Neo4j client。
- 新增 fake 测试与 Graph service path 测试。

## 关键决策

采用扩展既有 `GraphBrowseReader` 的方案，而不是新增 QAReader。原因是 project graph、package graph、entity subgraph 和 name-based subgraph 都返回同一类 Graph browse 事实，集中在一个 Interface 更有 locality 和 leverage。

本切片不迁移 `GetGraphSchema`。schema prompt 读取属于 QA prompt 生成能力，和 subgraph graph panel enrichment 不是同一个 seam，下一切片单独处理更清晰。

## 验证结果

已执行并通过：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`

静态搜索确认 `pkg/api/graph` 不再调用 `s.neo4jClient.GetSubgraphByEntityIDs` 或 `s.neo4jClient.GetSubgraphByNames`。

## 未完成项

Graph API 中剩余直接 Neo4j 调用：

- `service.go` 的 `GetGraphSchema`

此外 `analysis_handler.go` 仍读取 `h.service.neo4jClient` 来桥接图谱分析状态/写入相关路径；它不是本轮 Graph readmodel query seam 的直接目标，后续可单独审视。

## 闭环结论

本任务已闭环。QA subgraph 读取已收口到 `GraphBrowseReader` seam，Graph API service 的 Neo4j query 直连继续减少，测试和构建验证通过。
