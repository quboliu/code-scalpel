# 方案设计：Map GeoJSON facts reader seam

## 候选方案

### 方案 A：只定义一组方法映射 Neo4j client 方法

做法：`MapGeoReader` 暴露 `LatestLayoutVersion`、`ReadLayoutGeometry`、`ReadProjectSymbols` 等与 Neo4j client 一致的方法。

优点：改动小。

缺点：Graph service 仍知道并行读取、错误降级、symbols 分组等实现细节，Interface 几乎等同于 Implementation，Depth 不够。

### 方案 B：定义高层 Map facts reader

做法：

```go
type MapGeoReader interface {
    LatestMapGeoVersion(ctx, projectID) (string, error)
    ReadMapGeoFacts(ctx, projectID) (MapGeoFacts, error)
}
```

`MapGeoFacts` 包含 layout、`symbolsByFile`、relEdges、membership。生产 Adapter 内部并行读取并保留旧错误策略。

优点：Graph service 只知道 Map GeoJSON 需要一个 facts bundle；reader policy 的 Locality 集中到 adapter；fake reader 可以直接覆盖 service path。

缺点：需要新增 adapter 而不是让 `*neo4j.Client` 自然满足 Interface。

## 最终方案

采用方案 B。

## 变更点

- `pkg/graph/query/map_geo.go`
  - 新增 `MapGeoFacts`
  - 新增 `MapGeoReader`
- `pkg/graph/query/neo4jstore/map_geo_adapter.go`
  - 新增生产 Adapter。
  - `LatestMapGeoVersion` 委托 Neo4j `LatestLayoutVersion`。
  - `ReadMapGeoFacts` 并行读取 layout/symbols/relEdges/membership。
  - layout error fatal；layout nil 表示 no map；symbols/relEdges/membership error 降级为空。
- `pkg/graph/query/memstore/map_geo_fake.go`
  - 新增 fake reader。
- `pkg/graph/readmodel`
  - `Readers` 增加 `MapGeo query.MapGeoReader`。
  - `NewNeo4j` 创建 `neo4jstore.NewMapGeoAdapter(client)`。
  - 新增 `MapGeoReader()`。
- `pkg/api/graph`
  - `ReadModel` Interface 增加 `MapGeoReader()`。
  - `Service` 增加 `mapGeoReader` 字段。
  - `GetMapGeoJSON` / `computeMapGeoJSON` 改为使用 reader。
  - 新增 service path 测试。

## Interface 与数据结构变更

- 新增内部 Go Interface：`query.MapGeoReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

`NewService` 签名不变；未注入 readmodel 时 `GetMapGeoJSON` 仍返回 no map，handler 仍输出 404。

## 回滚方案

回滚本提交即可恢复 `map_geojson.go` 内部直接调用 `s.neo4jClient` 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
