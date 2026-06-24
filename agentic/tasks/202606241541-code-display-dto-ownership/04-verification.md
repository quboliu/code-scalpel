# 验证说明

## 静态检查

- `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/code_display.go pkg/graph/query/memstore/code_display_fake.go pkg/graph/query/memstore/code_display_fake_test.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph_test.go --glob '*.go'`
  - 结果：无匹配，CodeDisplay query seam、fake、API service、builder 和测试已不依赖 Neo4j projection/budget DTO。
- `rg -n "CodeDisplayProjection|CodeDisplayBudget|CodeProjectionCount|PackageDependency|ReadCodeDisplayProjection\\(" pkg/graph/query pkg/api/graph --glob '*.go'`
  - 结果：调用层使用 query DTO；Neo4j DTO 只在 `pkg/graph/query/neo4jstore` adapter 映射和映射测试内。
- `git diff --check`
  - 结果：通过，无 whitespace error。

## 自动化测试

- 第一次运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
  - 结果：失败，原因是 `pkg/api/graph/query_graph_projection.go` 已经存在 `graphNodesFromQuery` 与 `graphNodeFromQuery`，本轮在 `service.go` 重复定义。已删除重复定义，复用既有 helper。
- 修正后运行 `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
  - 结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 未执行项

- 未执行前端冒烟；本轮是内部 Go readmodel seam、builder 入参和测试夹具改动，不改变 HTTP schema 或前端交互。
- 未执行 Neo4j 集成栈；本轮没有改 Neo4j projection 查询或采样逻辑，只新增 adapter 字段映射，并用 adapter 单测覆盖字段保持。

## 后续观察

宽搜索显示 Map GeoJSON / Map Symbol Layout 仍直接使用 Neo4j `ProjectSymbol` 与 `RelEdge`。这不是 CodeDisplay 本轮范围，建议作为后续 Map readmodel DTO ownership 切片处理。
