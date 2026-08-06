# 验证记录：迁移 FileGraphReader DTO ownership

## 静态验证

### query/memstore/API 不再依赖 Neo4j FileGraph DTO

命令：

```bash
rg -n "pkg/graph/neo4j|neo4jclient\\.FileGraph|neo4j\\.FileGraph" pkg/graph/query/file_graph.go pkg/graph/query/memstore/file_graph_fake.go pkg/graph/query/memstore/file_graph_fake_test.go pkg/api/graph/file_graph_readmodel_test.go pkg/api/graph/dto.go
```

结果：`dto.go` 仍因其他 Graph DTO import `pkg/graph/neo4j`，但无 `neo4j.FileGraph*` 或 `neo4jclient.FileGraph*` 匹配。FileGraph response 的 node/edge 类型已改为 query DTO。

### Neo4j FileGraph DTO 只留在 adapter 层

命令：

```bash
rg -n "neo4jclient\\.FileGraph|neo4j\\.FileGraph" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'
```

结果：成功。匹配点只在：

- `pkg/graph/query/neo4jstore/file_graph_adapter.go`
- `pkg/graph/query/neo4jstore/file_graph_adapter_test.go`

## 自动化测试

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

```bash
go build ./cmd/server
```

结果：通过。

## Diff 检查

```bash
git diff --check
```

结果：通过。

## 验证结论

`FileGraphReader` 的 Interface、memstore fake、Graph API file graph readmodel test 和 `FileGraphResponse` 的 node/edge 类型已切换到 query-owned DTO。Neo4j FileGraph DTO 只保留在 Neo4j adapter 和 adapter 映射测试中。HTTP route、query 参数、状态码和 response 字段未变。
