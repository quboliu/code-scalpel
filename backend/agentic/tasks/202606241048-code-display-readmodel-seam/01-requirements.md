# 需求分析：Code Display Projection readmodel seam 收口

## 背景

Graph read-model 主线已完成 QA/RAG、agent graph tools、Graph HTTP Raw/CFG 的生产装配收口。当前 `pkg/api/graph/code_graph.go` 仍直接通过 `s.neo4jClient.ReadCodeDisplayProjection(...)` 读取 Cards native CodeGraph 的专属投影。

`CodeDisplayProjection` 是 Cards Graph View Variant 的关键事实源：它决定 package/file/symbol、关系边、package import dependency、预算与采样诊断。这个读取入口继续直连 Neo4j，会让 Cards 与 Map/Graph service 后续事实源统一变慢。

## 目标

- 新增 `query.CodeDisplayReader` seam，覆盖 Code Display Projection 读取入口。
- 让 `pkg/graph/readmodel` 统一暴露 `CodeDisplayReader()`。
- 让 `pkg/api/graph.Service.GetCardsUaCodeGraph` 通过注入 reader 读取 projection，不再直接调用 `s.neo4jClient.ReadCodeDisplayProjection`。
- 保持 Cards native CodeGraph HTTP contract、缓存签名、ETag/gzip 行为不变。

## 非目标

- 不移动 `neo4j.CodeDisplayProjection` / `CodeDisplayBudget` DTO 所在包。
- 不重写 `BuildCardsUaCodeGraph`。
- 不迁移 Map GeoJSON、KnowledgeGraph、DomainGraph 的读路径。
- 不改前端 cards adapter 或 HTTP route。

## 用户故事

- 作为维护者，我希望 Cards native CodeGraph 的 projection 读取也走 graph read-model seam，这样后续替换 Neo4j Adapter 或增加测试 fake 时只动 readmodel wiring。
- 作为前端 Graph View Variant 使用者，我希望 `map` 与 `cards` 不产生第二套事实源解释；Cards 的 code projection 仍来自同一个 readmodel Module。

## 输入输出

- 输入：现有 `neo4j.CodeDisplayBudget`、`neo4j.CodeDisplayProjection`、`ReadCodeDisplayProjection` 实现。
- 输出：`query.CodeDisplayReader` Interface、readmodel facade 方法、Graph service 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/code_graph.go`
- `pkg/api/graph/service.go`
- `pkg/api/graph/*_test.go`

## 约束

- 本切片先收口 seam，不做 DTO 搬迁；否则会把 builder、neo4j projection tests 和前端 contract 牵进大改。
- 未注入 CodeDisplayReader 时，`GetCardsUaCodeGraph` 仍应返回 `ErrCardsUaCodeGraphNotAvailable`，保持 handler 的 204 行为。
- 缓存签名仍使用现有 budget signature，避免改缓存语义。

## 风险

- `ReadModel` Interface 扩展会影响 Graph service tests 里的 fake readmodel。
- `GetCardsUaCodeGraph` 需要保持 producer unavailable 时的 204，不应变成 500。
- seam 暂时使用 `neo4j` DTO，仍不是最终理想状态，但比 Graph service 直连 `s.neo4jClient` 更集中。

## 验收标准

- `pkg/api/graph/code_graph.go` 不再调用 `s.neo4jClient.ReadCodeDisplayProjection`。
- `pkg/graph/readmodel.NewNeo4j` 暴露 `CodeDisplayReader`。
- `GetCardsUaCodeGraph` 通过 injected reader 获取 projection。
- 相关 Go 测试、server build、cmd build 通过。
