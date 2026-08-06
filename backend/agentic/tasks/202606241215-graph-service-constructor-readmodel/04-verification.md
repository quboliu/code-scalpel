# 验证记录

## 静态检查

### `rg -n "graph\\.NewService|graphapi\\.NewService" --glob '*.go'`

结果：通过。

观察：

- 生产调用点只剩 `pkg/api/router.go` 与 `cmd/worker/main.go`。
- 两处均使用新签名：不再把 Neo4j client 传入 Graph module constructor。

### `rg -n "neo4jClient|neo4j\\.Client" pkg/api/graph`

结果：无匹配，命令返回 exit 1；这是预期结果。

说明：`pkg/api/graph` 不再持有 `neo4jClient` 字段或接收 `*neo4j.Client` constructor 参数。

## 测试

### `go test -count=1 ./pkg/api/graph`

结果：通过。

覆盖范围：Graph module 的 handler/service/readmodel 相关单测。

### `go test -count=1 ./pkg/api/... ./pkg/worker ./pkg/graph/query/... ./pkg/graph/readmodel`

结果：通过。

覆盖范围：

- API 层相关包。
- worker 分析后置钩子相关测试。
- Graph query seam 与 readmodel adapter 包。

## 构建

### `go build ./cmd/worker ./cmd/server`

结果：通过。

说明：Graph constructor 签名变更没有破坏 worker 或 server 两个入口。

## 结论

Graph module constructor 已完成 readmodel seam 后的 interface 收口：`NewService` 不再接收 Neo4j client，Graph module 内也不再保存该 client。Neo4j 的生产 adapter 装配仍在 API router 与 worker composition root 中显式完成。
