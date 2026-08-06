# 验证记录

## 构建

### `go build ./cmd/worker`

结果：通过。

说明：worker 启动入口能成功编译，新增 `readmodel` import 与 `.WithReadModel(...)` 调用没有引入类型或依赖错误。

## 测试

### `go test -count=1 ./pkg/api/graph ./pkg/worker ./pkg/graph/readmodel`

结果：通过。

覆盖范围：

- Graph module readmodel seam 相关单测。
- worker 后置钩子与 layout rebuild 相关测试。
- readmodel adapter 包测试。

### `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`

结果：通过。

覆盖范围：

- API 层相关包。
- Graph query seam 相关包。
- readmodel adapter 包。

## 静态确认

### `rg -n "graphapi.NewService|readmodel.NewNeo4j|WithReadModel" cmd/worker/main.go pkg/api/router.go`

结果：通过。

观察：

- `pkg/api/router.go` 使用 `readmodel.NewNeo4j(r.neo4jClient)` 并 `.WithReadModel(graphReadModel)`。
- `cmd/worker/main.go` 使用 `readmodel.NewNeo4j(neo4j)` 并 `.WithReadModel(graphReadModel)`。

## 结论

worker 与 API router 的 Graph readmodel adapter 装配已经一致。本切片未做真实 Neo4j 集成栈验证；本次变更属于 composition root wiring，已用构建、相关单测与静态搜索覆盖最小必要风险。
