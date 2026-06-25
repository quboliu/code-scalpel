# 现状分析

## 当前实现位置

Preset 服务 implementation 位于：

- `pkg/api/doccreation/presets.go`
- `pkg/api/doccreation/handler_presets.go`
- `pkg/api/doccreation/dto_requests.go`
- `pkg/api/doccreation/dto_responses.go`

Preset 服务测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestCreateAndUsePresetFromPlan`
- `TestPresetOwnerOnly`

## 关键路径

测试覆盖以下行为：

- 从已有 Plan 创建 Preset，并复制 goal、apply mode、operation intent 等字段。
- List Presets 只返回当前用户 Preset。
- Use Preset 会更新 `last_used_at` 并创建新的 draft Plan。
- 其他用户不能读取或使用 owner 的 Preset。

## 已知问题

`service_test.go` 仍承载多个互不相关的测试簇。Preset 测试与 diagram asset、publish、Proposal trace 等测试混排，维护 Preset 时需要搜索综合文件。

## 影响上下游

本次只移动测试函数。同 package 下仍可复用 `newDocCreationTestDB`、`stringPtr` 与模型类型。测试发现机制不受文件名变更影响。

## 架构判断

`service_presets_test.go` 不是新 seam，也不改变 Service 的 Interface；它只是把 Preset 这条 slice 的测试 implementation 放到和生产 implementation 对齐的位置，提高 locality。删除该文件后复杂度会回流到综合测试文件。
