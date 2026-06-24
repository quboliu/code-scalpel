# 方案设计

## 候选方案

### 方案 A：直接让 API response 使用 `query.GraphEdge` / `query.GraphNode`

- 优点：改动少，JSON tag 已匹配；QA graph 可直接消费 query DTO。
- 缺点：API response 的部分 DTO ownership 会落在 query 包。

### 方案 B：新增 API-owned `GraphEdge`，`QAGraphData` 使用 query DTO

- 优点：`GraphResponse` 与 `GraphNode` 一样拥有 API-owned DTO；edge helper 名义更清晰。
- 缺点：需要一层 query-to-API edge mapping。

### 方案 C：新增 API-owned `QAGraphNode` / `QAGraphEdge`

- 优点：API 包完全独立。
- 缺点：本切片会引入更多重复 DTO，收益不足。

## 最终方案

采用方案 B：

- 在 `pkg/api/graph/dto.go` 新增 API-owned `GraphEdge`。
- 将 `GraphResponse.Edges` 改为 `[]GraphEdge`。
- 将 `QAGraphData` 改为 `[]query.GraphNode` / `[]query.GraphEdge`，保持 QA graph JSON shape。
- 将 `graphEdgesFromQuery` 改为返回 `[]GraphEdge`。
- 删除 `graphNodesAsNeo4j`、`graphNodesFromNeo4j`、`layoutVersionFromNodes` 等无调用 helper。
- 将 KnowledgeGraph / DomainGraph builder 的 edge helper 改为接收 `GraphEdge`。

## 实施切片

1. DTO 切片：新增 `GraphEdge`，调整 `GraphResponse` / `QAGraphData`。
2. Projection 切片：`query.GraphEdge` -> `GraphEdge`，QA graph 直接使用 query DTO。
3. Builder 切片：KnowledgeGraph / DomainGraph 使用 `GraphEdge`。
4. 测试切片：测试夹具替换 `neo4j.Edge` 为 `GraphEdge`，补 JSON shape 断言。

## 接口与数据结构变更

- Go 类型变更：`GraphResponse.Edges` 从 `[]neo4j.Edge` 改为 `[]GraphEdge`。
- Go 类型变更：`QAGraphData.Nodes/Edges` 从 Neo4j DTO 改为 query DTO。
- HTTP JSON 字段保持不变。

## 兼容性

前端通过 JSON 字段消费 graph；`GraphEdge` 与 `query.GraphEdge` 字段 tag 均保持 `source/target/type/properties`，因此外部响应兼容。

## 回滚

回滚本提交即可恢复旧 DTO；没有数据迁移和配置变更。

## 验证方案

- `rg` 确认 GraphResponse / QAGraphData 不再引用 Neo4j DTO。
- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
