# 需求分析：Knowledge facts readmodel seam 收口

## 背景

Graph read-model 主线已将 QA search、graph tools、Raw/CFG、Code Display、Map GeoJSON 等读取路径逐步收口到 `pkg/graph/query` 与 `pkg/graph/readmodel`。当前 Cards UA 的 KnowledgeGraph / DomainGraph 仍有一处关键事实读取绕过 readmodel：

- `pkg/api/graph/knowledge_graph.go` 直接调用 `s.neo4jClient.GetProjectKnowledgeFacts`
- `pkg/api/graph/domain_graph.go` 依赖 `getCardsUaKnowledgeBaseGraph`，因此间接受同一直接 Neo4j 读取影响

这让 Graph View Variant 的事实源继续暴露在 HTTP service 中，也让 service path 测试难以通过 fake reader 覆盖真实读取行为。

## 目标

- 新增 `query.KnowledgeReader` seam，表达 Cards UA KnowledgeGraph / DomainGraph 所需的知识事实读取。
- 新增生产 `neo4jstore.KnowledgeAdapter`，封装 `GetProjectKnowledgeFacts`。
- 新增 `memstore.KnowledgeFake`，用于 service/readmodel 测试。
- 让 `pkg/graph/readmodel.Model` 暴露 `KnowledgeReader()`。
- 让 `GetCardsUaKnowledgeGraph` 与 `GetCardsUaDomainGraph` 的可用性判断和 base graph 读取不再直接依赖 `s.neo4jClient`。
- 保持 HTTP contract、缓存 key、version 策略、builder 输出不变。

## 非目标

- 不重写 `BuildCardsUaKnowledgeGraph` / `BuildCardsUaDomainGraph`。
- 不改变 `graphResponseFromKnowledgeFacts` 的 DTO 转换逻辑。
- 不迁移 semantic assets、insights、lexicon、documents 的读取。
- 不迁移 `service.go` 中其它 legacy graph endpoint 的 Neo4j 直连。
- 不改变 `pkg/graph/neo4j/knowledge_facts.go` 内部 Cypher 查询。

## 用户故事

- 作为维护者，我希望 Cards UA KnowledgeGraph / DomainGraph 读取知识事实时只依赖 readmodel seam，减少 HTTP service 对 Neo4j client 的直接认知。
- 作为测试维护者，我希望能够用 fake KnowledgeReader 构造 knowledge facts，并验证 service path、缓存和 authorization 行为，而不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetProjectKnowledgeFacts(ctx, projectID, maxNodes)`。
- 输出：`query.KnowledgeReader` Interface、Neo4j production Adapter、memstore fake、Graph service/readmodel 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/knowledge_graph.go`
- `pkg/api/graph/domain_graph.go`
- `pkg/api/graph/service.go`
- 相关测试

## 约束

- `cardsUaKnowledgeMaxNodes` 仍由 API 层作为读模型预算传入，避免本切片改变 KnowledgeGraph 的数据量策略。
- `latestGraphAnalysisVersion` 仍使用数据库 job 版本作为 cache version，不改成 Neo4j 内部 version。
- reader nil 时仍返回 `ErrCardsUaKnowledgeGraphNotAvailable` / `ErrCardsUaDomainGraphNotAvailable`，handler 仍输出 204。
- `GraphData` DTO 暂时仍来自 `pkg/graph/neo4j`，遵循此前 Code Display / Map GeoJSON 的分步迁移策略。

## 风险

- `ReadModel` Interface 扩展会影响测试 fake 和生产 wiring。
- KnowledgeGraph 与 DomainGraph 共用 base graph cache，迁移后必须保持 cache key 与 singleflight 行为不变。
- 直接把 `neo4j.GraphData` 暴露在 query seam 中会保留 DTO 归属债务，但比扩大本切片更稳妥。

## 验收标准

- `pkg/api/graph/knowledge_graph.go` 不再调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
- `pkg/api/graph/knowledge_graph.go` / `domain_graph.go` 的 producer-ready 判断使用 `knowledgeReader`。
- `pkg/graph/readmodel.NewNeo4j` 暴露 `KnowledgeReader`。
- `GetCardsUaKnowledgeGraph` 可通过 fake KnowledgeReader 产出 UA knowledge response。
- 相关 Go 测试、server build、cmd build 通过。
