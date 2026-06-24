# 现状分析：CodeDisplayReader seam 半落地

## 当前实现位置

- `pkg/graph/query/code_display.go` 定义 `CodeDisplayReader`。
- `pkg/graph/query/memstore/code_display_fake.go` 提供测试 fake。
- `pkg/graph/neo4j/code_display_projection.go` 的 `(*Client).ReadCodeDisplayProjection` 实现真实读取与投影组装。
- `pkg/graph/readmodel/model.go` 的 `NewNeo4j` 当前直接写入：

```go
Code: client,
```

并有临时注释说明 `*neo4j.Client` 自身满足 `query.CodeDisplayReader`。

## 关键路径

1. `readmodel.NewNeo4j(client)`
2. `Readers.Code = client`
3. `Service.WithReadModel(readModel)`
4. `s.codeReader.ReadCodeDisplayProjection`
5. `BuildCardsUaCodeGraph`

## 已知问题

- `CodeDisplayReader` seam 已有两个理论 adapter（真实 client 和 memstore fake），但真实 adapter 没有命名模块，storage client 能力直接泄漏到 readmodel composition root。
- `neo4jstore` 已经是 graph readmodel 的生产 adapter 集中地，唯独 CodeDisplay 仍跳过该 Module，降低 locality。
- 后续 DTO ownership 迁移时，当前 `Code: client` 会成为额外散点。

## 影响上下游

- 上游：`readmodel.NewNeo4j` 生产 wiring。
- 下游：`Service.GetCardsUaCodeGraph`，但本切片不改变其调用方式和响应。
- 测试：已有 API 测试通过 `memstore.CodeDisplayFake` 覆盖注入路径，本切片只补生产 adapter。

## 搜索证据

- `rg "CodeDisplayReader|CodeGraph|ReadCodeDisplayProjection"` 显示 CodeDisplay seam 的核心引用集中在 `pkg/api/graph/code_graph.go`、`pkg/graph/query/code_display.go`、`pkg/graph/query/memstore/code_display_fake.go`、`pkg/graph/readmodel/model.go` 和 `pkg/graph/neo4j/code_display_projection.go`。
- `pkg/graph/readmodel/model.go` 明确存在 `Code: client` 和临时注释。
