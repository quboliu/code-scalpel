# 02 现状分析

## 1. 当前实现位置

- `pkg/api/doccreation/plans_generation.go`：公开 `GeneratePlan`，负责 Doc Agent runner 与 transaction boundary。
- `pkg/api/doccreation/plans_generation_flow.go`：事务内 `generatePlanWithDB` flow。
- `pkg/api/doccreation/plan_generation_context.go`：准备源项目、模板、图集引用。
- `pkg/api/doccreation/plan_target_document.go`：准备目标 Document 和 current Revision。
- `pkg/api/doccreation/proposal_build.go`：构建 Proposal。
- `pkg/api/doccreation/proposal_execution.go`：持久化 Proposal、trace，并按 apply mode 自动应用。

## 2. 当前调用链

1. `GeneratePlan`
2. 可选 `prepareDocAgentRequest` + `DocAgentRunner.RunDocCreation`
3. `s.db.Transaction`
4. `generatePlanWithDB`
5. `findOwnedPlanWithDB`
6. `preparePlanGenerationContextWithDB`
7. `preparePlanTargetDocumentWithDB`
8. `buildDocumentChangeProposal`
9. `executeGeneratedProposalWithDB`

## 3. 当前问题

- `generatePlanWithDB` 仍直接知道 Proposal draft 由 source project IDs、template、diagram refs、target Document 和 current Revision 拼出来。
- `executeGeneratedProposalWithDB` 的 Interface 仍要求调用方分开传入 plan/doc/proposal，调用方必须知道 execution 需要哪些局部对象。
- auto apply 后的 applied Revision 选择发生在 `generatePlanWithDB`，execution Module 没有封装完整执行结果。

## 4. Depth / Locality 判断

- 当前 `generatePlanWithDB` 比公开 `GeneratePlan` 更深，但仍偏浅：Interface 小了，Implementation 还要读多个下游 Module 的组装语义。
- `executeGeneratedProposalWithDB` 的 Interface 接近 Implementation 所需字段，Depth 不够。
- 如果删除一个“Plan Proposal draft” Module，复杂度会重新散回 flow 层；因此该 Module 通过 deletion test。

## 5. 影响上下游

- 上游：`GeneratePlan` 公开 Interface 不变。
- 下游：Proposal build、trace persistence、auto apply、Revision 写入行为应不变。
- 测试：既有 `service_generation_test.go` 覆盖关键行为。

## 6. 已知问题

- 前端构建既有 Node engine、npm audit、Next lint warning，本切片不处理。
- 本切片不触碰外部 HTTP Interface 或 schema。
