# 01 需求分析：Market Document owner_id 修复

## 背景

`深度整改TODO计划-20260708.md` 的 TODO-001 指出：Market 聚合公开文档时，Document 类型资产的 `owner_id` 可能被错误输出为 `created_by`。在 ADR 0019 后，Document 的资产归属真源已经是 `documents.owner_id`，`created_by` 只是审计字段。

## 目标

- 修复 `GET /api/v1/market/assets` 中 Document 资产的 `owner_id` 输出。
- 增加回归测试，覆盖 `owner_id != created_by` 的公开文档。
- 复核 Market 其它资产 converter 是否已经使用自身 `owner_id`。

## 非目标

- 不重构 Market 物化读模型。
- 不新增 Market actions/capabilities 合同。
- 不改 OpenAPI 字段形状。
- 不修改前端 Market UI。

## 用户故事

作为用户，我在 Market 中看到公开文档时，系统应能准确识别资产归属，避免把修订者或创建者误判为所有者。

## 验收

- `documentToAsset` 输出 `models.Document.OwnerID`。
- 回归测试能在修复前失败、修复后通过。
- `go test ./pkg/api/market` 通过。
- 命令记录完整，最终完成 commit/push。
