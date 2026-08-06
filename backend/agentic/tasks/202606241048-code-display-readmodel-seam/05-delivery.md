# 交付总结：Code Display Projection readmodel seam 收口

本任务完成了 Graph read-model seam 的第四个生产装配切片：新增 `query.CodeDisplayReader` Interface 与 `memstore.CodeDisplayFake`；`pkg/graph/readmodel` 新增 `CodeDisplayReader()` 并在 `NewNeo4j` 中将生产 Neo4j client 作为该 reader 暴露；`pkg/api/graph.Service` 的 `ReadModel` Interface 与 `WithReadModel` 注入扩展到 Code Display；`GetCardsUaCodeGraph` 不再直接调用 `s.neo4jClient.ReadCodeDisplayProjection`，改为通过 injected `codeReader` 读取 projection。新增测试确认 fake projection 可驱动 native CodeGraph response。本切片未改 HTTP contract、JSON DTO、缓存签名、ETag/gzip 行为或前端代码。验证已通过目标包测试、API 与 graph query/readmodel 宽测试、server build、全部 cmd build 与 diff 检查。任务闭环。

## 后续建议

下一步继续 Graph read-model 主线，优先迁移 `map_geojson.go` 的布局几何、符号、关系边、membership 四个读入口，因为它们直接支撑 MapLibre 与 Cards 共用事实源。
