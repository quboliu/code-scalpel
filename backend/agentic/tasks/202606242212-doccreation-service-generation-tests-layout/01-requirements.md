# 需求分析

## 背景

`service_test.go` 已拆出多组服务测试，但仍包含 Doc Agent runner 驱动的 `GeneratePlan` 测试。生产 implementation 已有 `agent_runner.go`、`plans.go` 与 `handler_plans.go`，测试里的 `fakeDocAgentRunner` 仍放在综合测试文件顶部。

## 目标

- 将 Doc Agent runner 相关 `GeneratePlan` 服务测试从 `service_test.go` 拆入 `service_generation_test.go`。
- 将仅服务这组测试的 `fakeDocAgentRunner` 一并移动到新测试文件。
- 保持测试函数名、断言和业务语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 `GeneratePlan` production implementation。
- 不调整 `DocAgentRunner` Interface。
- 不修改 Plan / Proposal 数据结构、handler 或 DTO。
- 不处理 fallback 规则生成路径的更大重构。

## 用户故事

作为维护者，我希望修改 Doc Agent 生成 Proposal 的路径时，可以直接打开 `service_generation_test.go` 找到 runner adapter、session provenance 和 conversational preamble 清洗相关测试。

作为后续重构执行者，我希望 Doc Agent seam 的测试 fixture 与测试断言集中，避免在综合测试文件里混杂 Plan helper、Proposal apply 和 trace 测试。

## 输入输出

- 输入：
  - `fakeDocAgentRunner`
  - `TestGeneratePlanUsesDocAgentRunnerResult`
  - `TestGeneratePlanStripsDocAgentConversationalPreamble`
- 输出：新增 `pkg/api/doccreation/service_generation_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_generation_test.go`

## 约束

- 只移动测试与专用 fake adapter，不改 production Interface 或 implementation。
- 保留共享 `newDocCreationTestDB` 等 fixture 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 移动 `fakeDocAgentRunner` 后如果遗漏 imports，会导致编译失败。
- 如果误移 rule-based fallback 或 Proposal apply 测试，会扩大本切片范围。

## 验收标准

- `service_generation_test.go` 包含 `fakeDocAgentRunner` 与上述 2 个测试。
- `service_test.go` 不再包含 `fakeDocAgentRunner` 或这 2 个测试函数。
- 验证命令通过。
