# 需求分析

## 背景

`pkg/api/doccreation/plans_generation.go` 已经过多轮拆分，当前仍把 Plan 执行事务和 Proposal 构造细节混在一起。`GeneratePlan` 中有一段连续逻辑负责计算 operation、选择 agent/rule preview、补 diagram block 与 citation、构造 patch JSON、处理 conflict 状态、最后组装 `DocumentChangeProposal`。这些 Implementation 共同服务于 Proposal 构造，而不是事务编排本身。

## 目标

- 将 `GeneratePlan` 中 Proposal preview / patch JSON / `DocumentChangeProposal` 构造逻辑抽为内部 Module。
- 保持 Plan / Document / Proposal / Revision 外部 Interface 不变。
- 保持 `tx.Create`、trace graph 持久化、auto apply 仍在事务编排层。
- 继续降低 `plans_generation.go` 的职责密度，为后续拆事务切片打基础。

## 非目标

- 不改变 markdown patch 格式。
- 不改变 Proposal conflict 判断规则。
- 不改变 Doc Agent 输出清洗规则。
- 不改变 apply proposal 或 auto apply 行为。
- 不新增外部 Seam 或 Adapter。

## 用户故事

1. 作为维护者，我希望 `GeneratePlan` 只编排 Plan 执行事务，以便阅读时快速看清 Document 创建、Proposal 持久化和 auto apply 的顺序。
2. 作为后续重构执行者，我希望 Proposal 构造规则集中在一个 Module，以便调整 generated_by、evidence refs、patch JSON 等规则时具备 Locality。
3. 作为测试维护者，我希望现有生成链路测试继续通过，以便证明这次抽取没有改变 Proposal 行为。

## 输入输出

- 输入：当前 `plans_generation.go`、`proposal_render.go`、`markdown_patch.go`、`evidence.go` 和 `service_generation_test.go`。
- 输出：新的 Proposal 构造布局文件、更新后的 `plans_generation.go`、验证记录和提交。

## 影响范围

- `pkg/api/doccreation/plans_generation.go`
- `pkg/api/doccreation/proposal_build.go`
- 任务文档：`agentic/tasks/202606250355-doccreation-proposal-build-layout/`

## 约束与风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 抽取时改变 patch JSON 字段 | 前端 Proposal 评审或 apply 行为变化 | 函数移动时保留字段和赋值顺序语义，运行现有 service generation 测试 |
| conflict 状态处理位置错误 | replace section / replace range 冲突表现变化 | 保留 `ErrProposalConflict` 分支语义，跑 doccreation 包测试 |
| 时间戳生成移动导致测试不稳定 | 生成结果差异 | 仍在构造时使用 `time.Now().UTC().Format(time.RFC3339)`，不引入可变外部 Interface |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Proposal 构造逻辑从 `GeneratePlan` 抽出 | `rg` 显示内部 helper 位于 `proposal_build.go`，`GeneratePlan` 调用 helper |
| AC-2 | Doc Agent preview 和 patch 行为不变 | `go test -count=1 ./pkg/api/doccreation` 通过 |
| AC-3 | API/Agent 包仍通过 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过 |
| AC-4 | Server 可构建 | `go build ./cmd/server` 通过 |
