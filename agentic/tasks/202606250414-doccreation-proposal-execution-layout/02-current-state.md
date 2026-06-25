# 现状分析

## 当前实现位置

- `pkg/api/doccreation/plans_generation.go`
  - `GeneratePlan` 是 Plan 到 Proposal 的主编排函数。
  - 事务中依次执行 Plan 查找、上下文准备、目标 Document 准备、Proposal 构造、Proposal 创建、trace graph 持久化、auto apply。
- `pkg/api/doccreation/proposal_build.go`
  - 已封装 Proposal preview、patch JSON 和 `DocumentChangeProposal` 构造。
- `pkg/api/doccreation/plan_generation_context.go`
  - 已封装 source project、写作范式、Diagram reference 的加载。
- `pkg/api/doccreation/plan_target_document.go`
  - 已封装目标 Document 的查找或创建。
- `pkg/api/doccreation/proposal_apply.go`
  - `applyPendingProposalWithTx` 封装 Proposal 应用到 Revision 的实现。
- `pkg/api/doccreation/trace.go`
  - `persistTraceGraphForProposalWithDB` 负责为 Proposal 生成 trace graph。

## 关键路径

1. handler 调用 `Service.GeneratePlan`。
2. 可选 Doc Agent runner 先在事务外生成 preview。
3. 事务内找到 confirmed Plan。
4. 准备 generation context。
5. 准备目标 Document 和 current Revision。
6. 构造 Proposal。
7. 创建 Proposal。
8. 补齐 trace graph。
9. auto 模式立即 apply Proposal，产生新 Revision。
10. 返回 Plan、Document、current Revision、Proposal。

## 已知问题

- `GeneratePlan` 的 Interface 对调用方已经足够简单，但 Implementation 仍知道太多下游执行顺序。
- Proposal 创建、trace graph、auto apply 是一个天然连续阶段，却散落在 `GeneratePlan` 主体里，降低 Locality。
- 测试覆盖了 confirm 生成、context 字段和 Doc Agent trace，但缺少专门断言 auto apply 返回对象与持久化状态的生成路径测试。
- `proposal_trace.go` 文件名不存在，trace 逻辑实际在 `trace.go`；本轮探索中的误读已记录。

## 上下游影响

- 上游：`handler_plans.go` 只依赖 `GeneratePlan` 返回值，不应感知内部执行 Module。
- 下游：`applyPendingProposalWithTx`、`persistTraceGraphForProposalWithDB` 保持原语义，仅由新的内部 Module 调用。
- 数据：不变更 schema，不迁移数据。
- 前端：无变更。

## 架构判断

当前 `GeneratePlan` 是一个偏浅的 Module：Interface 简单，但 Implementation 把多个不同责任的细节摊开。把执行阶段收拢成私有 Module 后，`GeneratePlan` 的 Interface 不变，但 Implementation 深度增加：caller 和主编排只需要知道「执行 generated Proposal」，不需要知道 trace 与 auto apply 的排序细节。
