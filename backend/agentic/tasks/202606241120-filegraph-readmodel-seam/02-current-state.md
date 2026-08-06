# 现状分析：FileGraph readmodel seam 收口

## 当前实现位置

- `pkg/api/graph/service.go`
  - `GetFileGraph` 校验项目访问权限。
  - 直接调用 `s.neo4jClient.GetFileGraph(ctx, projectID.String(), filePath, 50)`。
  - 将 Neo4j `FileGraphResult` 透传成 `FileGraphResponse`。
- `pkg/api/graph/handler.go`
  - `GetFileGraph` handler 校验 user、project id、`path` query 参数。
  - handler route：`GET /:id/graph/file`。
- `pkg/api/graph/dto.go`
  - `FileGraphResponse` 直接使用 `neo4j.FileGraphNode` / `neo4j.FileGraphEdge`。
- `pkg/graph/neo4j/client.go`
  - 定义 `FileGraphNode`、`FileGraphEdge`、`FileGraphResult`。
  - `GetFileGraph` 实现文件路径 exact/suffix 匹配、内部实体、内部边、外部 incoming/outgoing 一跳关系、external truncation。
- `pkg/graph/readmodel/model.go`
  - 已有 Search、Insights、Traversal、Raw、CFG、Code、MapGeo、Knowledge、Catalog readers。
  - 尚无 FileGraph reader。

## 关键路径

1. Handler 从 query 读取 `path`。
2. Service 校验项目访问权限。
3. Service 直接调用 Neo4j client，固定 `maxExternal=50`。
4. Neo4j reader 返回 `FileGraphResult`。
5. Service 组装 `FileGraphResponse`。

## 已知问题

- Graph service 仍知道 FileGraph 的 Neo4j 实现。
- service path 没有 fake reader 测试，成功路径只能靠真实 Neo4j 才能覆盖。
- FileGraph DTO 归属仍在 `pkg/graph/neo4j`，导致 API DTO 与 storage DTO 耦合。

## 影响上下游

- 上游：`readmodel.NewNeo4j` production wiring。
- 中游：`Service.GetFileGraph`。
- 下游：handler 与前端文件局部子图响应。
- 外部 contract：HTTP route、query 参数、JSON response 不应变化。

## 当前可用测试

- 当前没有 FileGraph service path 专用测试。
- 可复用 `newLayoutRebuildTestDB` / `insertLayoutRebuildProject` 搭建权限上下文。
- readmodel wiring 测试已覆盖其它 readers，可扩展覆盖 FileGraphReader。
