# 现状分析

## 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`
  - `ApplyProposal`：公开入口，开启事务并调用 `applyPendingProposalWithTx`。
  - `applyPendingProposalWithTx`：负责 Proposal 应用主流程。
  - `RejectProposal`：拒绝 Proposal，暂不改。
- `pkg/api/doccreation/markdown_patch.go`
  - `applyProposalMarkdownPatch`：负责 patch JSON 到 markdown 的应用。
- `pkg/api/doccreation/proposal_context.go`
  - `sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB`：负责 Revision 溯源字段。

## 当前调用链

1. handler 调用 `Service.ApplyProposal`。
2. 事务内调用 `applyPendingProposalWithTx`。
3. 查 owned Proposal，要求 pending。
4. 查 owned Document，校验 Proposal base Revision 等于 Document current Revision。
5. 读取 source project、写作范式、Diagram usage 溯源字段。
6. 应用 markdown patch。
7. 构造并创建 `DocumentRevision`。
8. 更新 `Document.markdown`、`word_count`、`current_revision_id`。
9. 更新 `DocumentChangeProposal.status` 和 `applied_revision_id`。
10. 重新读取 Document 后返回。

## 已有测试

- 结构化 append section patch 应用成功。
- replace section 找不到目标时标记 conflicted。
- legacy preview fallback 应用成功。
- Proposal 应用时能从 Plan fallback source project、template、diagram usages。

## 已知问题

- `applyPendingProposalWithTx` 的 Interface 只暴露“应用 Proposal”，但 Implementation 同时承载查找、冲突、patch、写入多个阶段。
- Revision / Document / Proposal 三表写入顺序是一个强不变量，当前没有被命名为独立 Module，Locality 不够。
- 成功路径测试覆盖了 markdown 内容，但对 Document current revision、word count、Proposal applied revision 等持久化一致性断言不足。

## 架构判断

当前最适合的 deepening 机会是把“写入已应用 Proposal 的 Revision 结果”抽成私有 Module。删除这个 Module 时，Revision 字段、Document 派生字段、Proposal 状态更新的复杂度会重新摊回 `applyPendingProposalWithTx`，因此它能通过 deletion test。
