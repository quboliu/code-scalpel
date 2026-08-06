# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_lifecycle.go`
  - `ensurePendingProposal` 校验 Proposal 必须处于 pending。
  - `markProposalConflictedWithDB` 直接写 `status=conflicted`，若已 conflicted 则 no-op。
  - `markProposalRejectedWithDB` 直接写 `status=rejected`。
  - `markProposalAppliedWithDB` 直接写 `status=applied` 与 `applied_revision_id`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - 创建 Revision 后调用 `markProposalAppliedWithDB(tx, proposal, revision.ID)`。
- `pkg/api/doccreation/proposal_apply.go`
  - `RejectProposal` 先 `ensurePendingProposal`，再调用 `markProposalRejectedWithDB`。
  - Proposal 冲突时通过 `markOwnedProposalConflicted` 标记 conflicted。

## 关键路径

人工接受 Proposal：

1. `ApplyProposal`
2. `applyPendingProposalWithTx`
3. `preparePendingProposalApplicationWithDB`
4. `writeAppliedProposalRevisionWithDB`
5. `createCurrentRevisionWithDB`
6. `markProposalAppliedWithDB`

自动应用 Proposal：

1. `GeneratePlan`
2. `executeGeneratedProposalWithDB`
3. `applyPendingProposalWithTx`
4. `writeAppliedProposalRevisionWithDB`
5. `markProposalAppliedWithDB`

拒绝 Proposal：

1. `RejectProposal`
2. `ensurePendingProposal`
3. `markProposalRejectedWithDB`

冲突 Proposal：

1. `ApplyProposal`
2. 事务内返回 `ErrProposalConflict`
3. 事务回滚后 `markOwnedProposalConflicted`
4. `markProposalConflictedWithDB`

## 已知问题

- `status` 与 `applied_revision_id` 的组合规则散落在函数 Implementation 中，没有一等 Module 表达 Proposal finalization。
- applied / rejected / conflicted 三个函数在 Interface 上看似并列，但 applied 的额外字段约束只能靠函数体记忆。
- `markProposalAppliedWithDB` 使用裸 map 写字段，缺少可独立测试的 finalization 规则。

## 上下游影响

- 上游：Proposal apply、auto apply、reject、conflict 调用链。
- 下游：Document Revision、Document current revision、DTO 输出 `applied_revision_id`、前端 Diff 评审状态展示。
- 本轮不触碰数据库迁移、HTTP 路由、DTO 字段和前端状态管理。

## 架构判断

当前 lifecycle helper 是浅 Module：调用方得到的 Leverage 不高，维护者仍要理解每个终态背后的字段组合。删除这些 helper 后，复杂度会重新分散到 apply / reject / conflict 调用点，因此应该加深而不是删除。

适合的切片是把终态规则收成 `proposalFinalization` Module：Interface 只暴露「applied / rejected / conflicted」语义，Implementation 负责 GORM update map 和内存对象同步，从而提升 Locality。
