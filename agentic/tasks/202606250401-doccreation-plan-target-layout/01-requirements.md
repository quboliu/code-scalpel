# 需求分析

## 背景

`GeneratePlan` 已经过多轮拆分，当前仍直接承载目标 Document 准备逻辑：当 Plan 没有 `TargetDocumentID` 时创建 Document 和初始 Revision，并回写 Plan；当 Plan 已绑定 Document 时查找 Document 和当前 Revision，并更新 Plan 状态。这段 Implementation 是 Plan 执行事务中的独立步骤，适合抽成内部 Module。

## 目标

- 将目标 Document 准备逻辑从 `GeneratePlan` 抽到独立文件。
- 保持 Plan / Document / Revision / Proposal 外部 Interface 不变。
- 保持事务内执行，仍由 `GeneratePlan` 控制事务顺序。
- 补充 `TargetDocumentID == nil` 路径测试，覆盖创建 Document、初始 Revision 和 Plan 回写。

## 非目标

- 不改变 Document 创建规则。
- 不改变 Plan 状态机。
- 不改变 Proposal 构造或 apply 行为。
- 不新增外部 Seam 或 Adapter。

## 用户故事

1. 作为维护者，我希望 `GeneratePlan` 中目标 Document 准备逻辑有独立 Module，以便事务编排更容易阅读。
2. 作为后续重构执行者，我希望新建 Document 与已有 Document 两条路径集中在同一个 Implementation，以便后续调整 Plan 执行状态时具备 Locality。
3. 作为测试维护者，我希望空目标路径有测试覆盖，以便确认抽取没有破坏新建 Document 和 Revision 的行为。

## 输入输出

- 输入：当前 `plans_generation.go`、Document/Revision helper、现有生成测试。
- 输出：新的目标 Document 准备文件、更新后的 `GeneratePlan`、新增测试、验证记录和提交。

## 影响范围

- `pkg/api/doccreation/plans_generation.go`
- `pkg/api/doccreation/plan_target_document.go`
- `pkg/api/doccreation/service_generation_test.go`
- 任务文档：`agentic/tasks/202606250401-doccreation-plan-target-layout/`

## 约束与风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| helper 隐式修改 Plan 不清晰 | 后续维护者误判调用副作用 | 在设计文档说明内部 Interface 会回写 Plan 的 `TargetDocumentID` 与 `Status` |
| 新建 Document 路径缺测试 | 抽取后可能漏掉初始 Revision 或 Plan 回写 | 新增 `GeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget` 测试 |
| 提前拆事务边界 | 引入行为变化 | helper 仍在同一 `tx` 内执行，`GeneratePlan` 保持事务控制 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 目标 Document 准备逻辑已抽出 | `rg` 显示 helper 位于 `plan_target_document.go`，`GeneratePlan` 调用 helper |
| AC-2 | 空目标路径被测试覆盖 | 新增测试验证 Document、Revision、Plan target/status |
| AC-3 | doccreation 行为不变 | `go test -count=1 ./pkg/api/doccreation` 通过 |
| AC-4 | API/Agent 包仍通过 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过 |
| AC-5 | Server 可构建 | `go build ./cmd/server` 通过 |
