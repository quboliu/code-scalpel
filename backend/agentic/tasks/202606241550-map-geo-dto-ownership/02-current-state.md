# 现状分析

## 当前实现位置

- `pkg/graph/query/map_geo.go` 的 `MapGeoFacts` 使用 `map[string][]neo4jclient.ProjectSymbol` 与 `[]neo4jclient.RelEdge`。
- `pkg/graph/query/neo4jstore/map_geo_adapter.go` 读取 Neo4j symbols/relEdges 后直接写入 query facts。
- `pkg/api/graph/map_geojson.go` 的 `buildMapGeoJSON` 与 `buildRooms` 直接使用 `csneo4j.ProjectSymbol` / `csneo4j.RelEdge`。
- `pkg/api/graph/map_symbol_layout.go` 的 `arrangeSymbols*` 函数直接使用 `csneo4j.ProjectSymbol`。
- `pkg/api/graph/map_geojson_test.go` 和 adapter 测试使用 Neo4j symbol/rel DTO 构造 fixture。

## 关键路径

1. `GET /projects/:id/graph/map/geojson` 触发 service 读取 Map Geo facts。
2. `MapGeoReader.ReadMapGeoFacts` 并发读取 layout geometry、symbols、rel edges 与 membership。
3. Service 调用 `buildMapGeoJSON`。
4. Builder 根据 symbol 和 rel edge 生成 room features、relationship features 与 bundle features。

## 已知问题

- MapGeoReader interface 泄漏存储 adapter DTO，query seam 不完整。
- API builder 与 layout 纯函数需要 import Neo4j 包，只为使用 symbol/rel DTO。
- 测试夹具直接构造 Neo4j DTO，降低 locality。

## 上下游影响

- 上游 Neo4j 查询实现可保持不变。
- 下游 GeoJSON schema 可保持不变。
- 完成后 MapGeoReader 的 facts 将归属 query seam。
- Neo4j 源实现内部仍可继续使用自己的 DTO；本轮只收口 seam。
