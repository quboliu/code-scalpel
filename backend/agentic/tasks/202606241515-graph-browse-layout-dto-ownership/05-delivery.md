# 05 交付总结

## 文档信息

- Task ID: 202606241515-graph-browse-layout-dto-ownership
- 需求标题: 收口 GraphBrowse LayoutCommunities DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 任务目标

将 `GraphBrowseReader.LayoutCommunities` 从 `neo4jclient.LayoutCommunitiesData` 迁移到 `pkg/graph/query` 自有 DTO，继续收口 GraphBrowse readmodel seam。

## 2. 实施内容

- 在 `pkg/graph/query/graph_browse.go` 中新增 `LayoutCommunitiesData`、`LayoutCommunityData`、`LayoutCommunityEdgeData`。
- 将 `GraphBrowseReader.LayoutCommunities` 返回类型改为 `*query.LayoutCommunitiesData`。
- 在 `neo4jstore.GraphBrowseAdapter` 中增加 layout DTO mapping。
- 新增 `pkg/graph/query/neo4jstore/layout_adapter.go` 与 mapping 单测。
- 将 `GraphBrowseFake.LayoutData` 和相关测试 fixture 迁移到 query DTO。
- 保持 `LayoutCommunitiesResponse` 不变。

## 3. 验证结果

已通过：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
go test -count=1 ./pkg/api/... ./pkg/agent/...
go build ./cmd/server
git diff --check
```

静态搜索确认：

- `GraphBrowseReader.LayoutCommunities` 不再返回 Neo4j DTO。
- `GraphBrowseFake.LayoutData` 不再使用 Neo4j DTO。
- Neo4j layout DTO 只作为 adapter mapping 输入保留。

## 4. 未处理范围

- `PackageGraphData` 仍在 `GraphBrowseReader.PackageGraph` 中返回 Neo4j DTO。
- `PackageStructureData` 仍在 `GraphBrowseReader.PackageStructure` 中返回 Neo4j DTO。
- Dependabot 安全告警按前序决策暂不处理。
- 未启动服务做人工 HTTP 冒烟。

## 5. 闭环结论

本任务已闭环。GraphBrowse 的 layout communities seam 现在由 `pkg/graph/query` 拥有 DTO；API graph layout response 行为通过测试验证保持不变。下一步应继续迁移 `PackageGraphData` 或 `PackageStructureData`。
