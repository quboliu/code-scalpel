# 验证记录：迁移 CatalogReader DTO ownership

## 静态验证

### query/memstore/API 不再依赖 Neo4j catalog DTO

命令：

```bash
rg -n "pkg/graph/neo4j|neo4jclient\\.Catalog|neo4jclient\\.EntityRelation|neo4j\\.Catalog|neo4j\\.EntityRelation" pkg/graph/query/catalog.go pkg/graph/query/memstore/catalog_fake.go pkg/graph/query/memstore/catalog_fake_test.go pkg/api/graph/catalog_readmodel_test.go
```

结果：无匹配。`rg` 返回 1，符合预期。

### Neo4j catalog DTO 只留在 adapter 层

命令：

```bash
rg -n "neo4jclient\\.Catalog|neo4jclient\\.EntityRelation|neo4j\\.Catalog|neo4j\\.EntityRelation" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'
```

结果：成功。匹配点只在：

- `pkg/graph/query/neo4jstore/catalog_adapter.go`
- `pkg/graph/query/neo4jstore/catalog_adapter_test.go`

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

`CatalogReader` 的 Interface、memstore fake 和 Graph API catalog readmodel tests 已切换到 query-owned DTO。Neo4j DTO 只保留在 Neo4j adapter 和 adapter 映射测试中。Graph HTTP DTO、路由、查询参数、状态码和 response 字段未变。
