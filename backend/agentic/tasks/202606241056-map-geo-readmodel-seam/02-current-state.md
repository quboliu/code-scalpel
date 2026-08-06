# 现状分析：Map GeoJSON facts 读取仍散在 Graph service

## 当前实现位置

- `pkg/api/graph/map_geojson.go`
  - `GetMapGeoJSON` 直接检查 `s.neo4jClient == nil`。
  - 直接调用 `s.neo4jClient.LatestLayoutVersion` 做 cache version 判定。
  - `computeMapGeoJSON` 内部并行调用四个 Neo4j reader。
  - symbols 按 file 分组、relEdges/membership 失败降级也在 Graph service 中。
- `pkg/graph/neo4j/layout.go`
  - 提供 `LatestLayoutVersion` 与 `ReadLayoutGeometry`。
- `pkg/graph/neo4j/symbols.go`
  - 提供 `ReadProjectSymbols`、`ReadProjectRelEdges`、`ReadProjectMembership`。

## 关键路径

1. 前端请求 `/api/v1/projects/:id/graph/map/geojson`。
2. handler 调用 `Service.GetMapGeoJSON`。
3. service 读取 layout version 判断缓存。
4. cache miss 时 service 并行读取 layout geometry / symbols / relEdges / membership。
5. service 调用纯函数 `buildMapGeoJSON` 组装 GeoJSON。

## 已知问题

- Graph service 同时承担 HTTP 业务、cache orchestration、Neo4j fact reading、reader failure policy。
- Map GeoJSON 事实读取没有 fake reader，service path 只能绕开真实 Neo4j 做纯 builder 测试。
- Map/Cards 事实源统一需要先把 Map facts 读取收口到 readmodel Module。

## 影响上下游

- 上游：router 已经创建并注入 `graphReadModel`。
- 中游：Graph service 可通过 `ReadModel.MapGeoReader()` 获取 Map facts reader。
- 下游：GeoJSON body、version、cache、handler 行为保持不变。

## 当前不处理的问题

- `buildMapGeoJSON` 内部几何/路网生成逻辑不改。
- `map_geojson.go` 中的 FileRegion/Road Network 深层模型不迁移。
- Graph service 其他 `s.neo4jClient` 读路径仍待后续切片。
