# 需求分析

## 背景

`service_test.go` 已陆续拆出 DLP、web、source、collaborator 等测试簇，但仍包含 Preset 相关服务测试。生产 implementation 已有 `presets.go` 与 `handler_presets.go`，测试布局仍落在综合测试文件里。

## 目标

- 将 Preset 相关服务测试从 `service_test.go` 拆入 `service_presets_test.go`。
- 保持测试函数名、断言和 fixture 使用方式不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 Preset 业务 implementation。
- 不调整 Preset 的 handler、DTO 或路由。
- 不重构共享 fixture。
- 不移动 Proposal、publish 或 diagram asset 测试。

## 用户故事

作为维护者，我希望修改 Plan Preset 的创建、复用和 owner 限制逻辑时，可以直接打开 `service_presets_test.go` 找到对应服务级测试。

作为后续重构执行者，我希望 `service_test.go` 逐步从综合测试文件变成共享 fixture 与基础 helper 测试的容器。

## 输入输出

- 输入：
  - `TestCreateAndUsePresetFromPlan`
  - `TestPresetOwnerOnly`
- 输出：新增 `pkg/api/doccreation/service_presets_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_presets_test.go`

## 约束

- 只移动测试，不改断言语义。
- 保留共享 `newDocCreationTestDB` 与 `stringPtr` 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果误删共享 helper，其他测试簇会受影响。

## 验收标准

- `service_presets_test.go` 包含上述 2 个测试。
- `service_test.go` 不再包含 Preset 服务测试函数。
- 验证命令通过。
