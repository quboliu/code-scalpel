# 交付总结：Map GeoJSON readmodel seam 收口

本切片已完成 Map GeoJSON facts 读取从 `pkg/api/graph/map_geojson.go` 的直接 Neo4j 调用迁移到 `query.MapGeoReader` seam。新增生产 `neo4jstore.MapGeoAdapter` 和测试用 `memstore.MapGeoFake`，并通过 `pkg/graph/readmodel.Model` 向 Graph service 注入。`GetMapGeoJSON` 现在只负责缓存判定、project meta 读取和 GeoJSON 派生组装，不再知道 layout geometry、symbols、relEdges、membership 的具体 Neo4j 读取细节。

## 已完成项

- 新增 `query.MapGeoReader` 与 `query.MapGeoFacts`。
- 新增 `neo4jstore.MapGeoAdapter`，集中版本读取、并行 facts 读取、symbols 按 file 分组和非关键 facts 降级策略。
- 新增 `memstore.MapGeoFake`，让 service path 测试不依赖真实 Neo4j。
- `readmodel.NewNeo4j` 装配 `MapGeoReader`。
- `pkg/api/graph.Service` 增加 `mapGeoReader`，`ReadModel` Interface 增加 `MapGeoReader()`。
- `map_geojson.go` 移除对 5 个 Map GeoJSON 相关 Neo4j 方法的直接调用。
- 补充 adapter/fake/readmodel/service path 测试。

## 验证结论

- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `go build ./cmd/...` 通过。
- `git diff --check` 通过。

## 未完成项

- 未迁移 `MapGeoFacts` 内部 DTO 归属；后续可把 `layout.Result`、symbol/edge DTO 从 `pkg/graph/neo4j` 逐步下沉或重新定义到 projection/readmodel 侧。
- 未迁移其它 Graph 入口，例如 KnowledgeGraph、DomainGraph、catalog/entity/file graph 等直接 reader 组合。

## 闭环结论

本切片已按设计闭环。Graph service 对 Map GeoJSON facts 的读取 Interface 更深，读取策略的 Locality 集中到 Adapter，测试可通过 fake reader 覆盖 service path；后续可以继续沿 Graph read-model 主线收口其它 Neo4j 直连点。
