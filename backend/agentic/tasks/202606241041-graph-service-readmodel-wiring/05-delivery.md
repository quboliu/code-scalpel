# 交付总结：Graph HTTP service readmodel wiring 收口

本任务完成了 Graph read-model seam 的第三个生产装配切片：`pkg/graph/readmodel` 新增 `CFGReader` 生产装配；`pkg/graph/query/memstore` 新增 `CFGFake`，让 CFG seam 具备测试 Adapter；`pkg/api/graph.Service` 新增最小 `ReadModel` Interface 与 `WithReadModel` 注入方法，`ExecuteQuery`、RAG Cypher 执行、legacy QA Cypher 执行、`GetFunctionCFG` 均改为走注入的 `RawReader` / `CFGReader`；router 在创建 `graphReadModel` 后注入 Graph service。`pkg/api/graph/service.go` 已移除 `neo4jstore` 直接 import。本切片未改 HTTP contract、数据库 schema、DTO 或前端行为。验证已通过目标包测试、API 与 graph query/readmodel 宽测试、server build、全部 cmd build 与 diff 检查。任务闭环。

## 后续建议

下一步继续 Graph read-model 主线，优先盘点 `pkg/api/graph/service.go` 中仍直接使用 `s.neo4jClient` 的读路径，按已有 query seam 或新 typed seam 分批迁移；不要一次性重写整个 Graph service 大文件。
