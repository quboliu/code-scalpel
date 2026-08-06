# 现状分析：Cards CodeGraph projection 仍直连 Neo4j client

## 当前实现位置

- `pkg/api/graph/code_graph.go` 的 `GetCardsUaCodeGraph`：
  - 校验项目访问权限。
  - 读取 graph analysis version。
  - 使用 `csneo4j.DefaultCodeDisplayBudget()` 构造缓存签名。
  - singleflight 内直接调用 `s.neo4jClient.ReadCodeDisplayProjection(ctx, pid, budget)`。
  - 调用 `BuildCardsUaCodeGraph(project, projection, version)` 并 marshal。
- `pkg/graph/neo4j/code_display_projection.go` 定义 `CodeDisplayBudget`、`CodeDisplayProjection` 和 Neo4j 读取实现。
- `pkg/graph/readmodel` 当前暴露 Search/Insight/Traversal/Raw/CFG readers，尚无 CodeDisplay reader。

## 关键路径

1. 前端 Cards 视图请求 `/api/v1/projects/:id/graph/code`。
2. handler 调用 `Service.GetCardsUaCodeGraph`。
3. service 直接使用 Neo4j client 读取 Code Display Projection。
4. builder 将 projection 转为 UA-shaped CodeGraph JSON。

## 已知问题

- `GetCardsUaCodeGraph` 的 I/O seam 没有 Interface，无法用 fake reader 覆盖完整 service path。
- `pkg/api/graph` 仍知道 `ReadCodeDisplayProjection` 在 Neo4j client 上，和 Graph read-model 收口方向不一致。
- CodeDisplay DTO 仍在 `pkg/graph/neo4j`，本切片不搬迁，只先减少调用点泄露。

## 影响上下游

- 上游：router 已注入 `graphReadModel`。
- 中游：Graph service 可通过 `ReadModel.CodeDisplayReader()` 拿到 projection reader。
- 下游：HTTP response、frontend adapter、cards model 不变。

## 当前不处理的问题

- `map_geojson.go` 的 layout geometry/symbol/rel edge/membership 读取仍直接走 Neo4j client。
- `knowledge_graph.go`、`domain_graph.go`、`service.go` 其他 catalog/entity/file graph 读路径仍待后续切片。
- `neo4j.CodeDisplayProjection` DTO 包归属暂不调整。
