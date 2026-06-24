# 验证记录

## 静态检查

- `rg -n "IsValidEntityType|validEntityTypes" pkg/api/graph pkg/graph/neo4j pkg/graph/vocabulary --glob '*.go'`
  - 结果：无匹配；旧 Neo4j 导出函数和旧 allow-list 名称已移除。
- `rg -n "pkg/graph/neo4j|neo4j\\." pkg/api/graph/service.go --glob '*.go'`
  - 结果：无匹配；API graph service 不再为了 Catalog entity label 校验依赖 Neo4j adapter。
- `rg -n "IsCatalogEntityLabel|CatalogEntityLabels" pkg/api/graph/service.go pkg/graph/neo4j/client.go pkg/graph/vocabulary --glob '*.go'`
  - 结果：仅出现在 API service、Neo4j client 和 vocabulary 自身测试中。
- `git diff --check`
  - 结果：通过。

## 自动化测试

- `go test -count=1 ./pkg/graph/vocabulary ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
  - 结果：通过。
  - 覆盖：新增 vocabulary Module、API graph Catalog 逻辑、query seam adapter、readmodel 相关包。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。
  - 覆盖：API 和 agent 相关回归。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 人工检查

- 合法 label 集合从旧 `validEntityTypes` 原样迁移到 `pkg/graph/vocabulary`。
- API 层仍在访问权限检查后、page normalization 前拒绝非法 entity type，错误文案保持 `unsupported entity type: <value>`。
- Neo4j client 仍在动态 Cypher label 拼接前执行 fail-closed 校验。
- `query.CatalogReader` interface 未变化，已有 adapter 不需要适配迁移。

## 结论

验证通过。本切片只改变 Catalog entity label vocabulary 的归属，不改变外部 HTTP 行为、分页语义或 Neo4j 查询语义。
