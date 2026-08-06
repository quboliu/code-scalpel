# 需求分析：迁移 CatalogReader DTO ownership

## 背景

`CatalogReader` 已经作为 graph entity catalog 的 readmodel seam 存在，但它的 Interface 仍直接返回 `pkg/graph/neo4j` 下的 catalog DTO。前序切片已经完成 `SnapshotReader` DTO ownership 收口，本轮继续把同类 storage DTO 泄漏从 Catalog seam 移走。

## 目标

- 在 `pkg/graph/query` 中定义 catalog seam 自有 DTO。
- `query.CatalogReader` 改为返回 query DTO。
- `neo4jstore.CatalogAdapter` 负责从 Neo4j DTO 映射到 query DTO。
- `memstore.CatalogFake`、fake 测试和 Graph API catalog readmodel 测试不再 import `pkg/graph/neo4j` catalog DTO。
- 保持 catalog HTTP 响应字段和行为不变。

## 非目标

- 不修改 Neo4j catalog 查询实现。
- 不修改 `neo4j.IsValidEntityType` 的 allow-list 位置。
- 不修改 `pkg/api/graph` 的 HTTP DTO。
- 不处理 GraphBrowse/FileGraph/MapGeo/Insight 等其他 seam。
- 不处理 Dependabot 安全告警。

## 用户故事

- 作为 Graph readmodel 维护者，我希望 Catalog seam 的 Interface 只表达 query 层概念，而不是 storage implementation DTO，以便后续替换存储 adapter 或移动 Neo4j DTO 时调用方不受影响。
- 作为测试维护者，我希望 `CatalogFake` 和 Graph API catalog tests 只依赖 query seam contract，提高测试 locality。

## 输入输出

- 输入：当前 `query.CatalogReader`、`neo4jstore.CatalogAdapter`、`memstore.CatalogFake`、Graph API catalog readmodel tests。
- 输出：query-owned catalog DTO、adapter 映射函数、更新后的 fake 和测试。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`
- 本任务目录文档

## 约束

- 遵守 AGENTS.md 的分析、设计、实施、验证流程。
- 不改变外部 JSON response。
- 不扩大到其他 readmodel seam。
- 手工编辑使用 `apply_patch`。
- commit message 的 `task:` 字段必须与本任务目录一致。

## 风险

- DTO 字段映射遗漏会导致 catalog 表格或 entity relations 丢字段。
- 若 API 测试仍 import Neo4j DTO，会掩盖 seam ownership 没迁干净。
- `CatalogReader.EntityRelations` 返回 entity 和 relations 两组 DTO，映射和 fake 更新要保持一致。

## 验收标准

- `pkg/graph/query/catalog.go` 不再 import `pkg/graph/neo4j`。
- `pkg/graph/query/memstore/catalog_fake*.go` 不再 import `pkg/graph/neo4j`。
- `pkg/api/graph/catalog_readmodel_test.go` 不再 import `pkg/graph/neo4j`。
- Neo4j catalog DTO 只保留在 `neo4jstore` adapter 和 adapter 映射测试中。
- 相关测试、构建和 diff 检查通过。
