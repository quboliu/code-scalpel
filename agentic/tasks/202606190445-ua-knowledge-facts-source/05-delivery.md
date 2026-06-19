# 05 交付总结

本任务完成 `/graph/knowledge` facts source 升级：Cards UA KnowledgeGraph producer 不再复用 `GetProjectGraph` 的 UI 抽样图，而是调用新增的 `neo4j.Client.GetProjectKnowledgeFacts`，从 Neo4j `:Entity` 节点读取稳定 `n.id` 事实，并在查询层过滤 Deleted、低层 CFG 节点/边、dangling endpoint 与 self-loop。

实现内容包括：新增 `pkg/graph/neo4j/knowledge_facts.go`；`GetCardsUaKnowledgeGraph` 改走专用 facts 查询；新增 `graphResponseFromKnowledgeFacts` adapter 复用现有 UA builder；新增测试确认稳定 ID 与边端点保留；缓存 key 与普通 graph cache 分离。

验证已闭环：`go test ./pkg/api/graph ./pkg/graph/neo4j` 通过；server 已重新部署；真实 API 返回 `kind=knowledge`、2000 节点、4402 边，首个节点 ID 为稳定 `file:...`；真实浏览器 Cards Knowledge 视图渲染 2000 节点、4402 边，warning 0，console error 0。

后续建议：下一步把 Lexicon、Graph Insights、Profile Card / Space 文档接入 producer，补 `topic/source/claim/article` 的高质量语义节点，而不是只从代码实体派生。
