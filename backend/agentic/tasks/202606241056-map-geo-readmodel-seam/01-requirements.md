# 需求分析：Map GeoJSON readmodel seam 收口

## 背景

Graph read-model 主线已完成 QA/RAG、agent graph tools、Graph HTTP Raw/CFG、Code Display Projection 的装配收口。当前 `pkg/api/graph/map_geojson.go` 仍直接通过 `s.neo4jClient` 读取地图事实：

- `LatestLayoutVersion`
- `ReadLayoutGeometry`
- `ReadProjectSymbols`
- `ReadProjectRelEdges`
- `ReadProjectMembership`

这些事实支撑 MapLibre 默认视图，也影响 Cards 视图对同一关系事实源的解释。继续散落在 Graph service 中，会让 Map/Cards 的 read-model 统一推进困难。

## 目标

- 新增 `query.MapGeoReader` seam，集中表达 Map GeoJSON 所需事实读取。
- 让生产 `neo4jstore.MapGeoAdapter` 负责版本读取、并行读取、符号按 file 分组，以及现有的非致命降级语义。
- 让 `pkg/graph/readmodel` 暴露 `MapGeoReader()`。
- 让 `pkg/api/graph.GetMapGeoJSON` / `computeMapGeoJSON` 不再直接使用 `s.neo4jClient` 读取 Map GeoJSON facts。
- 保持 Map GeoJSON HTTP contract、缓存语义、ETag/gzip 行为不变。

## 非目标

- 不重写 `buildMapGeoJSON`。
- 不改变 FileRegion、Road Network、RelationshipPath 现有数据结构。
- 不迁移 KnowledgeGraph、DomainGraph、catalog/entity/file graph 等其他 Neo4j 读路径。
- 不改前端 MapLibre/Cards 代码。

## 用户故事

- 作为维护者，我希望 Map GeoJSON 读取事实走统一 readmodel seam，让 MapLibre 与 Cards 视图逐步共享同一事实解释。
- 作为测试维护者，我希望 `GetMapGeoJSON` 可以通过 fake MapGeoReader 验证 service path，而不需要真实 Neo4j。

## 输入输出

- 输入：现有 layout geometry、project symbols、relationship edges、membership 读取方法。
- 输出：`query.MapGeoReader` Interface、Neo4j production Adapter、memstore fake、Graph service 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/*_test.go`

## 约束

- Map GeoJSON 缓存仍先用 layout version 做廉价判定，不能每次都读取完整 facts。
- 现有语义保持：layout geometry 读取失败是 fatal；没有 layout 返回 no map；symbols/relEdges/membership 读取失败继续降级为空。
- `NewService` 签名不变；未注入 readmodel 时保持 no map 行为。

## 风险

- 将并行读取移动到 adapter 可能改变错误处理；必须保持旧降级语义。
- `ReadModel` Interface 扩展会影响 Graph service 测试 fake。
- query seam 暂时仍引用 layout/neo4j DTO，这是分步迁移的可接受状态，后续可再清理 DTO 归属。

## 验收标准

- `pkg/api/graph/map_geojson.go` 不再调用 `s.neo4jClient.LatestLayoutVersion` / `ReadLayoutGeometry` / `ReadProjectSymbols` / `ReadProjectRelEdges` / `ReadProjectMembership`。
- `pkg/graph/readmodel.NewNeo4j` 暴露 `MapGeoReader`。
- `GetMapGeoJSON` 可通过 fake MapGeoReader 产出 GeoJSON。
- 相关 Go 测试、server build、cmd build 通过。
