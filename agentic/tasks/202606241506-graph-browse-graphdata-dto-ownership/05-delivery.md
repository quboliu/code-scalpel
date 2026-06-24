# 05 交付总结

## 文档信息

- Task ID: 202606241506-graph-browse-graphdata-dto-ownership
- 需求标题: 收口 GraphBrowse GraphData DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

将 GraphBrowseReader 的基础 graph data 方法从 `neo4jclient.GraphData` 迁移到 `pkg/graph/query` 自有 `GraphData`，继续降低 API graph、QA panels 和 memstore fake 对 Neo4j storage DTO 的直接依赖。

## 2. 实施内容

- 将 `GraphBrowseReader.ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 返回类型改为 `*query.GraphData`。
- 将 Neo4j graph DTO mapping 抽到 `pkg/graph/query/neo4jstore/graph_data_adapter.go`。
- 更新 `GraphBrowseAdapter`，对 project graph 和 subgraph 查询结果做 DTO mapping。
- 更新 `GraphBrowseFake` 及相关测试 fixture，project/subgraph 数据改用 query DTO。
- 更新 `Service.GetProjectGraph`，通过 query graph projection helper 转成现有 `GraphResponse`。
- 更新 legacy QA graph enrichment 和 unified QA panel subgraph fetcher，统一使用 query DTO。
- 将 query graph → API graph 的通用转换 helper 移到 `pkg/api/graph/query_graph_projection.go`。

## 3. 验证结果

已通过：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
go test -count=1 ./pkg/api/... ./pkg/agent/...
go build ./cmd/server
git diff --check
```

静态搜索确认：

- GraphBrowse 三个基础 GraphData 方法及 fake maps 不再使用 `neo4jclient.GraphData`。
- Neo4j GraphData 仅作为 adapter mapping 输入保留。

## 4. 未处理范围

- `LayoutCommunitiesData` 仍在 `GraphBrowseReader` 中返回 Neo4j DTO。
- `PackageGraphData` 与 `PackageStructureData` 仍在 `GraphBrowseReader` 中返回 Neo4j DTO。
- `GraphResponse.Edges []neo4j.Edge` 与 `QAGraphData` 公共响应结构未改。
- Dependabot 安全告警按前序决策暂不处理。
- 未启动服务做人工 HTTP/SSE 冒烟。

## 5. 闭环结论

本任务已闭环。GraphBrowse 的基础 project graph/subgraph seam 已使用 query-owned `GraphData`；ProjectGraph API、legacy QA graph enrichment 和 unified QA side-panel graph enrichment 均通过测试验证。下一步应继续迁移 GraphBrowse 的 `LayoutCommunitiesData` 或 package graph DTO。
