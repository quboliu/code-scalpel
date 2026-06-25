# 需求分析

## 背景

`pkg/api/doccreation/plans.go` 当前同时承载 Plan 创建 / 更新 / 确认、template recommendation、Doc Agent request 准备、Proposal generation 和 plan finder。其中文档创作主闭环中的 **Plan 驱动 Proposal** 行为集中在 `prepareDocAgentRequest` 与 `GeneratePlan`，并已有 `service_generation_test.go` 覆盖。继续放在 `plans.go` 中会降低 Proposal generation 行为的 locality。

## 目标

- 将 `prepareDocAgentRequest` 与 `GeneratePlan` 从 `plans.go` 拆入 `plans_generation.go`。
- 保持方法名、签名、状态更新、Proposal patch、trace graph、auto apply 和错误语义不变。
- 降低 `plans.go` 的职责密度，让 Proposal generation implementation 与测试更贴近。

## 非目标

- 不修改 Plan / Proposal / Document / Revision 的 Service Interface。
- 不修改 Doc Agent runner Interface 或 request / result contract。
- 不修改 markdown patch、EvidenceRefs、trace graph 或 auto apply 逻辑。
- 不移动 CreatePlan / UpdatePlan / ConfirmPlan / template recommendation。

## 用户故事

作为维护者，我希望修改 Plan 生成 Proposal 的逻辑时，可以直接打开 `plans_generation.go` 与 `service_generation_test.go`，不用在 Plan CRUD 与 template recommendation 之间跳转。

作为后续重构执行者，我希望 `plans.go` 逐步只保留 Plan lifecycle 与 recommendation 行为，使 generation 这个高风险路径的 locality 更高。

## 输入输出

- 输入：
  - `prepareDocAgentRequest`
  - `GeneratePlan`
- 输出：新增 `pkg/api/doccreation/plans_generation.go`。

## 影响范围

- `pkg/api/doccreation/plans.go`
- `pkg/api/doccreation/plans_generation.go`

## 约束

- 只移动代码，不改 production Interface 或 implementation 逻辑。
- 保留 `GeneratePlan` 的 Service Interface 供 handler 与测试调用。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- `plans.go` import 清理不完整会导致 unused import。
- 若误改 patch / auto apply / trace graph 逻辑，会破坏 Proposal generation 行为。

## 验收标准

- `prepareDocAgentRequest` 与 `GeneratePlan` 位于 `plans_generation.go`。
- `plans.go` 不再包含这两个 generation 方法。
- 相关验证命令通过。
