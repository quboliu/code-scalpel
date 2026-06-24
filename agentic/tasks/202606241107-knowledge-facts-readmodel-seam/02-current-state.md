# 现状分析：Knowledge facts readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/knowledge_graph.go`
  - `GetCardsUaKnowledgeGraph` 做 authorization、producer-ready 判断、版本读取、response cache、singleflight。
  - `getCardsUaKnowledgeBaseGraph` 做 base graph cache，并直接调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
  - `graphResponseFromKnowledgeFacts` 将 `neo4j.GraphData` 转成 HTTP 层 `GraphResponse`。
- `pkg/api/graph/domain_graph.go`
  - `GetCardsUaDomainGraph` 做 authorization、producer-ready 判断和 version 获取。
  - 复用 `getCardsUaKnowledgeBaseGraph` 后调用 `BuildCardsUaDomainGraph`。
- `pkg/graph/neo4j/knowledge_facts.go`
  - `GetProjectKnowledgeFacts` 读取稳定 ID 的 knowledge facts，不同于 `GetProjectGraph` 的 UI sampler。
- `pkg/graph/readmodel/model.go`
  - 已有 Search、Insights、Traversal、Raw、CFG、Code、MapGeo readers。
  - 尚无 Knowledge facts reader。

## 关键路径

KnowledgeGraph：

1. HTTP handler 解析 user/project。
2. `Service.GetCardsUaKnowledgeGraph` 校验项目权限。
3. 判断 `s.neo4jClient == nil`。
4. 读取最新 code_analysis version。
5. 查 response cache / singleflight。
6. `getCardsUaKnowledgeBaseGraph` 查 base graph cache。
7. 直接调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
8. `graphResponseFromKnowledgeFacts` -> `BuildCardsUaKnowledgeGraph` -> merge semantic assets。

DomainGraph：

1. HTTP handler 解析 user/project。
2. `Service.GetCardsUaDomainGraph` 校验项目权限。
3. 判断 `s.neo4jClient == nil`。
4. 读取最新 code_analysis version。
5. 复用 `getCardsUaKnowledgeBaseGraph`。
6. `BuildCardsUaDomainGraph`。

## 已知问题

- HTTP service 仍知道 Neo4j client 是 Knowledge facts 的实现，Interface 不够深。
- `DomainGraph` 与 `KnowledgeGraph` 共享 facts，但可用性判断散在两个入口里。
- service path 测试只能验证 nil Neo4j 返回 204，不能注入 knowledge facts 验证成功路径。
- 后续若 knowledge facts DTO 迁出 `pkg/graph/neo4j`，目前 direct call 会扩大改动面。

## 影响上下游

- 上游：`readmodel.NewNeo4j` production wiring。
- 中游：`GetCardsUaKnowledgeGraph` / `GetCardsUaDomainGraph`。
- 下游：Cards UA builders、response cache、semantic assets merge。
- 外部 contract：HTTP route 和 JSON response 不应变化。

## 当前可用测试

- producer not ready 返回 204。
- authorization 仍优先于 producer-ready。
- cache store / invalidation。
- builder shape 和 stable IDs。
- 尚缺：service 使用 injected KnowledgeReader 的成功路径测试。
