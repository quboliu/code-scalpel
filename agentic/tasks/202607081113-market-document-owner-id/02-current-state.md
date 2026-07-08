# 02 现状分析：Market Document owner_id

## 当前实现

- `pkg/api/market/service.go`
  - `diagramToAsset` 使用 `row.OwnerID.String()`。
  - `codesetToAsset` 使用 `row.OwnerID.String()`。
  - `skillToAsset` 使用 `row.OwnerID.String()`。
  - `diagramParadigmToAsset` 使用 `row.OwnerID.String()`。
  - `documentToAsset` 当前使用 `row.CreatedBy.String()`，与其它资产不一致。

## 领域事实

- `internal/models/document.go` 明确写明：`Document owner_id is the authorization truth source and must never be the Go zero UUID. created_by is audit-only and cannot stand in for ownership.`
- `pkg/api/doccollection/dto.go` 的 DocumentResponse 同时输出 `OwnerID: d.OwnerID.String()` 与 `CreatedBy: d.CreatedBy.String()`，说明两者语义不同。
- `pkg/api/market/repository_gorm.go` 的 `ListPublicDocuments` 只负责筛选 public + published + not archived 文档，不改变归属字段。

## 风险

- Market 归属展示错误。
- “My Assets” 判断未来若依赖 Market DTO 会误判。
- 计费、审计、动作权限若接到 Market DTO 会继承错误归属。

## 影响范围

最小修复只触达：

- `pkg/api/market/service.go`
- `pkg/api/market/service_test.go`

OpenAPI 字段不变，不需要前端类型生成。
