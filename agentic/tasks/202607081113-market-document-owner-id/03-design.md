# 03 设计：以 Document.OwnerID 作为 Market owner Interface

## 方案

采用最小根因修复：

1. 在 Market 测试 fixture 中构造 `owner_id != created_by` 的公开文档。
2. 增加断言：Market 返回 Document 资产时 `owner_id == documents.owner_id`。
3. 修改 `documentToAsset`：`OwnerID: row.OwnerID.String()`。
4. 保持 DTO、路由和 OpenAPI 不变。

## 候选方案对比

| 方案 | 内容 | 结论 |
| --- | --- | --- |
| A | 单点修复 `documentToAsset` + 回归测试 | 采用。符合 TODO-001 的最小接缝。 |
| B | 立即引入 AssetDescriptor/AssetRegistry | 暂不采用。属于 TODO-010，范围过大。 |
| C | 前端兼容判断 owner/created_by | 不采用。会把后端领域错误扩散到调用方。 |

## Module / Interface

- Module：Market list module。
- Interface：Market `Asset.owner_id`。
- 接缝：`documentToAsset`。
- 不变量：`Asset.owner_id == source asset owner_id`，Document 场景即 `models.Document.OwnerID`。

## 验证方案

- 先运行目标测试，确认新增断言在旧实现下失败。
- 修复后运行 `go test ./pkg/api/market`。
- 如测试涉及 SQLite schema，确保 fixture 显式写入 `owner_id` 和 `created_by`。

## 回滚

单行逻辑回滚即可，不涉及数据迁移和公共字段变更。
