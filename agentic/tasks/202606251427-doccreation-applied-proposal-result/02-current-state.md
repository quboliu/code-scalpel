# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `ApplyProposal` 在事务内调用 `applyPendingProposalWithTx`。
  - `applyPendingProposalWithTx` 返回 `(*DocumentChangeProposal, *DocumentRevision, *Document, error)`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB` 创建 Revision、标记 Proposal applied、reload Document，然后返回同一三元组。
- `pkg/api/doccreation/proposal_execution.go`
  - 自动应用路径调用 `applyPendingProposalWithTx` 后，手动把 `appliedProposal`、`appliedRevision`、`appliedDoc` 写回 `generatedProposalExecutionResult`。
- `pkg/api/doccreation/plans_generation.go`
  - `GeneratePlan` 继续对外返回 `plan/doc/currentRevision/proposal`。

## 关键路径

人工接受 Proposal：

1. `ApplyProposal`
2. `applyPendingProposalWithTx`
3. `preparePendingProposalApplicationWithDB`
4. `writeAppliedProposalRevisionWithDB`
5. 返回 proposal / revision / doc 三元组

自动应用 Proposal：

1. `executeGeneratedProposalWithDB`
2. 创建 proposal 与 trace graph
3. `applyPendingProposalWithTx`
4. 手动把三元组写入 `generatedProposalExecutionResult`

## 已知问题

- apply 成功结果是三元组裸返回，调用方要知道三者是同一个原子语义结果。
- 自动应用路径手动搬运三字段，字段同步规则缺少 Locality。
- 当前测试覆盖行为结果，但没有覆盖 applied result Module 的字段同步规则。

## 上下游影响

- 上游：`ApplyProposal` 和 `executeGeneratedProposalWithDB`。
- 下游：`GeneratePlan` 返回的 `generatedDoc/currentRevision/proposal`，以及前端基于这些字段刷新 UI。
- 本轮不触碰 HTTP route、DTO、数据库 schema、前端代码。

## 架构判断

三元组返回是浅 Interface：每个调用方都必须理解并维护 proposal / revision / doc 的组合关系。删除当前 helper 后，复杂度会直接散到调用方；但保留三元组也没有足够 Depth。更合适的做法是增加一个包内私有 Module，把「applied Proposal result」作为一个语义对象，让调用方按场景转换。
