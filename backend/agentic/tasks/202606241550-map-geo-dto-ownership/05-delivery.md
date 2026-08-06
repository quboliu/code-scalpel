# 交付总结

本轮完成 MapGeoReader DTO ownership 收口：`MapGeoFacts.SymbolsByFile` 已改为 `query.ProjectSymbol`，`MapGeoFacts.RelEdges` 已改为 `query.SymbolRelationEdge`。Neo4j `ProjectSymbol` / `RelEdge` 只在 `pkg/graph/query/neo4jstore` adapter 内被读取、转换和测试。API Map GeoJSON builder、Map Symbol Layout 和相关测试夹具已切换到 query DTO，GeoJSON response schema 与布局/路由算法保持不变。

新增并更新 adapter 测试，覆盖 symbol grouping、symbol 字段保持和 relation edge 字段保持。目标测试、宽范围 API/agent 测试、server 构建和 diff whitespace 检查均已通过。

本任务已闭环。建议下一轮继续用静态搜索找剩余 query seam 的 Neo4j DTO 泄漏点，并优先处理最靠近 API/service 的 seam。
