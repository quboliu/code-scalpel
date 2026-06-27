# 02 现状分析

## 复现结果

同一个 demo 用户：

- `GET /api/v1/document-collections/:id/documents` 能列出 10 篇 seed 文档。
- `GET /api/v1/documents/:documentId` 对第一篇 seed 文档返回 404。

数据库检查显示 10 篇 seed 文档的 `owner_id` 是零 UUID：

```text
00000000-0000-0000-0000-000000000000
```

而这些文档所在 collection 的 `owner_id` 是 demo 用户。列表接口按 collection owner 查，详情接口按 `documents.owner_id` 查，所以出现「列表可见、详情不可读」。

## 根因

ADR 0019 已规定 Document 鉴权一律走 `documents.owner_id`，`created_by` 只是审计字段。但 `internal/bootstrap/migrate_markdown_templates.go` 的 `upsertMarkdownDoc` 创建 seed 文档时只写了 `CreatedBy`，没有写 `OwnerID`。

Go 的 `uuid.UUID` 零值会落库为零 UUID，不是 SQL `NULL`。已有 assetcore step03 只修复 `owner_id IS NULL`，没有覆盖零 UUID；同时 seed 发生在 assetcore 迁移之后，坏数据可以绕过旧迁移继续存在。

## 相关实现位置

- 模型：`internal/models/document.go`
- seed：`internal/bootstrap/migrate_markdown_templates.go`
- 资产迁移：`internal/bootstrap/assetcore/step03_document_owner_visibility.go`
- 详情鉴权：`pkg/api/doccollection/service.go`

## 已知风险

- 这是鉴权与数据库结构类修复，属于 P 级。
- 如果只修当前数据，不改创建边界，下次清库重建仍会复发。
- 如果放宽详情查询为 collection owner JOIN，会倒退到 ADR 0019 明确否掉的旧模型。

