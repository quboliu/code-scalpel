# 02 现状分析

## 文档信息

- Task ID: 202606250528-doccreation-proposal-lifecycle
- 需求标题: 收拢 Proposal lifecycle 状态迁移
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `ApplyProposal`：执行 transaction，捕获 `ErrProposalConflict` 后调用 `markOwnedProposalConflicted`。
  - `markOwnedProposalConflicted`：重新查 Proposal 并更新 `status=conflicted`。
  - `applyPendingProposalWithTx`：检查 pending、检查 base Revision、应用 patch；在 transaction 内尝试写 `conflicted`。
  - `RejectProposal`：检查 pending 后更新 `status=rejected`。
- `pkg/api/doccreation/proposal_revision_write.go`
  - `writeAppliedProposalRevisionWithDB`：创建 Revision 后更新 `status=applied` 和 `applied_revision_id`。
- `pkg/api/doccreation/proposal_execution.go`
  - 自动 apply 路径复用 `applyPendingProposalWithTx`。

## 2. 关键路径

1. 查找 owned Proposal。
2. 检查 Proposal 必须是 `pending`。
3. 检查 Proposal base Revision 与 Document current Revision 是否一致。
4. 应用 markdown patch。
5. 成功时创建 Revision，并把 Proposal 标成 `applied`。
6. 冲突时把 Proposal 标成 `conflicted`。
7. 用户拒绝时把 Proposal 标成 `rejected`。

## 3. 已知问题

- `applyPendingProposalWithTx` 在 transaction 内执行 conflict 状态更新后返回错误，GORM 会回滚该更新。
- `ApplyProposal` 外层再次标记 conflict 才是真正的持久化点；这使 Implementation 和直觉不一致。
- 状态更新散在多个函数，caller 重复知道字段名与同步规则。
- `applied_revision_id` 内存指针需要避免别名污染，应统一复制。

## 4. 影响上下游

- 上游：Proposal 生成、用户 Apply/Reject 操作、GeneratePlan auto apply。
- 下游：Document Revision 历史、Proposal 列表、trace/space export 中对 applied Proposal 的读取。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，Proposal lifecycle 现在是 Shallow Module：状态迁移的 Interface 几乎等于 Implementation，多个 caller 都必须知道同一组字段和时序。Deletion test 显示，如果删除散落 helper，复杂度会回到多个 caller；因此把状态迁移收拢成包内 Module 能提升 Depth、Leverage 与 Locality。

本环境未使用 Explore subagent，因为当前工具规则没有用户显式授权子代理；改为本地搜索与文件阅读。
