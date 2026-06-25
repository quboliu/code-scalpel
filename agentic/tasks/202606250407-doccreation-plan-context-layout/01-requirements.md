# 需求分析

## 背景

`GeneratePlan` 经过多轮拆分后，事务体中还保留一组 Plan 上下文加载逻辑：source project 校验、template version 读取、diagram references 读取。它们共同服务于 Proposal 构造，是 Plan 执行前的上下文准备步骤，适合抽成内部 Module。

## 目标

- 将 Plan 生成上下文加载逻辑从 `GeneratePlan` 抽到独立文件。
- 保持 Plan / Document / Proposal / Revision 外部 Interface 不变。
- 保持上下文加载仍在同一事务内执行。
- 新增 `GeneratePlan` 级别测试，直接覆盖 source project、template、diagram references 进入 Proposal patch/evidence 的行为。

## 非目标

- 不改变 source project 权限规则。
- 不改变 template visibility / published pointer 规则。
- 不改变 diagram set 引用规则。
- 不改变 Proposal 构造、apply 或 auto apply 行为。
- 不新增外部 Seam 或 Adapter。

## 用户故事

1. 作为维护者，我希望 Plan 上下文加载集中到一个 Module，以便 `GeneratePlan` 更聚焦事务编排。
2. 作为后续重构执行者，我希望 source/template/diagram 的加载规则有 Locality，以便调整 Context attachment 解析后端时不散改事务代码。
3. 作为测试维护者，我希望 GeneratePlan 直接证明 Plan 上下文进入 Proposal，以便抽取后不靠间接测试兜底。

## 输入输出

- 输入：当前 `GeneratePlan`、references helper、proposal build helper、现有生成测试。
- 输出：新的 Plan 生成上下文文件、更新后的 `GeneratePlan`、新增测试、验证记录和提交。

## 影响范围

- `pkg/api/doccreation/plans_generation.go`
- `pkg/api/doccreation/plan_generation_context.go`
- `pkg/api/doccreation/service_generation_test.go`
- 任务文档：`agentic/tasks/202606250407-doccreation-plan-context-layout/`

## 约束与风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 抽取时漏掉 `plan.SourceProjectIDs` 规范化 | render preview 中 source count 可能错误 | helper 明确保留对 `plan.SourceProjectIDs` 的内存回写 |
| template/diagram 加载行为变化 | Proposal patch/evidence 丢上下文 | 新增 GeneratePlan 测试直接断言 patch/evidence |
| helper 名称与领域 Context attachment 混淆 | 后续阅读成本上升 | 文件和类型使用 `plan_generation_context`，限定为内部生成上下文 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Plan 上下文加载逻辑已抽出 | `rg` 显示 helper 位于 `plan_generation_context.go`，`GeneratePlan` 调用 helper |
| AC-2 | GeneratePlan 上下文行为有直接测试 | 新增测试验证 source/template/diagram 写入 Proposal patch/evidence |
| AC-3 | doccreation 行为不变 | `go test -count=1 ./pkg/api/doccreation` 通过 |
| AC-4 | API/Agent 包仍通过 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过 |
| AC-5 | Server 可构建 | `go build ./cmd/server` 通过 |
