# 验证记录：Catalog readmodel seam 收口

## 验证范围

本次验证覆盖 Graph Catalog 三个读取路径：

- `GetCatalogSummary`
- `GetCatalogEntities`
- `GetEntityRelations`

验证内容包括 `query.CatalogReader` seam、生产 Neo4j Adapter、memstore fake、readmodel 装配，以及 Graph service 使用 fake reader 的 service path。

## 静态复核

- 已复核 `pkg/api/graph/service.go` 的 Catalog 三个方法不再直接调用：
  - `s.neo4jClient.GetCatalogSummary`
  - `s.neo4jClient.GetCatalogEntities`
  - `s.neo4jClient.GetEntityRelations`
- 已复核新的调用路径集中在：
  - `query.CatalogReader`
  - `neo4jstore.CatalogAdapter`
  - `readmodel.Model.CatalogReader`
  - `Service.catalogReader`

## 自动化验证

### 目标包测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：通过。

### 扩展包测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

### 服务入口构建

命令：

```bash
go build -o /tmp/code-scalpel-server ./cmd/server
```

结果：通过。

### cmd 全量构建

命令：

```bash
go build ./cmd/...
```

结果：通过。

### 差异格式检查

命令：

```bash
git diff --check
```

结果：通过。

## 症状级验证说明

本切片没有启动 HTTP 服务和真实 Neo4j，因此未做 live HTTP 症状级验证。原因是改动目标是内部 readmodel seam 收口，handler route、HTTP status、query 参数、cache key 与 JSON DTO shape 未改变；本次用 service path 测试覆盖 summary/entities/entity relations 经 fake `CatalogReader` 的核心路径，并验证分页规整和 entity relations limit。

## 风险与遗留

- `CatalogReader` 暂时仍返回 `neo4j` catalog DTO，这是分步迁移中的保守选择。
- `GetFileGraph` 仍直接调用 `s.neo4jClient.GetFileGraph`，应作为后续独立切片。
- `GetGraphSchema` 与 QA enrichment 仍直接调用 Neo4j，因涉及 LLM fallback 和 QA enrich，后续单独处理。
