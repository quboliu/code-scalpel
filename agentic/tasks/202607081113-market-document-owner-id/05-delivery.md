# 05 交付总结：Market Document owner_id

## 变更

- 修复 `pkg/api/market/service.go`：`documentToAsset` 改用 `row.OwnerID.String()`。
- 更新 `pkg/api/market/service_test.go`：
  - fixture 支持独立设置 `owner_id` 与 `created_by`。
  - 新增断言，确保 Market doc asset 的 `owner_id` 等于 Document owner，而不是 creator。

## 验证

- 旧实现下新增测试失败，证明问题存在。
- 修复后 `go test ./pkg/api/market -count=1` 通过。
- 已重建部署 `codescalpel-server`。
- 部署后 `/health` 通过，正式 `:8000` Market doc endpoint 返回 200。

## 范围控制

- 未改 DTO 字段形状。
- 未改 OpenAPI。
- 未改前端。
- 未触碰既有无关 `agentic/tasks` 脏目录。

## 闭环结论

TODO-001 已闭环。Document 在 Market 中的资产归属 Interface 已重新对齐 `documents.owner_id`，不会再把 `created_by` 当成 owner。
