# 需求分析

## 背景

GraphBrowse、InsightReader 与 CodeDisplayReader 的 DTO ownership 已收口到 `pkg/graph/query`。继续检查 readmodel seam 时发现 `MapGeoReader` 的 `MapGeoFacts` 仍暴露 `pkg/graph/neo4j` 的 `ProjectSymbol` 与 `RelEdge`，并扩散到 Map GeoJSON builder、Map Symbol Layout 和相关测试。

## 目标

- 将 Map GeoJSON 所需的 symbol 与 relation edge DTO 改为 query-owned 类型。
- 将 Neo4j `ProjectSymbol` / `RelEdge` 到 query DTO 的映射集中在 `pkg/graph/query/neo4jstore` adapter 内。
- 让 API Map GeoJSON builder、Map Symbol Layout 和 memstore fake 不再依赖 Neo4j symbol/rel DTO。
- 保持 Map GeoJSON response schema、布局算法、路由算法与可视化语义不变。

## 非目标

- 不修改 Neo4j symbol/rel 查询。
- 不修改 GeoJSON feature schema、坐标投影、symbol layout、road bundling 或 route 算法。
- 不处理 CodeDisplay 之外的 Neo4j 源实现内部类型。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Map GeoJSON readmodel 的开发者，我希望 MapGeoReader 的 interface 只暴露 query seam 自有类型，使 API 层、layout 纯函数和 fake 测试不需要认识 Neo4j DTO。

## 输入输出

- 输入：`projectID`。
- 输出：`MapGeoFacts`，包含 layout result、按文件分组的 project symbols、symbol relation edges 和 membership map。
- 外部 HTTP 输出保持现有 Map GeoJSON 不变。

## 影响范围

- `pkg/graph/query/map_geo.go`：新增 query-owned symbol/edge DTO，修改 `MapGeoFacts`。
- `pkg/graph/query/neo4jstore/map_geo_adapter.go`：新增 Neo4j DTO 到 query DTO 的映射。
- `pkg/graph/query/neo4jstore/map_geo_adapter_test.go`：更新并覆盖字段保持。
- `pkg/api/graph/map_geojson.go`：builder 入参与内部字段访问改为 query DTO。
- `pkg/api/graph/map_symbol_layout.go`：symbol layout 入参改为 query DTO。
- `pkg/api/graph/map_geojson_test.go`：测试夹具切换到 query DTO。

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 不改变 HTTP route、GeoJSON schema 或布局算法。
- 映射测试必须覆盖 symbol 字段和 relation edge 字段。
- 提交 message 必须包含一致的 `task:`。

## 风险

- `ProjectSymbol` 字段漏映射会导致符号房间位置、LOC、kind 或排序错误。
- `RelEdge` 字段名迁移若不完整，会导致 degree 统计、intra/cross routing 或 relEdge feature 丢失。

## 验收标准

- `MapGeoFacts.SymbolsByFile` 使用 query-owned `ProjectSymbol`。
- `MapGeoFacts.RelEdges` 使用 query-owned relation edge DTO。
- API Map GeoJSON builder、Map Symbol Layout 和相关测试不再 import Neo4j symbol/rel DTO。
- `neo4jstore` adapter 有 symbol/edge 字段保持测试。
- 目标测试、宽范围 API/agent 测试、server 构建与 diff 检查通过。
