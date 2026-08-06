# 方案设计

## 候选方案

### 方案 A：复用 `query.GraphEdge` 表示 rel edge

将 `RelEdge` 改成 `query.GraphEdge`，使用 `Source`、`Target`、`Type` 字段。

- 优点：少定义一个 DTO。
- 缺点：Map GeoJSON 的 relation edge 是 symbol-to-symbol room relation，语义比通用 graph edge 更窄；调用者仍需知道其特殊语义。

### 方案 B：新增 query-owned `ProjectSymbol` 与 `SymbolRelationEdge`

在 `pkg/graph/query/map_geo.go` 定义 Map Geo 专用 `ProjectSymbol` 与 `SymbolRelationEdge`。Neo4j adapter 负责映射。API builder 和 layout 函数使用 query DTO。

- 优点：interface 语义清晰；字段与 Map GeoJSON 的 room-level 关系直接对应；Neo4j DTO 泄漏集中在 adapter 内。
- 缺点：新增同形 DTO 和映射测试。

## 最终方案

采用方案 B。Map Geo 的 symbol/rel edge 是 Map Geo facts 的核心 interface，不应让 API 层依赖存储 DTO。

## 实施切片

1. 在 `pkg/graph/query/map_geo.go` 新增 `ProjectSymbol` 与 `SymbolRelationEdge`，修改 `MapGeoFacts`。
2. 在 `pkg/graph/query/neo4jstore/map_geo_adapter.go` 新增 symbol 和 edge 映射函数。
3. 更新 adapter 测试，覆盖 symbol grouping 和 edge 字段保持。
4. 修改 `map_geojson.go` 和 `map_symbol_layout.go` 的函数签名与字段访问。
5. 修改 Map GeoJSON 测试夹具。
6. 静态搜索确认 Map GeoJSON 调用层不再使用 Neo4j symbol/rel DTO。
7. 运行目标测试和构建。

## 变更点

- `pkg/graph/query/map_geo.go`
- `pkg/graph/query/neo4jstore/map_geo_adapter.go`
- `pkg/graph/query/neo4jstore/map_geo_adapter_test.go`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_symbol_layout.go`
- `pkg/api/graph/map_geojson_test.go`

## 接口和数据结构

- `ProjectSymbol` 字段：`ID`、`File`、`Kind`、`Name`、`StartLine`、`EndLine`。
- `SymbolRelationEdge` 字段：`Source`、`Target`、`Type`。
- HTTP GeoJSON response 不变。

## 兼容性

这是内部 Go interface 变更，不改变 HTTP route、GeoJSON schema、数据库结构或部署配置。

## 回滚方案

回滚本 commit 即可恢复 MapGeoReader 透传 Neo4j DTO。没有数据库和外部协议变更，回滚风险低。

## 验证方案

- 静态搜索确认 API Map GeoJSON、Map Symbol Layout、MapGeoReader 和 memstore fake 不再依赖 Neo4j symbol/rel DTO。
- 运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`。
- 运行 `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
- 运行 `go build ./cmd/server`。
- 运行 `git diff --check`。
