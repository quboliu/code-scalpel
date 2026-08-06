# 交付总结：Graph read-model SearchReader seam 收口

本任务完成了 Graph read-model seam 的第一个生产装配切片：新增 `pkg/graph/readmodel` Module，集中把 Neo4j client 装配成 `query.SearchReader`；`pkg/rag.Pipeline` 改为接收 `query.SearchReader`，不再直接 import `neo4jstore`；Unified QA runtime 也改为从 router 注入 `query.SearchReader`，不再自行 new `neo4jstore.SearchAdapter`。本切片未改 HTTP contract、数据库 schema、RRF 算法或前端行为。验证已通过目标包测试、API 全包测试、graph query/readmodel/RAG 测试、server build 与 diff 检查。任务闭环。

## 后续建议

下一步继续沿 Graph read-model 主线迁移 `agenttools.RegisterGraphTools` 中已存在 typed query seam 的 `InsightReader`、`TraversalReader`、`RawReader` 装配，把 graph tools 的 Adapter 构造也收口到 `pkg/graph/readmodel`。
